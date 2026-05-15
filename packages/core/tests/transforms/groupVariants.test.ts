import type { Component } from '../../src/ir/types.ts'
import { describe, expect, it } from 'vitest'
import { groupVariants, groupVariantsHelper } from '../../src/transforms/groupVariants.js'
import { makeTransformCtx } from '../_helpers.js'
import { looseVariants } from '../fixtures/loose-variants.js'
import { multiAxisVariants } from '../fixtures/multi-axis-variants.js'

function withConflictingProps() {
  // Two of three components have a same-named prop with DIFFERENT kind — D3-20 conflict.
  return {
    ...looseVariants,
    components: looseVariants.components.map((c, i) => i === 0
      ? { ...c, props: [{ kind: 'boolean' as const, name: 'disabled', default: false }] }
      : i === 1
        ? { ...c, props: [{ kind: 'text' as const, name: 'disabled', default: '' }] }
        : c),
  }
}

/**
 * Single-axis helper: wraps the legacy `{ axis, valueFromName }` shape with
 * the new `{ axes: [{ name, axisKey, valueFromName }] }` form. `axisKey`
 * defaults to `name` for single-axis callers — it only carries meaning when
 * figma callers thread the Figma cpd key.
 *
 * Reduces test-body churn after the 260515-cfa Task 2 API shape change.
 */
function singleAxis(name: string, valueFromName: (c: Component) => string) {
  return { axes: [{ name, axisKey: name, valueFromName }] }
}

