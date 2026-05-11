/**
 * `loadVariablesFile` — file-based fallback for `GET /v1/files/:id/variables/local`.
 *
 * The Figma Variables REST endpoint requires the `file_variables:read` scope
 * which is only offered on Enterprise plan seats. For everyone else, the
 * designspec Figma plugin (see `PROPOSAL-figma-variables-fallback.md` §1)
 * exports the same shape to JSON, the user commits it next to their config,
 * and this loader rehydrates it.
 *
 * The plugin owns the REST-shape translation cost — the JSON on disk MUST
 * match `GetLocalVariablesResponse.meta` exactly so the downstream normalizer
 * has no branch on source. This loader validates the outer envelope strictly
 * (clear error at load time, no mysterious empty-pipeline behavior downstream
 * — proposal "Decisions deferred to implementation" §4) and trusts inner
 * fields to the `normalizeTokens` boundary that already type-narrows them.
 */
import type { GetLocalVariablesResponse } from './client/types.ts'
import { readFileSync } from 'node:fs'

/**
 * Error thrown when a `variablesFile` is referenced but absent. Caller is
 * expected to surface this as a hard failure (the user opted into a file
 * path; failing silently would be surprising — proposal §2 resolution step 1).
 */
export class VariablesFileNotFoundError extends Error {
  readonly code = 'VARIABLES_FILE_NOT_FOUND' as const
  readonly path: string
  constructor(path: string) {
    super(`Figma variables file not found: ${path}`)
    this.name = 'VariablesFileNotFoundError'
    this.path = path
  }
}

/**
 * Error thrown when a `variablesFile` exists but cannot be parsed or fails
 * the structural shape check. Surfacing this loudly (vs. falling through to
 * REST) protects users from silently shipping outdated / corrupted token
 * snapshots.
 */
export class VariablesFileInvalidError extends Error {
  readonly code = 'VARIABLES_FILE_INVALID' as const
  readonly path: string
  constructor(path: string, reason: string) {
    super(`Figma variables file invalid (${path}): ${reason}`)
    this.name = 'VariablesFileInvalidError'
    this.path = path
  }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/**
 * Load + structurally-validate a variables export file. Returns a value
 * shaped identically to the REST `GetLocalVariablesResponse` so the
 * normalizer has a single code path.
 *
 * Validation surface (kept narrow on purpose — see file-header rationale):
 *   - File is readable UTF-8.
 *   - Body parses as JSON.
 *   - Top-level has a `meta` object.
 *   - `meta.variables` is a plain object (Record).
 *   - `meta.variableCollections` is a plain object (Record).
 *
 * `status` and `error` fields on the response are synthesized — the REST
 * endpoint always returns `{ status: 200, error: false }` on success and the
 * normalizer doesn't read them, but the type contract requires they exist.
 */
export function loadVariablesFile(absPath: string): GetLocalVariablesResponse {
  let raw: string
  try {
    raw = readFileSync(absPath, 'utf8')
  }
  catch (e) {
    if (e instanceof Error && (e as { code?: string }).code === 'ENOENT')
      throw new VariablesFileNotFoundError(absPath)
    throw new VariablesFileInvalidError(absPath, `read failed — ${e instanceof Error ? e.message : 'unknown'}`)
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw) as unknown
  }
  catch (e) {
    throw new VariablesFileInvalidError(absPath, `JSON parse failed — ${e instanceof Error ? e.message : 'unknown'}`)
  }

  if (!isPlainObject(parsed))
    throw new VariablesFileInvalidError(absPath, 'top-level value must be an object')
  const meta = parsed.meta
  if (!isPlainObject(meta))
    throw new VariablesFileInvalidError(absPath, 'missing or non-object `meta` field')
  if (!isPlainObject(meta.variables))
    throw new VariablesFileInvalidError(absPath, '`meta.variables` must be a Record (object), not an array or primitive')
  if (!isPlainObject(meta.variableCollections))
    throw new VariablesFileInvalidError(absPath, '`meta.variableCollections` must be a Record (object), not an array or primitive')

  // Synthesize the response envelope. Inner field types are trusted to the
  // normalizer boundary which type-narrows on access.
  return {
    status: 200,
    error: false,
    meta: meta as GetLocalVariablesResponse['meta'],
  }
}

/**
 * The proposal-default sibling-to-config filename. Exported so callers
 * (figmaSource) can stitch it onto `configDir` consistently.
 */
export const DEFAULT_VARIABLES_FILE = 'designspec/variables.json'
