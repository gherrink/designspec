/**
 * Public-surface drift test (D6-25).
 *
 * Mirrors packages/mdx/tests/public-surface.test.ts (D5-23). Catches:
 *   - Runtime exports drifting from the locked tuple ['styleDictionaryEmitter', 'defaultSdConfig'].
 *   - Type-only exports drifting from the locked tuple [SdEmitterOptions].
 *   - Phase 1 placeholder __designspec_style_dictionary_placeholder leaking back in.
 *   - Factory shape drift (must return { name: 'style-dictionary', emit: function }).
 *   - defaultSdConfig shape drift (must be an Array per RESEARCH Pitfall 1).
 */
import type { SdEmitterOptions } from '../src/index.ts'
import { describe, expect, it } from 'vitest'
import * as sd from '../src/index.js'

// Compile-time type-export drift check (no runtime cost). Drop
// `SdEmitterOptions` from `src/index.ts` (or any module it re-exports through)
// and this tuple fails `pnpm typecheck` with TS2305 — the regression class
// the file header above promises to catch.
type _AssertTypeExports = [SdEmitterOptions]
type _Touch = _AssertTypeExports[number] extends never ? never : true
const _assertTypes: _Touch = true
void _assertTypes

const expectedRuntimeNames = ['styleDictionaryEmitter', 'defaultSdConfig'] as const

describe('@designspec/style-dictionary — public surface (D6-25)', () => {
  for (const name of expectedRuntimeNames) {
    it(`exports ${name} as a defined runtime value`, () => {
      expect((sd as Record<string, unknown>)[name]).toBeDefined()
    })
  }

  it('exports exactly 2 runtime names', () => {
    expect(expectedRuntimeNames).toHaveLength(2)
    expect(Object.keys(sd)).toHaveLength(2)
  })

  it('styleDictionaryEmitter is a callable factory', () => {
    expect(typeof sd.styleDictionaryEmitter).toBe('function')
  })

  it('styleDictionaryEmitter() returns an Emitter-shaped object with name: "style-dictionary"', () => {
    const emitter = sd.styleDictionaryEmitter({ sdConfig: '/tmp/test.cjs' })
    expect(emitter.name).toBe('style-dictionary')
    expect(typeof emitter.emit).toBe('function')
  })

  it('defaultSdConfig is exported and is an Array (RESEARCH Pitfall 1 — Array<Config>, NOT single config with filtered platforms)', () => {
    expect(sd.defaultSdConfig).toBeDefined()
    expect(Array.isArray(sd.defaultSdConfig)).toBe(true)
  })

  it('placeholder export from Phase 1 is GONE (D6-03)', () => {
    expect((sd as Record<string, unknown>).__designspec_style_dictionary_placeholder).toBeUndefined()
  })
})
