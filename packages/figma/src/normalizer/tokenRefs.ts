/**
 * RED-state stub for `extractTokenRefs` (D4-17, D4-18, D4-19, D4-20).
 *
 * The signature locks Task 1's test file at typecheck time; Task 2 replaces
 * the body with the real walker. Throwing at runtime keeps tests RED.
 */
import type { Issue, TokenReference } from '@designspec/core'
import type { FigmaNodeBase } from '../client/types.ts'

export function extractTokenRefs(
  _node: FigmaNodeBase,
  _idLookup: Map<string, string>,
  _issues: Omit<Issue, 'source'>[],
): TokenReference[] {
  throw new Error('extractTokenRefs: not implemented yet (Task 2 GREEN)')
}
