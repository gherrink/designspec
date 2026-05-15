# Quick Task 260515-cfa: fix REST node.key=null collapse and ship multi-axis variant grouping — Context

**Gathered:** 2026-05-15
**Status:** Ready for research + planning

<domain>
## Task Boundary

Two distinct bugs surfaced by `sandbox/smoketest` after switching `source.file` from `'plugin'` to `'rest'`:

**Bug A — REST returns `key: null` on every COMPONENT/COMPONENT_SET node**

Evidence from `sandbox/smoketest/.designspec/figma/file.json`:
- All 225 COMPONENTs and 27 COMPONENT_SETs in the `document` tree have `"key": null`.
- The cross-file componentKey hash (e.g. `"5b3481a674..."`) lives only in the top-level `response.components` Record, keyed by **nodeId** (e.g. `"69:647"`), with the actual hash as the inner `.key` field.
- The plugin path populates `node.key` itself in `packages/figma-plugin/src/code.ts:202-203` — that's why this never surfaced.

**Symptom**: `componentToParentSet` Map in `packages/figma/src/normalizer/index.ts` becomes `Map<null, lastSetKey>` (single-entry collapse). The match predicate `componentToParentSet.get(c.source.figmaKey) === setKey` matches all components in every iteration. After 27 COMPONENT_SET iterations only ONE merged Component remains, named after whichever set ran last (Header-Mobile in the smoketest), with 225 chaotic axis "values" (a mix of component names like `"Activity-Card"` and partial figma names like `"close, size=l, state=default"`).

**Bug B — `groupVariantsHelper` is single-axis only**

`packages/core/src/transforms/groupVariants.ts` ships D3-19's deferred-to-v1.x single-axis form: `opts.into.axis + valueFromName` produces `axes[0]` and the figma normalizer's `pickVariantAxis` flattens secondary axes into `Component.notes`. The IR's `axes: Axis[]` type is structurally multi-axis, but the producer side never populated `axes[1+]`.

**Target end-state** (sandbox/smoketest Button, after `designspec pull`):
- IR Component "Button" has `variants.axes` with 3 entries: `{name: 'variant', values: ['primary','secondary','tertiary','gradient']}`, `{name: 'size', values: ['s','m','l']}`, `{name: 'state', values: ['default','hover','focus']}` (exact values depend on Figma source).
- `button.mdx` schematic renders `<Button variant="primary|secondary|tertiary|gradient" size="s|m|l" state="default|hover|focus" />`.
- `button.mdx` Variants table has one row per axis.
- No `"Multi-axis variant set; secondary axes flattened into notes"` note in `Component.notes`.

</domain>

<decisions>
## Implementation Decisions

### REST key resolution — mutate node tree at extract-time (LOCKED)

`extractComponentNodes` resolves each node's key via a `resolveNodeKey(node, components, componentSets)` helper BEFORE recursion. Resolution order: `node.key` → `response.components[node.id].key` → `response.componentSets[node.id].key` → `node.id` (last-resort fallback for nodes outside both Records — extremely defensive).

The walker pushes `{ ...node, key }` (shallow-spread with the resolved key) into the output so downstream code (normalizeComponent reading `componentNode.key`, the `componentToParentSet` build in defaultNormalizer, instance/slot resolvers) does NOT need to change.

**Why this approach (vs threading a KeyResolver):** Smallest surface area. Plugin path is unaffected (`node.key` is already populated → first branch of resolveNodeKey wins). Per ADR-0007's cross-file-stable componentKey contract, falling back to the inner Record `.key` preserves cross-file stability; the `node.id` final fallback is for nodes that somehow appear in the tree but not in either metadata Record (should not happen on well-formed Figma files, but won't cause a Map<null,...> collapse if it does).

**Also fix `buildComponentKeyToName`:** it currently iterates `Object.entries(response.components)` and uses the OUTER key as the componentKey — which is correct for plugin output (outer key IS the hash) but WRONG for REST (outer key is the nodeId). Update to read `meta.key ?? outerKey` so both paths produce a `Map<componentKey, name>` keyed consistently by the cross-file hash.

### "Secondary axes flattened into notes" line — drop entirely (LOCKED)

The line is obsolete once multi-axis is real — nothing is flattened anymore. Remove the inject-into-notes logic at `packages/figma/src/normalizer/index.ts:137-143` and any tests that assert on the exact string. The figma normalizer no longer emits a `multi-axis variant set ... grouped on axis ... only` warn either — instead, multi-axis is the default behavior and silent on success. Bug 2-fix's "inferred axes from child names" warn is retained (it's about a different fallback: empty `componentPropertyDefinitions`).

### Test fixtures — add a separate multi-axis fixture (LOCKED)

Keep `packages/core/tests/fixtures/loose-variants.ts` as the single-axis regression baseline (it tests collapse of 3 `Button/<Tone>` siblings). Add a new fixture file (suggested: `packages/core/tests/fixtures/multi-axis-variants.ts` — planner picks the exact path) with a `variant × size × state` IR shape so multi-axis tests have a dedicated input. Each existing single-axis test continues to use looseVariants.

### Claude's Discretion

