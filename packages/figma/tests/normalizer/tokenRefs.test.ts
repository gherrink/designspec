/**
 * Unit tests for `extractTokenRefs` (D4-17, D4-18, D4-19, D4-20).
 *
 * `extractTokenRefs` recursively walks a Figma node tree (`children` →
 * subtree). For tests against fixtures, we pass `fixture.document` directly
 * because the recursion visits the bound nodes embedded several levels deep
 * (`DOCUMENT → CANVAS → COMPONENT → FRAME`). For inline-node tests we
 * construct minimal `FigmaNodeBase` shapes covering exactly the binding type
 * under test.
 *
 * Per D4-20: hardcoded values produce ZERO references — only `boundVariables`
 * triggers detection. Test 2 enforces this against the unbound-color fixture.
 */
import type { Issue, TokenReference } from '@designspec/core'
import type { FigmaNodeBase, GetFileResponse } from '../../src/client/types.ts'
import { describe, expect, it } from 'vitest'
import { extractTokenRefs } from '../../src/normalizer/tokenRefs.js'
import { loadFixture } from '../helpers/loadFixture.js'

const idLookup = new Map<string, string>([
  ['VariableID:1:1', 'color.brand.primary'],
  ['VariableID:2:1', 'space.md'],
  ['VariableID:3:1', 'typography.size.lg'],
  ['VariableID:4:1', 'typography.weight.bold'],
])

describe('extractTokenRefs (D4-17, D4-18, D4-19, D4-20)', () => {
  it('test 1 (D4-17): bound color on first fill → property: "background"', () => {
    const fixture = loadFixture<GetFileResponse>('components/bound-color.json')
    const issues: Omit<Issue, 'source'>[] = []
    const refs: TokenReference[] = extractTokenRefs(fixture.document, idLookup, issues)
    expect(refs.length).toBeGreaterThanOrEqual(1)
    const bg = refs.find(r => r.property === 'background')
    expect(bg).toBeDefined()
    expect(bg!.tokenName).toBe('color.brand.primary')
  })

  it('test 2 (D4-20): unbound fill (no boundVariables) → NO TokenReference', () => {
    const fixture = loadFixture<GetFileResponse>('components/unbound-color.json')
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(fixture.document, idLookup, issues)
    // No boundVariables in fixture → no inference (D4-20 strict no-inference).
    expect(refs.find(r => r.property === 'background')).toBeUndefined()
    expect(refs).toHaveLength(0)
  })

  it('test 3 (D4-17): multi-fill index > 0 → property: "fills[i].color"', () => {
    const node: FigmaNodeBase = {
      id: 'x',
      name: 'X',
      type: 'FRAME',
      fills: [
        { type: 'SOLID', color: { r: 0, g: 0, b: 0, a: 1 }, boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } } },
        { type: 'SOLID', color: { r: 1, g: 0, b: 0, a: 1 }, boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } } },
      ],
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(node, idLookup, issues)
    expect(refs).toHaveLength(2)
    expect(refs[0]!.property).toBe('background')
    expect(refs[1]!.property).toBe('fills[1].color')
  })

  it('test 4 (D4-17): stroke binding → property: "border" (single)', () => {
    const node: FigmaNodeBase = {
      id: 'x',
      name: 'X',
      type: 'FRAME',
      strokes: [
        { type: 'SOLID', color: { r: 0, g: 0, b: 0, a: 1 }, boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } } },
      ],
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(node, idLookup, issues)
    expect(refs).toHaveLength(1)
    expect(refs[0]!.property).toBe('border')
    expect(refs[0]!.tokenName).toBe('color.brand.primary')
  })

  it('test 5 (D4-17): effect color binding → property: "effects[i].color"', () => {
    const node: FigmaNodeBase = {
      id: 'x',
      name: 'X',
      type: 'FRAME',
      effects: [
        { type: 'DROP_SHADOW', boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } } },
      ],
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(node, idLookup, issues)
    expect(refs).toHaveLength(1)
    expect(refs[0]!.property).toBe('effects[0].color')
  })

  it('test 6 (D4-18): typography boundVariables NESTED under style → "typography.<field>"', () => {
    const node: FigmaNodeBase = {
      id: 'x',
      name: 'X',
      type: 'TEXT',
      style: {
        fontSize: 16,
        boundVariables: {
          fontSize: { type: 'VARIABLE_ALIAS', id: 'VariableID:3:1' },
          fontWeight: { type: 'VARIABLE_ALIAS', id: 'VariableID:4:1' },
        },
      },
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(node, idLookup, issues)
    expect(refs).toHaveLength(2)
    const sizeRef = refs.find(r => r.property === 'typography.fontSize')
    expect(sizeRef).toBeDefined()
    expect(sizeRef!.tokenName).toBe('typography.size.lg')
    const weightRef = refs.find(r => r.property === 'typography.fontWeight')
    expect(weightRef).toBeDefined()
    expect(weightRef!.tokenName).toBe('typography.weight.bold')
  })

  it('test 7 (D4-19): styleOverrideTable iterated as Record → "typography.overrides[<key>].<field>"', () => {
    const node: FigmaNodeBase = {
      id: 'x',
      name: 'X',
      type: 'TEXT',
      style: {},
      styleOverrideTable: {
        123: { boundVariables: { fontSize: { type: 'VARIABLE_ALIAS', id: 'VariableID:3:1' } } },
      },
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(node, idLookup, issues)
    expect(refs).toHaveLength(1)
    expect(refs[0]!.property).toBe('typography.overrides[123].fontSize')
    expect(refs[0]!.tokenName).toBe('typography.size.lg')
  })

  it('test 8: bound id missing from lookup → warn + skip the binding', () => {
    const node: FigmaNodeBase = {
      id: 'x',
      name: 'X',
      type: 'FRAME',
      fills: [
        { type: 'SOLID', color: { r: 0, g: 0, b: 0, a: 1 }, boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:99:99' } } },
      ],
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(node, idLookup, issues)
    expect(refs).toHaveLength(0)
    const warnIssue = issues.find(i => i.severity === 'warn')
    expect(warnIssue).toBeDefined()
    expect(warnIssue!.message).toContain('VariableID:99:99')
  })
})
