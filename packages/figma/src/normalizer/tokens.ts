/**
 * RED-phase stub. Replaced in Task 2 (GREEN) with the real
 * two-pass alias-resolving normalizer (D4-09 steps 1-3, D4-12, D4-13).
 *
 * This stub gives TypeScript a typed surface so the test file compiles,
 * while throwing at runtime to keep the RED state honest (every test
 * fails). Plan 04-04 Task 1 acceptance criterion: "Failure cause is
 * missing module … OR runtime failures (not syntax errors)."
 */
import type { Issue, TokenCollection } from '@designspec/core'
import type { GetLocalVariablesResponse } from '../client/types.ts'

export function normalizeTokens(
  _response: GetLocalVariablesResponse,
): { collections: TokenCollection[], issues: Omit<Issue, 'source'>[] } {
  throw new Error('normalizeTokens: not implemented (RED)')
}
