/**
 * Unit tests for `extractTokenRefs` (D4-17, D4-18, D4-19, D4-20, WR-05).
 *
 * `extractTokenRefs` recursively walks a Figma node tree (`children` →
 * subtree) but STOPS at nested COMPONENT/COMPONENT_SET boundaries (WR-05) —
 * those are normalized separately by the extractor. For fixture-based tests
 * we extract the COMPONENT node first and pass it as the walk root (matches
 * the production call pattern in `normalizeComponent`). For inline-node
 * tests we construct minimal `FigmaNodeBase` shapes covering exactly the
 * binding type under test.
 *
 * Per D4-20: hardcoded values produce ZERO references — only `boundVariables`
 * triggers detection. Test 2 enforces this against the unbound-color fixture.
 */
import type { Issue, TokenReference } from '@designspec/core'
import type { FigmaNodeBase, GetFileResponse } from '../../src/client/types.ts'
import { describe, expect, it } from 'vitest'
import { extractComponentNodes } from '../../src/extractor/components.js'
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
    // Per WR-05: walk per-COMPONENT, not from DOCUMENT (otherwise the
    // recursion guard skips the COMPONENT we'd want to enter).
    const componentNode = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {})
      .find(n => n.node.type === 'COMPONENT')!
      .node
    const issues: Omit<Issue, 'source'>[] = []
    const refs: TokenReference[] = extractTokenRefs(componentNode, idLookup, issues)
    expect(refs.length).toBeGreaterThanOrEqual(1)
    const bg = refs.find(r => r.property === 'background')
    expect(bg).toBeDefined()
    expect(bg!.tokenName).toBe('color.brand.primary')
  })

  it('test 2 (D4-20): unbound fill (no boundVariables) → NO TokenReference', () => {
    const fixture = loadFixture<GetFileResponse>('components/unbound-color.json')
    const componentNode = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {})
      .find(n => n.node.type === 'COMPONENT')!
      .node
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(componentNode, idLookup, issues)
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

  it('test 7b (WR-05): nested COMPONENT inside outer COMPONENT — outer\'s tokensUsed does NOT include inner\'s bindings', () => {
    // Repro: `Card` (outer COMPONENT) contains `Icon` (inner COMPONENT) where
    // ONLY `Icon` has a bound fill. Without WR-05's recursion guard, walking
    // `Card.children` recurses into `Icon` and emits its binding on `Card`'s
    // refs. The extractor surfaces `Icon` separately; its own normalization
    // pass owns the binding.
    const inner: FigmaNodeBase = {
      id: 'icon-id',
      name: 'Icon',
      type: 'COMPONENT',
      fills: [
        {
          type: 'SOLID',
          color: { r: 0, g: 0, b: 0, a: 1 },
          boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } },
        },
      ],
    }
    const outer: FigmaNodeBase = {
      id: 'card-id',
      name: 'Card',
      type: 'COMPONENT',
      // Outer carries ZERO bindings of its own.
      fills: [],
      children: [inner],
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(outer, idLookup, issues)
    // Critical: outer's refs must NOT include `color.brand.primary` (the
    // inner's binding). Pre-fix this would emit one ref attributed to the
    // outer.
    expect(refs).toHaveLength(0)
  })

  it('test 7c (WR-05): COMPONENT_SET nested inside outer COMPONENT also stops recursion', () => {
    const innerSet: FigmaNodeBase = {
      id: 'set-id',
      name: 'IconSet',
      type: 'COMPONENT_SET',
      fills: [
        {
          type: 'SOLID',
          color: { r: 0, g: 0, b: 0, a: 1 },
          boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } },
        },
      ],
    }
    const outer: FigmaNodeBase = {
      id: 'card-id',
      name: 'Card',
      type: 'COMPONENT',
      children: [innerSet],
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(outer, idLookup, issues)
    expect(refs).toHaveLength(0)
  })

  it('test 7d (WR-05): non-COMPONENT children (FRAME, GROUP, TEXT) STILL recurse — only COMPONENT boundaries stop', () => {
    // Sanity-check that the WR-05 guard does not over-restrict: a FRAME
    // wrapper inside a COMPONENT is descended into normally.
    const frameWithBinding: FigmaNodeBase = {
      id: 'frame-id',
      name: 'Inner Frame',
      type: 'FRAME',
      fills: [
        {
          type: 'SOLID',
          color: { r: 0, g: 0, b: 0, a: 1 },
          boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } },
        },
      ],
    }
    const outer: FigmaNodeBase = {
      id: 'card-id',
      name: 'Card',
      type: 'COMPONENT',
      children: [frameWithBinding],
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(outer, idLookup, issues)
    expect(refs).toHaveLength(1)
    expect(refs[0]!.tokenName).toBe('color.brand.primary')
    // quick-260515-lzw: descendant binding carries the originating child's
    // `name` on the ref.
    expect(refs[0]!.nodeName).toBe('Inner Frame')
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

  it('test 9 (BUG 1 dedup + quick-260515-lzw nodeName): same-named descendant siblings collapse via (property, tokenName, nodeName) tuple; distinct-named siblings stay separate', () => {
    // Outer FRAME with three children — quick-260515-lzw extends the dedup
    // tuple from (property, tokenName) to (property, tokenName, nodeName).
    // Both ICON `shape` siblings bind strokes to the SAME variable AND share
    // the SAME nodeName → ONE row. Sibling `C` binds a fills[0] to a
    // distinct token → second row.
    //
    //   1. FRAME named 'shape' with strokes[0] → VariableID:1:1 → property: 'border', nodeName: 'shape'
    //   2. FRAME named 'shape' with strokes[0] → VariableID:1:1 → DUPLICATE; must be deduped
    //   3. FRAME named 'C' with fills[0] → VariableID:2:1 → property: 'background', nodeName: 'C'
    //
    // Expected: refs.length === 2. Order must be [border@shape, background@C]
    // (first-seen), NOT swapped.
    const childA: FigmaNodeBase = {
      id: 'a',
      name: 'shape',
      type: 'FRAME',
      strokes: [
        {
          type: 'SOLID',
          color: { r: 0, g: 0, b: 0, a: 1 },
          boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } },
        },
      ],
    }
    const childB: FigmaNodeBase = {
      id: 'b',
      name: 'shape',
      type: 'FRAME',
      strokes: [
        {
          type: 'SOLID',
          color: { r: 0, g: 0, b: 0, a: 1 },
          boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } },
        },
      ],
    }
    const childC: FigmaNodeBase = {
      id: 'c',
      name: 'C',
      type: 'FRAME',
      fills: [
        {
          type: 'SOLID',
          color: { r: 0, g: 0, b: 0, a: 1 },
          boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:2:1' } },
        },
      ],
    }
    const outer: FigmaNodeBase = {
      id: 'outer',
      name: 'Outer',
      type: 'FRAME',
      children: [childA, childB, childC],
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(outer, idLookup, issues)
    expect(refs).toHaveLength(2)
    expect(refs[0]!.property).toBe('border')
    expect(refs[0]!.tokenName).toBe('color.brand.primary')
    expect(refs[0]!.nodeName).toBe('shape')
    expect(refs[1]!.property).toBe('background')
    expect(refs[1]!.tokenName).toBe('space.md')
    expect(refs[1]!.nodeName).toBe('C')
  })

  it('test 10 (BUG 2 TEXT fills[0] → "color"): TEXT node fills[0] binding labeled "color", NOT "background"', () => {
    const node: FigmaNodeBase = {
      id: 'x',
      name: 'X',
      type: 'TEXT',
      fills: [
        {
          type: 'SOLID',
          color: { r: 0, g: 0, b: 0, a: 1 },
          boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } },
        },
      ],
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(node, idLookup, issues)
    expect(refs).toHaveLength(1)
    expect(refs[0]!.property).toBe('color')
    expect(refs[0]!.tokenName).toBe('color.brand.primary')
  })

  it('test 11 (regression-guard: non-TEXT fills[0] STILL → "background"): FRAME node fills[0] binding unchanged', () => {
    const node: FigmaNodeBase = {
      id: 'x',
      name: 'X',
      type: 'FRAME',
      fills: [
        {
          type: 'SOLID',
          color: { r: 0, g: 0, b: 0, a: 1 },
          boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } },
        },
      ],
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(node, idLookup, issues)
    expect(refs).toHaveLength(1)
    expect(refs[0]!.property).toBe('background')
  })

  it('test 12 (BUG 2 consistency: TEXT fills[i>0] → "fills[i].color"): only i===0 branches by node type; i>0 stays "fills[i].color"', () => {
    const node: FigmaNodeBase = {
      id: 'x',
      name: 'X',
      type: 'TEXT',
      fills: [
        {
          type: 'SOLID',
          color: { r: 0, g: 0, b: 0, a: 1 },
          boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } },
        },
        {
          type: 'SOLID',
          color: { r: 1, g: 0, b: 0, a: 1 },
          boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:2:1' } },
        },
      ],
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(node, idLookup, issues)
    expect(refs).toHaveLength(2)
    expect(refs[0]!.property).toBe('color')
    expect(refs[1]!.property).toBe('fills[1].color')
  })

  it('test 13 (quick-260515-lzw: root binding has NO nodeName): COMPONENT entry node binding emits ref without `nodeName` key (literal-omission, not undefined-property)', () => {
    // Single COMPONENT node with a bound fill on its own fills[0]; no
    // children. The OUTER walker call stamps nodeName=undefined, and the
    // spread-conditional pattern keeps the ref literally free of a
    // `nodeName` key — `'nodeName' in ref` is false.
    const node: FigmaNodeBase = {
      id: 'root',
      name: 'Button',
      type: 'COMPONENT',
      fills: [
        {
          type: 'SOLID',
          color: { r: 0, g: 0, b: 0, a: 1 },
          boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } },
        },
      ],
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(node, idLookup, issues)
    expect(refs).toHaveLength(1)
    expect(refs[0]!.property).toBe('background')
    expect(refs[0]!.tokenName).toBe('color.brand.primary')
    // Critical: the key MUST be absent from the literal — not present-with-undefined.
    expect(refs[0]).not.toHaveProperty('nodeName')
  })

  it('test 14 (quick-260515-lzw: descendant binding stamps child.name): single descendant FRAME named `shape` carries nodeName: "shape"', () => {
    const child: FigmaNodeBase = {
      id: 'shape-id',
      name: 'shape',
      type: 'FRAME',
      strokes: [
        {
          type: 'SOLID',
          color: { r: 0, g: 0, b: 0, a: 1 },
          boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } },
        },
      ],
    }
    const outer: FigmaNodeBase = {
      id: 'btn',
      name: 'Button',
      type: 'COMPONENT',
      children: [child],
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(outer, idLookup, issues)
    expect(refs).toHaveLength(1)
    expect(refs[0]!.property).toBe('border')
    expect(refs[0]!.tokenName).toBe('color.brand.primary')
    expect(refs[0]!.nodeName).toBe('shape')
  })

  it('test 15 (quick-260515-lzw: distinct-name descendant siblings stay separate): two children `shape` and `icon` binding the SAME variable → TWO refs, one per nodeName', () => {
    const shape: FigmaNodeBase = {
      id: 'shape-id',
      name: 'shape',
      type: 'FRAME',
      strokes: [
        {
          type: 'SOLID',
          color: { r: 0, g: 0, b: 0, a: 1 },
          boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } },
        },
      ],
    }
    const icon: FigmaNodeBase = {
      id: 'icon-id',
      name: 'icon',
      type: 'FRAME',
      strokes: [
        {
          type: 'SOLID',
          color: { r: 0, g: 0, b: 0, a: 1 },
          boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } },
        },
      ],
    }
    const outer: FigmaNodeBase = {
      id: 'btn',
      name: 'Button',
      type: 'COMPONENT',
      children: [shape, icon],
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(outer, idLookup, issues)
    expect(refs).toHaveLength(2)
    expect(refs[0]!.property).toBe('border')
    expect(refs[0]!.tokenName).toBe('color.brand.primary')
    expect(refs[0]!.nodeName).toBe('shape')
    expect(refs[1]!.property).toBe('border')
    expect(refs[1]!.tokenName).toBe('color.brand.primary')
    expect(refs[1]!.nodeName).toBe('icon')
  })

  it('test 16 (quick-260515-lzw × BUG 2: TEXT descendant `label` threads nodeName through fills[0] → "color"): the TEXT branch and nodeName threading compose', () => {
    const label: FigmaNodeBase = {
      id: 'label-id',
      name: 'label',
      type: 'TEXT',
      fills: [
        {
          type: 'SOLID',
          color: { r: 0, g: 0, b: 0, a: 1 },
          boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } },
        },
      ],
    }
    const outer: FigmaNodeBase = {
      id: 'btn',
      name: 'Button',
      type: 'COMPONENT',
      children: [label],
    }
    const issues: Omit<Issue, 'source'>[] = []
    const refs = extractTokenRefs(outer, idLookup, issues)
    expect(refs).toHaveLength(1)
    expect(refs[0]!.property).toBe('color')
    expect(refs[0]!.tokenName).toBe('color.brand.primary')
    expect(refs[0]!.nodeName).toBe('label')
  })
})
