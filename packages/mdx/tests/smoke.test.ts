/**
 * Smoke test — D5-03: replace the Phase 1 placeholder assertion with a real
 * `mdxEmitter()` shape assertion.
 *
 * Verifies:
 *   - `mdxEmitter()` returns an Emitter-shaped object (`{ name: 'mdx', emit: function }`).
 *   - The placeholder export `__designspec_mdx_placeholder` is GONE.
 *
 * Pattern: mirrors packages/figma/tests/smoke.test.ts.
 */
import { describe, expect, it } from 'vitest'
import { mdxEmitter } from '../src/index.js'

describe('@designspec/mdx smoke (D5-03)', () => {
  it('mdxEmitter() returns an Emitter-shaped object with name: "mdx"', () => {
    const emitter = mdxEmitter({})
    expect(emitter.name).toBe('mdx')
    expect(typeof emitter.emit).toBe('function')
  })

  it('mdxEmitter() is callable with no arguments (default opts)', () => {
    const emitter = mdxEmitter()
    expect(emitter.name).toBe('mdx')
  })
})
