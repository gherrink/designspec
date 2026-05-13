/**
 * Atomic disk-IO contract for the @designspec/figma on-disk source artifacts
 * authored by Plan 08.1-02's `zod/mini` schemas (Plan 08.1-03).
 *
 * Three pure async functions:
 *   - `readArtifactFromDisk(absPath, schema)` — read + JSON.parse + Zod.parse,
 *     throws `ArtifactNotFoundError` (ENOENT) or `ArtifactInvalidError`
 *     (JSON parse / Zod parse failure) per RESEARCH.md §10.2.
 *   - `writeArtifactToDisk(absPath, body)` — atomic write via
 *     `<absPath>.<pid>.<ts>.tmp` + `fs.rename`. On rename failure the temp
 *     file is unlinked best-effort and the original error propagates
 *     (RESEARCH.md §6.2). Mirrors `buildManifest.ts:113-118` upgraded with
 *     atomicity.
 *   - `updateSourceMeta(artifactsDir, artifact, block, consumerFileId)` —
 *     reads existing `source.meta.json` (or builds the skeleton on
 *     ENOENT), cross-checks `existing.fileId === consumerFileId`
 *     (throws `ArtifactFileIdMismatchError` if not — T-08.1-fileid-
 *     confusion mitigation), shallow-merges the per-artifact block, and
 *     atomic-writes the result. Sibling artifact's block is preserved
 *     verbatim (the Pro-tier "file=REST, variables=plugin" workflow per
 *     CONTEXT.md D-19).
 *
 * Plus two version-check helpers (strict-major / permissive-minor, mirror
 * of the MDX policy at `packages/cli/src/manifest/buildManifest.ts:160-164`):
 *   - `checkArtifactSchemaVersion(stored, supported=1)` — for
 *     `meta.designspecArtifactSchemaVersion`.
 *   - `checkPluginVersion(stored, supportedMajor)` — for
 *     `meta.artifacts.<n>.pluginVersion`.
 *
 * `DEFAULT_ARTIFACTS_DIR` exports the conventional sub-directory under
 * `ctx.configDir` (`.designspec/figma`, no trailing slash so `path.join`
 * does the right thing; CONTEXT.md D-14's display form has a trailing
 * slash for UX which Plan 07 `.gitignore` append matches). The leading
 * dot was added by quick-260513-kfm to unify INPUT (plugin artifacts)
 * and OUTPUT (specs, tokens, manifest) under one top-level
 * `.designspec/` root.
 *
 * [caveat: Windows atomic-write] On Windows, `fs.rename` is implemented
 * via `MoveFileEx` and is "atomic-ish" — a small window exists where the
 * destination file may briefly not exist. Accepted for v1 per ADR-0009's
 * single-process safety assumption (designspec is a CLI invoked by a
 * developer or CI — concurrent CI runs in the same project dir don't
 * happen). POSIX `rename(2)` is fully atomic (same-FS).
 *
 * [caveat: v1 race condition] Two concurrent pulls in the same project
 * directory may interleave their reads of `source.meta.json` and produce
 * a "lost update" (one of the two artifact blocks overwritten). Acceptable
 * for v1; v2 candidate: `.lock` file or `O_EXCL` temp file.
 *
 * Threat mitigations baked in:
 *   - T-08.1-fileid-confusion (MEDIUM): cross-check `existing.fileId ===
 *     consumerFileId` BEFORE write; throw `ArtifactFileIdMismatchError`.
 *   - T-08.1-cross-major-load (MEDIUM): `checkArtifactSchemaVersion`
 *     rejects strict-major mismatch.
 *   - T-08.1-atomic-corruption (MEDIUM): temp+rename pattern.
 *   - T-08.1-tmp-leak (LOW): `unlink(tmpPath).catch(()=>{})` on rename
 *     failure.
 */

import type * as z from 'zod/mini'
import { randomBytes } from 'node:crypto'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import process from 'node:process'
import {
  ArtifactFileIdMismatchError,
  ArtifactInvalidError,
  ArtifactNotFoundError,
  buildArtifactMissingHint,
  SchemaVersionError,
} from './artifactErrors.js'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/**
 * The conventional sub-directory under `ctx.configDir` (or `cwd` when no
 * config root is known) where the three artifacts live. `path.join` /
 * `path.resolve` don't need the trailing slash — the user-facing
 * `.gitignore` append in Plan 07 uses `.designspec/figma/` for the canonical
 * display form (CONTEXT.md D-14). The leading dot unifies INPUT (plugin
 * artifacts) with OUTPUT (`outDir: './.designspec'`) under one root —
 * see quick-260513-kfm changeset for the breaking-layout rationale.
 */
