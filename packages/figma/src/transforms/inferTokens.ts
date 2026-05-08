/**
 * RED-state stub for `inferTokens` (D4-10, D4-11).
 *
 * The signature locks Task 1's test file at typecheck time; Task 2 replaces
 * the body with the (intentionally minimal) v1 implementation.
 */
import type { Transform } from '@designspec/core'

export interface InferTokensOpts {
  exact: true
}

export function inferTokens(_opts: InferTokensOpts): Transform {
  return (_ir, _ctx) => {
    throw new Error('inferTokens: not implemented yet (Task 2 GREEN)')
  }
}
