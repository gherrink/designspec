import type { Ir, SourceAdapter, SourceContext, TreeNormalizerOptions } from '@designspec/core'
import type { FileArtifact, VariablesArtifact } from './artifactSchemas.ts'
import * as path from 'node:path'
import process from 'node:process'
import {
  ArtifactFileIdMismatchError,
  RestEntitlementGapError,
  SchemaVersionError,
} from './artifactErrors.js'
import {
  checkArtifactSchemaVersion,
  checkPluginVersion,
  DEFAULT_ARTIFACTS_DIR,
  readArtifactFromDisk,
  updateSourceMeta,
  writeArtifactToDisk,
} from './artifactIO.js'
import {
  fileArtifactSchema,
  sourceMetaSchema,
  variablesArtifactSchema,
} from './artifactSchemas.js'
import { FigmaApiError } from './client/errors.js'
import { FigmaClient } from './client/index.js'
import { defaultNormalizer } from './normalizer/index.js'

/**
 * Options for `figmaSource()` — Phase 8.1 disk-mediated adapter (D-13, D-14, D-15).
 *
 * Per REQ-constraints + REQ-figma-fetch:
 *   - Token MUST come from `process.env.FIGMA_TOKEN` (or `opts.token` testing
 *     override). NEVER written to disk by the adapter (T-08.1-token-leak).
 *   - Token is only required when at least one of `source.file` or
 *     `source.variables` is `'rest'`. Pure plugin mode (both `'plugin'`)
 *     does not need any auth.
 *
 * `baseUrl` is a TEST-ONLY override. Production callers (Phase 7's CLI) MUST
 * NOT expose this on user-facing config — it could be abused for SSRF.
 */
export interface FigmaSourceOptions {
  /** Required — the Figma file to pull. */
  fileId: string
  /** Optional — overrides `process.env.FIGMA_TOKEN`. Test-only; production reads from env. */
  token?: string
  /**
   * Optional — overrides `https://api.figma.com`. **Test-only**; never expose
   * this on a user-facing config (SSRF risk). Phase 7's CLI passes only `fileId`
   * + `source` to figmaSource.
   */
  baseUrl?: string
  /**
   * Required — per-artifact source resolution (ADR-0009, D-13, D-15). No
   * `auto`, no defaults.
   *
   *   - `'rest'` — fetch via the Figma REST API, validate, then atomically
   *     write the response to `<artifactsDir>/<artifact>.json` and update
   *     `<artifactsDir>/source.meta.json`'s provenance block. The final IR
   *     is built by re-reading the just-written artifact so both modes
   *     share a single read path.
   *   - `'plugin'` — the user runs `@designspec/figma-plugin` and drops the
   *     produced JSON at `<artifactsDir>/<artifact>.json`. The adapter
   *     reads that file (no network); a missing or invalid artifact
   *     produces an actionable error with a migration hint.
   */
  source: {
    file: 'rest' | 'plugin'
    variables: 'rest' | 'plugin'
  }
  /**
   * Optional — override the on-disk artifact directory. Default:
   * `'.designspec/figma'` relative to `ctx.configDir` (or `process.cwd()` if
   * no configDir is provided). Joined via `path.resolve` (D-14).
   */
  artifactsDir?: string
  /**
   * Optional — tree-normalizer collapse-pass options threaded through to
   * `defaultNormalizer` (Phase 08.2 / ADR-0010 D-19).
   *
   * Defaults are applied at the figma adapter boundary by
   * `resolveTreeOptions` inside `collapseTree` (D-19), NOT at config-resolve
   * time — keeping `@designspec/core` free of source-adapter-specific
   * defaults. CLI consumers wire `Config.tree` -> `figmaSource({ tree:
   * config.tree })`.
   *
   * When omitted, the adapter applies all D-16 defaults: collapse on,
   * keep-named-frames on, `minMeaningfulStyles: 1`, no `shouldKeep` predicate.
   */
  tree?: TreeNormalizerOptions
}