export const DEFAULT_ARTIFACTS_DIR: string = '.designspec/figma'

/**
 * Phase 8.1 commits the artifact schema at major version 1
 * (`designspecArtifactSchemaVersion: 1`). Major bumps require a deliberate
 * compat shim or a documented migration. Minor changes pass silently
 * (forward-compat additive fields per zod-mini `looseObject` semantics).
 */
const SUPPORTED_ARTIFACT_SCHEMA_MAJOR = 1

// ---------------------------------------------------------------------------
// atomicWriteJson — internal helper (used by writeArtifactToDisk + updateSourceMeta)
// ---------------------------------------------------------------------------

/**
 * Write a JSON body to `absPath` atomically.
 *
 * Algorithm (RESEARCH.md §6.2):
 *   1. `mkdir -p` the destination directory.
 *   2. Stringify the body with 2-space indent + trailing newline.
 *   3. Write to `<absPath>.<pid>.<ts>.tmp` (same directory → same-FS rename).
 *   4. `fs.rename(tmpPath, absPath)`.
 *   5. On any error, `unlink(tmpPath).catch(()=>{})` best-effort cleanup.
 *
 * Pretty-print format matches `buildManifest.ts:116` (`JSON.stringify(body,
 * null, 2) + '\n'`) so artifacts are diff-friendly when committed (ADR-0009
 * source-of-truth-or-cache decision) AND so the plugin's `downloadJson`
 * output is bytes-identical (REST-equivalent-artifacts ROADMAP criterion).
 */
async function atomicWriteJson(absPath: string, body: unknown): Promise<void> {
  const dir = path.dirname(absPath)
  await fs.mkdir(dir, { recursive: true })
  // WR-05: pid + Date.now() alone could collide for two same-process,
  // same-millisecond parallel writes to the same absPath. The current
  // Phase 8.1 callers don't exercise that path (file.json and
  // variables.json target different paths; source.meta.json is written
  // sequentially) so the bug is latent — but the helper is a primitive
  // other call sites will reach for. A 4-byte random suffix is cheap
  // and removes the latent race.
  const tmpPath = `${absPath}.${process.pid}.${Date.now()}.${randomBytes(4).toString('hex')}.tmp`
  try {
    await fs.writeFile(tmpPath, `${JSON.stringify(body, null, 2)}\n`, 'utf8')
    await fs.rename(tmpPath, absPath)
  }
  catch (err) {
    // Best-effort cleanup of the tmp file; swallow ENOENT (the writeFile
    // may have failed before creating it) and any other unlink error.
    await fs.unlink(tmpPath).catch(() => {})
    throw err
  }
}

// ---------------------------------------------------------------------------
// readArtifactFromDisk
// ---------------------------------------------------------------------------

/**
 * Read + validate an artifact from disk.
 *
 * Three failure modes, each surfaced as a typed error:
 *   1. ENOENT → `ArtifactNotFoundError` with the migration-hint per
 *      `buildArtifactMissingHint` (operator-actionable multi-line wording).
 *      The `.artifact` field is heuristically derived from the basename
 *      so the hint can name the artifact precisely.
 *   2. JSON parse failure → `ArtifactInvalidError` with `.reason`
 *      prefixed `'json-parse'`.
 *   3. Schema validation failure (Zod) → `ArtifactInvalidError` with
 *      `.reason` prefixed `'schema-validation'` and the original Zod
 *      message appended.
 *
 * Non-ENOENT I/O errors (EACCES, EISDIR, etc.) propagate verbatim — they
 * indicate operator misconfiguration that's outside the
 * read-validate-or-die loop.
 */
