import { describe, expect, it } from 'vitest'
import { groupTokens } from '../../src/body/tokenGrouping.js'

/**
 * GREEN coverage for D8-27 (six-bucket token grouping).
 *
 * Converted from Plan 03's `it.todo` Wave 0 scaffold; assertions follow the
 * inline `// Input: ... Expect: ...` comments verbatim.
 *
 * Analog: packages/mdx/tests/body/tables.test.ts (numbered `it` cases, no
 * setup, pure-function input → output assertions).
 */
describe('groupTokens (D8-27)', () => {
  // Single-segment dispatch — D8-27 lookup table
  it('test 1 — `color.brand.primary` → `Color` group', () => {
    const result = groupTokens([{ property: 'background', tokenName: 'color.brand.primary' }])
    expect(result.has('Color')).toBe(true)
    expect(result.get('Color')!.length).toBe(1)
  })

  it('test 2 — `spacing.lg` → `Spacing` group', () => {
    const result = groupTokens([{ property: 'paddingX', tokenName: 'spacing.lg' }])
    expect(result.has('Spacing')).toBe(true)
    expect(result.get('Spacing')!.length).toBe(1)
  })

  it('test 3 — `typography.heading`, `font.body`, `text.label` all map to `Typography` group', () => {
    const result = groupTokens([
      { property: 'headingFont', tokenName: 'typography.heading' },
      { property: 'bodyFont', tokenName: 'font.body' },
      { property: 'labelText', tokenName: 'text.label' },
    ])
    expect(result.has('Typography')).toBe(true)
    expect(result.get('Typography')!.length).toBe(3)
  })

  it('test 4 — `radius.md`, `border.thin` both map to `Border` group', () => {
    const result = groupTokens([
      { property: 'corner', tokenName: 'radius.md' },
      { property: 'outline', tokenName: 'border.thin' },
    ])
    expect(result.has('Border')).toBe(true)
    expect(result.get('Border')!.length).toBe(2)
  })

  it('test 5 — `shadow.elev1`, `effect.blur` both map to `Effect` group', () => {
    const result = groupTokens([
      { property: 'dropShadow', tokenName: 'shadow.elev1' },
      { property: 'blur', tokenName: 'effect.blur' },
    ])
    expect(result.has('Effect')).toBe(true)
    expect(result.get('Effect')!.length).toBe(2)
  })

  it('test 6 — `weird.thing` → `Other` group', () => {
    const result = groupTokens([{ property: 'x', tokenName: 'weird.thing' }])
    expect(result.has('Other')).toBe(true)
    expect(result.get('Other')!.length).toBe(1)
  })

  // Within-group sort — D8-27 / stripForEmit.ts:63-66 precedent
  it('test 7 — within-group sort by property ASCII', () => {
    const result = groupTokens([
      { property: 'foreground', tokenName: 'color.text.primary' },
      { property: 'background', tokenName: 'color.surface.primary' },
    ])
    expect(result.get('Color')![0]!.property).toBe('background')
    expect(result.get('Color')![1]!.property).toBe('foreground')
  })

  // Edge case
  it('test 8 — empty input returns empty Map', () => {
    const result = groupTokens([])
    expect(result.size).toBe(0)
  })

  // FIXED group order — D8-27 / RESEARCH.md Pitfall 3
  it('test 9 — Map iteration order is FIXED (Border BEFORE Other), regardless of input insertion order', () => {
    // Input has `weird.thing` (Other) FIRST and `radius.md` (Border) SECOND.
    const result = groupTokens([
      { property: 'x', tokenName: 'weird.thing' },
      { property: 'corner', tokenName: 'radius.md' },
    ])
    const keys = Array.from(result.keys())
    expect(keys.indexOf('Border')).toBeGreaterThanOrEqual(0)
    expect(keys.indexOf('Other')).toBeGreaterThanOrEqual(0)
    expect(keys.indexOf('Border')).toBeLessThan(keys.indexOf('Other'))
  })
})
