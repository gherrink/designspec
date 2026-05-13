/**
 * Shared helper for reading `<artifactsDir>/source.meta.json` and formatting
 * relative ages — used by `designspec pull` (per-artifact provenance summary)
 * and `designspec validate` (freshness threshold warning).
 *
 * Plan 08.1-08, sourced from PATTERNS Section 25 + 26 + RESEARCH §11.1.
 *
 * Why a shared module: `pull.ts` and `validate.ts` both need to (a) locate the
 * on-disk artifacts directory, (b) tolerantly parse `source.meta.json`, and
 * (c) format a fetchedAt timestamp as relative age for human-readable output.
 * Copy-pasting that surface across two commands risks drift; centralizing
 * keeps the contract single-sourced.
 *
 * Tolerant parse: `readSourceMetaIfPresent` returns `undefined` on missing
 * file OR malformed JSON — neither is fatal at this layer. The per-artifact
 * provenance summary is a best-effort enhancement; the canonical disk-read
 * + schema-validation already happens inside `figmaSource.pull()`.
 */
import { existsSync, readFileSync } from 'node:fs'
import * as path from 'node:path'
// Quick-260513-kfm: import the canonical artifacts-directory constant so the
// fallback literal here cannot drift from `DEFAULT_ARTIFACTS_DIR` in
// @designspec/figma (T-quick-kfm-01 mitigation).
import { DEFAULT_ARTIFACTS_DIR } from '@designspec/figma'

/**
 * One per-artifact block within `source.meta.json`. Mirrors the Zod schema
 * `sourceMetaSchema.artifacts.{file|variables}` shape that Plan 02 ships, but
 * kept structurally typed here so this util doesn't introduce a build-time
 * dependency on `@designspec/figma` (the CLI already depends on it elsewhere,
 * but a structural type keeps this helper portable + cheap).
 */
export interface ArtifactBlock {
  source: 'rest' | 'plugin'
  fetchedAt?: string
  pluginVersion?: string
}

export interface SourceMetaArtifacts {
  file?: ArtifactBlock
  variables?: ArtifactBlock
}

/**
 * Format an ISO-8601 timestamp as a coarse relative age (e.g. `2 hours ago`,
 * `5 days ago`, `just now`, `unknown`).
 *
 * Designed for the per-artifact summary line — minute / hour / day buckets
 * are enough to convey "is this fresh or stale". Returns the literal
 * `'unknown'` for missing/unparseable input so the summary line still reads
 * coherently (e.g. `file: rest (fetched unknown)`).
 */
export function ago(iso: string | undefined): string {
  if (!iso)
    return 'unknown'
  const then = new Date(iso).getTime()
  if (!Number.isFinite(then))
    return 'unknown'
  const ms = Date.now() - then
  if (ms < 0)
    return 'just now'
  const minutes = Math.floor(ms / 60000)
  if (minutes < 1)
    return 'just now'
  if (minutes < 60)
    return `${minutes} minute${minutes === 1 ? '' : 's'} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24)
    return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}

/**
 * Resolve the on-disk artifacts directory.
 *
 * Mirrors the resolution rule used inside `figmaSource.pull()`
 * (`packages/figma/src/source.ts:143-146`): default `.designspec/figma`
 * relative to the user's config directory, with optional override.
 *
 * Returns an ABSOLUTE path so callers can pass it directly to
 * `readSourceMetaIfPresent` or `path.join(..., 'file.json')`.
 */
export function resolveArtifactsDir(configDir: string, override?: string): string {
  return path.resolve(configDir, override ?? DEFAULT_ARTIFACTS_DIR)
}

/**
 * Read and parse `<artifactsDir>/source.meta.json` if it exists; return its
 * `artifacts` block. Returns `undefined` when the file is absent OR malformed
 * (silent at this layer — the canonical strict read happens inside
 * `figmaSource.pull()` via the Zod-validated `readArtifactFromDisk`).
 *
 * The structural cast accepts arbitrary trailing fields per the loose-object
 * forward-compat semantics of `sourceMetaSchema`; the CLI consumer touches
 * only `source` + `fetchedAt`.
 */
export function readSourceMetaIfPresent(artifactsDir: string): SourceMetaArtifacts | undefined {
  const metaPath = path.join(artifactsDir, 'source.meta.json')
  if (!existsSync(metaPath))
    return undefined
  try {
    const parsed = JSON.parse(readFileSync(metaPath, 'utf8')) as { artifacts?: SourceMetaArtifacts }
    return parsed?.artifacts
  }
  catch {
    return undefined
  }
}