export async function readArtifactFromDisk<T>(
  absPath: string,
  schema: z.ZodMiniType<T>,
): Promise<T> {
  let raw: string
  try {
    raw = await fs.readFile(absPath, 'utf8')
  }
  catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      const artifact = inferArtifactName(absPath)
      const hint = buildArtifactMissingHint(artifact, absPath)
      throw new ArtifactNotFoundError(artifact, absPath, hint)
    }
    throw err
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  }
  catch (err) {
    throw new ArtifactInvalidError(
      absPath,
      `json-parse failed: ${(err as Error).message}`,
    )
  }

  try {
    return schema.parse(parsed)
  }
  catch (err) {
    throw new ArtifactInvalidError(
      absPath,
      `schema-validation failed: ${(err as Error).message}`,
    )
  }
}

/**
 * Derive the artifact name from the basename for migration-hint purposes.
 * Defaults to `'file'` for unrecognized basenames (the migration-hint will
 * still mention the absolute path so the operator can correct the
 * configuration).
 */
function inferArtifactName(absPath: string): 'file' | 'variables' | 'source.meta' {
  const base = path.basename(absPath, '.json')
  if (base === 'variables')
    return 'variables'
  if (base === 'source.meta')
    return 'source.meta'
  return 'file'
}

// ---------------------------------------------------------------------------
// writeArtifactToDisk
// ---------------------------------------------------------------------------

/**
 * Atomic-write an artifact body to `absPath`. No schema validation is
 * performed here — defense-in-depth happens at the caller (Plan 04
 * source.ts validates the REST response with `fileArtifactSchema.parse`
 * BEFORE calling this function; the disk reader re-validates on the load
 * path).
 *
 * Returns `void` (not the written path) — the caller passes the path in
 * and knows where the bytes landed.
 */
export async function writeArtifactToDisk(absPath: string, body: unknown): Promise<void> {
  await atomicWriteJson(absPath, body)
}

// ---------------------------------------------------------------------------
// updateSourceMeta
// ---------------------------------------------------------------------------

/**
 * Atomic per-artifact provenance update for `<artifactsDir>/source.meta.json`.
 *
 * Algorithm (RESEARCH.md §6.3):
 *   1. Read existing `source.meta.json` (or seed the skeleton on ENOENT
 *      with `{ designspecArtifactSchemaVersion: 1, fileId: consumerFileId,
 *      artifacts: {} }`).
 *   2. If existing AND `existing.fileId !== consumerFileId`, throw
 *      `ArtifactFileIdMismatchError` BEFORE the write (D-22 / T-08.1-
 *      fileid-confusion mitigation).
 *   3. Shallow-merge into `artifacts[artifact]` — the new block REPLACES
 *      the old block for this artifact; the SIBLING artifact's block is
 *      preserved verbatim (Pro-tier "file=REST, variables=plugin" support).
 *   4. Atomic-write via `atomicWriteJson`.
 *
 * Block schema (per Plan 02's `sourceMetaSchema`):
 *   `{ source: 'rest' | 'plugin'; fetchedAt: ISO8601; pluginVersion?: string }`
 *
 * If `source === 'plugin'`, `pluginVersion` MUST be a non-empty string;
 * the cross-field constraint is enforced by `sourceMetaSchema.parse` so
 * passing an inconsistent block will produce a Zod error from
 * `readArtifactFromDisk` on the very next load. (We don't pre-validate
 * the block here because the data shape is internal to this module's
 * callers and pre-validation would duplicate the load-time check.)
 */
