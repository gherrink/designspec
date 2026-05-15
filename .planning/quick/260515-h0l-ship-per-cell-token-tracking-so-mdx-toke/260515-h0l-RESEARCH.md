# Quick Task 260515-h0l: per-cell token tracking in IR — Research

**Researched:** 2026-05-15
**Confidence:** HIGH (entire change footprint inspected at HEAD `cb9c6da`)
**Verification mode:** codebase grep + read; no external tools needed

## Summary

Populate `VariantMatrix.entries[cellKey].tokensUsed` in `groupVariantsHelper` and branch `renderTokensSection` in `compose.ts` to emit a nested-by-axis layout when `entries` is non-empty. Atomic path (no variants) unchanged. Per-cell tokens are sourced from each pre-merge sibling Component's own `tokensUsed` (it already carries the right values — extractTokenRefs runs per-Figma-child). The merge currently throws away that per-child provenance via Set-dedup at `groupVariants.ts:125-136`; replacing that with a per-cell accumulator is the entire IR-side change.

**Primary recommendation:**

1. **cellKey separator:** `,` (comma + space-less form, e.g. `variant=primary,state=hover`). It matches the existing precedent already shipped in `core/src/ir/types.ts:147` ("`size=md,tone=primary`") and `single-button.mdx:64` ("`tone=secondary` — sparse override"). The brief proposes `|`, but `|` is heavily overloaded inside MDX rendering (schematic `name="a|b|c"` joined values, markdown table cell separators, and explicit `&#124;` escape logic in `schematic.ts:109`). Using `|` for cellKeys would force escape/un-escape coordination across multiple emit paths; `,` carries no such cost.

2. **`VariantEntry` shape:** Inline `Partial<Component>` is already the type — extending it requires no new exported type. The `tokensUsed` field is already declared (line 122 of `schema.ts`: `tokensUsed: z.array(TokenReferenceSchema).optional()`) and already accepted by Zod. Populating it is purely additive — public-surface drift test stays green.

3. **Top-level `Component.tokensUsed`:** Keep the existing dedup-union as-is. It serves atomic Components, `style-dictionary` consumers (grep confirms none read `entries`), the `filter`/`rename` transforms (which walk `tokensUsed`), and the existing MDX frontmatter emission. The new `entries[].tokensUsed` is purely additive.

## User Constraints (from CONTEXT.md)

### Locked Decisions
- Storage: `VariantMatrix.entries[cellKey].tokensUsed` — populate the field that's been declared but empty since Phase 3 (D3-20 / D3-22).
- cellKey separator: planner picks (`|` or `,` or `;`) against existing precedent.
- No collapsing — per-cell rendering even when bindings repeat across an axis.
- Layout: nested headings by axis (`### {axisName}={axisValue}` / `#### {nestedAxisName}={value}` / ... / leaf bullet list).
- Atomic Components unchanged — flat `## Tokens` with groupTokens() buckets.
- Schema version stays at 1; `Ir.source.designspecVersion` stays at `0.3.0`.

### Claude's Discretion
- Exact `cellKey` separator (precedent search delivered below).
- Whether top-level `Component.tokensUsed` is computed-from-entries or maintained-in-parallel.
- Whether to drop `groupTokens()` first-segment bucketing at variant-set leaves.
- Public-surface drift test impact (verified: zero impact — see §8).
- Changeset shape (recommended: bundled minor, additive across `@designspec/core` + `@designspec/figma` + `@designspec/mdx`).

### Deferred Ideas (OUT OF SCOPE)
- Collapsing identical bindings across an axis.
- Schema-version bump.
- Re-architecting `groupTokens()` for atomic Components.

## 1. cellKey separator — pick `,`

Codebase precedent search (`grep entries.*=.*tone` / `Record<string,` / key-encoding sites):

| Location | Format | Source |
|----------|--------|--------|
| `core/src/ir/types.ts:147` | TSDoc says `"size=md,tone=primary"` | Type contract — most authoritative |
| `core/tests/fixtures/single-button.ts:64` | `'tone=secondary'` (single axis) | Shipping fixture |
| `mdx/tests/fixtures/ir/single-button.ts:63` | `'tone=secondary'` | Shipping fixture |
| `mdx/tests/fixtures/mdx/single-button.mdx:64` | `'tone=secondary'` (emitted body) | Shipping snapshot |
| `mdx/src/body/compose.ts:96-99` `renderNonDefaultCombinations` | `Object.keys(entries)` rendered VERBATIM inside `` `{key}` `` backticks | Live consumer |

