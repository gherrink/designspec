/**
 * `resolveConfig` (D6-14 + RESEARCH Pitfall 2) — async path validator and
 * `.cjs` loader for the user's Style Dictionary config.
 *
 * Behavior:
 * - Resolves the input path to absolute (relative paths are resolved against
 *   `process.cwd()` per Node's `path.resolve` documented behavior).
 * - Calls `fs.access(absolutePath, fs.constants.R_OK)`. On any failure
 *   (ENOENT, EACCES, etc.) throws {@link SdConfigMissingError} carrying the
 *   resolved-absolute path on `.configPath`.
 * - For `.cjs` paths: loads the module via `createRequire(import.meta.url)`
 *   and returns the loaded value (object or array). Style Dictionary v5's
 *   `lib/utils/loadFile.js` (lines 25-91) does NOT handle `.cjs` — its
 *   extension switch covers `.js / .mjs / .ts / .json / .jsonc / .json5`,
 *   and `.cjs` falls into the JSON5 default branch and crashes. The runner
 *   therefore loads `.cjs` itself and passes the resulting in-memory config
 *   object to `new StyleDictionary(cfg)` rather than passing the path.
 * - For all other extensions (`.js / .mjs / .ts / .json / .jsonc / .json5`):
 *   returns the absolute path STRING. SD's loader handles those natively
 *   when given to `new StyleDictionary(absolutePath)`.
 *
 * Cache caveat (RESEARCH Pitfall 7): `createRequire(...).require()` populates
 * Node's CJS module cache. Tests that mutate a `.cjs` fixture between calls
 * must invalidate the cache via
 * `delete require.cache[require.resolve(absolutePath)]`. Production callers
 * load the user's config once per `emit()` invocation, so cache reuse is
 * normally desirable.
 */
import * as fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import * as path from 'node:path'

import { SdConfigMissingError } from './errors.js'

const require = createRequire(import.meta.url)

export async function resolveConfig(sdConfigPath: string): Promise<unknown> {
  const absolutePath = path.resolve(sdConfigPath)

  try {
    await fs.access(absolutePath, fs.constants.R_OK)
  }
  catch {
    throw new SdConfigMissingError({ configPath: absolutePath })
  }

  if (path.extname(absolutePath).toLowerCase() === '.cjs') {
    // SD v5's loadFile.js doesn't handle .cjs — load via Node's CJS loader.
    // Case-insensitive match: case-insensitive filesystems (APFS default,
    // NTFS) allow `.CJS` / `.Cjs`; lowercase the extension before matching
    // so SD's downstream loader does not receive a `.CJS` it cannot parse.
    return require(absolutePath)
  }

  // For .js / .mjs / .ts / .json / .jsonc / .json5: return the absolute path
  // string; `new StyleDictionary(absolutePath)` will load it via SD's loader.
  return absolutePath
}