/**
 * Public-surface return type of `figmaSource()`. Extends the core
 * `SourceAdapter` with a read-only `fileId` field so the CLI's `pull` and
 * `validate` commands can recover the user-supplied Figma file id without
 * resorting to structural duck-typing (Phase 7 CR-01).
 *
 * `fileId` carries the same trust level as `name`: it is non-secret metadata
 * that the user passed in via `figmaSource({ fileId })` and which downstream
 * callers (manifest writer, validate's `figmaUrl` deep-link builder) need to
 * read back. The auth `token` is NEVER exposed here — it lives only inside
 * the `pull` closure (T-08.1-token-leak / D4-30).
 */
export interface FigmaSourceAdapter extends SourceAdapter {
  readonly fileId: string
  /**
   * The user-supplied `artifactsDir` override from `figmaSource({
   * artifactsDir })`. `undefined` when the user did not customize the
   * location (the default `'.designspec/figma'` is then resolved by the
   * CLI's `resolveArtifactsDir`).
   *
   * Phase 8.1 CR-02 fix: pull.ts and validate.ts previously read this
   * field via a structural cast on `config.source`, but the field did
   * not exist on the returned adapter — so a user's `artifactsDir`
   * override silently fell back to the default. Exposing it on the
   * adapter restores the override.
   */
  readonly artifactsDir: string | undefined
}

/**
 * Plugin major version this CLI accepts on plugin-sourced artifacts.
 *
 * Tracks the CURRENT live major of `@designspec/figma-plugin` in the
 * workspace — both packages travel in lockstep (per ADR-0007 fixed-
 * versioning + the `.changeset/config.json:fixed[]` group). The plugin
 * embeds its `package.json:version` via the `__PLUGIN_VERSION__` build-
 * time replacement; the value here MUST match that package.json's
 * semver-major or the strict-major cross-check will reject same-
 * release-cycle artifacts.
 *
 * When the Phase 8.1 bundled major changeset (`.changeset/phase-08.1-*.md`,
 * D-17) is consumed via `pnpm changeset version`, ALL 6 packages — plugin
 * included — bump to major v1; in that release commit this constant MUST
 * also be bumped to 1.
 *
 * The strict-major / permissive-minor enforcement is delegated to
 * `checkPluginVersion` (D-21).
 */
const SUPPORTED_PLUGIN_MAJOR = 0

/**
 * Build the SourceAdapter that pulls a complete IR from Figma — Phase 8.1
 * disk-mediated algorithm (D-15).
 *
 * Algorithm (`pull` body, per RESEARCH.md §10.4):
 *   1. Token gate — only required when any artifact uses `'rest'`.
 *   2. Resolve `artifactsDir`.
 *   3. Construct a `FigmaClient` lazily (only when any source is `'rest'`).
 *   4. REST writes (in parallel for file + variables, each branch guarded
 *      by `opts.source[<artifact>]`): fetch → validate → atomic write →
 *      update source.meta provenance block. 402/403 on variables → typed
 *      `RestEntitlementGapError` (D-12, replaces the legacy warn-soft
 *      fallback); other REST errors propagate.
 *   5. Disk read (single path for both `'rest'` and `'plugin'`): re-read
 *      and Zod-validate the three artifacts. `ArtifactNotFoundError` and
 *      `ArtifactInvalidError` surface from `readArtifactFromDisk`.
 *   6. Cross-checks (BEFORE normalization): `meta.fileId === opts.fileId`,
 *      `meta.designspecArtifactSchemaVersion` strict-major match,
 *      per-plugin-sourced-artifact `pluginVersion` strict-major match.
 *   7. Normalize via the unchanged `defaultNormalizer` interface.
 *
 * Token security: held only in the `FigmaClient` closure; never written to
 * any artifact, never logged in `meta` (T-08.1-token-leak / D4-30 —
 * regression-guarded by `tests/source-meta-no-token.test.ts`).
 */
