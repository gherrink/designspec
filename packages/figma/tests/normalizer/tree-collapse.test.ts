/**
 * Phase 08.2 / ADR-0010 D10-05 — collapseTree unit tests.
 *
 * Covers D-12 (purity), D-13 (variant-union rule), D-14 (collapsibility
 * predicate including veto-only shouldKeep), D-15 (collapse semantics +
 * root-never-collapses invariant), D-16 (default knobs), D-17 (NodeStyle
 * meaning filter against FIGMA_LAYOUT_DEFAULTS).
 *
 * Test-fixture style: hand-built minimal `Component` literals. The figma
 * extractor (Plan 02) and full pipeline are NOT exercised here — this file
 * is a unit-test for the pure `collapseTree` function in isolation.
 */

import type { Component, ElementNode, TextNode, TreeNode } from '@designspec/core'
import { describe, expect, it } from 'vitest'
import { collapseTree, resolveTreeOptions } from '../../src/normalizer/tree.js'

// ---------------------------------------------------------------------------
// Helpers — keep test bodies focused on the SUT's contract, not on Component
// boilerplate (every Component carries `id`/`source`/`props`/`slots`/`tokensUsed`/
// `variants`/`notes` per the Phase 8.2 IR — none of which the collapse pass
// reads).
// ---------------------------------------------------------------------------

let __nodeCounter = 0
function freshId(): string {
  __nodeCounter += 1
  return `1:${__nodeCounter}`
}

function el(name: string, children: TreeNode[] = [], extra: Partial<ElementNode> = {}): ElementNode {
  return {
    kind: 'element',
    id: extra.id ?? freshId(),
    name,
    children,
    ...(extra.style !== undefined ? { style: extra.style } : {}),
    ...(extra.tokens !== undefined ? { tokens: extra.tokens } : {}),
  }
}

function text(name: string, extra: Partial<TextNode> = {}): TextNode {
  return {
    kind: 'text',
    id: extra.id ?? freshId(),
    name,
    ...(extra.content !== undefined ? { content: extra.content } : {}),
    ...(extra.boundProp !== undefined ? { boundProp: extra.boundProp } : {}),
  }
}

function makeComponent(tree: TreeNode, overrides: Partial<Component> = {}): Component {
  return {
    id: 'C-TEST',
    name: 'TestComponent',
    source: { figmaKey: 'F-TEST', figmaName: 'TestComponent', nodeId: '1:0' },
    props: [],
    slots: [],
    tokensUsed: [],
    variants: null,
    notes: [],
    tree,
    ...overrides,
  }
}

// ===========================================================================
// D-14 collapse rules
// ===========================================================================