describe('groupVariants — C4 acceptance', () => {
  it('collapses 3 Button/<Tone> components into 1 parametric Button with a single axis', () => {
    const t = groupVariants({ match: c => c.name.startsWith('Button/'), into: { name: 'Button', ...singleAxis('tone', c => c.name.split('/')[1]!.toLowerCase()) } })
    const { ctx } = makeTransformCtx()
    const result = t(looseVariants, ctx)
    expect(result.components).toHaveLength(1)
    expect(result.components[0]?.name).toBe('Button')
    expect(result.components[0]?.variants?.axes).toHaveLength(1)
    expect(result.components[0]?.variants?.axes[0]?.name).toBe('tone')
    expect(result.components[0]?.variants?.axes[0]?.values).toEqual(['danger', 'primary', 'secondary'])
  })

  it('removes all matched components after merging into the parametric one', () => {
    const t = groupVariants({ match: c => c.name.startsWith('Button/'), into: { name: 'Button', ...singleAxis('tone', c => c.name.split('/')[1]!.toLowerCase()) } })
    const { ctx } = makeTransformCtx()
    const result = t(looseVariants, ctx)
    expect(result.components.find(c => c.name.startsWith('Button/'))).toBeUndefined()
  })

  it('derives result Component.id from into.name (slug-prefixed cmp-)', () => {
    const t = groupVariants({ match: c => c.name.startsWith('Button/'), into: { name: 'Button', ...singleAxis('tone', c => c.name.split('/')[1]!.toLowerCase()) } })
    const { ctx } = makeTransformCtx()
    const result = t(looseVariants, ctx)
    expect(result.components[0]?.id).toBe('cmp-button')
  })

  it('emits empty entries when all matched components are structurally identical except name', () => {
    const t = groupVariants({ match: c => c.name.startsWith('Button/'), into: { name: 'Button', ...singleAxis('tone', c => c.name.split('/')[1]!.toLowerCase()) } })
    const { ctx } = makeTransformCtx()
    const result = t(looseVariants, ctx)
    expect(result.components[0]?.variants?.entries).toEqual({})
  })

  it('preserves non-matched components in their original order', () => {
    /* augment looseVariants with an unrelated component */
    const augmented = { ...looseVariants, components: [...looseVariants.components, { id: 'cmp-unrelated', name: 'Unrelated', source: { figmaKey: 'k-unrelated', figmaName: 'Unrelated', nodeId: '9:9' }, props: [], slots: [], tokensUsed: [], variants: null, notes: [], composition: [] } as Component] }
    const t = groupVariants({ match: c => c.name.startsWith('Button/'), into: { name: 'Button', ...singleAxis('tone', c => c.name.split('/')[1]!.toLowerCase()) } })
    const { ctx } = makeTransformCtx()
    const result = t(augmented, ctx)
    expect(result.components.map(c => c.name)).toEqual(['Button', 'Unrelated'])
  })

  it('is a no-op AND emits info Issue when fewer than 2 components match (D3-22)', () => {
    const t = groupVariants({ match: c => c.name === 'NopeNeverMatches', into: { name: 'Whatever', ...singleAxis('tone', () => 'x') } })
    const { ctx, issues } = makeTransformCtx()
    const result = t(looseVariants, ctx)
    expect(result.components).toEqual(looseVariants.components)
    expect(issues.some(i => i.severity === 'info' && i.message.includes('matched 0 components') && i.message.includes('tone'))).toBe(true)
  })

  it('groupVariantsHelper is callable as a pure function (D3-21 — Phase 4 contract)', () => {
    expect(typeof groupVariantsHelper).toBe('function')
    const r = groupVariantsHelper(looseVariants, { match: c => c.name.startsWith('Button/'), into: { name: 'Button', ...singleAxis('tone', c => c.name.split('/')[1]!.toLowerCase()) } })
    expect(r).toHaveProperty('ir')
    expect(r).toHaveProperty('issues')
    expect(Array.isArray(r.issues)).toBe(true)
  })

  it('groupVariantsHelper returns issues as Omit<Issue, "source"> (no source field — caller stamps)', () => {
    const r = groupVariantsHelper(looseVariants, { match: c => c.name === 'NeverMatches', into: { name: 'X', ...singleAxis('tone', () => 'x') } })
    expect(r.issues).toHaveLength(1)
    /* helper-emitted issues have no source field; the runner / makeTransformCtx will stamp it */
    const i = r.issues[0]!
    expect((i as { source?: string }).source).toBeUndefined()
  })

  it('factory wraps helper — same IR result, issues dispatched via ctx.report', () => {
    const opts = { match: (c: Component) => c.name.startsWith('Button/'), into: { name: 'Button', ...singleAxis('tone', (c: Component) => c.name.split('/')[1]!.toLowerCase()) } }
    const t = groupVariants(opts)
    const { ctx, issues: dispatched } = makeTransformCtx()
    const factoryResult = t(looseVariants, ctx)
    const helperResult = groupVariantsHelper(looseVariants, opts)
    expect(factoryResult).toEqual(helperResult.ir)
    expect(dispatched.length).toBe(helperResult.issues.length)
  })

  it('warns on prop shape conflict; first-sorted wins (D3-20)', () => {
    const conflictIr = withConflictingProps()
    const t = groupVariants({ match: c => c.name.startsWith('Button/'), into: { name: 'Button', ...singleAxis('tone', c => c.name.split('/')[1]!.toLowerCase()) } })
    const { ctx, issues } = makeTransformCtx()
    const result = t(conflictIr, ctx)
    /* withConflictingProps sets i=0 (Button/Primary) to boolean disabled and i=1 (Button/Secondary) to text disabled. After alphabetical sort: Danger ([], no conflict) processed first, then Primary (adds boolean disabled), then Secondary (text disabled conflicts → warn). First-wins = boolean. */
    expect(issues.some(i => i.severity === 'warn' && i.message.toLowerCase().includes('disabled'))).toBe(true)
    const merged = result.components.find(c => c.name === 'Button')!
    const disabled = merged.props.find(p => p.name === 'disabled')
    expect(disabled?.kind).toBe('boolean')
  })

  it('source taken from first sorted match (deterministic)', () => {
    const t = groupVariants({ match: c => c.name.startsWith('Button/'), into: { name: 'Button', ...singleAxis('tone', c => c.name.split('/')[1]!.toLowerCase()) } })
    const { ctx } = makeTransformCtx()
    const result = t(looseVariants, ctx)
    /* Sorted: Button/Danger first → its source is figma-key-button-danger */
    expect(result.components[0]?.source.figmaKey).toBe('figma-key-button-danger')
  })

  it('concatenates notes and deduplicates by exact-match string', () => {
    const ir = { ...looseVariants, components: looseVariants.components.map((c, i) => ({ ...c, notes: i === 0 ? ['shared', 'unique-A'] : i === 1 ? ['shared', 'unique-B'] : ['shared'] })) }
    const t = groupVariants({ match: c => c.name.startsWith('Button/'), into: { name: 'Button', ...singleAxis('tone', c => c.name.split('/')[1]!.toLowerCase()) } })
    const { ctx } = makeTransformCtx()
    const result = t(ir, ctx)
    const merged = result.components.find(c => c.name === 'Button')!
    expect(merged.notes.filter(n => n === 'shared')).toHaveLength(1)
    expect(merged.notes).toContain('unique-A')
    expect(merged.notes).toContain('unique-B')
  })

  // dedup regression: duplicate axis values across siblings must collapse to one entry (first-seen wins)
  it('dedup — duplicate axis values across siblings collapse to one entry, first-seen (post-sort) order wins', () => {
    // Construct a 3-sibling IR where two siblings map to the same axis value.
    // After sort-by-name.localeCompare: 'Button/Primary-A' < 'Button/Primary-B' < 'Button/Secondary'
    // valueFromName: 'Primary-A' → 'primary', 'Primary-B' → 'primary', 'Secondary' → 'secondary'
    // Without dedup: values would be ['primary', 'primary', 'secondary'] (length 3)
    // With dedup (Set, insertion-order preserved after sort): ['primary', 'secondary'] (length 2)
    const irWithDupe = {
      ...looseVariants,
      components: [
        { ...looseVariants.components[0]!, id: 'cmp-button-primary-a', name: 'Button/Primary-A' },
        { ...looseVariants.components[1]!, id: 'cmp-button-primary-b', name: 'Button/Primary-B' },
        { ...looseVariants.components[2]!, id: 'cmp-button-secondary', name: 'Button/Secondary' },
      ],
    }
    const t = groupVariants({
      match: c => c.name.startsWith('Button/'),
      into: {
        name: 'Button',
        ...singleAxis('tone', c => c.name.split('/')[1]!.startsWith('Primary') ? 'primary' : 'secondary'),
      },
    })
    const { ctx } = makeTransformCtx()
    const result = t(irWithDupe, ctx)
    const axes = result.components[0]?.variants?.axes[0]
    // Dedup: length must be 2, not 3
    expect(axes?.values).toHaveLength(2)
    // First-seen order after sort: 'primary' appears before 'secondary'
    expect(axes?.values[0]).toBe('primary')
    expect(axes?.values[1]).toBe('secondary')
  })
})