The IR type doc and shipping fixtures already commit to `=`-pairs joined by `,`. There is no other encoding precedent. Pick `,` to (a) honor the type doc, (b) not break the existing `renderNonDefaultCombinations` snapshot test, and (c) avoid `|`'s overloading inside MDX schematic/table rendering.

Recommended `cellKey`: `"variant=primary,state=hover"` (no spaces after `,` — the IR doc shows no space; the existing fixture `'tone=secondary'` has none either; keeping it tight makes the rendered backtick-form on `renderNonDefaultCombinations` already-shipped output look identical).

**Rejected: `|`.** Already used as join-token inside schematic attributes (`name="a|b|c"`) and inside MDX table rows. The schematic explicitly escapes `|` → `&#124;` (`schematic.ts:109`). Using `|` inside cellKeys would mean every consumer that surfaces the key as a string would need to coordinate the escape — needless coupling.

**Rejected: `;`.** Has no precedent and conflicts with no existing system, but choosing it over `,` would create the only place in the codebase that uses `;` as a tuple separator. New convention for no benefit.

**Order:** Axis name=value pairs MUST appear in the SAME order as `axes[]` (which equals `opts.into.axes[]` order in the helper, which equals figma `componentPropertyDefinitions` insertion order). This is the only deterministic choice — see Pitfall 1.

## 2. groupVariantsHelper merge — exact pseudocode

Replace lines 125-136 of `packages/core/src/transforms/groupVariants.ts` (the dedup-union token-merge) AND extend the merged-Component construction at lines 192-194 (`entries: {}`).

```ts
// AFTER the existing localeCompare sort (line 92) and BEFORE the mergedAxes loop (line 161):

// Build per-cell entries from each sorted child's tokensUsed. cellKey is
// derived from the SAME AxisSpec[] order used to build mergedAxes — so the
// cellKey segments and the merged axes' `name` fields stay aligned.
const entries: Record<string, Partial<Component>> = {}
for (const c of sorted) {
  // Derive cellKey from opts.into.axes[] order — IDENTICAL to the order used
  // for mergedAxes. Both this loop AND the mergedAxes loop walk opts.into.axes
  // index-by-index, so segments and axes can never drift.
  const segments: string[] = []
  for (const spec of opts.into.axes) {
    segments.push(`${spec.name}=${spec.valueFromName(c)}`)
  }
  const cellKey = segments.join(',')
  // Shallow copy: TokenReference values are immutable plain objects
  // ({property,tokenName}). Sharing references is safe — but copying the array
  // protects against in-place mutation if a future transform pushes to it.
  entries[cellKey] = { tokensUsed: [...c.tokensUsed] }
}

// At the merged-Component construction (line 192-194):
variants: mergedAxes.length === 0
  ? null
  : { axes: mergedAxes, entries },
```

**Determinism of `entries` iteration order:** JavaScript object key order is insertion-order for string keys (V8 ECMA-262 §6.1.7.2). Since we iterate `sorted` in `localeCompare` order, `entries` is inserted in the same deterministic order. JSON.stringify preserves this. See Pitfall 3 for the caveat.

**Top-level `Component.tokensUsed`:** Keep the existing Set-dedup-union (lines 125-136) UNCHANGED. Reasoning:

| Approach | Pros | Cons | Verdict |
|----------|------|------|---------|
| (a) Empty — let entries supersede | Cleanest semantics | Breaks `filter.ts:127-138` (drops dropped-token cleanup for variant sets), breaks `rename.ts:131-138`, breaks atomic emit path uniformity | REJECTED |
| (b) Union of entries (recompute) | Single source of truth | Adds 5 LOC of recomputation for zero behavioral change | OK but pointless |
| (c) Keep existing dedup-union | Zero ripples; existing tests stay green; consumers keep working | "Two sources of truth" worry — but `entries` is the truth for variant-set Components; top-level is the truth for atomic Components AND the union view for variant-sets | **PICK** |

The existing helper already builds `mergedTokensUsed` via Set-dedup before we get to the axes loop. Leave it. Entries is purely additive data.

