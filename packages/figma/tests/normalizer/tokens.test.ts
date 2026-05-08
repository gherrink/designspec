import type { GetLocalVariablesResponse } from '../../src/client/types.ts'
import { describe, expect, it } from 'vitest'
import { normalizeTokens } from '../../src/normalizer/tokens.js'
import { loadFixture } from '../helpers/loadFixture.js'

describe('normalizeTokens (D4-09 steps 1-3, D4-12)', () => {
  it('test 1: single-mode collection → TokenCollection; ids use Figma key; names use dot-path', () => {
    const fixture = loadFixture<GetLocalVariablesResponse>('variables/single-mode-collection.json')
    const { collections, issues } = normalizeTokens(fixture)
    expect(collections).toHaveLength(1)
    expect(issues).toEqual([])
    const c = collections[0]!
    // Verify collection.id is the Figma key (NOT the numeric id starting with 'VariableCollectionId:')
    expect(c.id.startsWith('VariableCollectionId:')).toBe(false)
    expect(c.id).toBe('coll-brand')
    expect(c.name).toBe('Brand')
    expect(c.modes).toHaveLength(1)
    expect(c.modes[0]!.name).toBe('Default')
    // Each variable's id is its Figma key (NOT numeric)
    for (const v of c.variables) {
      expect(v.id.startsWith('VariableID:')).toBe(false)
      // Name is dot-path normalized — no `/` separator survives
      expect(v.name.includes('/')).toBe(false)
      expect(v.name.includes('.')).toBe(true)
    }
    // Spot-check the first variable: name was 'color/brand/primary' → 'color.brand.primary'
    expect(c.variables.find(v => v.name === 'color.brand.primary')).toBeDefined()
  })

  it('test 2: multi-mode collection → both modes round-trip with mode-keyed values', () => {
    const fixture = loadFixture<GetLocalVariablesResponse>('variables/multi-mode-collection.json')
    const { collections, issues } = normalizeTokens(fixture)
    expect(issues).toEqual([])
    expect(collections).toHaveLength(1)
    const c = collections[0]!
    expect(c.modes).toHaveLength(2)
    const modeIds = c.modes.map(m => m.id)
    expect(modeIds).toContain('2:0')
    expect(modeIds).toContain('2:1')
    // The variable's `values` Record is keyed by modeId
    expect(c.variables).toHaveLength(1)
    const v = c.variables[0]!
    expect(Object.keys(v.values).sort()).toEqual(['2:0', '2:1'])
    // Each value is `{ kind: 'literal', value: <hex string> }` (COLOR is canonicalized to hex per planner choice)
    expect(v.values['2:0']!.kind).toBe('literal')
    expect(v.values['2:1']!.kind).toBe('literal')
  })

  it('test 3: cross-collection alias → resolves to target variable Figma key', () => {
    const fixture = loadFixture<GetLocalVariablesResponse>('variables/aliased-variable.json')
    const { collections, issues } = normalizeTokens(fixture)
    expect(issues).toEqual([])
    expect(collections).toHaveLength(2)
    // Find the variable that aliases — its value MUST be { kind: 'alias', ref: <target-key> }, not the numeric id
    let aliasFound = false
    for (const c of collections) {
      for (const v of c.variables) {
        for (const val of Object.values(v.values)) {
          if (val.kind === 'alias') {
            aliasFound = true
            // ref MUST be a non-empty string AND MUST NOT start with 'VariableID:' (numeric format)
            expect(val.ref.length).toBeGreaterThan(0)
            expect(val.ref.startsWith('VariableID:')).toBe(false)
          }
        }
      }
    }
    expect(aliasFound).toBe(true)
  })

  it('test 4: each-type fixture → all four supported types present in IR', () => {
    const fixture = loadFixture<GetLocalVariablesResponse>('variables/each-type.json')
    const { collections, issues } = normalizeTokens(fixture)
    expect(issues).toEqual([])
    expect(collections).toHaveLength(1)
    const types = new Set(collections[0]!.variables.map(v => v.type))
    expect(types.has('COLOR')).toBe(true)
    expect(types.has('FLOAT')).toBe(true)
    expect(types.has('STRING')).toBe(true)
    expect(types.has('BOOLEAN')).toBe(true)
  })

  it('test 5 (D4-13): unsupported type → warn Issue + skip variable', () => {
    const response: GetLocalVariablesResponse = {
      status: 200,
      error: false,
      meta: {
        variableCollections: {
          'VariableCollectionId:9:9': { id: 'VariableCollectionId:9:9', key: 'coll-test', name: 'Test', modes: [{ modeId: '9:0', name: 'Default' }], defaultModeId: '9:0' },
        },
        variables: {
          'VariableID:9:1': { id: 'VariableID:9:1', key: 'var-supported', name: 'foo', resolvedType: 'COLOR', valuesByMode: { '9:0': { r: 1, g: 0, b: 0, a: 1 } }, variableCollectionId: 'VariableCollectionId:9:9' },
          'VariableID:9:2': { id: 'VariableID:9:2', key: 'var-bogus', name: 'bar', resolvedType: 'EXPRESSION_ALIAS', valuesByMode: { '9:0': 'unused' as never }, variableCollectionId: 'VariableCollectionId:9:9' },
        },
      },
    }
    const { collections, issues } = normalizeTokens(response)
    expect(collections[0]!.variables).toHaveLength(1) // bogus skipped
    expect(collections[0]!.variables[0]!.id).toBe('var-supported')
    const warnIssue = issues.find(i => i.severity === 'warn' && i.message.includes('unsupported type'))
    expect(warnIssue).toBeDefined()
    expect(warnIssue!.message.toLowerCase()).toContain('expression_alias')
  })

  it('test 6 (Pitfall 8): empty key → warn Issue + numeric-id fallback', () => {
    const response: GetLocalVariablesResponse = {
      status: 200,
      error: false,
      meta: {
        variableCollections: {
          'VariableCollectionId:9:9': { id: 'VariableCollectionId:9:9', key: 'coll-test', name: 'Test', modes: [{ modeId: '9:0', name: 'Default' }], defaultModeId: '9:0' },
        },
        variables: {
          'VariableID:9:1': { id: 'VariableID:9:1', key: '', name: 'foo', resolvedType: 'COLOR', valuesByMode: { '9:0': { r: 1, g: 0, b: 0, a: 1 } }, variableCollectionId: 'VariableCollectionId:9:9' },
        },
      },
    }
    const { collections, issues } = normalizeTokens(response)
    expect(collections[0]!.variables).toHaveLength(1)
    expect(collections[0]!.variables[0]!.id).toBe('VariableID:9:1') // numeric fallback
    const warnIssue = issues.find(i => i.severity === 'warn' && i.message.toLowerCase().includes('empty key'))
    expect(warnIssue).toBeDefined()
  })

  it('test 7 (D4-12): cross-library alias miss → warn + numericId fallback ref', () => {
    const response: GetLocalVariablesResponse = {
      status: 200,
      error: false,
      meta: {
        variableCollections: {
          'VariableCollectionId:9:9': { id: 'VariableCollectionId:9:9', key: 'coll-test', name: 'Test', modes: [{ modeId: '9:0', name: 'Default' }], defaultModeId: '9:0' },
        },
        variables: {
          'VariableID:9:1': { id: 'VariableID:9:1', key: 'var-aliasing', name: 'foo', resolvedType: 'COLOR', valuesByMode: { '9:0': { type: 'VARIABLE_ALIAS', id: 'VariableID:99:99' /* not in lookup */ } }, variableCollectionId: 'VariableCollectionId:9:9' },
        },
      },
    }
    const { collections, issues } = normalizeTokens(response)
    const v = collections[0]!.variables[0]!
    expect(v.values['9:0']!.kind).toBe('alias')
    expect((v.values['9:0'] as { kind: 'alias', ref: string }).ref).toBe('VariableID:99:99') // numeric fallback
    const warnIssue = issues.find(i => i.severity === 'warn' && i.message.toLowerCase().includes('alias'))
    expect(warnIssue).toBeDefined()
  })
})
