/**
 * Unit tests for `extractTree` (Phase 08.2 Plan 02 / D-06, D-07, D-08, D-09, D-11).
 *
 * Verifies the TreeNode walker against the locked decisions:
 *   - D-08 classification: TEXT→TextNode, INSTANCE→InstanceNode (stop), SLOT→SlotNode
 *     (stop), else→ElementNode + recurse.
 *   - D-07: TreeNode.id is the verbatim Figma `node.id` ('1:2' form) — no sanitization.
 *   - D-09: element-name normalization via `normalizeComponentName`; collisions inside
 *     a single component get `-2`/`-3`/... suffixes at extract time.
 *   - D-11: AUTO_NAME_RE matches the 10 documented Figma native node-creation types.
 *   - D-21 literal-color detection lives in tree.test.ts too — added by Task 2.4 (tests
 *     11-17) below the Task 2.1 block.
 */
import type { ElementNode, InstanceNode, Issue, SlotNode, TextNode } from '@designspec/core'
import type { FigmaComponentNode, FigmaNodeBase } from '../../src/client/types.ts'
import { describe, expect, it } from 'vitest'
import { AUTO_NAME_RE, extractTree } from '../../src/extractor/tree.js'
import { normalizeComponentName } from '../../src/normalizer/names.js'

/** Minimal componentKeyToName lookup for INSTANCE-name resolution. */
function lookupWithLeaves(): Map<string, string> {
  const m = new Map<string, string>()
  m.set('logo-key', 'Logo')
  m.set('icon-button-key', 'IconButton')
  return m
}

/** Construct a synthetic COMPONENT root carrying the given children. */
function makeComponent(children: FigmaNodeBase[], overrides: Partial<FigmaComponentNode> = {}): FigmaComponentNode {
  return {
    id: '1:1',
    key: 'host-key',
    name: 'TestComponent',
    type: 'COMPONENT',
    componentPropertyDefinitions: {},
    children,
    ...overrides,
  } as FigmaComponentNode
}

