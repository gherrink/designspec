import { describe, it } from 'vitest'

/**
 * Wave 0 RED scaffold for D8-27 (six-bucket token grouping).
 *
 * Plan 05 will:
 *   1. Land `packages/mdx/src/body/tokenGrouping.ts` exporting `groupTokens`.
 *   2. Uncomment the import below and convert each `it.todo(...)` to a real `it(...)`
 *      with the concrete assertion described inline.
 *
 * Eventual import (Plan 05 will uncomment):
 *
 *   import { describe, expect, it } from 'vitest'
 *   import { groupTokens } from '../../src/body/tokenGrouping.js'
 *
 * Analog: packages/mdx/tests/body/tables.test.ts (numbered `it` cases, no
 * setup, pure-function input → output assertions).
 */
describe('groupTokens (D8-27) — Wave 0 RED scaffold', () => {
  // Single-segment dispatch — D8-27 lookup table
  it.todo(
    'test 1 — `color.brand.primary` → `Color` group',
    // Input: [{ property: 'background', tokenName: 'color.brand.primary' }]
    // Expect: result.has('Color') && result.get('Color')!.length === 1.
  )
  it.todo(
    'test 2 — `spacing.lg` → `Spacing` group',
    // Input: [{ property: 'paddingX', tokenName: 'spacing.lg' }]
    // Expect: result.has('Spacing') && result.get('Spacing')!.length === 1.
  )
  it.todo(
    'test 3 — `typography.heading`, `font.body`, `text.label` all map to `Typography` group',
    // Input: 3 tokens with first segments typography/font/text.
    // Expect: result.has('Typography') && result.get('Typography')!.length === 3.
  )
  it.todo(
    'test 4 — `radius.md`, `border.thin` both map to `Border` group',
    // Input: 2 tokens with first segments radius/border.
    // Expect: result.has('Border') && result.get('Border')!.length === 2.
  )
  it.todo(
    'test 5 — `shadow.elev1`, `effect.blur` both map to `Effect` group',
    // Input: 2 tokens with first segments shadow/effect.
    // Expect: result.has('Effect') && result.get('Effect')!.length === 2.
  )
  it.todo(
    'test 6 — `weird.thing` → `Other` group',
    // Input: [{ property: 'x', tokenName: 'weird.thing' }]
    // Expect: result.has('Other') && result.get('Other')!.length === 1.
  )

  // Within-group sort — D8-27 / stripForEmit.ts:63-66 precedent
  it.todo(
    'test 7 — within-group sort by property ASCII',
    // Input: [{property:'foreground', tokenName:'color.text.primary'},
    //         {property:'background', tokenName:'color.surface.primary'}]
    // Expect: result.get('Color')![0].property === 'background' (ASCII before 'foreground').
  )

  // Edge case
  it.todo(
    'test 8 — empty input returns empty Map',
    // Input: []
    // Expect: result.size === 0.
  )

  // FIXED group order — D8-27 / RESEARCH.md Pitfall 3
  it.todo(
    'test 9 — Map iteration order is FIXED (Border BEFORE Other), regardless of input insertion order',
    // Input: input has `weird.thing` (Other) FIRST and `radius.md` (Border) SECOND.
    // Expect: Array.from(result.keys()) lists 'Border' BEFORE 'Other'
    //         (fixed group order ['Color','Spacing','Typography','Border','Effect','Other'],
    //         NOT input-insertion order).
  )
})
