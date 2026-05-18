import type { Component, Ir, TreeNode } from '../../src/ir/types.ts'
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

  it('populates entries with one Partial<Component> per sorted sibling, each carrying its tokensUsed (quick-260515-h0l Task 1)', () => {
    // INVERTED (quick-260515-h0l): the per-cell entries population task
    // replaces the prior `entries: {}` placeholder. For looseVariants (3
    // siblings, all with tokensUsed: []) we now expect one entry per sibling
    // keyed by cellKey, each with `{ tokensUsed: [] }`. Top-level
    // Component.tokensUsed stays the Set-deduped union (still empty here
    // because every sibling carries empty tokensUsed).
    const t = groupVariants({ match: c => c.name.startsWith('Button/'), into: { name: 'Button', ...singleAxis('tone', c => c.name.split('/')[1]!.toLowerCase()) } })
    const { ctx } = makeTransformCtx()
    const result = t(looseVariants, ctx)
    expect(result.components[0]?.variants?.entries).toEqual({
      'tone=danger': { tokensUsed: [] },
      'tone=primary': { tokensUsed: [] },
      'tone=secondary': { tokensUsed: [] },
    })
  })

  it('preserves non-matched components in their original order', () => {
    /* augment looseVariants with an unrelated component */
    const augmented = { ...looseVariants, components: [...looseVariants.components, { id: 'cmp-unrelated', name: 'Unrelated', source: { figmaKey: 'k-unrelated', figmaName: 'Unrelated', nodeId: '9:9' }, props: [], slots: [], tokensUsed: [], variants: null, notes: [], tree: { kind: 'element', id: '9:9', name: 'Unrelated', children: [] } } as Component] }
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

/**
 * Per-cell entries population (quick-260515-h0l Task 1).
 *
 * `groupVariantsHelper` now populates `VariantMatrix.entries[cellKey].tokensUsed`
 * for every sorted sibling on every multi-axis merge. cellKey format is
 * `${axis.name}=${axis.value}` segments joined by `,` (no spaces) in
 * `opts.into.axes` order.
 *
 * Top-level `Component.tokensUsed` stays the Set-deduped union — entries is
 * purely additive provenance for MDX's per-cell `## Tokens` rendering.
 */
describe('groupVariants — per-cell entries population (quick-260515-h0l)', () => {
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

  function runMultiAxisMerge() {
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
    return result.components.find(c => c.name === 'Button')!
  }

  it('test 1 — entries[cellKey].tokensUsed carries the per-sibling tokens for each populated cell', () => {
    const button = runMultiAxisMerge()
    const entries = button.variants!.entries
    expect(entries['variant=primary,size=l,state=default']).toEqual({
      tokensUsed: [
        { property: 'background', tokenName: 'action.primary.background' },
        { property: 'text', tokenName: 'action.primary.text' },
      ],
    })
    expect(entries['variant=primary,size=l,state=hover']).toEqual({
      tokensUsed: [
        { property: 'background', tokenName: 'action.primary.background-hover' },
      ],
    })
    expect(entries['variant=secondary,size=m,state=default']).toEqual({
      tokensUsed: [
        { property: 'background', tokenName: 'action.secondary.background' },
      ],
    })
  })

  // eslint-disable-next-line no-template-curly-in-string -- documentation string describing cellKey shape; not an interpolation
  it('test 2 — cellKey format is `${axis.name}=${axis.value}` joined by `,` (no spaces) in opts.into.axes order', () => {
    const button = runMultiAxisMerge()
    const keys = Object.keys(button.variants!.entries)
    // Lock the EXACT key format — no spaces, comma-separated, axes-order-locked.
    expect(keys).toContain('variant=primary,size=l,state=hover')
    expect(keys).toContain('variant=primary,size=l,state=default')
    expect(keys).toContain('variant=secondary,size=m,state=default')
    // Negative: no whitespace-around-comma drift, no `|` separator, no reordered segments.
    for (const k of keys) {
      expect(k).not.toMatch(/,\s/)
      expect(k).not.toMatch(/\|/)
      // Each segment must follow axes-declaration order: variant=..., size=..., state=...
      expect(k).toMatch(/^variant=[^,]+,size=[^,]+,state=[^,]+$/)
    }
    // 2 × 3 × 2 = 12 cells (one entry per sorted sibling).
    expect(keys).toHaveLength(12)
  })

  it('test 3 — top-level Component.tokensUsed remains the Set-deduped union (unchanged behaviour)', () => {
    const button = runMultiAxisMerge()
    // Distinct (property,tokenName) tuples across all cells:
    //   primary/l/default → background+action.primary.background, text+action.primary.text
    //   primary/l/hover → background+action.primary.background-hover
    //   secondary/m/default → background+action.secondary.background
    // = 4 distinct tuples.
    expect(button.tokensUsed).toHaveLength(4)
    // Set-dedup means each (property,tokenName) appears exactly once.
    const seen = new Set<string>()
    for (const t of button.tokensUsed) {
      const key = `${t.property}\x00${t.tokenName}`
      expect(seen.has(key)).toBe(false)
      seen.add(key)
    }
    // Sanity: the union contains the populated cells' tokens.
    expect(button.tokensUsed).toContainEqual({ property: 'background', tokenName: 'action.primary.background' })
    expect(button.tokensUsed).toContainEqual({ property: 'background', tokenName: 'action.primary.background-hover' })
    expect(button.tokensUsed).toContainEqual({ property: 'background', tokenName: 'action.secondary.background' })
    expect(button.tokensUsed).toContainEqual({ property: 'text', tokenName: 'action.primary.text' })
  })

  it('test 4 — entries iteration order is deterministic across repeated calls', () => {
    const button1 = runMultiAxisMerge()
    const button2 = runMultiAxisMerge()
    expect(Object.keys(button1.variants!.entries)).toEqual(Object.keys(button2.variants!.entries))
  })
})

/**
 * Variant entry tree style propagation (Phase 08.6 Plan 03 — BRANCH A).
 *
 * Per `08.6-ASSUMPTIONS-CONFIRMED.md §1` the pre-existing
 * `groupVariantsHelper` populated `entries[cellKey]` with EXACTLY one key
 * (`tokensUsed`) and never wrote `entries[cellKey].tree`. Plan 05's geometry
 * projection algorithm needs per-variant tree style deltas to be readable
 * from `entries[cellKey].tree.style`, so BRANCH A extends the helper to also
 * stamp the full per-variant `TreeNode` onto `entries[cellKey].tree` when it
 * differs structurally from the first sorted sibling's tree (the one that
 * lands at `merged.tree`).
 *
 * Difference detection: a per-variant tree differs from the default tree
 * when ANY node at the same node-id-stamped position has a different
 * `style` shape (deep-equal mismatch). Cells whose tree matches the default
 * leave `entries[cellKey].tree` undefined (consumer falls back to
 * `component.tree`).
 */
describe('groupVariants — variant entry tree style propagation (Phase 08.6 BRANCH A)', () => {
  function singleAxisVariantIr(
    radiusByValue: Record<string, { token: string } | { value: number } | undefined>,
  ): { source: Ir['source'], tokens: Ir['tokens'], components: Component[] } {
    // Build an IR with N siblings named `Btn/<value>`, each carrying an
    // ElementNode root whose `style.radius` is taken from radiusByValue.
    // When the entry is `undefined`, the sibling's root has NO `style` at
    // all (style-shape-mismatch with siblings that do carry one).
    const values = Object.keys(radiusByValue)
    const components: Component[] = values.map((value, idx) => {
      const root: TreeNode = radiusByValue[value] === undefined
        ? { kind: 'element', id: `1:${idx + 1}`, name: 'Btn', children: [] }
        : { kind: 'element', id: `1:${idx + 1}`, name: 'Btn', children: [], style: { radius: radiusByValue[value]! } }
      return {
        id: `cmp-btn-${value}`,
        name: `Btn/${value}`,
        source: { figmaKey: `figma-key-btn-${value}`, figmaName: `tone=${value}`, nodeId: `1:${idx + 1}` },
        props: [],
        slots: [],
        tokensUsed: [],
        variants: null,
        notes: [],
        tree: root,
      }
    })
    return {
      source: {
        fileId: 'phase-08.6-03-branch-a',
        fileName: 'Branch-A Variant Tree Fixture',
        fileVersion: '1',
        pulledAt: '2026-05-18T00:00:00.000Z',
        designspecVersion: '0.3.0',
      },
      tokens: [],
      components,
    }
  }

  function mergeBtn(ir: { source: Ir['source'], tokens: Ir['tokens'], components: Component[] }) {
    const t = groupVariants({
      match: c => c.name.startsWith('Btn/'),
      into: { name: 'Btn', ...singleAxis('tone', c => c.name.split('/')[1]!) },
    })
    const { ctx } = makeTransformCtx()
    return t(ir as Ir, ctx).components.find(c => c.name === 'Btn')!
  }

  it('test 1 — entries[cellKey].tree populated when per-cell radius differs from the default cell', () => {
    // First sorted sibling (Btn/a) has radius=r-a; siblings (b, c) have
    // distinct radii (r-b, r-c). All three should land as separate
    // entries[*].tree because their style.radius diverges.
    const ir = singleAxisVariantIr({
      a: { token: 'radius.a' },
      b: { token: 'radius.b' },
      c: { token: 'radius.c' },
    })
    const merged = mergeBtn(ir)
    const entries = merged.variants!.entries
    // The default tree (merged.tree) comes from the first sorted sibling (Btn/a).
    const defaultTree = merged.tree as Extract<TreeNode, { kind: 'element' }>
    expect(defaultTree.style?.radius).toEqual({ token: 'radius.a' })
    // Cells b and c MUST carry their own tree because their radius differs.
    const entryB = entries['tone=b']!
    const entryC = entries['tone=c']!
    expect(entryB.tree).toBeDefined()
    expect(entryC.tree).toBeDefined()
    expect((entryB.tree as Extract<TreeNode, { kind: 'element' }>).style?.radius).toEqual({ token: 'radius.b' })
    expect((entryC.tree as Extract<TreeNode, { kind: 'element' }>).style?.radius).toEqual({ token: 'radius.c' })
  })

  it('test 2 — entries[cellKey].tree LEFT UNDEFINED when the cell tree matches the default tree exactly', () => {
    // Both siblings share the same radius (deep-equal trees). Both cells
    // should leave entries[*].tree undefined so the consumer falls back to
    // component.tree (the Pitfall 7 fallback path).
    const ir = singleAxisVariantIr({
      a: { token: 'radius.shared' },
      b: { token: 'radius.shared' },
    })
    const merged = mergeBtn(ir)
    const entries = merged.variants!.entries
    expect(entries['tone=a']?.tree).toBeUndefined()
    expect(entries['tone=b']?.tree).toBeUndefined()
  })

  it('test 3 — partial style-presence: cell with NO style differs from cell WITH style → populate', () => {
    // Sibling Btn/a has style.radius; Btn/b has NO style at all on its root.
    // The two trees diverge structurally → entries[tone=b].tree populated.
    const ir = singleAxisVariantIr({
      a: { token: 'radius.a' },
      b: undefined,
    })
    const merged = mergeBtn(ir)
    const entries = merged.variants!.entries
    expect(entries['tone=b']?.tree).toBeDefined()
    expect((entries['tone=b']!.tree as Extract<TreeNode, { kind: 'element' }>).style).toBeUndefined()
  })
})