describe('extractTree (Phase 08.2 Plan 02 — D-06 walker)', () => {
  it('test 1 (D-08 TEXT): TEXT FigmaNode produces a TextNode with content from `characters`', () => {
    const node = makeComponent([
      { id: '2:1', name: 'Title', type: 'TEXT', characters: 'Hello' } as unknown as FigmaNodeBase,
    ])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupWithLeaves(), issues)
    expect(root.kind).toBe('element')
    const child = (root as ElementNode).children[0] as TextNode
    expect(child.kind).toBe('text')
    expect(child.id).toBe('2:1')
    expect(child.name).toBe('Title')
    expect(child.content).toBe('Hello')
  })

  it('test 2 (D-08 INSTANCE): INSTANCE produces an InstanceNode with componentName resolved + STOPS descending', () => {
    // INSTANCE has children — those MUST NOT appear in the InstanceNode (boundary stop).
    const instance: FigmaNodeBase = {
      id: '2:2',
      name: 'LogoInstance',
      type: 'INSTANCE',
      children: [
        // Would be a phantom descendant if the walker recursed into the INSTANCE.
        { id: '2:3', name: 'Inner', type: 'FRAME', children: [] },
      ],
    }
    // Bare untyped extension — componentId field is read off INSTANCE per D-08.
    ;(instance as unknown as { componentId: string }).componentId = 'logo-key'
    const node = makeComponent([instance])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupWithLeaves(), issues)
    const child = (root as ElementNode).children[0] as InstanceNode
    expect(child.kind).toBe('instance')
    expect(child.id).toBe('2:2')
    expect(child.componentName).toBe('Logo')
    // STOP: InstanceNode shape carries NO `children` field.
    expect((child as unknown as { children?: unknown }).children).toBeUndefined()
  })

  it('test 3 (D-08 SLOT): SLOT produces a SlotNode + STOPS descending', () => {
    const slot: FigmaNodeBase = {
      id: '3:2',
      name: 'content',
      type: 'SLOT',
      children: [
        // Default slot content should NOT appear in SlotNode (boundary stop).
        { id: '3:3', name: 'NestedIcon', type: 'INSTANCE' } as FigmaNodeBase,
      ],
    }
    const node = makeComponent([slot])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupWithLeaves(), issues)
    const child = (root as ElementNode).children[0] as SlotNode
    expect(child.kind).toBe('slot')
    expect(child.id).toBe('3:2')
    expect(child.slotName).toBe('content')
    expect((child as unknown as { children?: unknown }).children).toBeUndefined()
  })

  it('test 4 (D-08 default): nested FRAMEs produce ElementNode chain — recursion depth ≥ 3', () => {
    // FRAME → FRAME → FRAME → TEXT (depth 3 of recursion past root)
    const node = makeComponent([
      {
        id: '4:1',
        name: 'OuterFrame',
        type: 'FRAME',
        children: [
          {
            id: '4:2',
            name: 'MidFrame',
            type: 'FRAME',
            children: [
              {
                id: '4:3',
                name: 'InnerFrame',
                type: 'FRAME',
                children: [
                  { id: '4:4', name: 'Leaf', type: 'TEXT', characters: 'x' } as unknown as FigmaNodeBase,
                ],
              },
            ],
          },
        ],
      },
    ])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupWithLeaves(), issues) as ElementNode
    const outer = root.children[0] as ElementNode
    const mid = outer.children[0] as ElementNode
    const inner = mid.children[0] as ElementNode
    const leaf = inner.children[0] as TextNode
    expect(outer.kind).toBe('element')
    expect(mid.kind).toBe('element')
    expect(inner.kind).toBe('element')
    expect(leaf.kind).toBe('text')
    expect(leaf.content).toBe('x')
  })

  it('test 5 (D-07): TreeNode.id is the Figma node.id verbatim', () => {
    const node = makeComponent([
      { id: '180:1', name: 'AnyName', type: 'FRAME', children: [] },
    ])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupWithLeaves(), issues) as ElementNode
    expect(root.id).toBe('1:1')
    expect(root.children[0]!.id).toBe('180:1')
  })

  it('test 6 (D-09 + D-11): an auto-generated FRAME name keeps the literal name verbatim', () => {
    // 'Frame 12' matches AUTO_NAME_RE — collapse decision is Plan 03's job; the
    // extractor preserves the source-of-truth literal so Plan 03's keepNamedFrames
    // knob can decide.
    const node = makeComponent([
      { id: '6:1', name: 'Frame 12', type: 'FRAME', children: [] },
    ])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupWithLeaves(), issues) as ElementNode
    expect(root.children[0]!.name).toBe('Frame 12')
  })

  it('test 7 (D-09): a designer-named FRAME is normalized via normalizeComponentName', () => {
    // 'HeroBlock=Variant' would normalize by stripping `=…` per normalizeComponentName.
    const node = makeComponent([
      { id: '7:1', name: 'HeroBlock=Variant', type: 'FRAME', children: [] },
    ])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupWithLeaves(), issues) as ElementNode
    expect(root.children[0]!.name).toBe(normalizeComponentName('HeroBlock=Variant'))
    expect(root.children[0]!.name).toBe('HeroBlock')
  })

  it('test 8 (D-09 collision): two siblings normalizing to the same name get -2/-3 suffixes + info Issues', () => {
    const node = makeComponent([
      { id: '8:1', name: 'Card', type: 'FRAME', children: [] },
      { id: '8:2', name: 'Card', type: 'FRAME', children: [] },
      { id: '8:3', name: 'Card', type: 'FRAME', children: [] },
    ])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupWithLeaves(), issues) as ElementNode
    expect(root.children[0]!.name).toBe('Card')
    expect(root.children[1]!.name).toBe('Card-2')
    expect(root.children[2]!.name).toBe('Card-3')
    // Two info Issues (one for the second sibling, one for the third); source omitted.
    const infoIssues = issues.filter(i => i.severity === 'info' && i.message.includes('element-name collision'))
    expect(infoIssues.length).toBe(2)
    expect('source' in infoIssues[0]!).toBe(false)
  })

  it('test 9 (D-11): AUTO_NAME_RE matches the 10 documented Figma native node-creation types', () => {
    const matchers = ['Frame 1', 'Group 2', 'Rectangle 3', 'Ellipse 4', 'Line 5', 'Vector 6', 'Star 7', 'Polygon 8', 'Slice 9', 'Boolean Operation 10']
    for (const n of matchers) expect(AUTO_NAME_RE.test(n)).toBe(true)
    // Negatives: designer-named frames + Frame without number.
    expect(AUTO_NAME_RE.test('HeroBlock')).toBe(false)
    expect(AUTO_NAME_RE.test('Frame')).toBe(false)
  })

  // ============================================================================
  // Phase 08.2 Plan 02 Task 2.4 — D-21 literal-color detection.
  // Literal (non-tokenized) fills/strokes detected during extraction emit info
  // Issues with message format `unbound color on node '{nodeName}' in component
  // '{componentName}' — consider adding a token`. The literal value is DROPPED:
  // NOT added to NodeStyle (D-20 lock at 7 keys) and NOT added to tree.tokens
  // (D-10 strict policy — single-writer; only tokenRefs.ts mutates .tokens).
  // ============================================================================
  describe('d-21 literal-color detection', () => {
    it('test 11 (D-21 fills positive): FRAME with unbound SOLID fill emits info Issue + drops literal value', () => {
      const node = makeComponent([
        {
          id: '11:1',
          name: 'Frame 12',
          type: 'FRAME',
          fills: [
            { type: 'SOLID', color: { r: 1, g: 0, b: 0, a: 1 } },
          ],
          children: [],
        } as unknown as FigmaNodeBase,
      ])
      const issues: Omit<Issue, 'source'>[] = []
      const root = extractTree(node, lookupWithLeaves(), issues) as ElementNode
      // (a) info Issue with EXACT D-21 message format; severity 'info';
      //     location { componentName: 'TestComponent' }; source omitted.
      const unbound = issues.filter(i => i.severity === 'info' && i.message.includes('unbound color'))
      expect(unbound.length).toBe(1)
      expect(unbound[0]!.message).toBe(`unbound color on node 'Frame 12' in component 'TestComponent' — consider adding a token`)
      expect(unbound[0]!.location?.componentName).toBe('TestComponent')
      expect('source' in unbound[0]!).toBe(false)
      // (b) ElementNode has NO style.background / style.border / style.color
      //     (NodeStyle locked at 7 keys per D-20). The style object is also
      //     undefined since no layout-keys were stamped.
      const child = root.children[0] as ElementNode
      expect(child.style).toBeUndefined()
      // (c) tree.tokens has NO entry for the unbound fill.
      expect(child.tokens).toBeUndefined()
    })

    it('test 12 (D-21 strokes positive): FRAME with unbound SOLID stroke emits info Issue + drops literal value', () => {
      const node = makeComponent([
        {
          id: '12:1',
          name: 'Frame 9',
          type: 'FRAME',
          strokes: [
            { type: 'SOLID', color: { r: 0, g: 1, b: 0, a: 1 } },
          ],
          children: [],
        } as unknown as FigmaNodeBase,
      ])
      const issues: Omit<Issue, 'source'>[] = []
      const root = extractTree(node, lookupWithLeaves(), issues) as ElementNode
      const unbound = issues.filter(i => i.severity === 'info' && i.message.includes('unbound color'))
      expect(unbound.length).toBe(1)
      expect(unbound[0]!.message).toBe(`unbound color on node 'Frame 9' in component 'TestComponent' — consider adding a token`)
      const child = root.children[0] as ElementNode
      expect(child.style).toBeUndefined()
      expect(child.tokens).toBeUndefined()
    })

    it('test 13 (D-21 negative): FRAME with bound fill (boundVariables.color present) does NOT emit a D-21 Issue', () => {
      // The binding presence path is exercised by extractTokenRefs (Task 2.3)
      // not here. Tree walker just needs to NOT flag it.
      const node = makeComponent([
        {
          id: '13:1',
          name: 'Frame 1',
          type: 'FRAME',
          fills: [
            {
              type: 'SOLID',
              color: { r: 1, g: 0, b: 0, a: 1 },
              boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } },
            },
          ],
          children: [],
        } as unknown as FigmaNodeBase,
      ])
      const issues: Omit<Issue, 'source'>[] = []
      extractTree(node, lookupWithLeaves(), issues)
      const unbound = issues.filter(i => i.severity === 'info' && i.message.includes('unbound color'))
      expect(unbound.length).toBe(0)
    })

    it('test 14 (D-21 multi-fill): two unbound fills emit TWO info Issues (no dedup at extraction)', () => {
      const node = makeComponent([
        {
          id: '14:1',
          name: 'Frame 2',
          type: 'FRAME',
          fills: [
            { type: 'SOLID', color: { r: 1, g: 0, b: 0, a: 1 } },
            { type: 'SOLID', color: { r: 0, g: 0, b: 1, a: 1 } },
          ],
          children: [],
        } as unknown as FigmaNodeBase,
      ])
      const issues: Omit<Issue, 'source'>[] = []
      extractTree(node, lookupWithLeaves(), issues)
      const unbound = issues.filter(i => i.severity === 'info' && i.message.includes('unbound color'))
      expect(unbound.length).toBe(2)
      // Both reference the same node ('Frame 2'); no dedup at extraction time
      // (each unbound color is its own actionable hint).
      expect(unbound[0]!.message).toContain(`'Frame 2'`)
      expect(unbound[1]!.message).toContain(`'Frame 2'`)
    })

    it('test 15 (D-21 nested): unbound fill on a CHILD frame uses CHILD name, not component root', () => {
      const node = makeComponent([
        {
          id: '15:1',
          name: 'OuterFrame',
          type: 'FRAME',
          children: [
            {
              id: '15:2',
              name: 'InnerCard',
              type: 'FRAME',
              fills: [
                { type: 'SOLID', color: { r: 1, g: 1, b: 0, a: 1 } },
              ],
              children: [],
            } as unknown as FigmaNodeBase,
          ],
        } as unknown as FigmaNodeBase,
      ])
      const issues: Omit<Issue, 'source'>[] = []
      extractTree(node, lookupWithLeaves(), issues)
      const unbound = issues.filter(i => i.severity === 'info' && i.message.includes('unbound color'))
      expect(unbound.length).toBe(1)
      expect(unbound[0]!.message).toBe(`unbound color on node 'InnerCard' in component 'TestComponent' — consider adding a token`)
    })

    it('test 16 (D-21 + D-08 TEXT): TEXT node with unbound fill (literal text color) ALSO emits info Issue', () => {
      const node = makeComponent([
        {
          id: '16:1',
          name: 'Title',
          type: 'TEXT',
          characters: 'Hello',
          fills: [
            { type: 'SOLID', color: { r: 0, g: 0, b: 0, a: 1 } },
          ],
        } as unknown as FigmaNodeBase,
      ])
      const issues: Omit<Issue, 'source'>[] = []
      extractTree(node, lookupWithLeaves(), issues)
      const unbound = issues.filter(i => i.severity === 'info' && i.message.includes('unbound color'))
      expect(unbound.length).toBe(1)
      expect(unbound[0]!.message).toContain(`'Title'`)
    })

    it('test 17 (D-21 absent fills): node with `fills: undefined` or `fills: []` emits NO Issue', () => {
      const node = makeComponent([
        { id: '17:1', name: 'Frame 1', type: 'FRAME', children: [] },
        { id: '17:2', name: 'Frame 2', type: 'FRAME', fills: [], children: [] },
      ])
      const issues: Omit<Issue, 'source'>[] = []
      extractTree(node, lookupWithLeaves(), issues)
      const unbound = issues.filter(i => i.severity === 'info' && i.message.includes('unbound color'))
      expect(unbound.length).toBe(0)
    })
  })

  it('test 10 (D-08 SLOT boundary): walker does NOT descend INTO a SLOT default content', () => {
    // SLOT has TWO descendant levels — neither must appear in the SlotNode.
    const node = makeComponent([
      {
        id: '10:1',
        name: 'content',
        type: 'SLOT',
        children: [
          {
            id: '10:2',
            name: 'DefaultGroup',
            type: 'GROUP',
            children: [
              { id: '10:3', name: 'DeepLeaf', type: 'TEXT', characters: 'x' } as unknown as FigmaNodeBase,
            ],
          },
        ],
      },
    ])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupWithLeaves(), issues) as ElementNode
    const slot = root.children[0] as SlotNode
    expect(slot.kind).toBe('slot')
    // No `children` on SlotNode — the slot's defaults are owned by Component.slots[].
    expect((slot as unknown as { children?: unknown }).children).toBeUndefined()
  })
})

