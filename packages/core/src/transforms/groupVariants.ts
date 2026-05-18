import type { Issue } from '../interfaces/issue.ts'
import type { Component, Ir, TreeNode, VariantMatrix } from '../ir/types.ts'
import type { Transform } from '../pipeline/types.ts'
import { info, warn } from '../interfaces/issue.js'

/**
 * Per-axis specification for `groupVariants` / `groupVariantsHelper`. Each
 * AxisSpec produces one entry in the merged Component's `variants.axes`
 * array, in the order supplied via `opts.into.axes`.
 *
 * Per-axis defaults (`defaultValue`) are RESERVED on the type for callers
 * that want to thread Figma `componentPropertyDefinitions.<axis>.defaultValue`
 * through; the helper itself does NOT validate or write defaults. Per D8-05,
 * the figma adapter post-mutates `mergedAxis.default` with full validation
 * (`applyAxisDefaults`) so the helper stays adapter-agnostic.
 */
export interface AxisSpec {
  /** Axis name in the IR's `VariantMatrix` (e.g. `'variant'`, `'size'`). */
  name: string
  /** Figma `componentPropertyDefinitions` key for this axis (e.g. `'Variant'`, `'Size'`). May equal `name` for non-Figma callers. */
  axisKey: string
  /** Pull this axis's value from a candidate Component (typically by parsing the Figma child name). */
  valueFromName: (c: Component) => string
  /** Optional default value for this axis — RESERVED for callers; helper ignores. */
  defaultValue?: string
}

/**
 * Options for `groupVariants` and `groupVariantsHelper`.
 *
 * Multi-axis grouping shipped in v1.x (260515-cfa): `opts.into.axes:
 * AxisSpec[]` populates `Component.variants.axes` with one entry per
 * AxisSpec. Single-axis callers pass a 1-element array.
 *
 * Per-axis dedup uses Set-based first-seen-post-sort ordering (matched
 * components are sorted via `name.localeCompare`; values are deduped within
 * that order).
 *
 * Order-preservation invariant: `mergedAxes` are emitted in the same order
 * as `opts.into.axes`. Adapters that post-mutate per-axis defaults
 * (D8-05 / figma `applyAxisDefaults`) rely on positional index matching
 * between caller-supplied AxisSpec[] and merged.variants.axes[i].
 */
export interface GroupVariantsOpts {
  match: (c: Component) => boolean
  into: {
    name: string
    /** Ordered list of axes; length >= 1. Single-axis sets use a 1-element array. */
    axes: AxisSpec[]
  }
}

function slugify(name: string): string {
  return `cmp-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`
}

/**
 * Pure helper exposed for Phase 4's Figma normalizer (D3-21).
 *
 * Returns `{ ir, issues }` rather than calling `ctx.report` directly so callers
 * without a `TransformContext` (e.g. the Figma adapter's normalizer) can route
 * issues through whatever channel they have.
 *
 * Per D3-22: if fewer than 2 components match, returns the input IR unchanged
 * with a single `info` Issue.
 *
 * Per D3-20: matched components are sorted by `name.localeCompare` for
 * determinism; the FIRST sorted match supplies `source` and `description`.
 *
 * Merge rules (D3-20):
 *   - props: union by name; same-name-different-shape → `warn` + first-wins
 *   - slots: union by name; same-name-different-shape → `warn` + first-wins
 *   - tokensUsed: union by `(property, tokenName)` tuple
 *   - notes: concatenated + deduplicated by exact-match string
 *   - variants: VariantMatrix with one Axis per `opts.into.axes` entry,
 *     in the same order; values per-axis deduped via Set in first-seen
 *     (post-sort) order; `entries[cellKey].tokensUsed` populated per
 *     sorted sibling (quick-260515-h0l) with cellKey = each AxisSpec's
 *     `name=value` joined by `,` in opts.into.axes order.
 */
