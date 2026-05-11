import { describe, it } from 'vitest'

/**
 * Wave 0 RED scaffold for D8-20..D8-26 (schematic XML-DSL serializer).
 *
 * Plan 05 will:
 *   1. Land `packages/mdx/src/body/schematic.ts` exporting `renderSchematic`.
 *   2. Uncomment the import below and convert each `it.todo(...)` to a real `it(...)`
 *      with the concrete assertion described inline.
 *
 * Until then, this file is intentionally a set of `it.todo(...)` placeholders
 * so that the file commits cleanly under the workspace typecheck gate while
 * still surfacing every required Wave-5 test case to the implementer.
 *
 * Eventual import (Plan 05 will uncomment):
 *
 *   import { describe, expect, it } from 'vitest'
 *   import { renderSchematic } from '../../src/body/schematic.js'
 *
 * Analog: packages/mdx/tests/body/tables.test.ts (numbered `it` cases, no
 * setup, pure-function input → string output → string assertions).
 */
describe('renderSchematic (D8-20..D8-26) — Wave 0 RED scaffold', () => {
  // Attribute disambiguation rules — D8-22 (first match wins)
  it.todo(
    'test 1 — boolean prop emits `name?` (no `=`)',
    // Input: component with prop { kind: 'boolean', name: 'disabled', default: false }
    // Expect: rendered root tag contains `disabled?` (no `=` after name).
  )
  it.todo(
    'test 2 — instance-swap prop emits `name="<Comp1|Comp2>"`',
    // Input: prop { kind: 'instanceSwap', name: 'icon', allowedComponents: ['IconStar', 'IconArrow'] }
    // Expect: root tag contains `icon="<IconStar|IconArrow>"`.
  )
  it.todo(
    'test 3 — variant axis emits `name="a|b|c"`',
    // Input: variants.axes[0] = { name: 'tone', values: ['primary', 'secondary'] }
    // Expect: root tag contains `tone="primary|secondary"`.
  )

  // Text prop default escaping — D8-23
  it.todo(
    'test 4 — text prop with safe default `Click me` emits `name="Click me"`',
    // Input: prop { kind: 'text', name: 'label', default: 'Click me' }
    // Expect: root tag contains `label="Click me"` (verbatim inside double quotes).
  )
  it.todo(
    'test 5 — text prop default containing `|` emits `name=""` (table-canonical only)',
    // Input: prop { kind: 'text', name: 'label', default: 'a|b' }
    // Expect: root tag contains `label=""` (empty); the props TABLE holds the canonical default.
    //         Also covers default containing `<`, `>`, `&` (each emits empty per D8-23).
  )
  it.todo(
    'test 6 — text prop default containing `"` emits `name="&quot;..."`',
    // Input: prop { kind: 'text', name: 'label', default: 'say "hi"' }
    // Expect: root tag contains `label="say &quot;hi&quot;"`.
  )

  // Composition leaves — D8-24
  it.todo(
    'test 7 — composition leaves sort alphabetically (input [Zebra, Apple] → emit Apple before Zebra)',
    // Input: composition = ['Zebra', 'Apple']
    // Expect: emitted body has `<Apple />` before `<Zebra />` (alphabetical, not input order).
  )

  // Slot rendering — D8-25
  it.todo(
    'test 8 — <Slot> with preferred + default → `<Slot name="x" preferred="A|B" default />`',
    // Input: slot { name: 'x', preferredComponents: ['A', 'B'], hasDefaultContent: true }
    // Expect: emitted slot line is exactly `<Slot name="x" preferred="A|B" default />` (attribute order name → preferred → default; bare `default` flag; self-closing).
  )
  it.todo(
    'test 9 — <Slot> without preferred and hasDefaultContent:false → `<Slot name="x" />`',
    // Input: slot { name: 'x', preferredComponents: [], hasDefaultContent: false }
    // Expect: emitted slot line is exactly `<Slot name="x" />` (preferred + default attrs omitted).
  )

  // Root self-closing & child rules — D8-24 / D8-26 / Pitfall 4
  it.todo(
    'test 10 — root tag with no children/slots is self-closing: `<Name ... />` (Avatar/Spinner shape)',
    // Input: component with variants/props but no slots and composition=[]
    // Expect: root tag ends in ` />` (Avatar / Spinner pattern); NOT `<Name ...></Name>`.
  )
  it.todo(
    'test 11 — child <ChildComponent /> has NO attributes (only self-closing tag)',
    // Input: composition = ['IconStar']
    // Expect: emitted child line is `  <IconStar />` (2-space indent, self-closing, zero attributes — v1 instance-override rule).
  )

  // Formatting — D8-26
  it.todo(
    'test 12 — 2-space indent for every child line; exactly one trailing newline inside the body',
    // Input: any component with slots and/or composition.
    // Expect:
    //   - every child line starts with exactly 2 spaces (no tabs).
    //   - output ends with exactly one `\n` (not zero, not two).
  )
})