// ============================================================================
// Phase 08.3 Plan 03 — componentProperties + componentPropertyReferences projections.
//
// Covers D8.3-02 (BOOLEAN string-literal encoding), D8.3-03 (INSTANCE_SWAP
// resolution + miss-Issue), D8.3-07 (visibleBoundProp universal across all 4
// node kinds), D8.3-08 (InstanceNode.boundProp from componentPropertyReferences
// .mainComponent), D8.3-09 (TextNode.boundProp from componentPropertyReferences
// .characters — closes the Phase 8.2 deferral at tree.ts:222-227), and the
// Q5 update to the unresolved-component-reference Issue wording.
//
// Stamping pattern (mirrors test 2 lines 68 + 76-77): use
// `(node as unknown as { field: T }).field = value` because raw Figma fields
// (componentProperties, componentPropertyReferences) are not declared on
// FigmaNodeBase. Issue accumulator is `Omit<Issue, 'source'>[]` per D-50.
// ============================================================================
describe('phase 08.3 — componentProperties + componentPropertyReferences projections', () => {
  /** Shared lookup for Test 4 (INSTANCE_SWAP resolves) and Test 5 (miss). */
  function lookupForSwap(): Map<string, string> {
    return new Map([['38:4', 'icon/chevron-right']])
  }

  /** Construct a host INSTANCE node and stamp the two raw fields on it. */
  function makeInstance(opts: {
    id?: string
    name?: string
    componentId?: string
    componentProperties?: Record<string, { type: string, value: unknown }>
    componentPropertyReferences?: Record<string, string>
  }): FigmaNodeBase {
    const instance: FigmaNodeBase = {
      id: opts.id ?? 'i:1',
      name: opts.name ?? 'Button',
      type: 'INSTANCE',
    }
    ;(instance as unknown as { componentId?: string }).componentId = opts.componentId ?? '38:4'
    if (opts.componentProperties !== undefined) {
      const cp = opts.componentProperties
      ;(instance as unknown as { componentProperties: Record<string, { type: string, value: unknown }> }).componentProperties = cp
    }
    if (opts.componentPropertyReferences !== undefined) {
      const cpr = opts.componentPropertyReferences
      ;(instance as unknown as { componentPropertyReferences: Record<string, string> }).componentPropertyReferences = cpr
    }
    return instance
  }

  it('test 1 (D8.3-02 TEXT override): INSTANCE with TEXT componentProperty produces overrides[label]="Save" (stripped key, verbatim value)', () => {
    const instance = makeInstance({
      id: 'i:1',
      name: 'Button',
      componentId: '38:4',
      componentProperties: {
        'label#39:0': { type: 'TEXT', value: 'Save' },
      },
    })
    const node = makeComponent([instance])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupForSwap(), issues) as ElementNode
    const child = root.children[0] as InstanceNode
    expect(child.kind).toBe('instance')
    expect(child.overrides).toEqual({ label: 'Save' })
  })

  it('test 2 (D8.3-02 BOOLEAN encoding): BOOLEAN values land as string literals "true"/"false"', () => {
    const instance = makeInstance({
      id: 'i:2',
      name: 'Button',
      componentId: '38:4',
      componentProperties: {
        'icon-leading#39:37': { type: 'BOOLEAN', value: false },
        'icon-trailing#39:74': { type: 'BOOLEAN', value: true },
      },
    })
    const node = makeComponent([instance])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupForSwap(), issues) as ElementNode
    const child = root.children[0] as InstanceNode
    expect(child.overrides).toEqual({
      'icon-leading': 'false',
      'icon-trailing': 'true',
    })
  })

  it('test 3 (D8.3-01 verbose VARIANT): every VARIANT entry projects into overrides as a string', () => {
    const instance = makeInstance({
      id: 'i:3',
      name: 'Button',
      componentId: '38:4',
      componentProperties: {
        variant: { type: 'VARIANT', value: 'primary' },
        size: { type: 'VARIANT', value: 's' },
      },
    })
    const node = makeComponent([instance])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupForSwap(), issues) as ElementNode
    const child = root.children[0] as InstanceNode
    expect(child.overrides).toEqual({ variant: 'primary', size: 's' })
  })

  it('test 4 (D8.3-03 INSTANCE_SWAP resolves): INSTANCE_SWAP value resolved via componentKeyToName to readable name', () => {
    const instance = makeInstance({
      id: 'i:4',
      name: 'Button',
      componentId: '38:4',
      componentProperties: {
        'icon-leading-instance#39:111': { type: 'INSTANCE_SWAP', value: '38:4' },
      },
    })
    const node = makeComponent([instance])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupForSwap(), issues) as ElementNode
    const child = root.children[0] as InstanceNode
    expect(child.overrides).toEqual({ 'icon-leading-instance': 'icon/chevron-right' })
  })

  it('test 5 (D8.3-03 INSTANCE_SWAP miss → info Issue + normalized-name fallback)', () => {
    const instance = makeInstance({
      id: 'i:5',
      name: 'IconLeading=Foo',
      componentId: '38:4',
      componentProperties: {
        'icon-leading-instance#39:111': { type: 'INSTANCE_SWAP', value: 'unknown-key' },
      },
    })
    const node = makeComponent([instance])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, new Map(), issues) as ElementNode
    const child = root.children[0] as InstanceNode
    // Fallback value is normalizeComponentName(node.name) — strips `=Foo` per the same helper.
    const fallback = normalizeComponentName('IconLeading=Foo')
    expect(child.overrides).toEqual({ 'icon-leading-instance': fallback })
    // ONE info Issue with the documented wording; severity 'info'; source field omitted (D-50).
    const found = issues.find(
      i =>
        i.severity === 'info'
        && /INSTANCE_SWAP override on prop 'icon-leading-instance' references unresolvable component \(value='unknown-key'\)/.test(i.message),
    )
    expect(found).toBeDefined()
    expect('source' in found!).toBe(false)
  })

  it('test 6 (Pattern S5 conditional-spread): empty componentProperties → InstanceNode carries NO `overrides` key', () => {
    const instance = makeInstance({
      id: 'i:6',
      name: 'Button',
      componentId: '38:4',
      componentProperties: {},
    })
    const node = makeComponent([instance])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupForSwap(), issues) as ElementNode
    const child = root.children[0] as InstanceNode
    expect('overrides' in child).toBe(false)
  })

  it('test 7 (Pattern S5 conditional-spread): missing componentProperties → InstanceNode carries NO `overrides` key', () => {
    const instance = makeInstance({
      id: 'i:7',
      name: 'Button',
      componentId: '38:4',
      // componentProperties intentionally absent
    })
    const node = makeComponent([instance])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupForSwap(), issues) as ElementNode
    const child = root.children[0] as InstanceNode
    expect('overrides' in child).toBe(false)
  })

  it('test 8 (D8.3-07 TEXT): TEXT node with componentPropertyReferences.visible projects visibleBoundProp (stripped)', () => {
    const textNode: FigmaNodeBase = {
      id: 't:8',
      name: 'Label',
      type: 'TEXT',
    }
    ;(textNode as unknown as { characters: string }).characters = 'Hello'
    ;(textNode as unknown as { componentPropertyReferences: Record<string, string> }).componentPropertyReferences = {
      visible: 'icon-leading#39:37',
    }
    const node = makeComponent([textNode])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupForSwap(), issues) as ElementNode
    const child = root.children[0] as TextNode
    expect(child.kind).toBe('text')
    expect(child.visibleBoundProp).toBe('icon-leading')
  })

  it('test 9 (D8.3-07 INSTANCE): INSTANCE node with componentPropertyReferences.visible projects visibleBoundProp', () => {
    const instance = makeInstance({
      id: 'i:9',
      name: 'CTA',
      componentId: '38:4',
      componentPropertyReferences: { visible: 'show-cta#39:50' },
    })
    const node = makeComponent([instance])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupForSwap(), issues) as ElementNode
    const child = root.children[0] as InstanceNode
    expect(child.kind).toBe('instance')
    expect(child.visibleBoundProp).toBe('show-cta')
  })

  it('test 10 (D8.3-07 ELEMENT/default): FRAME node with componentPropertyReferences.visible projects visibleBoundProp', () => {
    const frame: FigmaNodeBase = {
      id: 'e:10',
      name: 'Row',
      type: 'FRAME',
      children: [],
    }
    ;(frame as unknown as { componentPropertyReferences: Record<string, string> }).componentPropertyReferences = {
      visible: 'show-row#37:1',
    }
    const node = makeComponent([frame])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupForSwap(), issues) as ElementNode
    const child = root.children[0] as ElementNode
    expect(child.kind).toBe('element')
    expect(child.visibleBoundProp).toBe('show-row')
  })

  it('test 11 (D8.3-07 SLOT): SLOT node with componentPropertyReferences.visible projects visibleBoundProp', () => {
    const slot: FigmaNodeBase = {
      id: 's:11',
      name: 'actions',
      type: 'SLOT',
    }
    ;(slot as unknown as { componentPropertyReferences: Record<string, string> }).componentPropertyReferences = {
      visible: 'show-actions#42:0',
    }
    const node = makeComponent([slot])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupForSwap(), issues) as ElementNode
    const child = root.children[0] as SlotNode
    expect(child.kind).toBe('slot')
    expect(child.visibleBoundProp).toBe('show-actions')
  })

  it('test 12 (D8.3-08): INSTANCE with componentPropertyReferences.mainComponent projects InstanceNode.boundProp (stripped)', () => {
    const instance = makeInstance({
      id: 'i:12',
      name: 'IconBox',
      componentId: '38:4',
      componentPropertyReferences: {
        mainComponent: 'icon-leading-instance#39:111',
      },
    })
    const node = makeComponent([instance])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupForSwap(), issues) as ElementNode
    const child = root.children[0] as InstanceNode
    expect(child.boundProp).toBe('icon-leading-instance')
  })

  it('test 13 (D8.3-09): TEXT with componentPropertyReferences.characters projects TextNode.boundProp AND preserves content', () => {
    const textNode: FigmaNodeBase = {
      id: 't:13',
      name: 'Label',
      type: 'TEXT',
    }
    ;(textNode as unknown as { characters: string }).characters = 'Button Label'
    ;(textNode as unknown as { componentPropertyReferences: Record<string, string> }).componentPropertyReferences = {
      characters: 'label#39:0',
    }
    const node = makeComponent([textNode])
    const issues: Omit<Issue, 'source'>[] = []
    const root = extractTree(node, lookupForSwap(), issues) as ElementNode
    const child = root.children[0] as TextNode
    expect(child.kind).toBe('text')
    // Both content (literal body) and boundProp (attribute form) coexist — RESEARCH A3.
    expect(child.content).toBe('Button Label')
    expect(child.boundProp).toBe('label')
  })

  it('test 14 (Q5 unresolved-component-reference rewording + WR-05): INSTANCE with miss emits Issue citing the actual lookup label/value', () => {
    // Stamps `componentId` to a value that misses BOTH branches of the dual-index lookup.
    const instance: FigmaNodeBase = {
      id: 'i:14',
      name: 'Phantom',
      type: 'INSTANCE',
    }
    ;(instance as unknown as { componentId: string }).componentId = 'unknown-id'
    const node = makeComponent([instance])
    const issues: Omit<Issue, 'source'>[] = []
    extractTree(node, new Map(), issues)
    // Plan-Q5 + WR-05: the label tracks WHICH field of the dual-priority lookup
    // produced the value. Since `componentKey` is absent here and we fell back
    // to `componentId='unknown-id'`, the label is `componentId=`.
    const found = issues.find(
      i =>
        i.severity === 'info'
        && /references unresolvable component \(componentId='unknown-id'\)/.test(i.message),
    )
    expect(found).toBeDefined()
    // Anti-regression: old "unresolved componentKey" wording is gone, and
    // WR-05's misleading `componentKey='<node-id>'` label is gone.
    const oldWordingHit = issues.find(i => /unresolved componentKey/.test(i.message))
    expect(oldWordingHit).toBeUndefined()
    const misleadingLabel = issues.find(i =>
      /references unresolvable component \(componentKey='unknown-id'\)/.test(i.message),
    )
    expect(misleadingLabel).toBeUndefined()
  })

  it('test 15 (WR-01 — componentProperties: null guard): INSTANCE with `componentProperties: null` does not throw', () => {
    // Some legacy Figma adapter paths emit `componentProperties: null` for
    // absent records (mirrors the `meta.key` precedent at
    // `components.ts:42-46`). Previously the `propsRaw !== undefined` guard
    // let `null` through, and `Object.entries(null)` would throw
    // `TypeError: Cannot convert undefined or null to object`. The loose-null
    // (`!= null`) guard handles both `undefined` and `null` uniformly.
    const instance: FigmaNodeBase = {
      id: 'i:15',
      name: 'Button',
      type: 'INSTANCE',
    }
    ;(instance as unknown as { componentId: string }).componentId = '38:4'
    ;(instance as unknown as { componentProperties: null }).componentProperties = null
    const node = makeComponent([instance])
    const issues: Omit<Issue, 'source'>[] = []
    expect(() => extractTree(node, lookupForSwap(), issues)).not.toThrow()
    const root = extractTree(node, lookupForSwap(), issues) as ElementNode
    const child = root.children[0] as InstanceNode
    expect(child.kind).toBe('instance')
    // `overrides` field is conditional-spread; with no entries it is omitted.
    expect(child.overrides).toBeUndefined()
  })

  it('test 16 (WR-05 label tracks componentKey branch): INSTANCE with componentKey miss emits `componentKey=` label', () => {
    // Stamps a `componentKey` hash that misses the lookup — label should be
    // `componentKey=`, not `componentId=`.
    const instance: FigmaNodeBase = {
      id: 'i:16',
      name: 'Phantom',
      type: 'INSTANCE',
    }
    ;(instance as unknown as { componentKey: string }).componentKey = 'unknown-hash-abc'
    const node = makeComponent([instance])
    const issues: Omit<Issue, 'source'>[] = []
    extractTree(node, new Map(), issues)
    const found = issues.find(
      i =>
        i.severity === 'info'
        && /references unresolvable component \(componentKey='unknown-hash-abc'\)/.test(i.message),
    )
    expect(found).toBeDefined()
  })

  it('test 17 (WR-05 label fallback when neither field set): emits `value=` label', () => {
    // Neither componentKey nor componentId set — extracts an empty `compKey`
    // and surfaces the `value=''` fallback label.
    const instance: FigmaNodeBase = {
      id: 'i:17',
      name: 'Phantom',
      type: 'INSTANCE',
    }
    const node = makeComponent([instance])
    const issues: Omit<Issue, 'source'>[] = []
    extractTree(node, new Map(), issues)
    const found = issues.find(
      i =>
        i.severity === 'info'
        && /references unresolvable component \(value=''\)/.test(i.message),
    )
    expect(found).toBeDefined()
  })
})