**Edge case — same cellKey twice:** Cannot happen given `pickVariantAxis` returns at least 1 axis and child names have `key=value` segments that uniquely identify cells in a well-formed Figma component set. But defensively: a second-write to the same cellKey simply overwrites. No warn, no merge — last sorted-child wins. (After `localeCompare` sort, "last" is deterministic.) Document this in a one-line comment; don't add policy for a state Figma can't legally produce.

## 3. Top-level `tokensUsed` semantics — keep existing

(See §2.) Variant-set Components carry BOTH the union (top-level `tokensUsed`) AND the per-cell decomposition (`entries[].tokensUsed`). The union remains the source of truth for:

- `filter.ts` (line 129) — walks `c.tokensUsed`. Variant-set Components keep dropped-token cleanup working without touching entries.
- `rename.ts` (line 131) — walks `c.tokensUsed`. Same.
- `mdx/src/render.ts` frontmatter (line 114) — emits `tokensUsed` in YAML. The frontmatter list is the right place to surface the union (one entry per (property,tokenName)). Per-cell decomposition belongs in body only.
- `style-dictionary` package — grep confirms no consumer reads `entries`.
- `cli/validate` / `cli/manifest` — grep confirms no consumer reads `entries`.

**Frontmatter implication:** YAML `tokensUsed:` block stays as today — the union list, dedup'd by (property,tokenName). The new entries surface is BODY-ONLY. This matches §6 below.

## 4. MDX renderer — branching at `renderTokensSection`

Current `renderTokensSection` (`compose.ts:110-118`) ALWAYS calls `groupTokens()`. The branch:

```ts
function renderTokensSection(component: SerializableComponent): string {
  const isVariantSet = component.variants !== null
    && component.variants.axes.length > 0
    && Object.keys(component.variants.entries).length > 0
  if (!isVariantSet) {
    // Atomic path — UNCHANGED. Buckets by Color/Spacing/Typography/etc.
    const grouped = groupTokens(component.tokensUsed)
    const groups: string[] = []
    for (const [label, refs] of grouped) {
      const bullets = refs.map(r => `- \`${r.property}\` → \`${r.tokenName}\``).join('\n')
      groups.push(`**${label}**\n${bullets}`)
    }
    return groups.join('\n\n')
  }
  // Variant-set path — nested-by-axis.
  return renderVariantTokensSection(component.variants)
}
```

The caller at `compose.ts:166-168` passes the full `component` (today it passes only `component.tokensUsed` — change the signature). The omit-rule at line 166 (`if (component.tokensUsed.length > 0)`) MUST become `if (component.tokensUsed.length > 0 || hasNonEmptyEntries)` so a variant-set Component with `tokensUsed: []` but populated `entries` still renders. (After the merge change, the union and entries can't disagree on non-emptiness — but make the check defensive.)

New helper:

```ts
function renderVariantTokensSection(variants: VariantMatrix): string {
  // Iterate axes in order (axes[0] → primary, axes[1] → secondary, ...).
  // For each combination of axis values where the cellKey exists in entries,
  // emit nested ### / #### / ##### headings and the leaf bullet list.
  // Cells absent from entries are SKIPPED — no empty leaf heading.
  return renderAxisLevel(variants.axes, variants.entries, 0, [])
}

