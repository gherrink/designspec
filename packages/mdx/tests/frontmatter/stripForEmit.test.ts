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
    // RED-phase cast-through-unknown so the file typechecks before Task 3 lands
    // the SerializableIrSource.designspecVersion field (D8-30). GREEN code path
    // exercises the typed access via r.source.designspecVersion.
    expect((r.source as unknown as { designspecVersion?: string }).designspecVersion).toBe('0.1.0')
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

describe('composition (D8-04 strip side)', () => {
  it('test 1 — sorts Component.composition alphabetically (ASCII)', () => {
    const ir = structuredClone(singleButton) as unknown as Ir
    const button = ir.components.find(c => c.name === 'Button')!
    button.composition = ['Zebra', 'Apple', 'Mango']
    const r = stripForEmit(ir)
    const out = r.components.find(c => c.name === 'Button')!
    expect((out as any).composition).toEqual(['Apple', 'Mango', 'Zebra'])
  })
  it('test 2 — preserves an explicitly empty composition: []', () => {
    const ir = structuredClone(singleButton) as unknown as Ir
    const button = ir.components.find(c => c.name === 'Button')!
    button.composition = []
    const r = stripForEmit(ir)
    const out = r.components.find(c => c.name === 'Button')!
    expect((out as any).composition).toEqual([])
  })
  it('test 3 — defaults to [] when an IR fixture (legacy) omits composition', () => {
    // Simulate a legacy producer that left composition undefined.
    const ir = structuredClone(withPulledAt) as unknown as Ir
    delete (ir.components[0] as unknown as Record<string, unknown>).composition
    const r = stripForEmit(ir)
    const out = r.components[0]!
    expect((out as any).composition).toEqual([])
  })
  it('test 4 — does not mutate input composition array reference', () => {
    const ir = structuredClone(singleButton) as unknown as Ir
    const button = ir.components.find(c => c.name === 'Button')!
    button.composition = ['Zebra', 'Apple']
    const originalRef = button.composition
    stripForEmit(ir)
    // Input is untouched (no sort in place).
    expect(originalRef).toEqual(['Zebra', 'Apple'])
  })
})