describe('collapseTree — D-14 collapse rules', () => {
  it('test 1 (D-14): single-child wrapper with auto-name + no tokens + empty NodeStyle → COLLAPSED (child replaces parent)', () => {
    const card = el('Card')
    const wrapper = el('Frame 12', [card])
    const component = makeComponent(wrapper)

    const { component: out } = collapseTree(component, undefined)

    expect(out.tree.kind).toBe('element')
    expect(out.tree.name).toBe('Card')
  })

  it('test 2 (D-14): named frame survives collapse when keepNamedFrames=true (default)', () => {
    const child = el('Child')
    const wrapper = el('HeroBlock', [child])
    const component = makeComponent(wrapper)

    const { component: out } = collapseTree(component, undefined)

    expect(out.tree.name).toBe('HeroBlock')
    expect(out.tree.kind).toBe('element')
    expect((out.tree as ElementNode).children).toHaveLength(1)
    expect((out.tree as ElementNode).children[0]!.name).toBe('Child')
  })

  it('test 3 (D-14 partial): node with tokens attached is NEVER collapsed', () => {
    const child = el('Card')
    const wrapper = el('Frame 12', [child], {
      tokens: [{ property: 'background', tokenName: 'color.surface' }],
    })
    const component = makeComponent(wrapper)

    const { component: out } = collapseTree(component, undefined)

    expect(out.tree.name).toBe('Frame 12')
    expect((out.tree as ElementNode).tokens).toEqual([
      { property: 'background', tokenName: 'color.surface' },
    ])
  })

  it('test 4 (D-14 partial): node with non-empty NodeStyle (post-meaning-filter) is KEPT', () => {
    const child = el('Card')
    const wrapper = el('Frame 12', [child], {
      style: { flow: 'row' },
    })
    const component = makeComponent(wrapper)

    const { component: out } = collapseTree(component, undefined)

    expect(out.tree.name).toBe('Frame 12')
    expect((out.tree as ElementNode).style).toEqual({ flow: 'row' })
  })

  it('test 5 (D-14): TextNode is NEVER collapsed even if otherwise eligible', () => {
    // Build a wrapper whose single child is a TextNode named like an auto-name —
    // text nodes are leaves with no children/tokens/style, and would superficially
    // look "collapsible," but D-14 explicitly excludes non-element kinds.
    const txt = text('Frame 5', { content: 'Hi' })
    const wrapper = el('Outer', [txt], { style: { flow: 'row' } })
    const component = makeComponent(wrapper)

    const { component: out } = collapseTree(component, undefined)

    // The text node survives recursion intact.
    expect(out.tree.kind).toBe('element')
    const children = (out.tree as ElementNode).children
    expect(children).toHaveLength(1)
    expect(children[0]!.kind).toBe('text')
    expect(children[0]!.name).toBe('Frame 5')
  })

  it('test 6 (D-15): zero-child collapsible element is REMOVED entirely', () => {
    const eligibleEmpty = el('Frame 7') // zero children, no tokens, no style, auto-name
    const survivor = el('Card')
    // Root has TWO children — root is meaningful (>1 child) so it stays.
    const root = el('Root', [eligibleEmpty, survivor], { style: { flow: 'row' } })
    const component = makeComponent(root)

    const { component: out } = collapseTree(component, undefined)

    expect(out.tree.kind).toBe('element')
    const remaining = (out.tree as ElementNode).children
    expect(remaining).toHaveLength(1)
    expect(remaining[0]!.name).toBe('Card')
  })

  it('test 7 (D-15): ROOT element is NEVER collapsed', () => {
    // The root would otherwise be eligible: auto-name, no tokens, no style, 0 children.
    // D-15: root is preserved as-is.
    const root = el('Frame 1')
    const component = makeComponent(root)

    const { component: out } = collapseTree(component, undefined)

    expect(out.tree.kind).toBe('element')
    expect(out.tree.name).toBe('Frame 1')
    expect((out.tree as ElementNode).children).toHaveLength(0)
  })
})

// ===========================================================================
// D-13 variant-union rule
// ===========================================================================

describe('collapseTree — D-13 variant-union rule', () => {
  it('test 8 (D-13 variant-union): a wrapper that is meaningful in variant A but empty in variant B is KEPT in BOTH variants — phantom structural diff prevented', () => {
    // Construct: default tree has Wrapper -> Card. Wrapper has no style/tokens
    // and is auto-named — would normally collapse. BUT one variant entry
    // declares the same Wrapper with a meaningful style — so the union view
    // marks Wrapper as meaningful, and collapse is suppressed in BOTH views.
    const wrapperId = '1:wrapper'

    const defaultCard = el('Card')
    const defaultWrapper = el('Frame 5', [defaultCard], { id: wrapperId })

    // Variant A reuses the same wrapper id but adds a meaningful style.
    const variantWrapperA: ElementNode = {
      kind: 'element',
      id: wrapperId,
      name: 'Frame 5',
      style: { flow: 'row' }, // meaningful — survives meaning filter
      children: [el('Card')],
    }

    const component = makeComponent(defaultWrapper, {
      variants: {
        axes: [{ name: 'size', values: ['m', 'l'], default: 'm' }],
        entries: {
          'size=l': { tree: variantWrapperA },
        },
      },
    })

    const { component: out } = collapseTree(component, undefined)

    // Default tree's Wrapper survives collapse despite being "empty" here,
    // because variant A makes it meaningful.
    expect(out.tree.kind).toBe('element')
    expect(out.tree.name).toBe('Frame 5')
    expect((out.tree as ElementNode).children).toHaveLength(1)
    expect((out.tree as ElementNode).children[0]!.name).toBe('Card')
  })
})

