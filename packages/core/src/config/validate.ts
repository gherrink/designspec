import type { Config } from './types.js'

// RED stub — Plan 02-05 Step 1. Replaced with z.prettifyError-wrapped implementation
// in the next commit (GREEN). Stubbed so the test file compiles under the
// monorepo pre-commit typecheck gate; assertions fail at runtime.
export function validateConfig(input: unknown): Config {
  void input
  throw new Error('validateConfig not implemented')
}