function renderAxisLevel(
  axes: VariantMatrix['axes'],
  entries: VariantMatrix['entries'],
  axisIdx: number,
  prefix: Array<[string, string]>, // accumulated [axisName, value] pairs
): string {
  const blocks: string[] = []
  const axis = axes[axisIdx]!
  for (const value of axis.values) {
    const nextPrefix = [...prefix, [axis.name, value] as [string, string]]
    if (axisIdx === axes.length - 1) {
      // Leaf: build cellKey from prefix, look up entries, emit bullets if present.
      const cellKey = nextPrefix.map(([n, v]) => `${n}=${v}`).join(',')
      const cellTokens = entries[cellKey]?.tokensUsed ?? []
      if (cellTokens.length === 0) continue // skip absent cells — no empty headings
      const heading = `${'#'.repeat(axisIdx + 3)} ${axis.name}=${value}`
      // ASCII-strict (property, tokenName) sort — match stripForEmit precedent.
      const sorted = [...cellTokens].sort((a, b) => {
        const pc = a.property < b.property ? -1 : a.property > b.property ? 1 : 0
        return pc !== 0 ? pc : a.tokenName < b.tokenName ? -1 : a.tokenName > b.tokenName ? 1 : 0
      })
      const bullets = sorted.map(r => `- \`${r.property}\` → \`${r.tokenName}\``).join('\n')
      blocks.push(`${heading}\n${bullets}`)
    }
    else {
      const inner = renderAxisLevel(axes, entries, axisIdx + 1, nextPrefix)
      if (inner.length === 0) continue // skip whole subtree if no leaves under it
      const heading = `${'#'.repeat(axisIdx + 3)} ${axis.name}=${value}`
      blocks.push(`${heading}\n\n${inner}`)
    }
  }
  return blocks.join('\n\n')
}
```

**Drop `groupTokens()` first-segment bucketing for variant-set leaves.** The cell already partitions semantically (one bullet list per cell). Adding `**Color**`/`**Spacing**` headings inside each `#### state=hover` cell would push to 4-level nesting and triple the heading volume for marginal gain. The leaf is a flat bullet list, ASCII-sorted by (property, tokenName). This matches the CONTEXT discretion call ("Color buckets inside `state=hover` would add yet another heading layer; probably overkill").

**Heading depth:** axes[0] → `###` (3 hashes), axes[1] → `####`, axes[2] → `#####`. The `## Tokens` heading from the caller stays at level 2; the first axis nests under it at level 3. For 3-axis Button this gives `## Tokens / ### variant=primary / #### size=l / ##### state=hover / - bullets`.

## 5. cellKey iteration order in MDX

Iterate by walking `axes` outermost-to-innermost (cartesian product order). For axes `[variant, size, state]`, output every (variant, size, state) tuple in this order:

```
variant=primary, size=s, state=default
variant=primary, size=s, state=hover
variant=primary, size=m, state=default
variant=primary, size=m, state=hover
... (continues through all 12 combinations)
variant=secondary, size=l, state=hover
```

This produces output like:

```
## Tokens

### variant=primary

#### size=s

##### state=default
- `background` → `action.primary.background`

##### state=hover
- `background` → `action.primary.background-hover`

#### size=m

##### state=default
- ...
```

**Why walk by `axes[i].values` rather than by `Object.keys(entries)`:** Two reasons.

1. **Determinism:** `axes[i].values` order is set by `groupVariantsHelper` from sorted-child insertion (first-seen-post-sort). It's the contractual axis-value ordering. Using `Object.keys(entries)` yields the same insertion-order in practice, but coupling the rendering loop to `axes` makes the order self-evident from the type and resilient to future code that might mutate `entries` insertion order.
2. **Skip-empty for absent cells:** Walking `axes` makes "this (variant, size, state) tuple has no entry" obvious — we look up the cellKey and `continue` if absent. Walking `Object.keys(entries)` requires unpacking each key to know which axis tree branch it belongs to, then re-grouping — more code for the same output.

