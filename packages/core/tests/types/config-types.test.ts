/**
 * Compile-time drift assertion for Config.
 *
 * Per D2-05: same pattern as ir-types.test.ts.
 *
 * NOTE: We assert only `Config` (the user-written shape). `ResolvedConfig` is
 * structurally identical to `Config` per D2-15 — the absolute-paths invariant
 * is documented, not branded. Asserting `Equals<ResolvedConfig, Config>` would
 * either be tautological (current state) or fail (if Phase 7 adds branding).
 */
import type { z } from 'zod'
import type { ConfigSchema } from '../../src/config/schema.js'
import type { Config } from '../../src/config/types.ts'
import type { Equals } from './equals.ts'
import { describe, it } from 'vitest'

const _assertConfig: Equals<z.infer<typeof ConfigSchema>, Config> = true

void _assertConfig

describe('config type-drift assertion', () => {
  it('compiles — Equals<z.infer<typeof ConfigSchema>, Config> is true', () => {
    // Compile-time only; runtime body is a no-op.
  })
})
