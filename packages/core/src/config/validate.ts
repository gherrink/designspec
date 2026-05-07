import type { Config } from './types.js'
import { z } from 'zod'
import { ConfigSchema } from './schema.js'

/**
 * Validates an arbitrary input as a `Config`. On success returns the validated value.
 * On failure throws plain `Error` (NOT `ZodError`) with a single readable message
 * formatted via `z.prettifyError` — mirrors `validateIr` from Plan 02-04.
 *
 * Per D2-16: returns `Config` — the user-written shape — NOT `ResolvedConfig`.
 * The CLI loader (Phase 7 G2) is responsible for the resolve step:
 *   `validateConfig(rawInput) → resolveConfig(validated, configFilePath) → ResolvedConfig`.
 *
 * Per RESEARCH.md "Don't Hand-Roll": do NOT re-implement path traversal here.
 *
 * @example
 * ```ts
 * try {
 *   const cfg = validateConfig(rawInput)
 *   // cfg is typed as Config
 * } catch (e) {
 *   // e instanceof Error; e.message is the prettified report
 * }
 * ```
 */
export function validateConfig(input: unknown): Config {
  const result = ConfigSchema.safeParse(input)
  if (result.success)
    return result.data
  throw new Error(`Invalid Config:\n${z.prettifyError(result.error)}`)
}