**Cells absent from entries (e.g. variant=primary,size=s,state=focus where Figma didn't define that combination, or where it has no token bindings):** SKIPPED. No empty leaf heading. Achieved via `if (cellTokens.length === 0) continue` in `renderAxisLevel` (see §4 pseudocode).

## 6. MDX frontmatter — `variants:` block stays unchanged

Verified by reading `packages/mdx/src/render.ts` (`buildFrontmatterValue` lines 82-89) and `packages/mdx/src/frontmatter/stripForEmit.ts` (lines 61-83):

- Frontmatter `variants:` ONLY serializes `axes[]` (name, values, default per-axis). It does NOT walk `entries`.
- `stripForEmit` preserves `variants` verbatim: `// variants & notes intentionally preserved verbatim` (line 81 comment). Entries are passed through untouched.
- The `tokensUsed:` block in frontmatter (line 114-118) emits `Component.tokensUsed` (the union — see §3). Entries do NOT surface in frontmatter.

**Conclusion:** Per-cell entries are body-only. No frontmatter changes needed. No new field appears in the YAML emit shape.

**Existing `### Non-default combinations` subsection** (`compose.ts:91-101`): This subsection iterates `Object.keys(entries)` and emits `` - `{key}` — sparse override on {fields} ``. After this change, that subsection will START surfacing every cell, because every cell now has `tokensUsed` as an override field. The output would balloon from "occasional sparse overrides" to "every cell listed".

**Three options for the subsection:**

(i) Keep as-is — accept the explosion (`### Non-default combinations` becomes long for variant sets).
(ii) Filter to skip entries whose only field is `tokensUsed` (preserves original "sparse override" semantics; tokens get their own dedicated heading at `## Tokens`).
(iii) Delete the subsection entirely — it was Phase 8 placeholder rendering (D8-14) for a feature that hasn't shipped.

**Recommendation: (ii).** Surgical, preserves existing test (`single-button.mdx:63-64` snapshot expects `tone=secondary — sparse override on description`), avoids body-bloat. One-liner:

```ts
const keys = Object.keys(entries).filter((k) => {
  const fields = Object.keys(entries[k] ?? {})
  // Skip entries whose only override is tokensUsed — those surface via the
  // nested `## Tokens` section, not the sparse-override placeholder.
  return !(fields.length === 1 && fields[0] === 'tokensUsed')
})
```

## 7. Test impact analysis

Categorized inventory of every site that touches `entries`:

### Category A — Survives unchanged (passes through code, no behavioral assertion on emptiness)

| File:Line | Why it survives |
|-----------|-----------------|
| `core/src/ir/schema.ts:112-130` | `entries: z.record(z.string(), Partial<Component>)` — already accepts populated values; populating it doesn't trip Zod |
| `core/tests/ir/schema.test.ts:152-195` | Uses `entries: {}` as a no-op for axis-default tests; passing `entries: {}` stays valid |
| `mdx/tests/fixtures/ir/single-button-with-notes.ts:31` `entries: {}` | Atomic-test territory, no change |
| `mdx/tests/fixtures/ir/header-mobile.ts:66` `entries: {}` | Atomic-test territory, no change |
| `mdx/tests/fixtures/ir/single-button-without-notes.ts:30` `entries: {}` | Atomic-test territory, no change |
| `mdx/tests/body/schematic.test.ts:78,162,226,324,364` | All use `entries: {}` for schematic test isolation, no change |
| `mdx/tests/body/tables.test.ts:13,18,32,44` | renderVariantsTable tests, doesn't read entries beyond `axes.length === 0` check |
| `mdx/tests/body/compose.test.ts:221,230` | WR-04 delimiter-scan tests; `entries: {}` not asserted |
| `core/tests/fixtures/single-button.ts:64` `entries: { 'tone=secondary': { description: 'Secondary tone variant.' } }` | Survives — it's a partial-override on `description`, not `tokensUsed` |
| `mdx/tests/fixtures/ir/single-button.ts:63` (same shape) | Survives — also a description override |
| `mdx/tests/fixtures/mdx/single-button.mdx:63-64` snapshot | Survives IF we adopt §6 recommendation (ii); the description-override stays visible |

### Category B — Needs UPDATE to assert populated entries

| File:Line | Change required |
|-----------|-----------------|
| `core/tests/transforms/groupVariants.test.ts:58-63` "emits empty entries when all matched components are structurally identical except name" | INVERT — after change, even structurally identical loose-variant siblings get cells with `tokensUsed: []` (empty array, but present). Either rewrite assertion to expect 3 entries each with empty tokensUsed, OR delete the test as superseded by the new "entries populated correctly" test |
| `mdx/tests/fixtures/ir/multi-axis-button.ts:39` `entries: {}` | EXTEND — populate with per-cell tokensUsed across all 4×3×3 cells (or a subset) so the render test in `render.test.ts` lines 270-345 can assert the new nested layout |
| `mdx/tests/render.test.ts:270-345` multi-axis describe block | EXTEND — add assertion that `## Tokens` contains nested `### variant=...` / `#### size=...` / `##### state=...` headings AND per-cell bullets. Add negative assertion: NO `**Other**` heading anywhere in the multi-axis output |

### Category C — Needs NEW test coverage

