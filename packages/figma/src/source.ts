import type { Ir, SourceAdapter, SourceContext } from '@designspec/core'
import type { GetLocalVariablesResponse } from './client/types.ts'
import { existsSync } from 'node:fs'
import * as path from 'node:path'
import process from 'node:process'
import { FigmaApiError } from './client/errors.js'
import { FigmaClient } from './client/index.js'
import { defaultNormalizer } from './normalizer/index.js'
import { DEFAULT_VARIABLES_FILE, loadVariablesFile } from './variablesFile.js'

/**
 * Options for `figmaSource()` (D4-21).
 *
 * Per REQ-constraints + REQ-figma-fetch:
 *   - Token MUST come from `process.env.FIGMA_TOKEN` (or `opts.token` testing
 *     override). NEVER written to disk by the adapter.
 *
 * `baseUrl` is a TEST-ONLY override per D4-22 / threat-model T-04-09-03.
 * Production callers (Phase 7's CLI) MUST NOT expose this on user-facing
 * config — it could be abused for SSRF.
 */
export interface FigmaSourceOptions {
  /** Required — the Figma file to pull. */
  fileId: string
  /** Optional — overrides `process.env.FIGMA_TOKEN`. Test-only; production reads from env. */
  token?: string
  /**
   * Optional — overrides `https://api.figma.com`. **Test-only**; never expose
   * this on a user-facing config (SSRF risk). Phase 7's CLI passes only `fileId`
   * to figmaSource.
   */
  baseUrl?: string
  /**
   * Optional — path to a JSON file exported by the designspec Figma plugin
   * with the **exact** shape of `/v1/files/:id/variables/local`. Lets users on
   * non-Enterprise plans (no `file_variables:read` scope) feed Variables to
   * the pipeline without the REST call.
   *
   * Resolution:
   *   - Absolute path → used verbatim.
   *   - Relative path → resolved against `ctx.configDir` if the CLI provides
   *     one, otherwise against `process.cwd()`.
   *
   * Setting this opts you into an *explicit* fallback: a missing or invalid
   * file throws (rather than silently falling through to REST). When omitted,
   * the adapter also auto-discovers `<configDir>/designspec/variables.json`
   * and uses it transparently if present.
   *
   * **File wins when both exist.** An explicit committed export is more
   * deterministic than a live API read and pinned to the user's intentional
   * snapshot — a user who committed `variables.json` and then "fixes" their
   * token would otherwise silently flip data sources, producing confusing
   * diffs.
   */
  variablesFile?: string
}

/**
 * Public-surface return type of `figmaSource()`. Extends the core
 * `SourceAdapter` with a read-only `fileId` field so the CLI's `pull` and
 * `validate` commands can recover the user-supplied Figma file id without
 * resorting to structural duck-typing (Phase 7 CR-01 fix).
 *
 * `fileId` carries the same trust level as `name`: it is non-secret metadata
 * that the user passed in via `figmaSource({ fileId })` and which downstream
 * callers (manifest writer, validate's `figmaUrl` deep-link builder) need to
 * read back. The auth `token` is NEVER exposed here — it lives only inside
 * the `pull` closure (D4-30).
 */
export interface FigmaSourceAdapter extends SourceAdapter {
  readonly fileId: string
}

const EMPTY_VARIABLES_RESPONSE: GetLocalVariablesResponse = {
  status: 200,
  error: false,
  meta: { variables: {}, variableCollections: {} },
}

/**
 * Resolve a user-supplied path against the config dir (CLI-provided) or cwd.
 */
function resolveAgainstConfigDir(p: string, configDir: string | undefined): string {
  if (path.isAbsolute(p))
    return p
  return path.resolve(configDir ?? process.cwd(), p)
}

