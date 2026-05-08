import type { Ir } from '@designspec/core'
import { describe, expect, it } from 'vitest'
import { stripForEmit } from '../../src/frontmatter/stripForEmit.js'
import { emptyIr } from '../fixtures/ir/empty-ir.js'
import { singleButtonWithNotes } from '../fixtures/ir/single-button-with-notes.js'
import { singleButton } from '../fixtures/ir/single-button.js'
import { slotWithNodeId } from '../fixtures/ir/slot-with-nodeid.js'
import { withPulledAt } from '../fixtures/ir/with-pulledat.js'

describe('stripForEmit (D5-11, T-5-01)', () => {
  it('test 1 — drops source.pulledAt / fileName / designspecVersion', () => {
    const r = stripForEmit(withPulledAt)
    expect(Object.keys(r.source).sort()).toEqual(['fileId', 'fileVersion'])
    expect((r.source as any).pulledAt).toBeUndefined()
    expect((r.source as any).fileName).toBeUndefined()
    expect((r.source as any).designspecVersion).toBeUndefined()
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