| Test | Purpose |
|------|---------|
| `core/tests/transforms/groupVariants.test.ts` — new describe block | Multi-axis fixture extended with per-child `tokensUsed`; assert `entries['variant=primary,size=l,state=default'].tokensUsed` matches the expected child's tokens exactly; assert insertion order of `entries` is deterministic across two calls |
| `figma/tests/normalizer/index.test.ts` — new test in multi-axis-defaults describe block | End-to-end REST/plugin-shape fixture: give 2 of the 12 sibling children one boundVariable each; after `defaultNormalizer`, assert merged Component's `variants.entries['variant=primary,size=l,state=default'].tokensUsed` matches |
| `mdx/tests/render.test.ts` multi-axis describe | Negative: rendered MDX contains no `**Other**` heading; positive: contains `### variant=primary`, `#### size=l`, `##### state=default`, bullet `- \`background\` → \`action.primary.background\`` |
| `mdx/tests/render.test.ts` — atomic regression | Existing `singleButton` snapshot (`single-button.mdx`) MUST stay byte-identical (the atomic path is unchanged) |

### Category D — Snapshot regeneration

`mdx/tests/fixtures/mdx/single-button.mdx` — IF §6 (ii) is adopted, line 64 stays `- \`tone=secondary\` — sparse override on description`. The snapshot stays byte-identical, just verify after re-run.

**Final grep command for the planner:** `grep -rn "entries: {}\|entries:.*}\|variants.entries" packages/{core,figma,mdx}/tests/` — yields 15 sites total (counted in the inventory above).

## 8. Public-surface drift — zero impact

Verified by reading `core/tests/public-surface.test.ts` (entire file):

- The drift test asserts 22 type-only exports (`Component`, `VariantMatrix`, etc.) and 25 runtime exports (`groupVariantsHelper`, `transforms.*`, etc.). See lines 60-69 and 92-124.
- `VariantMatrix` is ALREADY exported (line 44, line 69).
- `VariantEntry` is NOT a separate type — the CONTEXT brief proposed it, but `VariantMatrix.entries` is already typed as `Record<string, Partial<Component>>` (`types.ts:149`) and the Zod schema accepts populated entries (`schema.ts:112-130`). Populating `tokensUsed` inside a `Partial<Component>` is purely structural — no new symbol.
- **Recommendation:** Do NOT introduce a `VariantEntry` exported type. Keep using `Partial<Component>` inline. Zero drift, zero new public-surface symbols, zero changes to `public-surface.test.ts`. The CONTEXT brief's proposed `VariantEntry` shape is achievable WITHOUT introducing a new type.

If a future iteration wants to narrow `entries` to ONLY allow `{ tokensUsed }` and not arbitrary `Partial<Component>`, that's a typing tightening — but it's a separate concern, and it would BREAK the existing single-button fixture's `entries: { 'tone=secondary': { description: '...' } }`. Don't bundle it with this task.

## 9. Pitfalls to avoid

### Pitfall 1: cellKey segment order MUST match `opts.into.axes[]` order
**What goes wrong:** If the merge loop builds cellKey as `state=hover,variant=primary` for child A and `variant=primary,state=hover` for child B (e.g. by iterating different keys in different orders), the same logical cell gets two cellKeys and the entries object has duplicate-but-different keys for the same cell.
**Why it happens:** Easy to write `Object.keys(child.figmaName segments)` ordering, or to iterate `child.tokensUsed` to derive cellKeys instead of the AxisSpec order.
**How to avoid:** Build cellKey by iterating `opts.into.axes[]` in array-index order, calling `spec.valueFromName(c)` for each spec. The pseudocode in §2 does exactly this.
**Warning signs:** `entries` has 2× the expected key count, or keys that look like the same cell with reordered segments.

### Pitfall 2: MDX renderer cellKey reconstruction MUST match the merge encoding
**What goes wrong:** Merge writes `"variant=primary,state=hover"`. Renderer reconstructs `"variant=primary, state=hover"` (with a space). Lookup fails; cell is silently skipped; output shows no tokens for that cell.
**Why it happens:** Two distinct code paths constructing the same string format. Subtle whitespace drift.
**How to avoid:** Define one helper `cellKey(axisName, axisValue, ...)` and use it from both sides. Or: define the join as `.join(',')` with no spaces in BOTH places. Add a unit test in `core/tests/transforms/groupVariants.test.ts` that asserts the exact cellKey string format (e.g. `expect(Object.keys(entries)).toContain('variant=primary,state=hover')`).
**Warning signs:** `## Tokens` section under a variant heading is empty in the rendered output even though IR has entries populated.

