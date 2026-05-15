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