/**
 * Build the SourceAdapter that pulls a complete IR from Figma.
 *
 * Per D4-21 + REQ-figma-fetch + REQ-constraints:
 *   - Reads `FIGMA_TOKEN` from env if `opts.token` is unset.
 *   - Throws a clear Error if neither is provided.
 *   - Token is held in-memory only — never persisted to disk, never logged in
 *     `meta` (Logger.ts:13-16 + D4-30).
 *
 * `name: 'figma'` is documented stable per D4-21 — used by `validate` and the
 * Phase 7 change manifest's `source.name` field.
 *
 * `fileId` is exposed as a read-only field on the returned adapter (Phase 7
 * CR-01 fix) so the CLI can recover it for the change manifest and the
 * validate-side `figmaUrl` deep-link builder. Same trust level as `name`;
 * never leaks the `token`.
 *
 * Variables-source resolution (proposal §2 / §3):
 *   1. `opts.variablesFile` set → load that file (missing/invalid = hard
 *      error; user opted in explicitly).
 *   2. `<configDir>/designspec/variables.json` exists → load it; **skip
 *      REST**. Invalid contents at the default path are still a hard error
 *      (a malformed export should not silently fall through to REST and
 *      produce surprising data drift).
 *   3. Neither file path used → call REST `getLocalVariables(fileId)`.
 *   4. REST throws `FigmaApiError(402|403)` AND no `variablesFile` opt-in →
 *      emit a warn-severity Issue via `ctx.log.warn`, continue with empty
 *      Variables. Styles still pull normally.
 *   5. Anything else from REST (5xx, 429, 401, network) propagates — those
 *      represent real outages, not entitlement gaps.
 */
export function figmaSource(opts: FigmaSourceOptions): FigmaSourceAdapter {
  return {
    name: 'figma',
    fileId: opts.fileId,
    async pull(ctx: SourceContext): Promise<Ir> {
      const token = opts.token ?? process.env.FIGMA_TOKEN
      if (!token) {
        throw new Error(
          'FIGMA_TOKEN is not set. Pass it via `figmaSource({ token })` or set the FIGMA_TOKEN environment variable.',
        )
      }

      const client = new FigmaClient({
        token,
        ...(opts.baseUrl ? { baseUrl: opts.baseUrl } : {}),
        logger: ctx.log,
      })

      // Resolve the variables source BEFORE issuing the REST call. The file
      // REST trip is still parallelizable with the variables load, but
      // skipping the variables REST trip entirely when a file is available
      // saves the (often-failing) entitlement-gated request.
      const variablesPromise = resolveVariables(opts, ctx, client)

      const [{ data: file, rateLimitType }, variables] = await Promise.all([
        client.getFile(opts.fileId),
        variablesPromise,
      ])

      // Proposal §3: a 2xx response with `x-figma-rate-limit-type: low` is
      // Figma's hint that this file is on the Tier 1 (6/month) bucket — the
      // usual cause is the file living outside the user's paid team
      // (Drafts, or a free workspace). Warn on the FIRST pull so the user
      // diagnoses it before quota is consumed.
      if (rateLimitType === 'low') {
        ctx.log.warn(
          'Figma rate-limit-type is "low" for this file — Tier 1 calls (GET file) are capped at 6 per month, regardless of your plan or seat. '
          + 'This usually means the file lives outside your paid team (Drafts, or a Free workspace). '
          + 'Pulls will fail once monthly quota is consumed. To fix: move the file into your paid team\'s workspace.',
        )
      }

      return defaultNormalizer(
        { file, variables, fileId: opts.fileId },
        ctx.log,
      )
    },
  }
}

async function resolveVariables(
  opts: FigmaSourceOptions,
  ctx: SourceContext,
  client: FigmaClient,
): Promise<GetLocalVariablesResponse> {
  // Step 1 — explicit opt-in: load that file or fail hard.
  if (opts.variablesFile !== undefined) {
    const abs = resolveAgainstConfigDir(opts.variablesFile, ctx.configDir)
    return loadVariablesFile(abs)
  }

  // Step 2 — default sibling-to-config path.
  if (ctx.configDir !== undefined) {
    const defaultAbs = path.resolve(ctx.configDir, DEFAULT_VARIABLES_FILE)
    if (existsSync(defaultAbs))
      return loadVariablesFile(defaultAbs)
  }

  // Step 3 — REST, with warn-soft on entitlement-gated 402/403.
  try {
    return await client.getLocalVariables(opts.fileId)
  }
  catch (err) {
    if (err instanceof FigmaApiError && (err.status === 402 || err.status === 403)) {
      // ctx.log.warn → captured by the CLI's `LoggerWithCapture` and stamped
      // `source: 'source'` in pull.ts / validate.ts. The message is a single
      // actionable line so it survives terse formatters.
      const reason = err.figmaMessage
        ? `Figma Variables endpoint returned ${err.status}: ${err.figmaMessage}`
        : `Figma Variables endpoint returned ${err.status} (likely missing \`file_variables:read\` scope — only available on Enterprise plans)`
      ctx.log.warn(
        `${reason}. Continuing with empty Variables — Styles still pulled normally. `
        + `Export Variables locally via the designspec Figma plugin and commit `
        + `\`./designspec/variables.json\`, then re-run.`,
      )
      return EMPTY_VARIABLES_RESPONSE
    }
    throw err
  }
}