export async function updateSourceMeta(
  artifactsDir: string,
  artifact: 'file' | 'variables',
  block: { source: 'rest' | 'plugin', fetchedAt: string, pluginVersion?: string },
  consumerFileId: string,
): Promise<void> {
  const metaPath = path.join(artifactsDir, 'source.meta.json')

  let existing: {
    designspecArtifactSchemaVersion: number
    fileId: string
    artifacts: Record<string, unknown>
  } | undefined

  // CR-04: mirror the read+parse pattern from `readArtifactFromDisk` so
  // a corrupt source.meta.json (truncated, partially written, or
  // hand-edited) surfaces as ArtifactInvalidError → typed-error/exit-6
  // path. Pre-fix, JSON.parse's SyntaxError (which has no .code field)
  // bypassed the ENOENT branch and propagated raw — the CLI's
  // mapErrorToExitCode then routed it to the generic exit-1 fallback,
  // silently breaking the typed-error contract for CI scripts.
  let raw: string | undefined
  try {
    raw = await fs.readFile(metaPath, 'utf8')
  }
  catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT')
      throw err
    raw = undefined
  }

  if (raw !== undefined) {
    try {
      // We don't full-schema-validate here — `readArtifactFromDisk` is the
      // canonical validation entry point and the load-path in Plan 04
      // source.ts will re-validate. The structural fields we need
      // (fileId + artifacts + designspecArtifactSchemaVersion) are read
      // defensively below.
      existing = JSON.parse(raw) as typeof existing
    }
    catch (parseErr) {
      throw new ArtifactInvalidError(
        metaPath,
        `json-parse failed: ${(parseErr as Error).message}`,
      )
    }
  }

  if (existing !== undefined) {
    // WR-03: validate structural fields BEFORE comparing. Pre-fix, a
    // hand-edited source.meta.json with a missing or empty `fileId`
    // produced an ArtifactFileIdMismatchError whose message stringified
    // `undefined` into `produced for file 'undefined'` — broken and
    // operator-hostile. Treat structural breakage as an invalid
    // artifact instead (typed-error/exit-6).
    if (typeof existing.fileId !== 'string' || existing.fileId.length === 0) {
      throw new ArtifactInvalidError(
        metaPath,
        'missing or empty fileId — source.meta.json must carry the originating Figma fileId. Re-run `designspec pull` to regenerate, or restore the file from version control.',
      )
    }
    if (existing.fileId !== consumerFileId) {
      throw new ArtifactFileIdMismatchError(
        existing.fileId,
        consumerFileId,
        metaPath,
      )
    }
  }

  const base = existing ?? {
    designspecArtifactSchemaVersion: 1,
    fileId: consumerFileId,
    artifacts: {} as Record<string, unknown>,
  }

  const next = {
    ...base,
    artifacts: {
      ...base.artifacts,
      [artifact]: block,
    },
  }

  await atomicWriteJson(metaPath, next)
}

// ---------------------------------------------------------------------------
// Version-check helpers (strict-major / permissive-minor)
// ---------------------------------------------------------------------------

/**
 * Validate the stored `designspecArtifactSchemaVersion` against this CLI's
 * supported MAJOR version. Strict-major / permissive-minor — mirrors the
 * MDX policy at `packages/mdx/src/...` and the manifest schema-version
 * check at `buildManifest.ts:160-164`.
 *
 * Permissive-minor: `Math.floor(1.5) === 1` matches `supported === 1`.
 * Strict-major: `Math.floor(2) === 2 !== 1` throws `SchemaVersionError`.
 *
 * Throws `SchemaVersionError(kind: 'artifact')` on mismatch.
 */
export function checkArtifactSchemaVersion(
  stored: number,
  supported: number = SUPPORTED_ARTIFACT_SCHEMA_MAJOR,
): void {
  if (typeof stored !== 'number' || !Number.isFinite(stored)) {
    throw new SchemaVersionError(
      supported,
      Number.NaN,
      'artifact',
      `Stored designspecArtifactSchemaVersion is not a number: ${String(stored)}`,
    )
  }
  const storedMajor = Math.floor(stored)
  if (storedMajor !== supported) {
    throw new SchemaVersionError(supported, storedMajor, 'artifact')
  }
}

/**
 * Validate a stored plugin version (`meta.artifacts.<n>.pluginVersion`)
 * against this CLI's supported plugin MAJOR. Same strict-major /
 * permissive-minor policy as `checkArtifactSchemaVersion`, applied to a
 * semver string (e.g. `'0.6.0'`).
 *
 * Throws `SchemaVersionError(kind: 'plugin')` on mismatch or on
 * non-semver input.
 */
export function checkPluginVersion(stored: string, supportedMajor: number): void {
  const [majorStr] = stored.split('.')
  const storedMajor = Number(majorStr)
  if (!Number.isFinite(storedMajor)) {
    throw new SchemaVersionError(
      supportedMajor,
      Number.NaN,
      'plugin',
      `Stored pluginVersion is not semver: ${stored}`,
    )
  }
  if (storedMajor !== supportedMajor) {
    throw new SchemaVersionError(supportedMajor, storedMajor, 'plugin')
  }
}