/**
 * Phase 08.6 Plan 03 — NodeStyle producer.
 *
 * Verifies the 8-field producer wired into `walkNode` with three resolution
 * patterns (RESEARCH §4):
 *
 *   - Pattern F (flat): `boundVariables.itemSpacing.id`,
 *     `boundVariables.paddingTop|Right|Bottom|Left.id`.
 *   - Pattern G (per-edge uniformity): `radius` via
 *     `boundVariables.rectangleCornerRadii.RECTANGLE_*_CORNER_RADIUS.id`,
 *     `borderWidth` via `boundVariables.individualStrokeWeights.BORDER_*_WEIGHT.id`.
 *     All 4 corner-key ids must be present AND identical to yield `{ token }`;
 *     non-uniform → drop + warn-Issue.
 *   - Pattern H (2D-vector): `boundVariables.size.x` for width,
 *     `boundVariables.size.y` for height — independent per-axis bindings.
 *     Partial binding (one axis bound, the other unbound) emits the bound
 *     axis + literal from `absoluteBoundingBox` for the unbound axis with
 *     NO warn-Issue (valid designer intent per RESEARCH §6 Pitfall 8).
 *
 * `borderWidth` is SKIPPED entirely when `strokes.length === 0` (RESEARCH §6
 * Pitfall 3 — moves the strokes-gate out of the meaning filter).
 *
 * Tests call the 4-arg signature `extractTree(node, componentKeyToName,
 * tokenIdLookup, issues)` introduced by Task 2a.
 */
