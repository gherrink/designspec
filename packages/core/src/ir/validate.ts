import type { Ir } from './types.js'
import { z } from 'zod'
import { IrSchema } from './schema.js'

/**
 * Validates an arbitrary input as an `Ir`. On success returns the validated value.
 * On failure throws `Error` (NOT `ZodError`) with a single readable message
 * formatted via `z.prettifyError` — Zod 4.4.0 PR #5723 fixed the discriminator
 * format that CONTEXT.md D2-02 originally wanted to hand-roll.
 *
 * Per RESEARCH.md "Don't Hand-Roll": do NOT re-implement path traversal here.
 *
 * @example
 * ```ts
 * try {
 *   const ir = validateIr(rawInput)
 *   // ir is typed as Ir
 * } catch (e) {
 *   // e instanceof Error; e.message is the prettified report
 * }
 * ```
 */
export function validateIr(input: unknown): Ir {
  const result = IrSchema.safeParse(input)
  if (result.success)
    return result.data
  throw new Error(`Invalid IR:\n${z.prettifyError(result.error)}`)
}
