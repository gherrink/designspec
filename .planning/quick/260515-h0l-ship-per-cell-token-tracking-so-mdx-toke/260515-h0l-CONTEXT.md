# Quick Task 260515-h0l: ship per-cell token tracking so MDX `## Tokens` relates tokens to variant slots — Context

**Gathered:** 2026-05-15
**Status:** Ready for research + planning

<domain>
## Task Boundary

Today's smoketest Button MDX renders 27 token references flat under `## Tokens` → `**Other**` heading, with rows like:

```
- `background` → `action.primary.background-hover`
- `background` → `action.secondary.background-disabled`
- `border` → `action.tertiary.text-disabled`
```

The list has no value — a reader can't tell which variant×state combo each token applies to.

**Root cause** (verified at HEAD `cb9c6da`):
- `extractTokenRefs` (`packages/figma/src/normalizer/tokenRefs.ts`) walks the component node tree and emits a flat `TokenReference[]` per Component carrying only `{ property, tokenName }`.
- `normalizeComponent` produces one Component per Figma variant child (with that child's `figmaName` carrying the slot map, e.g. `"variant=primary, size=l, state=default"`).
- `groupVariantsHelper` at `packages/core/src/transforms/groupVariants.ts:89-100` merges sibling `tokensUsed` arrays via Set dedup keyed by `${property}\x00${tokenName}` — **per-slot provenance is discarded here**.
- By the time MDX renders, the merged Component's `tokensUsed` is one flat bag with no axis information; `tokenGrouping.ts` classifies by first-segment (`action.*` → "Other") and emits one bullet list.

**Target end-state** (sandbox/smoketest Button after `designspec pull`):

```
## Tokens

### variant=primary

#### state=default
- `background` → `action.primary.background`
- `text` → `action.primary.text`

#### state=hover
- `background` → `action.primary.background-hover`

### variant=secondary

#### state=default
- `background` → `action.secondary.background`
...
```

</domain>

<decisions>
## Implementation Decisions (LOCKED)

### Storage: `VariantMatrix.entries[cellKey].tokensUsed` (LOCKED)

The IR's `VariantMatrix.entries` field has been declared but unpopulated since Phase 3 (D3-20 / D3-22 — entries were `{}` because Phase 3 deferred "richer diffing"). This task finally populates it.

**Shape**:

```ts
type VariantMatrix = {
  axes: Axis[]
  entries: Record<string, VariantEntry>
}

type VariantEntry = {
  tokensUsed: TokenReference[]
  // future fields can land here without ripples
}
```

**cellKey format**: `"variant=primary|state=hover"` — axis-name=axis-value pairs joined with `|` separator, in the SAME order as `axes[]`. Deterministic and round-trippable. The planner picks the exact separator (the brief uses `|` but `,` or `;` work too; planner confirms against the project's existing key-encoding conventions in `composition.ts` / `stripForEmit.ts`).

**Top-level `Component.tokensUsed`**: Stays as the dedup-union for atomic Components (no variants) AND for backward-compat with any consumer that just wants the bag-of-tokens (e.g. validate command, style-dictionary emitter). For variant-set Components, this is the union across all `entries[].tokensUsed`. Planner confirms whether this is automatically derived or set explicitly.

**Atomic Components** (no `variants` block / `variants: null`): unchanged. `tokensUsed` stays as today's flat array. No `entries` to populate.

**Single-axis Components**: One axis → cellKeys like `"variant=primary"`. Rendering naturally degrades to one sub-heading per variant value with no nested second axis.

### Collapsing: No collapsing — show per-cell (LOCKED)

If `action.primary.background-hover` binds at `(variant=primary, size=s, state=hover)`, `(variant=primary, size=m, state=hover)`, `(variant=primary, size=l, state=hover)`, it shows in three places — once per cell. Zero inference, zero surprises.

Rationale: The data isn't yet rich enough to know whether identical-binding-across-an-axis means "I'm size-independent" or "I happen to be the same right now." Collapsing requires that judgment; we leave it to a future enhancement.

The smoketest output will be verbose in some places (e.g. `text` color may repeat across sizes for the same variant+state) — that's accepted as honest output.

### Layout: Nested headings by axis (LOCKED)

Rendering pattern:
- `## Tokens` (existing heading)
- `### {primary-axis-name}={primary-axis-value}` (one per primary-axis value present in `entries`)
- `#### {secondary-axis-name}={secondary-axis-value}` (one per secondary-axis value present under that primary axis)
- ... deeper for tertiary, quaternary axes (rare, but supported)
- Leaf: bullet list of tokens — `- \`{property}\` → \`{tokenName}\``

Axis order matches `axes[]` order in the IR (which matches the first-seen order in the Figma source — D8-04 et al.).

For atomic Components (no variants): existing behavior unchanged — flat `## Tokens` with `groupTokens()` bucket sub-headings (`### Color`, `### Border`, etc.). Planner verifies the existing path remains intact.

For multi-axis Components: `groupTokens()` (`packages/mdx/src/body/tokenGrouping.ts`) — which today buckets by first-segment Color/Spacing/Typography/etc. — is REPLACED at the per-cell leaf? Or is it called INSIDE each leaf? **Open implementation detail** for the planner: my recommendation is to drop the Color/Spacing/Typography bucketing at variant-set leaves (the cell already partitions semantically), but keep it for atomic Components. Planner confirms.

### Schema version: Stay at 1 (LOCKED)

User note: project is not published; smoketest is the first try. No backwards-compat concerns. The change is additive — `VariantEntry` is new but `entries` was always part of the type. Zod looseObject tolerates new fields.

**No bump** to `Ir.source.designspecVersion` either (currently `'0.3.0'`) — unless the planner finds a strict-equality version check somewhere that would reject IRs with populated `entries`. Planner spot-checks `validate`, `checkArtifactSchemaVersion`, `checkPluginVersion`, manifest writer.

### Claude's Discretion

- Exact `cellKey` separator (`|` vs `,` vs `;`) — planner picks against existing precedent (search `composition.ts`, `stripForEmit.ts`, `tables.ts` for similar key-encodings).
- Whether `Component.tokensUsed` (top-level) is COMPUTED from `entries` at merge time vs MAINTAINED in parallel — planner picks; either is acceptable as long as the public-surface shape is clear.
- Whether to drop the `groupTokens()` first-segment bucketing at variant-set leaves (where each cell already semantically partitions) or keep it nested inside cells. Planner picks based on rendering volume — Color buckets inside `state=hover` would add yet another heading layer; probably overkill.
- Public-surface drift test impact — `TokenReference` is unchanged (still `{ property, tokenName }`); `VariantMatrix` now actually populates `entries`. Drift test on `@designspec/core`'s exported symbols should not change (entries was always typed). Planner confirms.
- Changeset shape — additive change across `@designspec/core` (IR populates entries), `@designspec/figma` (normalizer stamps entries), `@designspec/mdx` (renders new layout). Suggested: bundled minor. Planner confirms / downgrades to patch if no public-surface change.

</decisions>

<specifics>
## Specific Ideas

**Files in scope:**

- `packages/core/src/ir/types.ts` — extend `VariantMatrix.entries` from the placeholder shape to a populated `Record<string, VariantEntry>` with a typed `VariantEntry`.
- `packages/core/src/transforms/groupVariants.ts` — replace the dedup-union token-merge (lines 89-100) with a per-cell-keyed accumulator. Build `entries[cellKey] = { tokensUsed }` by iterating each sorted child Component, deriving its cellKey from its `source.figmaName` segments (which still match the axisKey from `opts.into.axes[]`), and copying its `tokensUsed` into the bucket.
- `packages/figma/src/normalizer/tokenRefs.ts` — unchanged (per-component extraction stays as-is; the multi-axis stamping happens during the groupVariantsHelper merge).
- `packages/figma/src/normalizer/index.ts` — verify the `valueFromName` callback passed to `groupVariantsHelper.opts.into.axes[]` still extracts the right axis value (`extractAxisValueFromFigmaName`) — should be unchanged.
- `packages/mdx/src/body/compose.ts` — `renderTokensSection` now branches: `component.variants` and `entries` non-empty → render nested-by-axis layout; else → existing groupTokens() flat layout.
- `packages/mdx/src/body/tokenGrouping.ts` — keep as-is for the atomic path; may add a helper for the new per-cell rendering OR a new module `variantTokenGrouping.ts`.
- `packages/mdx/src/body/compose.ts` (delimiter validation around line 269) — extend the delimiter guard to scan `entries[].tokensUsed` too if it currently only scans top-level `tokensUsed`.
- `packages/mdx/src/frontmatter/stripForEmit.ts` — frontmatter strips token references; if it walks `tokensUsed` for stripping, it must also walk `entries[].tokensUsed` (planner checks; this may be a no-op if it strips at the top level only).

**Regression tests:**

1. `packages/core/tests/transforms/groupVariants.test.ts` — multi-axis fixture → assert `entries` populated correctly, keyed by `cellKey`, each cell carrying the right tokens for its (axis, value) tuple.
2. `packages/figma/tests/normalizer/index.test.ts` — end-to-end fixture: REST-shaped multi-axis Button with per-child boundVariables → after `defaultNormalizer`, assert merged Component's `variants.entries['variant=primary|state=hover']` has exactly the tokens that the primary-hover child had.
3. `packages/mdx/tests/render.test.ts` — multi-axis Button IR fixture (with `entries` populated) → rendered MDX contains the nested `### variant=primary` → `#### state=hover` headings AND the per-cell token bullets. Negative assertion: NO `**Other**` heading anywhere in the multi-axis output.
4. `packages/mdx/tests/body/...` — atomic Component (no variants) still renders flat `## Tokens` with groupTokens buckets — existing tests pass unchanged.
5. `packages/core/tests/public-surface.test.ts` — verify drift test still passes (no symbol surface change expected).

**Manual reverify** (out of plan scope — documented in SUMMARY.md):
```
cd sandbox/smoketest && designspec pull
```
Expect `button.mdx` `## Tokens` section grouped by `variant=` then `state=`, no flat `Other` heading.

</specifics>

<canonical_refs>
## Canonical References

- **D3-20 / D3-22** — `VariantMatrix.entries` was always part of the type; Phase 3 deferred populating it
- **D8-27 / D8-28** — `groupTokens()` first-segment bucketing for atomic Components (Color / Spacing / Border / etc.) — preserved for the atomic-component path
- **D8-18** — `## Tokens` heading rendered as group-headed bullet list, NOT a table (per the no-tables-for-tokens decision) — preserved; we go to nested headings instead of a table
- **Today's just-shipped multi-axis work (quick-260515-cfa)** — `axes: AxisSpec[]` carries axis-name + valueFromName; this task piggybacks on that same axis info to derive cellKeys at merge time
- **`packages/figma/src/normalizer/index.ts:extractAxisValueFromFigmaName`** — parses `"variant=primary, size=l, state=default"` segments — reuse for cellKey derivation

</canonical_refs>
