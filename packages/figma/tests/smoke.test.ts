/**
 * Wave 0 placeholder smoke test — replaces the Phase 1 placeholder-constant
 * test (per D4-23 placeholder cleanup). Plan 10 (Wave 5) replaces this file
 * again with `figmaSource()` shape assertions once the real barrel lands.
 *
 * Why this exists: keeps `pnpm --filter @designspec/figma test` exit-code-0
 * across Wave 0 → Wave 5; removing it would break the per-wave sampling-rate
 * gate (04-VALIDATION.md "Sampling Rate") before Plan 02 wires real tests.
 */
import { describe, expect, it } from 'vitest'

describe('@designspec/figma — Wave 0 smoke', () => {
  it('vitest is wired and runs in the figma project', () => {
    expect(true).toBe(true)
  })
})