// ===========================================================================
// D-16 defaults
// ===========================================================================

describe('collapseTree — D-16 default knob values', () => {
  it('test 9 (D-16 defaults): resolveTreeOptions(undefined) → { collapseSingleChildWrappers: true, keepNamedFrames: true, minMeaningfulStyles: 1, shouldKeep: undefined }', () => {
    const resolved = resolveTreeOptions(undefined)
    expect(resolved).toEqual({
      collapseSingleChildWrappers: true,
      keepNamedFrames: true,
      minMeaningfulStyles: 1,
      shouldKeep: undefined,
    })
  })
})

// ===========================================================================
// D-14 veto-only shouldKeep contract
// ===========================================================================

describe('collapseTree — D-14 veto-only shouldKeep', () => {
  it('test 10 (D-14 veto-only shouldKeep): shouldKeep=()=>true on a would-be-collapsed node FORCES keep — node survives', () => {
    const card = el('Card')
    const wrapper = el('Frame 12', [card])
    const component = makeComponent(wrapper)

    const { component: out, issues } = collapseTree(component, {
      shouldKeep: () => true,
    })

    // Wrapper survives because shouldKeep vetoed the collapse decision.
    expect(out.tree.name).toBe('Frame 12')
    expect((out.tree as ElementNode).children[0]!.name).toBe('Card')
    // No info Issue is emitted — the veto is silent.
    expect(issues).toEqual([])
  })

  it('test 11 (D-14 veto-only shouldKeep): shouldKeep=()=>false defers to declarative — node still collapses (false means \'no opinion\', not \'force collapse\')', () => {
    const card = el('Card')
    const wrapper = el('Frame 12', [card])
    const component = makeComponent(wrapper)

    const { component: out } = collapseTree(component, {
      shouldKeep: () => false,
    })

    // Wrapper still collapses — false is "defer to declarative", and the
    // declarative answer is "collapse".
    expect(out.tree.name).toBe('Card')
  })
})

// ===========================================================================
// D-17 meaning filter (FIGMA_LAYOUT_DEFAULTS)
// ===========================================================================

