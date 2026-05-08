import type { Logger } from '@designspec/core'

/**
 * RED-state stub (Plan 04-02 Task 1). Task 2 replaces the body with the real
 * D4-02 algorithm. The signature here is locked by the test contract in
 * `packages/figma/tests/client/retry.test.ts` — keep these types stable across
 * the RED → GREEN swap.
 *
 * Stub throws at runtime so vitest fails the 9 tests until Task 2 lands the
 * implementation. The export shape exists only to satisfy `tsc --noEmit` (the
 * pre-commit `typecheck` hook would otherwise refuse the RED commit).
 */

export interface RetryOpts {
  base?: number
  cap?: number
  maxRetries?: number
  logger?: Logger
}

export interface RetryFnResult<T> {
  status: number
  retryAfter?: string | null
  result?: T
}

export async function retry<T>(
  _fn: (attempt: number) => Promise<RetryFnResult<T>>,
  _opts: RetryOpts = {},
): Promise<T> {
  throw new Error('retry: not implemented yet (Plan 04-02 Task 1 = RED stub; Task 2 replaces the body)')
}