### Pitfall 3: JSON serialization preserves object key insertion order (de facto) but is NOT spec-guaranteed
**What goes wrong:** `last-pull.ir.json` round-trip changes `entries` key order across a serialize/deserialize cycle, breaking the diff-friendly determinism contract.
**Why it happens:** ECMA-262 specifies string keys preserve insertion order (V8 implements it). JSON.parse implementations (V8, Node, browsers) all preserve key order. BUT the JSON spec itself (RFC 8259 §4) calls object members "an unordered set" — a strict implementation could reorder.
**How to avoid:** In practice, `JSON.stringify` and `JSON.parse` in Node/V8 preserve insertion order. The existing IR uses object-keyed maps elsewhere (`TokenVariable.values`, `Variant.entries` always — just empty until now). No change needed; document the assumption.
**Defensive option:** If the planner wants belt-and-braces, in the renderer call `Object.keys(entries).sort()` before iteration — but this would break the axes-order iteration semantics from §5. Better: iterate `axes` (as proposed) so cell order is derived from axis declaration, not entries' insertion order.
**Warning signs:** None — V8 keeps insertion order. The risk is theoretical for v1.

### Pitfall 4: Delimiter validation MUST scan `entries[].tokensUsed` too
**What goes wrong:** A token reference with a property string containing the literal `<!-- designspec:reference:start -->` lands inside an `entries[cellKey].tokensUsed` array. The existing scan at `compose.ts:269-277` walks `c.tokensUsed` (top-level), not `c.variants?.entries[*].tokensUsed`. The delimiter ends up rendered inside the nested-token section, corrupting future splices.
**Why it happens:** The new entries surface introduces a second token-bearing site that the WR-04 delimiter scan was never extended to.
**How to avoid:** Extend the `tokenFieldsHit` check at `compose.ts:269-277` to ALSO walk `c.variants?.entries`:
```ts
const tokenFieldsHit = c.tokensUsed.some(...) || (
  c.variants !== null && Object.values(c.variants.entries).some(e =>
    (e.tokensUsed ?? []).some(t => containsDelimiter(t.property) || containsDelimiter(t.tokenName))
  )
)
```
**Warning signs:** Existing `WR-04 test 20` (`compose.test.ts:252-258`) still passes (uses top-level); add a new test 20b that puts the delimiter inside an entries cell and asserts the warn fires.

### Pitfall 5: Don't drop the existing `groupTokens()` import even though variant-set leaves don't use it
**What goes wrong:** Refactoring zeal removes `groupTokens` import; atomic-component path breaks at the next emit.
**Why it happens:** Mechanical "unused import" cleanup.
**How to avoid:** Atomic path KEEPS `groupTokens`. Don't delete `tokenGrouping.ts` or its export. The two paths share `renderTokensSection` but branch internally.
**Warning signs:** `singleButton` snapshot test breaks; `**Color**`, `**Spacing**` headings missing from atomic output.

### Pitfall 6: `renderNonDefaultCombinations` over-renders after entries get populated
**What goes wrong:** Every variant-set cell now appears in entries (because `tokensUsed` is non-empty for at least some cells). The existing `### Non-default combinations` subsection iterates `Object.keys(entries)` and writes one bullet per cell. For 4×3×4 = 48 cells, the subsection grows from 1 bullet to 48 bullets.
**Why it happens:** D8-14's placeholder subsection was designed for sparse overrides (occasional cells with description / props deltas). Now every cell shows up.
**How to avoid:** Filter the keys in `renderNonDefaultCombinations` to exclude entries whose ONLY field is `tokensUsed` (see §6 recommendation ii). Surgical one-liner; preserves existing snapshot.
**Warning signs:** `single-button.mdx` snapshot diff shows the `### Non-default combinations` subsection ballooning, or `## Tokens` section misses entries.

## 10. Quick wins / simplifications