describe('collapseTree — D-17 NodeStyle meaning filter', () => {
  it('test 12 (D-17 meaning filter): NodeStyle.gap = literal 0 is DROPPED (matches FIGMA_LAYOUT_DEFAULTS.itemSpacing=0); gap = literal 8 is KEPT', () => {
    // Wrapper with gap=0: literal-0 matches default → meaning filter strips
    // it → wrapper has empty style → wrapper collapses.
    const card1 = el('Card')
    const wrapperZeroGap = el('Frame 12', [card1], {
      style: { gap: { value: 0 } },
    })
    const component1 = makeComponent(wrapperZeroGap)
    const { component: out1 } = collapseTree(component1, undefined)
    expect(out1.tree.name).toBe('Card')

    // Wrapper with gap=8: meaningful → wrapper survives.
    const card2 = el('Card')
    const wrapperEightGap = el('Frame 12', [card2], {
      style: { gap: { value: 8 } },
    })
    const component2 = makeComponent(wrapperEightGap)
    const { component: out2 } = collapseTree(component2, undefined)
    expect(out2.tree.name).toBe('Frame 12')
    expect((out2.tree as ElementNode).style).toEqual({ gap: { value: 8 } })
  })

  it('test 13 (D-17 meaning filter): NodeStyle.flow=undefined when layoutMode=\'NONE\' (default) — wrapper collapses; flow=\'row\' when layoutMode=\'HORIZONTAL\' — wrapper survives', () => {
    // No flow set → meaning filter strips → wrapper collapses.
    const c1 = el('Card')
    const w1 = el('Frame 5', [c1])
    const { component: o1 } = collapseTree(makeComponent(w1), undefined)
    expect(o1.tree.name).toBe('Card')

    // flow='row' set → meaningful → survives.
    const c2 = el('Card')
    const w2 = el('Frame 5', [c2], { style: { flow: 'row' } })
    const { component: o2 } = collapseTree(makeComponent(w2), undefined)
    expect(o2.tree.name).toBe('Frame 5')
  })

  it('test 14 (Pitfall 2): node with no `itemSpacing` field at all (absent !== 0 numerically) is treated as gap=0 → DROPPED', () => {
    // Wrapper has style={} — gap is absent. Per Pitfall 2, absent === default.
    // Empty NodeStyle → no meaningful keys → wrapper collapses.
    const card = el('Card')
    const wrapper = el('Frame 12', [card], { style: {} })
    const component = makeComponent(wrapper)

    const { component: out } = collapseTree(component, undefined)

    expect(out.tree.name).toBe('Card')
  })

  // Phase 08.6 / SPEC REQ-3 — borderWidth meaning-filter cases (a-e).
  // The producer (Plan 03 buildNodeStyle) gates on strokes.length > 0 before
  // emitting `borderWidth`, so case (a) is handled implicitly by absence; the
  // filter only needs to drop `{ value: 0 }` and preserve everything else
  // (designer intent — departs slightly from Figma's documented strokeWeight
  // default of 1, per RESEARCH §6 Pitfall 3).

  it('test 14a (D-17 meaning filter / SPEC REQ-3): borderWidth = absent → noop (regression guard; producer-side strokes-gate already skipped emission)', () => {
    // Designer-named frame so the wrapper survives collapse independent of
    // meaning-filter behavior; we just want to assert NO borderWidth key
    // appears on the post-filter NodeStyle.
    const child = el('Card')
    const wrapper = el('NamedFrame', [child], {
      style: { flow: 'row' },
    })
    const { component: out } = collapseTree(makeComponent(wrapper), undefined)

    expect(out.tree.name).toBe('NamedFrame')
    const style = (out.tree as ElementNode).style
    expect(style).toBeDefined()
    expect(style).not.toHaveProperty('borderWidth')
  })

  it('test 14b (D-17 meaning filter / SPEC REQ-3): borderWidth = { value: 0 } is DROPPED (matches FIGMA_LAYOUT_DEFAULTS.strokeWeight=0)', () => {
    // Wrapper with borderWidth=0 only: literal-0 matches default → meaning
    // filter strips → wrapper has empty style → wrapper collapses (auto-name).
    const card = el('Card')
    const wrapperZero = el('Frame 12', [card], {
      style: { borderWidth: { value: 0 } },
    })
    const { component: out } = collapseTree(makeComponent(wrapperZero), undefined)
    expect(out.tree.name).toBe('Card')

    // Designer-named wrapper survives collapse; assert borderWidth=0 stripped
    // from its style even though the node itself stays.
    const card2 = el('Card')
    const wrapperZeroNamed = el('NamedFrame', [card2], {
      style: { borderWidth: { value: 0 } },
    })
    const { component: out2 } = collapseTree(makeComponent(wrapperZeroNamed), undefined)
    expect(out2.tree.name).toBe('NamedFrame')
    const style2 = (out2.tree as ElementNode).style
    // Either style is undefined (every key reduced to default) or it exists
    // without borderWidth.
    if (style2 !== undefined)
      expect(style2).not.toHaveProperty('borderWidth')
  })

  it('test 14c (D-17 meaning filter / SPEC REQ-3): borderWidth = { value: 1 } is PRESERVED (designer intent; producer gates strokes.length>0 upstream)', () => {
    const card = el('Card')
    const wrapper = el('Frame 12', [card], {
      style: { borderWidth: { value: 1 } },
    })
    const { component: out } = collapseTree(makeComponent(wrapper), undefined)

    // borderWidth=1 is meaningful → wrapper survives collapse.
    expect(out.tree.name).toBe('Frame 12')
    expect((out.tree as ElementNode).style).toEqual({ borderWidth: { value: 1 } })
  })

  it('test 14d (D-17 meaning filter / SPEC REQ-3): borderWidth = { value: 2 } is PRESERVED', () => {
    const card = el('Card')
    const wrapper = el('Frame 12', [card], {
      style: { borderWidth: { value: 2 } },
    })
    const { component: out } = collapseTree(makeComponent(wrapper), undefined)

    expect(out.tree.name).toBe('Frame 12')
    expect((out.tree as ElementNode).style).toEqual({ borderWidth: { value: 2 } })
  })

  it('test 14e (D-17 meaning filter / SPEC REQ-3): borderWidth = { token: "border.width.s" } is ALWAYS PRESERVED', () => {
    const card = el('Card')
    const wrapper = el('Frame 12', [card], {
      style: { borderWidth: { token: 'border.width.s' } },
    })
    const { component: out } = collapseTree(makeComponent(wrapper), undefined)

    expect(out.tree.name).toBe('Frame 12')
    expect((out.tree as ElementNode).style).toEqual({
      borderWidth: { token: 'border.width.s' },
    })
  })
})

