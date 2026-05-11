import type { SerializableComponent, SerializableSlot } from '../../src/frontmatter/stripForEmit.js'
import { describe, expect, it } from 'vitest'
import { renderSchematic } from '../../src/body/schematic.js'

/**
 * GREEN coverage for D8-20..D8-26 (schematic XML-DSL serializer).
 *
 * Converted from Plan 03's `it.todo` Wave 0 scaffold; assertions follow the
 * inline `// Input: ... Expect: ...` comments verbatim.
 *
 * Analog: packages/mdx/tests/body/tables.test.ts (numbered `it` cases, no
 * setup, pure-function input → string output → string assertions).
 */

/**
 * Build a SerializableComponent with sane defaults — lets each `it` block
 * focus on the field that matters.
 */
function makeComponent(overrides: Partial<SerializableComponent> = {}): SerializableComponent {
  return {
    id: 'c1',
    name: 'Button',
    source: { figmaKey: 'k', figmaName: 'Button', nodeId: '1:2' },
    props: [],
    slots: [],
    tokensUsed: [],
    variants: null,
    notes: [],
    // Phase 8 D8-04: SerializableComponent.composition narrowed to required
    // string[] by Plan 04 (stripForEmit.ts) — default to empty here.
    composition: [],
    ...overrides,
  }
}

function makeSlot(overrides: Partial<SerializableSlot> = {}): SerializableSlot {
  return {
    name: 'content',
    preferredComponents: [],
    hasDefaultContent: false,
    ...overrides,
  }
}

describe('renderSchematic (D8-20..D8-26)', () => {
  // Attribute disambiguation rules — D8-22 (first match wins)
  it('test 1 — boolean prop emits `name?` (no `=`)', () => {
    const out = renderSchematic(
      makeComponent({
        props: [{ kind: 'boolean', name: 'disabled', default: false }],
      }),
      [],
    )
    expect(out).toContain('disabled?')
    expect(out).not.toContain('disabled=')
    expect(out).not.toContain('disabled?=')
  })

  it('test 2 — instance-swap prop emits `name="<Comp1|Comp2>"`', () => {
    const out = renderSchematic(
      makeComponent({
        props: [{ kind: 'instanceSwap', name: 'icon', allowedComponents: ['IconStar', 'IconArrow'] }],
      }),
      [],
    )
    expect(out).toContain('icon="<IconStar|IconArrow>"')
  })

  it('test 3 — variant axis emits `name="a|b|c"`', () => {
    const out = renderSchematic(
      makeComponent({
        variants: {
          axes: [{ name: 'tone', values: ['primary', 'secondary'] }],
          entries: {},
        },
      }),
      [],
    )
    expect(out).toContain('tone="primary|secondary"')
  })

  // Text prop default escaping — D8-23
  it('test 4 — text prop with safe default `Click me` emits `name="Click me"`', () => {
    const out = renderSchematic(
      makeComponent({
        props: [{ kind: 'text', name: 'label', default: 'Click me' }],
      }),
      [],
    )
    expect(out).toContain('label="Click me"')
  })

  it('test 5 — text prop default containing `|` emits `name=""` (table-canonical only)', () => {
    // Covers `|`, `<`, `>`, `&` per D8-23 — each unsafe char emits empty.
    for (const unsafe of ['a|b', 'a<b', 'a>b', 'a&b']) {
      const out = renderSchematic(
        makeComponent({
          props: [{ kind: 'text', name: 'label', default: unsafe }],
        }),
        [],
      )
      expect(out).toContain('label=""')
      expect(out).not.toContain(`label="${unsafe}"`)
    }
  })

  it('test 6 — text prop default containing `"` emits `name="&quot;..."`', () => {
    const out = renderSchematic(
      makeComponent({
        props: [{ kind: 'text', name: 'label', default: 'say "hi"' }],
      }),
      [],
    )
    expect(out).toContain('label="say &quot;hi&quot;"')
  })

  // Composition leaves — D8-24
  it('test 7 — composition leaves sort alphabetically (input [Zebra, Apple] → emit Apple before Zebra)', () => {
    const out = renderSchematic(makeComponent(), ['Zebra', 'Apple'])
    expect(out.indexOf('<Apple />')).toBeGreaterThanOrEqual(0)
    expect(out.indexOf('<Zebra />')).toBeGreaterThanOrEqual(0)
    expect(out.indexOf('<Apple />')).toBeLessThan(out.indexOf('<Zebra />'))
  })

  // Slot rendering — D8-25
  it('test 8 — <Slot> with preferred + default → `<Slot name="x" preferred="A|B" default />`', () => {
    const out = renderSchematic(
      makeComponent({
        slots: [makeSlot({ name: 'x', preferredComponents: ['A', 'B'], hasDefaultContent: true })],
      }),
      [],
    )
    expect(out).toContain('  <Slot name="x" preferred="A|B" default />')
  })

  it('test 9 — <Slot> without preferred and hasDefaultContent:false → `<Slot name="x" />`', () => {
    const out = renderSchematic(
      makeComponent({
        slots: [makeSlot({ name: 'x', preferredComponents: [], hasDefaultContent: false })],
      }),
      [],
    )
    expect(out).toContain('  <Slot name="x" />')
    // preferred + default omitted.
    expect(out).not.toContain('preferred=')
    // No bare `default` flag for this slot.
    const slotLine = out.split('\n').find(l => l.includes('<Slot'))!
    expect(slotLine).not.toMatch(/\bdefault\b/)
  })

  // Root self-closing & child rules — D8-24 / D8-26 / Pitfall 4
  it('test 10 — root tag with no children/slots is self-closing: `<Name ... />` (Avatar/Spinner shape)', () => {
    const out = renderSchematic(
      makeComponent({
        name: 'Spinner',
        variants: {
          axes: [{ name: 'size', values: ['sm', 'md', 'lg'] }],
          entries: {},
        },
      }),
      [],
    )
    // Self-closing root form: ends in ` />\n`.
    expect(out.trimEnd().endsWith(' />')).toBe(true)
    expect(out).not.toContain('</Spinner>')
    expect(out).toContain('<Spinner size="sm|md|lg" />')
  })

  it('test 11 — child <ChildComponent /> has NO attributes (only self-closing tag)', () => {
    const out = renderSchematic(makeComponent(), ['IconStar'])
    expect(out).toContain('  <IconStar />')
    // No `=` in the IconStar emitted line — strictly self-closing, no attrs.
    const leafLine = out.split('\n').find(l => l.includes('<IconStar'))!
    expect(leafLine).toBe('  <IconStar />')
  })

  // Formatting — D8-26
  it('test 12 — 2-space indent for every child line; exactly one trailing newline inside the body', () => {
    const out = renderSchematic(
      makeComponent({
        slots: [makeSlot({ name: 'content' })],
      }),
      ['IconStar'],
    )
    // Exactly one trailing newline.
    expect(out.endsWith('\n')).toBe(true)
    expect(out.endsWith('\n\n')).toBe(false)
    // Every child line starts with exactly 2 spaces, no tabs.
    const lines = out.split('\n')
    const childLines = lines.filter(l => l.includes('<Slot') || l.includes('<IconStar'))
    expect(childLines.length).toBeGreaterThan(0)
    for (const line of childLines) {
      expect(line.startsWith('  ')).toBe(true)
      // Not 3+ spaces (i.e. exactly 2 leading spaces, then non-space).
      expect(line.startsWith('   ')).toBe(false)
      expect(line).not.toMatch(/^\t/)
    }
  })
})
