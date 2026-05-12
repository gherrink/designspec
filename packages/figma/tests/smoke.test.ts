/**
 * Smoke test — `figmaSource()` returns a SourceAdapter-shaped object.
 *
 * The Wave 0 placeholder (Plan 01) was a trivial `expect(true).toBe(true)` to
 * keep the figma project's vitest run exit-code-0 across Wave 0 → Wave 4.
 * Plan 10 replaces it with a real shape assertion now that the public barrel
 * is wired.
 *
 * For richer coverage see:
 *   - tests/source.test.ts (5 tests covering env-var fallback, baseUrl, token leakage)
 *   - tests/public-surface.test.ts (D4-22 drift test)
 *   - tests/live/figma-source.live.test.ts (gated live integration)
 */
import { describe, expect, it } from 'vitest'
import { figmaSource } from '../src/index.js'

describe('@designspec/figma smoke', () => {
  it('figmaSource(opts) returns a SourceAdapter-shaped object with name: "figma"', () => {
    const adapter = figmaSource({
      fileId: 'smoke-test',
      token: 'smoke-test-token',
      source: { file: 'rest', variables: 'rest' },
    })
    expect(adapter.name).toBe('figma')
    expect(typeof adapter.pull).toBe('function')
  })
})