export function figmaSource(opts: FigmaSourceOptions): FigmaSourceAdapter {
  return {
    name: 'figma',
    fileId: opts.fileId,
    artifactsDir: opts.artifactsDir,
    async pull(ctx: SourceContext): Promise<Ir> {
      const needsToken
        = opts.source.file === 'rest' || opts.source.variables === 'rest'

      const token = opts.token ?? process.env.FIGMA_TOKEN
      if (needsToken && !token) {
        throw new Error(
          'FIGMA_TOKEN is not set. Pass it via `figmaSource({ token })` or set the FIGMA_TOKEN environment variable.',
        )
      }

      const artifactsDir = path.resolve(
        ctx.configDir ?? process.cwd(),
        opts.artifactsDir ?? DEFAULT_ARTIFACTS_DIR,
      )

      // FigmaClient is only constructed when at least one source is 'rest'.
      // Pure-plugin mode skips network entirely.
      const client: FigmaClient | undefined = needsToken && token !== undefined
        ? new FigmaClient({
            token,
            ...(opts.baseUrl ? { baseUrl: opts.baseUrl } : {}),
            logger: ctx.log,
          })
        : undefined

      // ---------------------------------------------------------------
      // 4. REST writes — parallelize file + variables; serialize the
      //    meta-block updates so source.meta.json reads land sequentially.
      //    Each branch is independently guarded by its `opts.source.<n>`.
      // ---------------------------------------------------------------
      const fetchedAt = new Date().toISOString()

      const filePromise: Promise<FileArtifact | undefined>
        = opts.source.file === 'rest' && client !== undefined
          ? (async () => {
              const { data, rateLimitType } = await client.getFile(opts.fileId)
              // Proposal §3: warn when the file lives in a Tier 1 (6/month)
              // bucket. Diagnose BEFORE quota is consumed. Same wording as
              // the legacy adapter.
              if (rateLimitType === 'low') {
                ctx.log.warn(
                  'Figma rate-limit-type is "low" for this file — Tier 1 calls (GET file) are capped at 6 per month, regardless of your plan or seat. '
                  + 'This usually means the file lives outside your paid team (Drafts, or a Free workspace). '
                  + 'Pulls will fail once monthly quota is consumed. To fix: move the file into your paid team\'s workspace.',
                )
              }
              const validated = fileArtifactSchema.parse(data)
              await writeArtifactToDisk(path.join(artifactsDir, 'file.json'), validated)
              return validated
            })()
          : Promise.resolve(undefined)

      const variablesPromise: Promise<VariablesArtifact | undefined>
        = opts.source.variables === 'rest' && client !== undefined
          ? (async () => {
              let raw
              try {
                raw = await client.getLocalVariables(opts.fileId)
              }
              catch (err) {
                if (err instanceof FigmaApiError && (err.status === 402 || err.status === 403)) {
                  throw new RestEntitlementGapError(
                    err.status,
                    err.figmaMessage,
                  )
                }
                throw err
              }
              const validated = variablesArtifactSchema.parse(raw)
              await writeArtifactToDisk(path.join(artifactsDir, 'variables.json'), validated)
              return validated
            })()
          : Promise.resolve(undefined)

      // Let both REST writes finish (or reject) before touching source.meta —
      // sequential meta-block updates avoid lost-update races inside this
      // single pull. (Concurrent pulls in the same dir are still a v2 concern
      // per artifactIO.ts caveat.)
      await Promise.all([filePromise, variablesPromise])

      if (opts.source.file === 'rest') {
        await updateSourceMeta(
          artifactsDir,
          'file',
          { source: 'rest', fetchedAt },
          opts.fileId,
        )
      }
      if (opts.source.variables === 'rest') {
        await updateSourceMeta(
          artifactsDir,
          'variables',
          { source: 'rest', fetchedAt },
          opts.fileId,
        )
      }

      // ---------------------------------------------------------------
      // 5. Disk read — the single read path for both modes. ENOENT here
      //    on a 'plugin' artifact surfaces as ArtifactNotFoundError with
      //    the migration hint (RESEARCH.md §10.5 wording).
      // ---------------------------------------------------------------
      const fileBody = await readArtifactFromDisk(
        path.join(artifactsDir, 'file.json'),
        fileArtifactSchema,
      )
      const variablesBody = await readArtifactFromDisk(
        path.join(artifactsDir, 'variables.json'),
        variablesArtifactSchema,
      )
      const meta = await readArtifactFromDisk(
        path.join(artifactsDir, 'source.meta.json'),
        sourceMetaSchema,
      )

      // ---------------------------------------------------------------
      // 6. Cross-checks (BEFORE normalization) — T-08.1-fileid-confusion,
      //    T-08.1-cross-major-load, T-08.1-plugin-version-drift.
      // ---------------------------------------------------------------
      const metaTyped = meta as {
        designspecArtifactSchemaVersion: number
        fileId: string
        artifacts: {
          file?: { source: 'rest' | 'plugin', pluginVersion?: string }
          variables?: { source: 'rest' | 'plugin', pluginVersion?: string }
        }
      }

      if (metaTyped.fileId !== opts.fileId) {
        throw new ArtifactFileIdMismatchError(
          metaTyped.fileId,
          opts.fileId,
          path.join(artifactsDir, 'source.meta.json'),
        )
      }

      checkArtifactSchemaVersion(metaTyped.designspecArtifactSchemaVersion, 1)

      for (const artifact of ['file', 'variables'] as const) {
        const block = metaTyped.artifacts[artifact]

        // WR-08: non-fatal config↔meta source-mismatch warning. If the
        // user's designspec.config.ts says e.g. source.file: 'rest' but
        // source.meta.json's artifacts.file.source is 'plugin', the
        // on-disk file.json was NOT just refreshed by this pull — it's
        // stale from a previous plugin-mode run that the user moved
        // away from without re-running pull. The cross-check passes
        // (looseObject + normalizer handle both shapes) but the
        // artifact is older than the user thinks. Warn so the operator
        // can re-run pull explicitly.
        const configSource = opts.source[artifact]
        const metaSource = block?.source
        if (metaSource !== undefined && metaSource !== configSource) {
          ctx.log.warn(
            `source.meta.json says artifacts.${artifact}.source === '${metaSource}', `
            + `but designspec.config.ts has source.${artifact}: '${configSource}'. `
            + `The on-disk ${artifact}.json may be stale. `
            + `Re-run \`designspec pull\` to refresh.`,
          )
        }

        if (block?.source === 'plugin') {
          if (typeof block.pluginVersion !== 'string' || block.pluginVersion.length === 0) {
            throw new SchemaVersionError(
              SUPPORTED_PLUGIN_MAJOR,
              Number.NaN,
              'plugin',
              `Missing pluginVersion for plugin-sourced artifact '${artifact}' in source.meta.json`,
            )
          }
          checkPluginVersion(block.pluginVersion, SUPPORTED_PLUGIN_MAJOR)
        }
      }

      // ---------------------------------------------------------------
      // 7. Normalize. The normalizer's interface is unchanged from the
      //    legacy adapter — fileBody / variablesBody are the same shapes
      //    the REST client used to return.
      // ---------------------------------------------------------------
      return defaultNormalizer(
        {
          // The Zod-validated body is the same shape the REST client used
          // to hand to the normalizer; the `as unknown as` cast bridges
          // looseObject inference to the strict client type.
          file: fileBody as unknown as Parameters<typeof defaultNormalizer>[0]['file'],
          variables: variablesBody as unknown as Parameters<typeof defaultNormalizer>[0]['variables'],
          fileId: opts.fileId,
        },
        ctx.log,
        // D-19: tree-normalizer options threaded from user Config.tree (via
        // CLI -> figmaSource opts.tree). Defaults applied inside collapseTree.
        opts.tree,
      )
    },
  }
}
