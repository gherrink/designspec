import type { Config } from '../../src/config/types.js'
import { describe, expect, it } from 'vitest'
import { defineConfig } from '../../src/config/defineConfig.js'

describe('defineConfig — D2-17 identity helper', () => {
  it('returns its argument unchanged (referential equality)', () => {
    const cfg: Config = {
      source: {
        name: 's',
        async pull() {
          return {
            source: {
              fileId: 'x',
              fileName: 'x',
              fileVersion: '1',
              pulledAt: '2026-05-07T00:00:00.000Z',
              designspecVersion: '0.1.0',
            },
            tokens: [],
            components: [],
          }
        },
      },
      emitters: [],
      pipeline: [],
    }
    expect(defineConfig(cfg)).toBe(cfg)
  })

  it('preserves all properties', () => {
    const cfg: Config = {
      source: {
        name: 's',
        async pull() {
          return {
            source: {
              fileId: 'x',
              fileName: 'x',
              fileVersion: '1',
              pulledAt: '2026-05-07T00:00:00.000Z',
              designspecVersion: '0.1.0',
            },
            tokens: [],
            components: [],
          }
        },
      },
      emitters: [],
      pipeline: [],
      outDir: 'specs/',
    }
    expect(defineConfig(cfg)).toEqual(cfg)
    expect(defineConfig(cfg).outDir).toBe('specs/')
  })

  it('preserves type inference at the call site (compile-time smoke)', () => {
    // The assignment is the assertion — if defineConfig's signature drifts,
    // `pnpm typecheck` fails. The runtime expect is just to guarantee the
    // value isn't optimized away.
    const cfg: Config = defineConfig({
      source: {
        name: 's',
        async pull() {
          return {
            source: {
              fileId: 'x',
              fileName: 'x',
              fileVersion: '1',
              pulledAt: '2026-05-07T00:00:00.000Z',
              designspecVersion: '0.1.0',
            },
            tokens: [],
            components: [],
          }
        },
      },
      emitters: [],
      pipeline: [],
    })
    expect(cfg).toBeDefined()
  })
})
