import type { Issue } from '../interfaces/issue.ts'
import type { Component, Ir } from '../ir/types.ts'
import type { Transform } from '../pipeline/types.ts'
import { info, warn } from '../interfaces/issue.js'

/**
 * Options for `groupVariants` and `groupVariantsHelper`.
 *
 * Per D3-19: single-axis in v1. Multi-axis is deferred (additive extension via
 * `axes: { name, valueFromName }[]` in v1.x).
 */
export interface GroupVariantsOpts {
  match: (c: Component) => boolean
  into: {
    name: string
    axis: string
    valueFromName: (c: Component) => string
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
 *   - variants: VariantMatrix with axes[0] populated; entries is `{}` when all
 *     matched components are structurally identical except for name (Phase 3
 *     happy path; richer diffing deferred per the plan note)
 */
export function groupVariantsHelper(ir: Ir, opts: GroupVariantsOpts): { ir: Ir, issues: Omit<Issue, 'source'>[] } {
  const issues: Omit<Issue, 'source'>[] = []
  const matches = ir.components.filter(opts.match)
  if (matches.length < 2) {
    issues.push(info(`groupVariants: matched ${matches.length} components for axis '${opts.into.axis}'; nothing to group`))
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

  // Merge tokensUsed by (property, tokenName) tuple.
  const seenTokens = new Set<string>()
  const mergedTokensUsed: typeof sorted[number]['tokensUsed'] = []
  for (const c of sorted) {
    for (const tu of c.tokensUsed) {
      const key = `${tu.property}\x00${tu.tokenName}`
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

  // VariantMatrix.axes[0]: values derived via valueFromName, deduped in first-seen (post-sort) order.
  // JS Set preserves insertion order, so combined with the localeCompare sort above this yields
  // deterministic, first-occurrence-wins dedup. Without dedup, N siblings sharing the same
  // axis value (e.g. 'Button/Primary-A' and 'Button/Primary-B' both mapping to 'primary')
  // would produce duplicate entries in the axis values list.
  const axisValues = Array.from(new Set(sorted.map(c => opts.into.valueFromName(c))))

  // D8-01 (Phase 8 Plan 01): merge composition arrays — concat + dedupe + sort.
  // Loose variants typically carry composition=[] (atomic siblings), but the merge
  // is defensive: if any sibling does carry sub-component refs, surface them in
  // the merged result. `composition` is optional in the IR type until Plan 02
  // populates it, so we tolerate undefined here. Per-axis defaults from siblings
  // are NOT merged here — they're a figma-side concern (D8-05); the helper sets
  // default-less axes and the figma normalizer post-mutates as needed.
  const compositionSet = new Set<string>()
  for (const c of sorted) {
    for (const name of c.composition ?? []) compositionSet.add(name)
  }
  const mergedComposition = [...compositionSet].sort()

  const merged: Component = {
    id: slugify(opts.into.name),
    name: opts.into.name,
    ...(first.description !== undefined ? { description: first.description } : {}),
    source: first.source,
    props: [...propsByName.values()],
    slots: [...slotsByName.values()],
    tokensUsed: mergedTokensUsed,
    variants: {
      axes: [{ name: opts.into.axis, values: axisValues }],
      entries: {},
    },
    notes: mergedNotes,
    composition: mergedComposition,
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
