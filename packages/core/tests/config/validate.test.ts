import type { Config } from '../../src/config/types.js'
import type { Emitter, SourceAdapter } from '../../src/interfaces/index.js'
import { describe, expect, it } from 'vitest'
import { validateConfig } from '../../src/config/validate.js'

// Stub adapter / emitter — function values are runtime-checked, not structurally introspected.
const stubSource: SourceAdapter = {
  name: 'stub-source',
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
}

const stubEmitter: Emitter = {
  name: 'stub-emitter',
  async emit() {
    return { written: [], removed: [], issues: [] }
  },
}

const validConfig = {
  source: stubSource,
  emitters: [stubEmitter],
  pipeline: [] as Config['pipeline'],
} satisfies Config

describe('validateConfig — happy paths', () => {
  it('accepts a minimal valid config', () => {
    const result = validateConfig(validConfig)
    expect(result.source.name).toBe('stub-source')
    expect(result.emitters).toHaveLength(1)
    expect(result.pipeline).toHaveLength(0)
  })

  it('preserves outDir when provided', () => {
    const result = validateConfig({ ...validConfig, outDir: 'dist/' })
    expect(result.outDir).toBe('dist/')
  })

  it('preserves pipeline transform functions', () => {
    const transformFn: Config['pipeline'][number] = ir => ir
    const result = validateConfig({ ...validConfig, pipeline: [transformFn] })
    expect(result.pipeline).toHaveLength(1)
    expect(typeof result.pipeline[0]).toBe('function')
  })
})

describe('validateConfig — invalid paths', () => {
  it('throws plain Error on missing source', () => {
    expect(() => validateConfig({ emitters: [], pipeline: [] })).toThrow(Error)
    try {
      validateConfig({ emitters: [], pipeline: [] })
    }
    catch (e) {
      expect(e).toBeInstanceOf(Error)
      expect((e as Error).constructor.name).toBe('Error')
      expect((e as Error).message).toMatch(/^Invalid Config:/)
    }
  })

  it('error message references the source path', () => {
    expect(() => validateConfig({ emitters: [], pipeline: [] })).toThrow(/source/)
  })

  it('rejects emitters as a non-array', () => {
    expect(() => validateConfig({ source: stubSource, emitters: 'not-an-array', pipeline: [] })).toThrow(/emitters/)
  })

  it('rejects source.pull when not a function', () => {
    const badSource = { name: 'bad', pull: 'not-a-function' }
    expect(() => validateConfig({ source: badSource, emitters: [], pipeline: [] })).toThrow(Error)
  })

  it('rejects pipeline entry when not a function', () => {
    expect(() => validateConfig({ ...validConfig, pipeline: [42] })).toThrow(Error)
    expect(() => validateConfig({ ...validConfig, pipeline: [42] })).toThrow(/pipeline/)
  })
})

// ---------------------------------------------------------------------------
// Config.tree — TreeNormalizerOptions (Phase 08.2 / ADR-0010 D-18)
// ---------------------------------------------------------------------------

describe('validateConfig — Config.tree (D-18)', () => {
  it('accepts a config with an empty tree object (all knobs default-applied at adapter boundary)', () => {
    const result = validateConfig({ ...validConfig, tree: {} })
    expect(result.tree).toEqual({})
  })

  it('accepts a fully-populated TreeNormalizerOptions block', () => {
    const result = validateConfig({
      ...validConfig,
      tree: {
        collapseSingleChildWrappers: false,
        keepNamedFrames: false,
        minMeaningfulStyles: 2,
        shouldKeep: () => false,
      },
    })
    expect(result.tree?.collapseSingleChildWrappers).toBe(false)
    expect(result.tree?.minMeaningfulStyles).toBe(2)
    expect(typeof result.tree?.shouldKeep).toBe('function')
  })

  it('rejects tree.shouldKeep when it is not a function', () => {
    expect(() => validateConfig({ ...validConfig, tree: { shouldKeep: 'not a function' } as unknown as Config['tree'] })).toThrow(/tree.shouldKeep|tree/)
  })

  it('rejects negative tree.minMeaningfulStyles (z.int().nonnegative())', () => {
    expect(() => validateConfig({ ...validConfig, tree: { minMeaningfulStyles: -1 } })).toThrow(/tree/)
  })

  it('rejects non-integer tree.minMeaningfulStyles', () => {
    expect(() => validateConfig({ ...validConfig, tree: { minMeaningfulStyles: 1.5 } })).toThrow(/tree/)
  })

  it('rejects non-boolean tree.collapseSingleChildWrappers', () => {
    expect(() => validateConfig({ ...validConfig, tree: { collapseSingleChildWrappers: 'yes' as unknown as boolean } })).toThrow(/tree/)
  })
})
