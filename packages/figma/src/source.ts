import type { Ir, SourceAdapter, SourceContext } from '@designspec/core'
import process from 'node:process'
import { FigmaClient } from './client/index.js'
import { defaultNormalizer } from './normalizer/index.js'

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

      // Fetch the three responses. file + variables in parallel; meta is a
      // small, separate trip. Errors propagate (no try/catch — D4-29).
      const [file, variables] = await Promise.all([
        client.getFile(opts.fileId),
        client.getLocalVariables(opts.fileId),
      ])
      const meta = await client.getFileMeta(opts.fileId)

      return defaultNormalizer(
        { file, meta, variables, fileId: opts.fileId },
        ctx.log,
      )
    },
  }
}