// ===========================================================================
// D-12 purity
// ===========================================================================

describe('collapseTree — D-12 / D-53 purity', () => {
  it('test 15 (D-12 purity / D-53): collapseTree(component, opts) called twice with same inputs returns deeply-equal outputs; input is NOT mutated', () => {
    const card = el('Card')
    const wrapper = el('Frame 12', [card])
    const component = makeComponent(wrapper)
    const componentSnapshot = JSON.parse(JSON.stringify(component))

    const { component: out1 } = collapseTree(component, undefined)
    const { component: out2 } = collapseTree(component, undefined)

    // Same inputs → deeply equal outputs (deterministic; pure).
    expect(out1).toEqual(out2)

    // Input not mutated (D-53 — pure render-function boundary).
    expect(component).toEqual(componentSnapshot)

    // Outputs are not the same reference as the input (collapseTree returned
    // a NEW Component object with a NEW tree).
    expect(out1).not.toBe(component)
    expect(out1.tree).not.toBe(component.tree)
  })
})

// ===========================================================================
// D-12 minMeaningfulStyles knob
// ===========================================================================

describe('collapseTree — D-12 minMeaningfulStyles knob', () => {
  it('test 16 (D-12 minMeaningfulStyles=2): a node with only ONE meaningful style key is collapsed; with TWO is kept', () => {
    // ONE meaningful style key (flow='row'): with minMeaningfulStyles=2, this
    // is BELOW the floor → wrapper collapses.
    const c1 = el('Card')
    const w1 = el('Frame 5', [c1], { style: { flow: 'row' } })
    const { component: o1 } = collapseTree(makeComponent(w1), { minMeaningfulStyles: 2 })
    expect(o1.tree.name).toBe('Card')

    // TWO meaningful style keys: AT the floor → wrapper survives.
    const c2 = el('Card')
    const w2 = el('Frame 5', [c2], {
      style: {
        flow: 'row',
        gap: { value: 8 },
      },
    })
    const { component: o2 } = collapseTree(makeComponent(w2), { minMeaningfulStyles: 2 })
    expect(o2.tree.name).toBe('Frame 5')
    expect((o2.tree as ElementNode).style).toEqual({ flow: 'row', gap: { value: 8 } })
  })
})