export function groupVariantsHelper(ir: Ir, opts: GroupVariantsOpts): { ir: Ir, issues: Omit<Issue, 'source'>[] } {
  const issues: Omit<Issue, 'source'>[] = []
  const matches = ir.components.filter(opts.match)
  if (matches.length < 2) {
    // Use the first axis name for the info-Issue continuity; fall back to a
    // sentinel when callers pass an empty axes array (defensive — production
    // callers always pass length >= 1).
    const axisName = opts.into.axes[0]?.name ?? '<unknown>'
    issues.push(info(`groupVariants: matched ${matches.length} components for axis '${axisName}'; nothing to group`))
    return { ir, issues }
  }

  // Determinism (D3-20): sort by name.localeCompare.
  const sorted = [...matches].sort((a, b) => a.name.localeCompare(b.name))
  const first = sorted[0]!

  // Merge props by name; conflicts → warn + first-wins.
  const propsByName = new Map<string, typeof sorted[number]['props'][number]>()
  for (const c of sorted) {
    for (const p of c.props) {
      const existing = propsByName.get(p.name)
      if (!existing) {
        propsByName.set(p.name, p)
      }
      else if (existing.kind !== p.kind) {
        issues.push(warn(`groupVariants: prop '${p.name}' shape differs across grouped components; first wins`, { componentName: opts.into.name }))
        // first-wins: leave existing in place
      }
    }
  }

  // Merge slots by name; conflicts → warn + first-wins.
  const slotsByName = new Map<string, typeof sorted[number]['slots'][number]>()
  for (const c of sorted) {
    for (const s of c.slots) {
      const existing = slotsByName.get(s.name)
      if (!existing) {
        slotsByName.set(s.name, s)
      }
      // structural shape check: differing description or hasDefaultContent counts as conflict
      else if (existing.description !== s.description || existing.hasDefaultContent !== s.hasDefaultContent) {
        issues.push(warn(`groupVariants: slot '${s.name}' shape differs across grouped components; first wins`, { componentName: opts.into.name, slotName: s.name }))
      }
    }
  }

  // Merge tokensUsed by (property, tokenName, nodeName) tuple.
  // Dedup tuple extended with nodeName (quick-260515-lzw) — matches
  // extractTokenRefs and stripForEmit sort tertiary key.
  const seenTokens = new Set<string>()
  const mergedTokensUsed: typeof sorted[number]['tokensUsed'] = []
  for (const c of sorted) {
    for (const tu of c.tokensUsed) {
      const key = `${tu.property}\x00${tu.tokenName}\x00${tu.nodeName ?? ''}`
      if (!seenTokens.has(key)) {
        seenTokens.add(key)
        mergedTokensUsed.push(tu)
      }
    }
  }

  // Merge notes (concat + dedupe).
  const seenNotes = new Set<string>()
  const mergedNotes: string[] = []
  for (const c of sorted) {
    for (const n of c.notes) {
      if (!seenNotes.has(n)) {
        seenNotes.add(n)
        mergedNotes.push(n)
      }
    }
  }

  // Multi-axis loop (260515-cfa Task 2): for each AxisSpec, derive values
  // via `valueFromName`, deduped in first-seen (post-sort) order. JS Set
  // preserves insertion order, so combined with the localeCompare sort
  // above this yields deterministic dedup. `mergedAxes` are emitted in the
  // same order as `opts.into.axes` — adapters post-mutating per-axis
  // defaults (D8-05) rely on positional index matching.
  //
  // Note: helper does NOT read `spec.defaultValue`. That field is
  // RESERVED for callers that want to thread Figma cpd defaults; the
  // figma adapter's `applyAxisDefaults` step writes / validates them
  // post-merge so this module stays adapter-agnostic.
  const mergedAxes: VariantMatrix['axes'] = []
  for (const spec of opts.into.axes) {
    const values = Array.from(new Set(sorted.map(c => spec.valueFromName(c))))
    mergedAxes.push({ name: spec.name, values })
  }

  // Per-cell entries population (quick-260515-h0l): for every sorted sibling,
  // build a cellKey from `opts.into.axes` order and record that sibling's
  // own `tokensUsed` under entries[cellKey]. Top-level `mergedTokensUsed`
  // (above) remains the Set-deduped union — entries is purely additive
  // provenance for MDX's per-cell `## Tokens` rendering. Inline
  // `Partial<Component>` (no new exported VariantEntry type — zero
  // public-surface drift; see RESEARCH §8).
  //
  // cellKey format is `${spec.name}=${spec.valueFromName(c)}` joined by `,`
  // (no spaces) in opts.into.axes index order. Iterating opts.into.axes
  // index-by-index (NOT figma-name segment order) is the ONLY way to keep
  // segments aligned with mergedAxes — Pitfall 1 of RESEARCH.md.
  //
  // Defensive: a second-write to the same cellKey overwrites. After
  // localeCompare sort the order is deterministic, so "last" wins
  // deterministically. This state cannot occur from well-formed Figma data
  // (key=value child names uniquely identify cells in a component set),
  // but the shallow-copy makes the failure mode safe.
  // Phase 08.6 Plan 03 — BRANCH A (per `08.6-ASSUMPTIONS-CONFIRMED.md §1`):
  // also stamp `entries[cellKey].tree` with the full per-variant `TreeNode`
  // when its style shape differs from the default (first sorted sibling's)
  // tree. The default tree lands at `merged.tree = first.tree` below
  // (D-13 / D-34 — first sibling's tree is the union/default until ADR-0011's
  // per-variant rendering ships). Cells whose tree matches the default leave
  // `tree` undefined so the consumer falls back to `component.tree`
  // (RESEARCH §6 Pitfall 7 fallback path; preserved on the entries schema
  // by `schema.ts:282`).
  //
  // Difference detection delegates to `treesDifferByStructureOrStyle` (defined below),
  // which compares node-id-anchored style shapes via deep equality. This is
  // intentionally narrow: structural divergences (different children sets /
  // different node ids) ALSO trip the comparison, but the producer (Plan 03
  // extractor) only emits per-cell tree style deltas for now, so the
  // narrowness is acceptable. Plan 05 / ADR-0011 follow-ups can sharpen this
  // if more divergence cases emerge.
  const defaultTree = first.tree
  const entries: Record<string, Partial<Component>> = {}
  for (const c of sorted) {
    const segments: string[] = []
    for (const spec of opts.into.axes) {
      segments.push(`${spec.name}=${spec.valueFromName(c)}`)
    }
    const cellKey = segments.join(',')
    // Shallow-copy the tokensUsed array — TokenReference values are immutable
    // plain objects, but copying the array protects against future in-place
    // mutation from downstream transforms.
    const entry: Partial<Component> = { tokensUsed: [...c.tokensUsed] }
    // Stamp per-variant tree only when its style shape diverges from the
    // default. The reference equality check is the cheap pre-pass for the
    // first sorted sibling (which IS the default) and saves a deep walk
    // on every other sibling whose tree literally === defaultTree.
    if (c.tree !== defaultTree && treesDifferByStructureOrStyle(c.tree, defaultTree)) {
      entry.tree = c.tree
    }
    entries[cellKey] = entry
  }

  // Phase 08.2 / ADR-0010 D-01: `composition: string[]` is REMOVED from the IR.
  // Frontmatter `composition:` is now derived at emit time by walking
  // `Component.tree` and collecting `InstanceNode.componentName` values (D-32).
  // The merged Component carries the FIRST sibling's tree as its default
  // structure (per D-13 / D-34, until per-variant tree diffs land via ADR-0011);
  // structural diffs across siblings are deferred and surface as `warn` Issues
  // at the emitter (D-33).

  const merged: Component = {
    id: slugify(opts.into.name),
    name: opts.into.name,
    ...(first.description !== undefined ? { description: first.description } : {}),
    source: first.source,
    props: [...propsByName.values()],
    slots: [...slotsByName.values()],
    tokensUsed: mergedTokensUsed,
    // Defensive: an empty axes array produces `variants: null` per the IR's
    // `VariantMatrix | null` contract. Production callers always pass
    // length >= 1 (figma `pickVariantAxis` fallback returns a 1-element
    // array even on the no-VARIANT path).
    variants: mergedAxes.length === 0
      ? null
      : { axes: mergedAxes, entries },
    notes: mergedNotes,
    tree: first.tree,
  }

  // Replace the first matched component slot with `merged`; remove the rest.
  const matchedIds = new Set(sorted.map(c => c.id))
  const newComponents: Component[] = []
  let inserted = false
  for (const c of ir.components) {
    if (matchedIds.has(c.id)) {
      if (!inserted) {
        newComponents.push(merged)
        inserted = true
      }
      // else: skip — already merged
    }
    else {
      newComponents.push(c)
    }
  }

  return { ir: { ...ir, components: newComponents }, issues }
}

