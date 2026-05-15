import type { Ir } from '@designspec/core'
import { describe, expect, it } from 'vitest'
import { stripForEmit } from '../../src/frontmatter/stripForEmit.js'
import { emptyIr } from '../fixtures/ir/empty-ir.js'
import { singleButtonWithNotes } from '../fixtures/ir/single-button-with-notes.js'
import { singleButton } from '../fixtures/ir/single-button.js'
import { slotWithNodeId } from '../fixtures/ir/slot-with-nodeid.js'
import { withPulledAt } from '../fixtures/ir/with-pulledat.js'

describe('stripForEmit (D5-11, T-5-01)', () => {
  // D8-30 / Phase 8 RESEARCH.md Pitfall 1: this test INVERTS its
  // designspecVersion assertion. Pre-Phase-8 the field was dropped; from
  // Phase 8 onward it flows through to the Source body section (D8-19).
  // pulledAt / fileName assertions stay correct.
  it('test 1 — drops source.pulledAt / fileName; keeps designspecVersion (D8-30)', () => {
    const r = stripForEmit(withPulledAt)
    expect(Object.keys(r.source).sort()).toEqual(['designspecVersion', 'fileId', 'fileVersion'])
    expect((r.source as any).pulledAt).toBeUndefined()
    expect((r.source as any).fileName).toBeUndefined()
    // D8-30: SerializableIrSource.designspecVersion is typed; the body Source
    // section (D8-19, Plan 06) reads this value verbatim.
    expect(r.source.designspecVersion).toBe('0.1.0')
  })
  it('test 2 — strips Slot.nodeId from every slot', () => {
    const r = stripForEmit(slotWithNodeId)
    for (const c of r.components) {
      for (const s of c.slots) {
        expect((s as any).nodeId).toBeUndefined()
        expect(Object.keys(s)).not.toContain('nodeId')
      }
    }
  })
  it('test 3 — sorts props by name ASCII', () => {
    const r = stripForEmit(singleButton)
    const button = r.components.find(c => c.name === 'Button')!
    expect(button.props.map(p => p.name)).toEqual(['disabled', 'icon', 'label'])
  })
  it('test 4 — sorts slots by name ASCII', () => {
    const ir = structuredClone(singleButton) as unknown as Ir
    const button = ir.components.find(c => c.name === 'Button')!
    button.slots.push({ name: 'apple', preferredComponents: [], hasDefaultContent: false })
    button.slots.push({ name: 'zebra', preferredComponents: [], hasDefaultContent: false })
    const r = stripForEmit(ir)
    const out = r.components.find(c => c.name === 'Button')!
    expect(out.slots.map(s => s.name)).toEqual(['apple', 'content', 'zebra'])
  })
  it('test 5 — sorts tokensUsed by (property, tokenName) ASCII', () => {
    const ir = structuredClone(singleButton) as unknown as Ir
    const button = ir.components.find(c => c.name === 'Button')!
    button.tokensUsed = [
      { property: 'background', tokenName: 'color.brand.secondary' },
      { property: 'background', tokenName: 'color.brand.primary' },
      { property: 'border', tokenName: 'color.border.default' },
    ]
    const r = stripForEmit(ir)
    const out = r.components.find(c => c.name === 'Button')!
    expect(out.tokensUsed).toEqual([
      { property: 'background', tokenName: 'color.brand.primary' },
      { property: 'background', tokenName: 'color.brand.secondary' },
      { property: 'border', tokenName: 'color.border.default' },
    ])
  })
  it('test 6 — preserves VariantMatrix axes[].values order verbatim (NO sort)', () => {
    const r = stripForEmit(singleButton)
    const button = r.components.find(c => c.name === 'Button')!
    expect(button.variants?.axes[0]?.values).toEqual(['primary', 'secondary'])
  })
  it('test 7 — preserves Component.notes order verbatim (NO sort)', () => {
    const r = stripForEmit(singleButtonWithNotes)
    expect(r.components[0]!.notes[0]).toMatch(/^Zebra:/)
    expect(r.components[0]!.notes[1]).toMatch(/^Apple:/)
    expect(r.components[0]!.notes[2]).toMatch(/^Mango:/)
  })
  it('test 8 — does not mutate input ir', () => {
    const originalPropsRef = singleButton.components[0]!.props
    const originalNodeId = singleButton.components[0]!.slots[0]!.nodeId
    stripForEmit(singleButton)
    expect(singleButton.components[0]!.props).toBe(originalPropsRef)
    expect(singleButton.components[0]!.slots[0]!.nodeId).toBe(originalNodeId)
  })
  it('test 9 — preserves variants: null when Component.variants is null', () => {
    const r = stripForEmit(singleButton)
    const iconStar = r.components.find(c => c.name === 'IconStar')!
    expect(iconStar.variants).toBeNull()
  })
  it('test 10 — empty IR yields { source, components: [] }', () => {
    const r = stripForEmit(emptyIr)
    expect(r.components).toEqual([])
    expect(r.source.fileId).toBe('fixture-empty')
  })
})

// Phase 08.2 / Plan 04 (D-01, D-32): the legacy `composition (D8-04 strip side)`
// describe block is REMOVED. `Component.composition: string[]` was removed
// from the IR; stripForEmit no longer materializes a `composition` field on
// SerializableComponent and no longer pre-sorts one. The frontmatter
// `composition:` array is derived in `render.ts` `buildFrontmatterValue` by
// walking `component.tree` and collecting `InstanceNode.componentName` values
// (alpha sort AFTER dedup; D-32 / RESEARCH Pitfall 5). The dedup + alpha-sort
// behavior is exercised at the consumer boundary by `tests/render.test.ts`
// test 21 (composition emitted in YAML when populated).

describe('tree propagation (Plan 05 D-01 / D-35)', () => {
  it('preserves Component.tree verbatim through stripForEmit', () => {
    const r = stripForEmit(singleButton)
    const button = r.components.find(c => c.name === 'Button')!
    // Tree shape is preserved (Omit<Component, 'slots'> propagates `tree`
    // automatically; stripForEmit does not touch it).
    expect(button.tree).toBeDefined()
    expect(button.tree.kind).toBe('element')
    expect(button.tree.name).toBe('Button')
  })
  it('preserves atomic-shape tree on the IconStar / IconArrow leaves', () => {
    const r = stripForEmit(singleButton)
    const iconStar = r.components.find(c => c.name === 'IconStar')!
    const iconArrow = r.components.find(c => c.name === 'IconArrow')!
    // Atomic empty-children root per Pitfall 6 — both icons.
    expect(iconStar.tree.kind).toBe('element')
    expect(iconArrow.tree.kind).toBe('element')
    if (iconStar.tree.kind === 'element')
      expect(iconStar.tree.children).toEqual([])
    if (iconArrow.tree.kind === 'element')
      expect(iconArrow.tree.children).toEqual([])
  })
})
