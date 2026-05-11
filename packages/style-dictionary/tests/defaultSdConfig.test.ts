/**
 * Tests for `defaultSdConfig` (D6-16 + RESEARCH Pitfall 1).
 *
 * The default SD config ships as `Array<Config>` (one per mode), NOT a single
 * Config with two filtered platforms. Tests verify the RESEARCH-corrected
 * shape — see RESEARCH Pitfall 1 (lines 490-500) for the rationale.
 */
import { describe, expect, it } from 'vitest'

import { defaultSdConfig } from '../src/defaultSdConfig.js'

describe('defaultSdConfig (D6-16 + RESEARCH Pitfall 1)', () => {
  it('test 1 — is an Array<Config> (NOT a single config with filtered platforms)', () => {
    expect(Array.isArray(defaultSdConfig)).toBe(true)
  })

  it('test 2 — has exactly 2 elements (one per mode: Light + Dark)', () => {
    expect(defaultSdConfig).toHaveLength(2)
  })

  it('test 3 — each element has usesDtcg: true', () => {
    for (const cfg of defaultSdConfig) {
      expect(cfg.usesDtcg).toBe(true)
    }
  })

  it('test 4 — each element silences SD logging', () => {
    for (const cfg of defaultSdConfig) {
      expect(cfg.log).toEqual({ warnings: 'disabled', verbosity: 'silent' })
    }
  })

  it('test 5 — element 0 source globs Light.json files (v0.7 .designspec/ layout)', () => {
    expect(defaultSdConfig[0].source).toEqual(['.designspec/tokens/source/**/Light.json'])
  })

  it('test 6 — element 1 source globs Dark.json files (v0.7 .designspec/ layout)', () => {
    expect(defaultSdConfig[1].source).toEqual(['.designspec/tokens/source/**/Dark.json'])
  })

  it('test 7 — element 0 emits tokens.light.css with :root selector', () => {
    const platform = defaultSdConfig[0].platforms['css-light']
    expect(platform.files[0].destination).toBe('tokens.light.css')
    expect(platform.files[0].options.selector).toBe(':root')
  })

  it('test 8 — element 1 emits tokens.dark.css with [data-theme="dark"] selector', () => {
    const platform = defaultSdConfig[1].platforms['css-dark']
    expect(platform.files[0].destination).toBe('tokens.dark.css')
    expect(platform.files[0].options.selector).toBe('[data-theme="dark"]')
  })

  it('test 9 — each platform uses transformGroup css + format css/variables + outputReferences', () => {
    for (const cfg of defaultSdConfig) {
      for (const platform of Object.values(cfg.platforms)) {
        expect(platform.transformGroup).toBe('css')
        expect(platform.files[0].format).toBe('css/variables')
        expect(platform.files[0].options.outputReferences).toBe(true)
      }
    }
  })

  it('test 10 — exported as named const (export const), not default', () => {
    // Compile-time check: the named import at top of file is the test (would
    // fail to compile if `export default`). Runtime check: defined and truthy.
    expect(defaultSdConfig).toBeDefined()
    expect(defaultSdConfig).not.toBeNull()
  })

  it('test 11 — no filter callback (Pitfall 1: disjoint source globs replace per-token filters)', () => {
    for (const cfg of defaultSdConfig) {
      for (const platform of Object.values(cfg.platforms)) {
        for (const file of platform.files) {
          expect((file as { filter?: unknown }).filter).toBeUndefined()
        }
      }
    }
  })

  it('test 12 — both platforms emit into .designspec/tokens/dist/ (v0.7 unified layout)', () => {
    for (const cfg of defaultSdConfig) {
      for (const platform of Object.values(cfg.platforms)) {
        expect(platform.buildPath).toBe('.designspec/tokens/dist/')
      }
    }
  })
})