/**
 * Phase 08.6 Plan 03 — BRANCH A (per `08.6-ASSUMPTIONS-CONFIRMED.md §1`):
 * detect whether two trees diverge by either STRUCTURE or STYLE.
 *
 * REVIEW WR-05: this helper's name was previously `treesDifferByStyle`, which
 * misled readers into thinking it was style-only. It actually fires on:
 *   (1) kind mismatch at a position (e.g. `element` vs `text`),
 *   (2) `NodeStyle` deep-equal mismatch at any position,
 *   (3) ElementNode children-array length mismatch.
 * Text content and instance overrides are NOT detected — see "IGNORED" note
 * below. The current name surfaces both structural and stylistic deltas as
 * the function semantically does.
 *
 * Returns `true` iff ANY node at corresponding positions has a different
 * `style` shape (deep-equal mismatch). Element-node children are walked in
 * lockstep — when the two trees have different node-id sets at a given
 * recursion level, the trees ARE divergent (return `true` — the variant
 * carries a meaningful difference even if it's not purely a style delta).
 *
 * Determinism: both trees are walked depth-first in index order; the helper
 * is pure and uses only the `kind`, `id`, `style`, and (for ElementNodes)
 * `children` fields. Other IR fields (e.g. `content`, `overrides`) are
 * IGNORED — those are not "style" deltas and would inappropriately tag a
 * cell whose only difference is e.g. a text content override.
 */