- **No `VariantEntry` exported type needed.** Inline `Partial<Component>` works; public-surface stays unchanged (§8). Saves one symbol, one type-export drift test update, one Zod schema export.
- **No frontmatter changes.** Entries are body-only (§6). Saves frontmatter serializer churn, YAML key-order updates, snapshot regeneration for atomic fixtures.
- **No `stripForEmit` walk into entries.** It already preserves `variants` verbatim (line 81 of `stripForEmit.ts`). Saves the strip-layer mutation. The body renderer reads entries directly off the preserved structure.
- **No new `variantTokenGrouping.ts` file.** Put `renderVariantTokensSection` + `renderAxisLevel` inline in `compose.ts` — they're tightly coupled to the body composer's heading levels (axisIdx+3) and the omit-empty rule. A separate file would add module overhead for ~30 LOC.
- **No `Component.tokensUsed` recomputation.** Keep the existing Set-dedup union (§3). Saves a second iteration over entries; preserves filter/rename behavior.
- **One `cellKey()` helper used by both merge and render.** Define once in `core/src/transforms/groupVariants.ts`, export, import from MDX side. Eliminates Pitfall 2 (format drift between merge and render). ~5 LOC. Counts as a quick win because it's a single source of truth.

## Confidence Assessment

| Area | Level | Why |
|------|-------|-----|
| cellKey separator choice (`,`) | HIGH | Direct precedent in 3 production source files + 2 fixtures + 1 snapshot |
| Merge pseudocode | HIGH | Inspected groupVariants.ts:89-194 in full; the change site is a 12-line block |
| MDX branch logic | HIGH | renderTokensSection is 9 lines today; the branch is at one call site |
| Top-level `tokensUsed` semantics | HIGH | Grep confirms no entries-consumer in cli/style-dictionary; filter/rename use top-level only |
| Public-surface zero-drift | HIGH | Public-surface test file inspected; VariantMatrix already exported; no new symbols proposed |
| Frontmatter zero-impact | HIGH | render.ts buildFrontmatterValue and stripForEmit lines inspected |
| Test impact inventory | HIGH | Exhaustive grep returned 15 hits across packages, each classified individually |
| JSON key-order determinism | MEDIUM | Spec ambiguous, V8 implementation reliable; flagged as Pitfall 3 with mitigation |
| Pitfall 4 (delimiter scan extension) | HIGH | The compose.ts:269-277 scan site is verified to NOT walk entries |

## Sources

### Primary (HIGH confidence) — files read in full
- `packages/core/src/ir/types.ts` (lines 1-150)
- `packages/core/src/ir/schema.ts` (lines 1-152)
- `packages/core/src/transforms/groupVariants.ts` (lines 1-230)
- `packages/core/tests/transforms/groupVariants.test.ts` (lines 1-280)
- `packages/core/tests/fixtures/multi-axis-variants.ts`
- `packages/core/tests/fixtures/loose-variants.ts`
- `packages/core/tests/public-surface.test.ts`
- `packages/figma/src/normalizer/index.ts` (lines 1-441)
- `packages/figma/src/normalizer/tokenRefs.ts`
- `packages/figma/src/normalizer/components.ts`
- `packages/figma/tests/normalizer/index.test.ts` (lines 1-580)
- `packages/mdx/src/body/compose.ts` (lines 1-320)
- `packages/mdx/src/body/tokenGrouping.ts`
- `packages/mdx/src/body/tables.ts`
- `packages/mdx/src/body/delimiter.ts`
- `packages/mdx/src/render.ts`
- `packages/mdx/src/frontmatter/stripForEmit.ts`
- `packages/mdx/src/frontmatter/serialize.ts`
- `packages/mdx/tests/render.test.ts`
- `packages/mdx/tests/body/compose.test.ts` (lines 1-280)
- `packages/mdx/tests/fixtures/ir/multi-axis-button.ts`
- `packages/mdx/tests/fixtures/ir/single-button.ts`
- `packages/mdx/tests/fixtures/mdx/single-button.mdx`
- `sandbox/smoketest/.designspec/specs/button.mdx`
- `sandbox/smoketest/.designspec/last-pull.ir.json` (Button object inspected)

### Grep verification queries
- `entries\b` across packages — 30 hits classified
- `tokensUsed` across packages — 60 hits classified (filter, rename, render, manifest, validate)
- `VariantMatrix|VariantEntry` across packages — 50 hits, no `VariantEntry` found in code (only in CONTEXT.md)
- `variants\.entries|variants?\.entries` in cli/style-dictionary — zero hits (confirming no entries consumer)

## Metadata

**Research date:** 2026-05-15
**Valid until:** task execution — codebase is fast-moving but this scope is narrow