/**
 * Multi-axis grouping (260515-cfa Task 2). The helper iterates
 * `opts.into.axes` and produces one merged Axis per spec, preserving the
 * caller's order. Per-axis dedup uses Set-based first-seen-post-sort
 * ordering (matches the single-axis dedup contract).
 *
 * The fixture exposes 12 Button siblings (variant × size × state) plus one
 * unrelated Component — the match predicate must filter the unrelated
 * Component out.
 */
describe('groupVariants — multi-axis grouping (260515-cfa Task 2)', () => {
  function pickAxisFromFigmaName(figmaName: string, axisKey: string): string {
    const segments = figmaName.split(',').map(s => s.trim())
    for (const seg of segments) {
      const eq = seg.indexOf('=')
      if (eq === -1)
        continue
      if (seg.slice(0, eq).trim() === axisKey)
        return seg.slice(eq + 1).trim()
    }
    return figmaName
  }

  it('three-axis variant × size × state → axes.length === 3, per-axis names match opts.into.axes order', () => {
    const t = groupVariants({
      match: c => c.name.startsWith('Button/'),
      into: {
        name: 'Button',
        axes: [
          { name: 'variant', axisKey: 'variant', valueFromName: c => pickAxisFromFigmaName(c.source.figmaName, 'variant') },
          { name: 'size', axisKey: 'size', valueFromName: c => pickAxisFromFigmaName(c.source.figmaName, 'size') },
          { name: 'state', axisKey: 'state', valueFromName: c => pickAxisFromFigmaName(c.source.figmaName, 'state') },
        ],
      },
    })
    const { ctx } = makeTransformCtx()
    const result = t(multiAxisVariants, ctx)
    const button = result.components.find(c => c.name === 'Button')
    expect(button).toBeDefined()
    expect(button!.variants?.axes).toHaveLength(3)
    expect(button!.variants?.axes[0]?.name).toBe('variant')
    expect(button!.variants?.axes[1]?.name).toBe('size')
    expect(button!.variants?.axes[2]?.name).toBe('state')
    // Unrelated component survived the merge.
    expect(result.components.some(c => c.name === 'Unrelated')).toBe(true)
  })

  it('per-axis dedup: each axis collects unique values across the matched 12 siblings', () => {
    // Fixture has 2 variants × 3 sizes × 2 states = 12 Buttons. After dedup
    // each axis surfaces exactly the unique values from that dimension.
    const t = groupVariants({
      match: c => c.name.startsWith('Button/'),
      into: {
        name: 'Button',
        axes: [
          { name: 'variant', axisKey: 'variant', valueFromName: c => pickAxisFromFigmaName(c.source.figmaName, 'variant') },
          { name: 'size', axisKey: 'size', valueFromName: c => pickAxisFromFigmaName(c.source.figmaName, 'size') },
          { name: 'state', axisKey: 'state', valueFromName: c => pickAxisFromFigmaName(c.source.figmaName, 'state') },
        ],
      },
    })
    const { ctx } = makeTransformCtx()
    const result = t(multiAxisVariants, ctx)
    const button = result.components.find(c => c.name === 'Button')!
    expect(button.variants?.axes[0]?.values.sort()).toEqual(['primary', 'secondary'])
    expect(button.variants?.axes[1]?.values.sort()).toEqual(['l', 'm', 's'])
    expect(button.variants?.axes[2]?.values.sort()).toEqual(['default', 'hover'])
  })

  it('order preservation: per-axis values appear in first-seen post-sort order (NOT alphabetically resorted)', () => {
    // After localeCompare sort, the 12 Button siblings sort by full name.
    // The names sort as Button/variant=primary, size=l, state=default <
    // Button/variant=primary, size=l, state=hover < ... etc. The first time
    // we see `size=l` is from `primary,l,default`; `size=m` is from
    // `primary,m,default`; `size=s` from `primary,s,default`. So
    // size axis values come out in first-seen post-sort order:
    // ['l', 'm', 's'] — not alphabetically resorted.
    const t = groupVariants({
      match: c => c.name.startsWith('Button/'),
      into: {
        name: 'Button',
        axes: [
          { name: 'size', axisKey: 'size', valueFromName: c => pickAxisFromFigmaName(c.source.figmaName, 'size') },
        ],
      },
    })
    const { ctx } = makeTransformCtx()
    const result = t(multiAxisVariants, ctx)
    const button = result.components.find(c => c.name === 'Button')!
    // localeCompare on Button/variant=primary, size=l < size=m < size=s — they sort alphabetically as 'l' < 'm' < 's'.
    // First-seen-post-sort order is the SORTED-NAME order; the values land
    // in that walk order.
    expect(button.variants?.axes[0]?.values).toEqual(['l', 'm', 's'])
  })

  it('defensive: empty axes array produces `variants: null` on the merged Component', () => {
    // Helper sees length === 0 → returns `variants: null` per the IR's
    // `VariantMatrix | null` contract. Production callers always pass
    // length >= 1; this is the safety net.
    const r = groupVariantsHelper(looseVariants, {
      match: c => c.name.startsWith('Button/'),
      into: { name: 'Button', axes: [] },
    })
    const merged = r.ir.components.find(c => c.name === 'Button')
    expect(merged).toBeDefined()
    expect(merged!.variants).toBeNull()
  })
})