function treesDifferByStructureOrStyle(a: TreeNode, b: TreeNode): boolean {
  if (a === b)
    return false
  // Different kinds at the same position = structural divergence.
  if (a.kind !== b.kind)
    return true
  // Compare style shape via deep equality (handles undefined vs object,
  // object vs object with different nested values, etc.).
  if (!deepEqual(a.style, b.style))
    return true
  // Walk children in lockstep for ElementNodes only — leaves (text /
  // instance / slot) have no children to recurse into.
  if (a.kind === 'element' && b.kind === 'element') {
    const ach = a.children
    const bch = b.children
    if (ach.length !== bch.length)
      return true
    for (let i = 0; i < ach.length; i++) {
      if (treesDifferByStructureOrStyle(ach[i]!, bch[i]!))
        return true
    }
  }
  return false
}

/**
 * Local structural deep-equality for JSON-shaped values (objects + arrays +
 * primitives). Used by `treesDifferByStructureOrStyle` to compare `NodeStyle` shapes
 * without pulling in a dependency. The helper is intentionally NOT exported
 * — it's a private implementation detail of the variant-tree-propagation
 * branch and consumers should not rely on it.
 */
function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b)
    return true
  if (a === null || b === null)
    return a === b
  if (typeof a !== typeof b)
    return false
  if (typeof a !== 'object')
    return false
  if (Array.isArray(a) !== Array.isArray(b))
    return false
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length)
      return false
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i]))
        return false
    }
    return true
  }
  const ao = a as Record<string, unknown>
  const bo = b as Record<string, unknown>
  const ak = Object.keys(ao)
  const bk = Object.keys(bo)
  if (ak.length !== bk.length)
    return false
  for (const k of ak) {
    if (!Object.hasOwn(bo, k))
      return false
    if (!deepEqual(ao[k], bo[k]))
      return false
  }
  return true
}

/**
 * Transform factory wrapping `groupVariantsHelper`. Dispatches helper-returned
 * Issues via `ctx.report`.
 */
export function groupVariants(opts: GroupVariantsOpts): Transform {
  return (ir, ctx) => {
    const { ir: next, issues } = groupVariantsHelper(ir, opts)
    for (const i of issues) ctx.report(i)
    return next
  }
}