describe('nodeStyle producer — Phase 08.6 (D8.6-03/04/05/06)', () => {
  /** Construct an inline ElementNode-shaped child with arbitrary geometry fields. */
  function makeElement(opts: Record<string, unknown> & { id?: string, name?: string }): FigmaNodeBase {
    const { id = '2:1', name = 'Box', ...rest } = opts
    const node: FigmaNodeBase = { id, name, type: 'FRAME' }
    Object.assign(node as unknown as Record<string, unknown>, rest)
    return node
  }

  /**
   * Helper: extract the first child of the root + cast to ElementNode for style assertions.
   *
   * NOTE — Plan 03 TDD RED: the call below uses the 4-arg signature
   * `extractTree(node, componentKeyToName, tokenIdLookup, issues)` that
   * Task 2a will introduce. Until Task 2a lands, `extractTree` is 3-arg,
   * so the typechecker would reject the extra `tokenIdLookup` slot. The
   * `@ts-expect-error` directive is a temporary scaffold that Task 2a
   * removes (TS will then flag the directive as unused and force its
   * deletion alongside the signature change). This keeps the workspace-
   * wide `pnpm typecheck` pre-commit hook green for the RED commit while
   * preserving the RED behaviour at vitest runtime (the producer isn't
   * wired yet — every it-case below fails on its assertions, EXCEPT
   * Test F1 which trivially passes because `style` is wholly undefined
   * pre-Task 2b).
   */
  function getChildStyle(node: FigmaComponentNode, tokenIdLookup: Map<string, string>, issues: Omit<Issue, 'source'>[]) {
    // @ts-expect-error — Task 2a will widen extractTree to 4-arg; see helper docstring above.
    const root = extractTree(node, new Map(), tokenIdLookup, issues) as ElementNode
    const child = root.children[0] as ElementNode
    return child.style
  }

  it('test A — flat bound padding: boundVariables.paddingTop.id resolves to { token }', () => {
    const child = makeElement({
      id: '2:1',
      name: 'Container',
      paddingTop: null,
      boundVariables: { paddingTop: { type: 'VARIABLE_ALIAS', id: 'VariableID:1' } },
    })
    const node = makeComponent([child])
    const issues: Omit<Issue, 'source'>[] = []
    const tokenIdLookup = new Map([['VariableID:1', 'spacing.l-y']])
    const style = getChildStyle(node, tokenIdLookup, issues)
    expect(style?.padding?.top).toEqual({ token: 'spacing.l-y' })
  })

  it('test B — flat unbound padding literal: paddingTop=8 (no boundVariables) → { value: 8 }', () => {
    const child = makeElement({
      id: '2:1',
      name: 'Container',
      paddingTop: 8,
    })
    const node = makeComponent([child])
    const issues: Omit<Issue, 'source'>[] = []
    const style = getChildStyle(node, new Map(), issues)
    expect(style?.padding?.top).toEqual({ value: 8 })
  })

  it('test C — per-edge uniformity bound radius: all 4 RECTANGLE_*_CORNER_RADIUS keys share an id → { token }', () => {
    const child = makeElement({
      id: '2:1',
      name: 'Button',
      cornerRadius: 8,
      boundVariables: {
        rectangleCornerRadii: {
          RECTANGLE_TOP_LEFT_CORNER_RADIUS: { type: 'VARIABLE_ALIAS', id: 'VariableID:2' },
          RECTANGLE_TOP_RIGHT_CORNER_RADIUS: { type: 'VARIABLE_ALIAS', id: 'VariableID:2' },
          RECTANGLE_BOTTOM_LEFT_CORNER_RADIUS: { type: 'VARIABLE_ALIAS', id: 'VariableID:2' },
          RECTANGLE_BOTTOM_RIGHT_CORNER_RADIUS: { type: 'VARIABLE_ALIAS', id: 'VariableID:2' },
        },
      },
    })
    const node = makeComponent([child])
    const issues: Omit<Issue, 'source'>[] = []
    const tokenIdLookup = new Map([['VariableID:2', 'radius.button']])
    const style = getChildStyle(node, tokenIdLookup, issues)
    expect(style?.radius).toEqual({ token: 'radius.button' })
  })

  it('test D — per-edge NON-uniform radius: 3 corners bind to id A, 1 corner to id B → undefined + warn', () => {
    const child = makeElement({
      id: '2:1',
      name: 'Button',
      cornerRadius: 8,
      boundVariables: {
        rectangleCornerRadii: {
          RECTANGLE_TOP_LEFT_CORNER_RADIUS: { type: 'VARIABLE_ALIAS', id: 'VariableID:2' },
          RECTANGLE_TOP_RIGHT_CORNER_RADIUS: { type: 'VARIABLE_ALIAS', id: 'VariableID:2' },
          RECTANGLE_BOTTOM_LEFT_CORNER_RADIUS: { type: 'VARIABLE_ALIAS', id: 'VariableID:2' },
          RECTANGLE_BOTTOM_RIGHT_CORNER_RADIUS: { type: 'VARIABLE_ALIAS', id: 'VariableID:3' },
        },
      },
    })
    const node = makeComponent([child])
    const issues: Omit<Issue, 'source'>[] = []
    const tokenIdLookup = new Map([
      ['VariableID:2', 'radius.button'],
      ['VariableID:3', 'radius.other'],
    ])
    const style = getChildStyle(node, tokenIdLookup, issues)
    expect(style?.radius).toBeUndefined()
    // Exactly one warn-Issue for the non-uniform corner-binding.
    const nonUniformIssues = issues.filter(i => /non-uniform per-edge rectangleCornerRadii/.test(i.message))
    expect(nonUniformIssues).toHaveLength(1)
    expect(nonUniformIssues[0]?.severity).toBe('warn')
  })

  it('test E — 2D-vector size.x bound, size.y unbound (partial binding): width={token}, height={value}, NO warn', () => {
    const child = makeElement({
      id: '2:1',
      name: 'Icon',
      layoutSizingHorizontal: 'FIXED',
      layoutSizingVertical: 'FIXED',
      absoluteBoundingBox: { width: 24, height: 24 },
      boundVariables: {
        size: { x: { type: 'VARIABLE_ALIAS', id: 'VariableID:4' } },
      },
    })
    const node = makeComponent([child])
    const issues: Omit<Issue, 'source'>[] = []
    const tokenIdLookup = new Map([['VariableID:4', 'icon.size.24']])
    const style = getChildStyle(node, tokenIdLookup, issues)
    expect(style?.size?.width).toEqual({ token: 'icon.size.24' })
    expect(style?.size?.height).toEqual({ value: 24 })
    // Partial binding is valid designer intent — NO warn-Issue should fire.
    expect(issues).toHaveLength(0)
  })

  it('test F1 — borderWidth strokes gate: strokes=[] suppresses borderWidth even with all 4 border edges bound', () => {
    const child = makeElement({
      id: '2:1',
      name: 'Card',
      strokes: [],
      strokeWeight: 1,
      boundVariables: {
        individualStrokeWeights: {
          BORDER_TOP_WEIGHT: { type: 'VARIABLE_ALIAS', id: 'VariableID:5' },
          BORDER_RIGHT_WEIGHT: { type: 'VARIABLE_ALIAS', id: 'VariableID:5' },
          BORDER_BOTTOM_WEIGHT: { type: 'VARIABLE_ALIAS', id: 'VariableID:5' },
          BORDER_LEFT_WEIGHT: { type: 'VARIABLE_ALIAS', id: 'VariableID:5' },
        },
      },
    })
    const node = makeComponent([child])
    const issues: Omit<Issue, 'source'>[] = []
    const tokenIdLookup = new Map([['VariableID:5', 'border.width.s']])
    const style = getChildStyle(node, tokenIdLookup, issues)
    expect(style?.borderWidth).toBeUndefined()
  })

  it('test F2 — borderWidth strokes gate: strokes=[SOLID] + uniform binding → { token }', () => {
    const child = makeElement({
      id: '2:1',
      name: 'Card',
      strokes: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }],
      strokeWeight: 1,
      boundVariables: {
        individualStrokeWeights: {
          BORDER_TOP_WEIGHT: { type: 'VARIABLE_ALIAS', id: 'VariableID:5' },
          BORDER_RIGHT_WEIGHT: { type: 'VARIABLE_ALIAS', id: 'VariableID:5' },
          BORDER_BOTTOM_WEIGHT: { type: 'VARIABLE_ALIAS', id: 'VariableID:5' },
          BORDER_LEFT_WEIGHT: { type: 'VARIABLE_ALIAS', id: 'VariableID:5' },
        },
      },
    })
    const node = makeComponent([child])
    const issues: Omit<Issue, 'source'>[] = []
    const tokenIdLookup = new Map([['VariableID:5', 'border.width.s']])
    const style = getChildStyle(node, tokenIdLookup, issues)
    expect(style?.borderWidth).toEqual({ token: 'border.width.s' })
  })

  it('test G — enum mapping: layoutMode/primary/counter map to flow/justify/align', () => {
    const child = makeElement({
      id: '2:1',
      name: 'Row',
      layoutMode: 'HORIZONTAL',
      primaryAxisAlignItems: 'CENTER',
      counterAxisAlignItems: 'BASELINE',
    })
    const node = makeComponent([child])
    const issues: Omit<Issue, 'source'>[] = []
    const style = getChildStyle(node, new Map(), issues)
    expect(style?.flow).toBe('row')
    expect(style?.justify).toBe('center')
    expect(style?.align).toBe('baseline')
  })
})
