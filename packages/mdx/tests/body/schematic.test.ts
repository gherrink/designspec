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
 *
 * As of CR-02 / WR-03, renderSchematic returns `{ xml, issues }`. The `.xml`
 * field carries what was previously the raw return value; assertions destructure
 * `xml` from the result. WR-03 surfaces emitter-warns through `.issues`.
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
    const { xml } = renderSchematic(
      makeComponent({
        props: [{ kind: 'boolean', name: 'disabled', default: false }],
      }),
      [],
    )
    expect(xml).toContain('disabled?')
    expect(xml).not.toContain('disabled=')
    expect(xml).not.toContain('disabled?=')
  })

  it('test 2 — instance-swap prop emits `name="<Comp1|Comp2>"`', () => {
    const { xml } = renderSchematic(
      makeComponent({
        props: [{ kind: 'instanceSwap', name: 'icon', allowedComponents: ['IconStar', 'IconArrow'] }],
      }),
      [],
    )
    expect(xml).toContain('icon="<IconStar|IconArrow>"')
  })

  it('test 3 — variant axis emits `name="a|b|c"`', () => {
    const { xml } = renderSchematic(
      makeComponent({
        variants: {
          axes: [{ name: 'tone', values: ['primary', 'secondary'] }],
          entries: {},
        },
      }),
      [],
    )
    expect(xml).toContain('tone="primary|secondary"')
  })

  // Text prop default escaping — D8-23
  it('test 4 — text prop with safe default `Click me` emits `name="Click me"`', () => {
    const { xml } = renderSchematic(
      makeComponent({
        props: [{ kind: 'text', name: 'label', default: 'Click me' }],
      }),
      [],
    )
    expect(xml).toContain('label="Click me"')
  })

  it('test 5 — text prop default containing `|` emits `name=""` (table-canonical only)', () => {
    // Covers `|`, `<`, `>`, `&` per D8-23 — each unsafe char emits empty.
    for (const unsafe of ['a|b', 'a<b', 'a>b', 'a&b']) {
      const { xml } = renderSchematic(
        makeComponent({
          props: [{ kind: 'text', name: 'label', default: unsafe }],
        }),
        [],
      )
      expect(xml).toContain('label=""')
      expect(xml).not.toContain(`label="${unsafe}"`)
    }
  })

  it('test 6 — text prop default containing `"` emits `name="&quot;..."`', () => {
    const { xml } = renderSchematic(
      makeComponent({
        props: [{ kind: 'text', name: 'label', default: 'say "hi"' }],
      }),
      [],
    )
    expect(xml).toContain('label="say &quot;hi&quot;"')
  })

  // Composition leaves — D8-24
  it('test 7 — composition leaves sort alphabetically (input [Zebra, Apple] → emit Apple before Zebra)', () => {
    const { xml } = renderSchematic(makeComponent(), ['Zebra', 'Apple'])
    expect(xml.indexOf('<Apple />')).toBeGreaterThanOrEqual(0)
    expect(xml.indexOf('<Zebra />')).toBeGreaterThanOrEqual(0)
    expect(xml.indexOf('<Apple />')).toBeLessThan(xml.indexOf('<Zebra />'))
  })

  // Slot rendering — D8-25
  it('test 8 — <Slot> with preferred + default → `<Slot name="x" preferred="A|B" default />`', () => {
    const { xml } = renderSchematic(
      makeComponent({
        slots: [makeSlot({ name: 'x', preferredComponents: ['A', 'B'], hasDefaultContent: true })],
      }),
      [],
    )
    expect(xml).toContain('  <Slot name="x" preferred="A|B" default />')
  })

  it('test 9 — <Slot> without preferred and hasDefaultContent:false → `<Slot name="x" />`', () => {
    const { xml } = renderSchematic(
      makeComponent({
        slots: [makeSlot({ name: 'x', preferredComponents: [], hasDefaultContent: false })],
      }),
      [],
    )
    expect(xml).toContain('  <Slot name="x" />')
    // preferred + default omitted.
    expect(xml).not.toContain('preferred=')
    // No bare `default` flag for this slot.
    const slotLine = xml.split('\n').find(l => l.includes('<Slot'))!
    expect(slotLine).not.toMatch(/\bdefault\b/)
  })

  // Root self-closing & child rules — D8-24 / D8-26 / Pitfall 4
  it('test 10 — root tag with no children/slots is self-closing: `<Name ... />` (Avatar/Spinner shape)', () => {
    const { xml } = renderSchematic(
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
    expect(xml.trimEnd().endsWith(' />')).toBe(true)
    expect(xml).not.toContain('</Spinner>')
    expect(xml).toContain('<Spinner size="sm|md|lg" />')
  })

  it('test 11 — child <ChildComponent /> has NO attributes (only self-closing tag)', () => {
    const { xml } = renderSchematic(makeComponent(), ['IconStar'])
    expect(xml).toContain('  <IconStar />')
    // No `=` in the IconStar emitted line — strictly self-closing, no attrs.
    const leafLine = xml.split('\n').find(l => l.includes('<IconStar'))!
    expect(leafLine).toBe('  <IconStar />')
  })

  // Formatting — D8-26
  it('test 12 — 2-space indent for every child line; exactly one trailing newline inside the body', () => {
    const { xml } = renderSchematic(
      makeComponent({
        slots: [makeSlot({ name: 'content' })],
      }),
      ['IconStar'],
    )
    // Exactly one trailing newline.
    expect(xml.endsWith('\n')).toBe(true)
    expect(xml.endsWith('\n\n')).toBe(false)
    // Every child line starts with exactly 2 spaces, no tabs.
    const lines = xml.split('\n')
    const childLines = lines.filter(l => l.includes('<Slot') || l.includes('<IconStar'))
    expect(childLines.length).toBeGreaterThan(0)
    for (const line of childLines) {
      expect(line.startsWith('  ')).toBe(true)
      // Not 3+ spaces (i.e. exactly 2 leading spaces, then non-space).
      expect(line.startsWith('   ')).toBe(false)
      expect(line).not.toMatch(/^\t/)
    }
  })

  // CR-02 — XML escape contract across every interpolation site.
  describe('cR-02 — XML escape contract', () => {
    it('test 13 — component name with `&`, `<`, `>`, `"` escapes in root + closing tag', () => {
      // A normalised Figma name should not contain these, but the renderer
      // must be defensive — corrupted Figma files have been observed in
      // the field.
      const { xml } = renderSchematic(
        makeComponent({ name: 'Btn&Co"<x>', slots: [makeSlot({ name: 's' })] }),
        [],
      )
      // Open and close tag both escape the same way.
      expect(xml).toContain('<Btn&amp;Co&quot;&lt;x&gt;')
      expect(xml).toContain('</Btn&amp;Co&quot;&lt;x&gt;>')
      // Raw unescaped characters must NOT appear in tag names.
      expect(xml).not.toMatch(/<Btn&Co"<x>/)
    })

    it('test 14 — variant axis name + values escape `"<>&` and pipe-encode `|`', () => {
      const { xml, issues } = renderSchematic(
        makeComponent({
          variants: {
            axes: [{ name: 'mo&de', values: ['a"b', 'c|d', 'e<f>g'] }],
            entries: {},
          },
        }),
        [],
      )
      // Axis name `&` → `&amp;`.
      expect(xml).toContain('mo&amp;de=')
      // Pipe-encoded `|` → `&#124;` (so rule-3 disambiguation still works).
      expect(xml).toContain('c&#124;d')
      // `"` in value → `&quot;`.
      expect(xml).toContain('a&quot;b')
      // `<` and `>` in value → `&lt;` / `&gt;`.
      expect(xml).toContain('e&lt;f&gt;g')
      // No issues for this non-degenerate axis.
      expect(issues).toEqual([])
    })

    it('test 15 — boolean / text / instance-swap prop names escape unsafe chars', () => {
      const { xml } = renderSchematic(
        makeComponent({
          props: [
            { kind: 'boolean', name: 'd<isabled', default: false },
            { kind: 'text', name: 'lab&el', default: 'safe' },
            { kind: 'instanceSwap', name: 'ic"on', allowedComponents: ['IconStar'] },
          ],
        }),
        [],
      )
      // Boolean: `d<isabled` → `d&lt;isabled?`.
      expect(xml).toContain('d&lt;isabled?')
      // Text: `lab&el` → `lab&amp;el="safe"`.
      expect(xml).toContain('lab&amp;el="safe"')
      // InstanceSwap: `ic"on` → `ic&quot;on="<IconStar>"`.
      expect(xml).toContain('ic&quot;on="<IconStar>"')
    })

    it('test 16 — slot name + preferred values escape unsafe chars AND pipe-encode `|`', () => {
      const { xml } = renderSchematic(
        makeComponent({
          slots: [makeSlot({
            name: 'ti"tle',
            preferredComponents: ['Logo&Co', 'Bar|Baz'],
            hasDefaultContent: false,
          })],
        }),
        [],
      )
      expect(xml).toContain('name="ti&quot;tle"')
      expect(xml).toContain('preferred="Logo&amp;Co|Bar&#124;Baz"')
    })

    it('test 17 — instance-swap allowedComponents pipe-encode `|` and escape unsafe', () => {
      const { xml } = renderSchematic(
        makeComponent({
          props: [{
            kind: 'instanceSwap',
            name: 'icon',
            allowedComponents: ['Icon&Star', 'Foo|Bar'],
          }],
        }),
        [],
      )
      expect(xml).toContain('icon="<Icon&amp;Star|Foo&#124;Bar>"')
    })

    it('test 18 — `&` in escapeAttr is replaced FIRST (no double-escape)', () => {
      // Order test: if `&` were replaced after `"`, then `"` → `&quot;`
      // would itself have its `&` replaced, producing `&amp;quot;`.
      const { xml } = renderSchematic(
        makeComponent({
          slots: [makeSlot({ name: '"x' })],
        }),
        [],
      )
      // The slot `name="x"` value should have `"` → `&quot;`, and the
      // resulting `&quot;` must NOT be further mangled.
      expect(xml).toContain('name="&quot;x"')
      expect(xml).not.toContain('&amp;quot;')
    })

    it('test 19 — composition leaf names are defensively escaped', () => {
      const { xml } = renderSchematic(makeComponent(), ['Bad&Name'])
      // `&` → `&amp;` even in composition leaves.
      expect(xml).toContain('  <Bad&amp;Name />')
    })
  })

  // WR-03 — degenerate-attribute filtering with warns.
  describe('wR-03 — degenerate axes / empty allowedComponents', () => {
    it('test 20 — variant axis with `values.length === 0` is dropped from root tag and surfaces warn', () => {
      const { xml, issues } = renderSchematic(
        makeComponent({
          name: 'Card',
          variants: {
            axes: [
              { name: 'tone', values: [] }, // degenerate
              { name: 'size', values: ['s', 'l'] }, // valid
            ],
            entries: {},
          },
        }),
        [],
      )
      // Degenerate axis omitted from the root tag.
      expect(xml).not.toContain('tone=""')
      expect(xml).not.toContain('tone="|')
      // Valid sibling axis still emits.
      expect(xml).toContain('size="s|l"')
      // Emitter warn surfaced with componentName context.
      expect(issues.length).toBe(1)
      expect(issues[0]!.severity).toBe('warn')
      expect(issues[0]!.message).toMatch(/no values/)
      expect(issues[0]!.location?.componentName).toBe('Card')
    })

    it('test 21 — instance-swap with `allowedComponents.length === 0` is dropped and surfaces warn', () => {
      const { xml, issues } = renderSchematic(
        makeComponent({
          name: 'Card',
          props: [{ kind: 'instanceSwap', name: 'icon', allowedComponents: [] }],
        }),
        [],
      )
      // Degenerate instance-swap omitted from the root tag.
      expect(xml).not.toContain('icon="<>"')
      expect(xml).not.toContain('icon="')
      // Emitter warn surfaced.
      expect(issues.length).toBe(1)
      expect(issues[0]!.severity).toBe('warn')
      expect(issues[0]!.message).toMatch(/no allowed components/)
      expect(issues[0]!.location?.componentName).toBe('Card')
    })

    it('test 22 — single-value axis still filtered (defensive — upstream-handled)', () => {
      const { xml, issues } = renderSchematic(
        makeComponent({
          variants: {
            axes: [{ name: 'tone', values: ['only'] }],
            entries: {},
          },
        }),
        [],
      )
      // Single-value axis silently dropped (caught upstream by D8-13).
      expect(xml).not.toContain('tone=')
      // No warn — D8-13 owns that one.
      expect(issues).toEqual([])
    })
  })
})