- Exact API shape of `groupVariantsHelper`'s new `opts.into.axes: AxisSpec[]` — the brief specifies the fields (`name, axisKey, valueFromName, defaultValue`) but the planner picks the precise TypeScript signature; preserve the existing single-axis ergonomics IF feasible without union types (e.g. by always taking `axes: AxisSpec[]` and treating single-axis as `axes.length === 1`).
- Whether `groupVariants` (the Transform factory) keeps its signature or also gains the multi-axis API — planner decides. If the factory's signature is a public-surface symbol (D4-22 drift test), changing it is a major bump signal.
- Public-surface drift test impact — planner inspects `packages/core/tests/public-surface.test.ts` and decides whether the change is additive (minor) or breaking (major). The brief leans major because the helper's `opts.into.axis + valueFromName` shape is removed. Bundled major across `@designspec/core`, `@designspec/figma`, `@designspec/mdx` is the working assumption per the brief; planner may downgrade to minor if it can keep backward-compatible signatures.
- MDX emitter behavior for the historical "1 axis" case — when `axes.length === 1`, the schematic SHOULD still render as today (`<Button variant="primary|secondary" />`); only multi-axis cases gain extra attributes. Planner confirms this in code.
- Validate command behavior when reading a multi-axis IR — no changes expected (validate is shape-agnostic) but planner spot-checks `packages/cli/src/commands/validate.ts` and existing fixtures to confirm.

</decisions>

<specifics>
## Specific Ideas

**Files in scope:**

- `packages/figma/src/extractor/components.ts` — `extractComponentNodes`, `buildComponentKeyToName` (add `resolveNodeKey`; pass `response.components` and `response.componentSets` through the walker)
- `packages/figma/src/normalizer/index.ts` — `pickVariantAxis` returns ALL VARIANT axes (not just primary+secondaryAxisNames); the `for (const [setKey, setNode] of setNodesByKey)` loop wires them through; drop the "secondary axes flattened into notes" injection at lines 137-143; `applyAxisDefault` becomes `applyAxisDefaults` (apply per-axis defaults).
- `packages/core/src/transforms/groupVariants.ts` — `GroupVariantsOpts.into` accepts `axes: AxisSpec[]`; `axisValues` becomes per-axis deduped via `Array.from(new Set(...))` (preserving first-seen order — Bug 1's dedup contract is retained); `Component.variants.axes` populated with one Axis per AxisSpec; `entries` stays `{}` (rich diffing still deferred per the existing JSDoc).
- `packages/core/src/transforms/index.ts` — re-export the new helper signature if it changed.
- `packages/mdx/src/body/schematic.ts` — render `axes.map(a => \` ${a.name}="${a.values.join('|')}"\`)` joined into the JSX tag attribute list.
- `packages/mdx/src/body/tables.ts` — Variants table emits one row per axis (currently emits a single row).
- `packages/mdx/src/frontmatter/serialize.ts` — frontmatter `variants:` block emits an entry per axis (planner verifies current serializer handles the array already).
- `packages/mdx/tests/...` — multi-axis emit fixtures + assertions.

**Regression tests (mandatory):**

1. `packages/figma/tests/normalizer/index.test.ts` — REST-shaped file artifact: COMPONENT/COMPONENT_SET nodes with `key: null` + top-level `components` Record keyed by `nodeId` (inner `.key` carries the hash). Assert: per-set grouping works correctly (each COMPONENT_SET produces its own merged Component, NOT one mega-component).
2. `packages/core/tests/transforms/groupVariants.test.ts` — multi-axis input via the new fixture: assert `axes.length === 3`, per-axis values are deduped, per-axis defaults applied correctly.
3. `packages/mdx/tests/body/schematic.test.ts` (+ tables) — multi-axis IR → schematic renders all axes in the JSX tag; Variants table has N rows.

**Public-surface drift:** Update `packages/core/tests/public-surface.test.ts` snapshot/assertion to reflect the new signature. Bundled changeset across `@designspec/core`, `@designspec/figma`, `@designspec/mdx`, `@designspec/cli` (likely major per ADR-0007 fixed versioning + D-17 — planner confirms).

**Manual reverify** (out of plan scope — documented in SUMMARY.md):
```
cd sandbox/smoketest && designspec pull
# Expect button.mdx schematic with 3 axes, no duplicate values, no notes line.
```

</specifics>

<canonical_refs>
## Canonical References

- **ADR-0007** (fixed versioning across packages) — drives the bundled-changeset decision
- **D3-19** (single-axis in v1; multi-axis deferred to v1.x) — this task ships v1.x
- **D4-22** (public-surface drift test pattern per package) — `groupVariantsHelper` signature change triggers the drift assertion
- **D-17** (Phase 8.1 bundled major changeset pattern) — precedent for cross-package bumps
- **Pitfall 7** (Figma componentKey is the cross-file-stable identity, NOT nodeId) — drives the resolveNodeKey contract
- **`packages/figma-plugin/src/code.ts:202-203`** — plugin path's `node.key` population — the implicit contract REST diverges from
- **Existing regression tests on `Component.notes` containing "flattened into notes (v1 single-axis)"** — these assertion strings will need to be updated when the inject is removed

</canonical_refs>
