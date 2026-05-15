/**
 * Unit tests for `inferTokens` (D4-10, D4-11).
 *
 * Per ADR-0004 + D4-10: `inferTokens` returns a sync `Transform`
 * (`(ir, ctx) => ir`). The transform composes with `runPipeline`. v1's
 * implementation is intentionally minimal: the IR no longer carries raw
 * Figma fill/stroke RGBA values by the time a Transform runs, so v1 is the
 * public-API placeholder that reserves `opts.exact: false` for a future
 * tolerance mode (D4-11). The actual reference-detection mechanism lives in
 * `extractTokenRefs` (normalizer/tokenRefs.ts).
 */
import type { Ir, Issue, ResolvedConfig, TransformContext } from '@designspec/core'
import { describe, expect, it } from 'vitest'
import { inferTokens } from '../../src/transforms/inferTokens.js'
import { silentLogger } from '../helpers/silentLogger.js'

function makeStubCtx(): TransformContext {
  const { logger } = silentLogger()
  return {
    config: {} as ResolvedConfig,
    log: logger,
    report: (_i: Omit<Issue, 'source'>) => {},
  }
}

const emptyIr: Ir = {
  source: { fileId: '', fileName: '', fileVersion: '', pulledAt: '', designspecVersion: '' },
  tokens: [],
  components: [],
}

describe('inferTokens (D4-10, D4-11)', () => {
  it('test 1: returns a Transform-shaped function (sync, ir → ir)', () => {
    const t = inferTokens({ exact: true })
    expect(typeof t).toBe('function')
    const result = t(emptyIr, makeStubCtx())
    // v1: empty IR returned unchanged (no components to walk).
    expect(result).toBe(emptyIr)
  })

  it('test 2: opts.exact: true is the only accepted mode in v1', () => {
    expect(() => inferTokens({ exact: true })).not.toThrow()
  })

  it('test 3 (D4-11): preserves existing tokensUsed unchanged for components without obvious matches', () => {
    const ir: Ir = {
      source: { fileId: '', fileName: '', fileVersion: '', pulledAt: '', designspecVersion: '' },
      tokens: [{
        id: 'coll-x',
        name: 'X',
        modes: [{ id: '1:0', name: 'Default' }],
        variables: [{
          id: 'var-color',
          name: 'color.brand.primary',
          type: 'COLOR',
          values: { '1:0': { kind: 'literal', value: '#0066ffff' } },
        }],
      }],
      components: [{
        id: 'cmp-card',
        name: 'Card',
        source: { figmaKey: 'card-key', figmaName: 'Card', nodeId: '1:1' },
        props: [],
        slots: [],
        tokensUsed: [{ property: 'background', tokenName: 'color.brand.primary' }],
        variants: null,
        notes: [],
        // Phase 08.2 Plan 01 / D-01: Component.tree REQUIRED. Atomic-component
        // shape (D-30): single-root ElementNode with no children — matches the
        // Avatar pattern from D10-09. Plan 03's collapse pass would leave this
        // root as-is per D-15 ("the root node of a Component is NEVER collapsed").
        tree: { kind: 'element', id: '1:1', name: 'Card', children: [] },
      }],
    }
    const out = inferTokens({ exact: true })(ir, makeStubCtx())
    // v1: implementation preserves IR (the upstream extractTokenRefs is the actual detection mechanism).
    expect(out.components[0]!.tokensUsed).toEqual(ir.components[0]!.tokensUsed)
  })
})
