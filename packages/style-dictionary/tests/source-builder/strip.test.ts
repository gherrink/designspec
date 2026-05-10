import type { Ir } from '@designspec/core'
import { describe, expect, it } from 'vitest'
import { stripForEmit } from '../../src/source-builder/strip.js'
import { emptyIr } from '../fixtures/ir/empty-ir.js'
import { multiModeTokens } from '../fixtures/ir/multi-mode-tokens.js'

/**
 * Two-collection / two-mode fixture used by sort-order tests. multi-mode-tokens
 * has only one collection so it does not exercise collection-level sort by itself.
 *
 * Designed so that:
 *  - collections appear in REVERSE alphabetical order (zeta, alpha) → expect ['alpha','zeta'] post-sort
 *  - within `zeta`, modes appear in REVERSE id order (m-b, m-a) → expect ['m-a','m-b'] post-sort
 *  - within `zeta`, variables appear in REVERSE name order (zeta.x, zeta.a) → expect ['zeta.a','zeta.x'] post-sort
 */
const unsortedIr = {
  source: {
    fileId: 'fixture-unsorted',
    fileName: 'unsorted.fig',
    fileVersion: '1',
    pulledAt: '2026-05-10T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [
    {
      id: 'col-z',
      name: 'zeta',
      modes: [
        { id: 'm-b', name: 'B' },
        { id: 'm-a', name: 'A' },
      ],
      variables: [
        {
          id: 'v-z',
          name: 'zeta.x',
          type: 'COLOR' as const,
          values: {
            'm-b': { kind: 'literal' as const, value: '#000' },
            'm-a': { kind: 'literal' as const, value: '#fff' },
          },
        },
        {
          id: 'v-a',
          name: 'zeta.a',
          type: 'COLOR' as const,
          values: {
            'm-b': { kind: 'literal' as const, value: '#000' },
            'm-a': { kind: 'literal' as const, value: '#fff' },
          },
        },
      ],
    },
    {
      id: 'col-a',
      name: 'alpha',
      modes: [{ id: 'mm-a', name: 'A' }],
      variables: [
        {
          id: 'v-aa',
          name: 'alpha.a',
          type: 'COLOR' as const,
          values: {
            'mm-a': { kind: 'literal' as const, value: '#fff' },
          },
        },
      ],
    },
  ],
  components: [],
} satisfies Ir

describe('stripForEmit (D6-09)', () => {
  it('test 1 — drops source.pulledAt / fileName / designspecVersion', () => {
    const r = stripForEmit(multiModeTokens)
    expect(Object.keys(r.source).sort()).toEqual(['fileId', 'fileVersion'])
    expect((r.source as { pulledAt?: string }).pulledAt).toBeUndefined()
    expect((r.source as { fileName?: string }).fileName).toBeUndefined()
    expect((r.source as { designspecVersion?: string }).designspecVersion).toBeUndefined()
  })

  it('test 2 — sorts top-level tokens (collections) by name ASCII-lexicographic', () => {
    const r = stripForEmit(unsortedIr)
    expect(r.tokens.map(c => c.name)).toEqual(['alpha', 'zeta'])
  })

  it('test 3 — within each collection, sorts variables by name', () => {
    const r = stripForEmit(unsortedIr)
    const zeta = r.tokens.find(c => c.name === 'zeta')!
    expect(zeta.variables.map(v => v.name)).toEqual(['zeta.a', 'zeta.x'])
  })

  it('test 4 — within each collection, sorts modes by id', () => {
    const r = stripForEmit(unsortedIr)
    const zeta = r.tokens.find(c => c.name === 'zeta')!
    expect(zeta.modes.map(m => m.id)).toEqual(['m-a', 'm-b'])
    const alpha = r.tokens.find(c => c.name === 'alpha')!
    expect(alpha.modes.map(m => m.id)).toEqual(['mm-a'])
  })

  it('test 5 — returns NEW objects; input is not mutated', () => {
    const beforeTokens = unsortedIr.tokens
    const beforeFirstCollectionName = unsortedIr.tokens[0]!.name
    const beforeFirstCollectionVariables = unsortedIr.tokens[0]!.variables
    const beforeFirstVariableName = unsortedIr.tokens[0]!.variables[0]!.name
    const beforeFirstCollectionModes = unsortedIr.tokens[0]!.modes
    const beforeFirstModeId = unsortedIr.tokens[0]!.modes[0]!.id

    stripForEmit(unsortedIr)

    // Reference equality preserved on input
    expect(unsortedIr.tokens).toBe(beforeTokens)
    expect(unsortedIr.tokens[0]!.variables).toBe(beforeFirstCollectionVariables)
    expect(unsortedIr.tokens[0]!.modes).toBe(beforeFirstCollectionModes)
    // Original (pre-sort) values still present
    expect(unsortedIr.tokens[0]!.name).toBe(beforeFirstCollectionName)
    expect(unsortedIr.tokens[0]!.variables[0]!.name).toBe(beforeFirstVariableName)
    expect(unsortedIr.tokens[0]!.modes[0]!.id).toBe(beforeFirstModeId)
  })

  it('test 6 — preserves all per-variable fields verbatim (id, type, description, values)', () => {
    const r = stripForEmit(multiModeTokens)
    const colorCollection = r.tokens.find(c => c.name === 'color')!
    const surface = colorCollection.variables.find(v => v.name === 'color.surface')!
    expect(surface.id).toBe('tok-surface')
    expect(surface.type).toBe('COLOR')
    expect(surface.description).toBe('Aliases color.bg.primary.')
    expect(surface.values).toEqual({
      'mode-light': { kind: 'alias', ref: 'tok-bg-primary' },
      'mode-dark': { kind: 'alias', ref: 'tok-bg-primary' },
    })

    const bgPrimary = colorCollection.variables.find(v => v.name === 'color.bg.primary')!
    expect(bgPrimary.id).toBe('tok-bg-primary')
    expect(bgPrimary.type).toBe('COLOR')
    expect(bgPrimary.values).toEqual({
      'mode-light': { kind: 'literal', value: '#ffffff' },
      'mode-dark': { kind: 'literal', value: '#111111' },
    })
  })

  it('test 7 — empty IR (tokens: []) returns { source, tokens: [] } without error', () => {
    const r = stripForEmit(emptyIr)
    expect(r.source).toEqual({ fileId: 'fixture-empty', fileVersion: '1' })
    expect(r.tokens).toEqual([])
  })
})
