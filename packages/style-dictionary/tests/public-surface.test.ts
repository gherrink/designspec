/**
 * Public-surface drift test (D6-25 + Phase 7 D7-08).
 *
 * Mirrors packages/mdx/tests/public-surface.test.ts (D5-23). Catches:
 *   - Runtime exports drifting from the locked tuple
 *     ['styleDictionaryEmitter', 'defaultSdConfig', 'SdConfigMissingError'].
 *   - Type-only exports drifting from the locked tuple
 *     [SdEmitterOptions, SdConfigMissingErrorOpts].
 *   - Phase 1 placeholder __designspec_style_dictionary_placeholder leaking back in.
 *   - Factory shape drift (must return { name: 'style-dictionary', emit: function }).
 *   - defaultSdConfig shape drift (must be an Array per RESEARCH Pitfall 1).
 */
import type { SdConfigMissingErrorOpts, SdEmitterOptions } from '../src/index.ts'
import { describe, expect, it } from 'vitest'
import * as sd from '../src/index.js'

// Compile-time type-export drift check (no runtime cost). Drop any of these
// names from `src/index.ts` (or any module it re-exports through) and this
// tuple fails `pnpm typecheck` with TS2305 — the regression class the file
// header above promises to catch.
type _AssertTypeExports = [SdEmitterOptions, SdConfigMissingErrorOpts]
type _Touch = _AssertTypeExports[number] extends never ? never : true
const _assertTypes: _Touch = true
void _assertTypes

const expectedRuntimeNames = ['styleDictionaryEmitter', 'defaultSdConfig', 'SdConfigMissingError'] as const

describe('@designspec/style-dictionary — public surface (D6-25 + D7-08)', () => {
  for (const name of expectedRuntimeNames) {
    it(`exports ${name} as a defined runtime value`, () => {
      expect((sd as Record<string, unknown>)[name]).toBeDefined()
    })
  }

  it('exports exactly 3 runtime names', () => {
    expect(expectedRuntimeNames).toHaveLength(3)
    expect(Object.keys(sd)).toHaveLength(3)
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

  it('sdConfigMissingError is a constructor that produces Error subclasses', () => {
    expect(typeof sd.SdConfigMissingError).toBe('function')
    const err = new sd.SdConfigMissingError({ configPath: '/tmp/sd.cjs' })
    expect(err).toBeInstanceOf(Error)
    expect(err).toBeInstanceOf(sd.SdConfigMissingError)
    expect(err.configPath).toBe('/tmp/sd.cjs')
    expect(err.code).toBe('SD_CONFIG_NOT_FOUND')
  })

  it('placeholder export from Phase 1 is GONE (D6-03)', () => {
    expect((sd as Record<string, unknown>).__designspec_style_dictionary_placeholder).toBeUndefined()
  })
})
