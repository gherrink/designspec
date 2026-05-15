---
phase: quick-260515-cfa
plan: 01
subsystem: figma-pipeline
tags: [figma, variants, multi-axis, rest-api, breaking-change, ir]

requires:
  - phase: quick-260515-b29
    provides: "variant-axis dedup + inferred-axes-from-child-names (consumed verbatim — these tasks build atop the dedup contract and Bug-2 inference)"
provides:
  - "REST→IR shape parity (extractor resolves cross-file `componentKey` from outer Records when tree `node.key` is absent)"
  - "True multi-axis variant grouping in `@designspec/core`: `opts.into.axes: AxisSpec[]` with order-preserving per-axis dedup"
  - "Multi-axis figma adapter wiring: `pickVariantAxis` returns all VARIANT axes; `applyAxisDefaults` validates per-axis"
  - "Removal of synthesized 'flattened into notes' note + multi-axis-collapse warn — multi-axis is the default and silent on success"
  - "Bundled MAJOR changeset across all six fixed-versioned packages"
affects: [smoketest, future variant-aware features, downstream consumers using @designspec/core's transforms]

tech-stack:
  added: []
  patterns:
    - "Resolve-at-extract pattern: normalize REST↔plugin shape divergence at the single extractor boundary so downstream readers stay shape-agnostic"
    - "Multi-axis-via-array API: `axes: AxisSpec[]` (length >= 1) replaces single-axis discriminator + secondary-axis side-channel"
    - "Positional index matching: helper preserves `opts.into.axes` order in mergedAxes; adapter post-mutation walks both arrays with `i`"

key-files:
  created:
    - "packages/core/tests/fixtures/multi-axis-variants.ts — 12 Button siblings (variant × size × state) + unrelated component"
    - "packages/mdx/tests/fixtures/ir/multi-axis-button.ts — multi-axis MDX render fixture (3 axes, per-axis defaults)"
    - ".changeset/multi-axis-variants.md — bundled MAJOR changeset (all 6 packages)"
  modified:
    - "packages/figma/src/extractor/components.ts — `resolveNodeKey` helper, signature change, `buildComponentKeyToName` fix"
    - "packages/figma/src/normalizer/index.ts — orchestrator multi-axis loop, `pickVariantAxis` rewrite, `applyAxisDefaults` rename + per-axis validation, flatten-to-notes deletion"
    - "packages/core/src/transforms/groupVariants.ts — `AxisSpec` interface, `GroupVariantsOpts.into.axes` reshape, multi-axis merge loop"
    - "packages/core/src/transforms/index.ts — type-only re-export of `AxisSpec` and `GroupVariantsOpts`"
    - "packages/core/tests/transforms/groupVariants.test.ts — mechanical conversion of 12 single-axis tests + 4 new multi-axis tests"
    - "packages/figma/tests/normalizer/index.test.ts — Bug-2 inferred-axes test rewrite + 3 new regression tests (REST collapse, multi-axis cpd, multi-axis defaults)"
    - "packages/figma/tests/extractor/components.test.ts — 6 new REST + plugin-parity regression tests"
    - "packages/mdx/tests/render.test.ts — 4 new multi-axis render assertions (schematic, table, frontmatter, no-flatten)"
    - "packages/figma/tests/normalizer/{components,props,slots,tokenRefs}.test.ts — mechanical extractComponentNodes signature update"

key-decisions:
  - "Combined Tasks 2 + 3 production rewrites into one commit (e82462e + 6a4dee1) because the breaking core API change leaves figma typecheck broken until figma adapter is rewritten — pre-commit hook runs workspace typecheck, so a separate Task 2 commit would have been typecheck-red. Tracked as [Rule 3 — Blocker] deviation."
  - "Per CONTEXT lock decision: resolve REST node.key at extract time via `{ ...node, key: resolveNodeKey(...) }` shallow-spread. No downstream reader needed to change."
  - "Per CONTEXT lock decision: drop the 'flattened into notes' synthesized note AND the 'multi-axis variant set ... grouped on axis only' warn entirely — multi-axis is the new default."
  - "API shape: `axes: AxisSpec[]` always (no discriminated union). Single-axis callers pass a 1-element array. AxisSpec.defaultValue is RESERVED — helper ignores it (figma adapter post-mutates per D8-05)."
  - "Per-axis-default validation lives in figma `applyAxisDefaults`, NOT in `groupVariantsHelper` — keeps core adapter-agnostic per D8-05 invariant."

patterns-established:
  - "REST↔plugin shape parity at extractor boundary: `resolveNodeKey(node, components, componentSets)` with 4-branch priority (tree.key → components[id].key → componentSets[id].key → node.id fallback)"
  - "`meta.key ?? outerKey` lookup-builder pattern (reduces to identity on plugin where outer key IS hash; prefers inner hash on REST where outer key is nodeId)"
  - "Positional index matching across `opts.into.axes` and `merged.variants.axes` — both arrays preserve insertion order so `i` walks safely"

requirements-completed: [ACC-1, ACC-2, ACC-3, ACC-4, ACC-5]

duration: ~25min
completed: 2026-05-15
---

# Quick Task 260515-cfa: Fix REST node.key collapse + ship multi-axis variant grouping Summary

**Fixed two compounding variant-pipeline defects surfaced by smoketest after `source.file: 'plugin' → 'rest'` flip: REST extractor now resolves cross-file `componentKey` from outer Records when tree `node.key` is absent (Bug A — 225 components no longer collapse into one mega-component), and `groupVariantsHelper` now ships true multi-axis grouping with all VARIANT axes threaded through `variants.axes` (Bug B — `<Button variant="..." size="..." state="..." />` renders correctly).**

## Performance

- **Duration:** ~25 minutes (4 atomic commits)
- **Tasks:** 5 planned, 5 executed (Tasks 2 + 3 combined into one commit per Rule 3 deviation)
- **Files modified:** 13 (8 production, 5 tests/fixtures)
- **Files created:** 3 (2 fixtures, 1 changeset)
- **Tests:** 894 passed across 89 test files (was 877 baseline; +17 new regression tests)

## Accomplishments

- **Bug A fixed** (REST `node.key` absent collapse): `resolveNodeKey` helper + extractor signature change resolves keys across both Figma source shapes; `Map<undefined, lastSetKey>` collapse can no longer happen.
- **Bug B fixed** (single-axis-only grouping): `groupVariantsHelper` now takes `opts.into.axes: AxisSpec[]` and emits one merged Axis per spec in caller order; figma normalizer threads all VARIANT axes through; per-axis defaults validate independently.
- **Removed obsolescence:** the "Multi-axis variant set; secondary axes flattened into notes (v1 single-axis)" synthesized note and the corresponding "grouped on axis X only" warn are deleted across production code AND test assertions. Cross-package grep gate is at 0 references.
- **Bundled MAJOR changeset** across all six fixed-versioned packages, ready for the next release cut.
- **MDX emitter regression coverage:** new fixture + 4 assertions confirm `Component.variants.axes` flows end-to-end through schematic → tables → frontmatter at the emitter layer with no runtime code changes (RESEARCH §4 finding empirically verified).

## Task Commits

1. **Task 1: extractor REST `node.key` resolution + `buildComponentKeyToName` fix** — `e82462e` (fix)
   - Files: `packages/figma/src/extractor/components.ts`, `packages/figma/src/normalizer/index.ts` (call site only), `packages/figma/tests/extractor/components.test.ts`, `packages/figma/tests/normalizer/{components,props,slots,tokenRefs}.test.ts` (mechanical signature updates).
   - 6 new REST + plugin-parity regression tests added (resolveNodeKey 4-branch priority, parentSetKey-uses-resolved-key, `buildComponentKeyToName` REST + plugin parity).

2. **Tasks 2 + 3 combined: core multi-axis API + figma adapter rewrite** — `6a4dee1` (feat!)
   - Files: `packages/core/src/transforms/groupVariants.ts`, `packages/core/src/transforms/index.ts`, `packages/core/tests/transforms/groupVariants.test.ts`, `packages/core/tests/fixtures/multi-axis-variants.ts` (new), `packages/figma/src/normalizer/index.ts`, `packages/figma/tests/normalizer/index.test.ts`.
   - Combined to keep workspace typecheck-clean across the commit boundary (Rule 3 — Blocker deviation; see below).
   - Core: `AxisSpec` interface, `GroupVariantsOpts.into.axes` reshape, multi-axis merge loop with order preservation + per-axis dedup, defensive empty-axes → `variants: null`.
   - Figma: `pickVariantAxis` returns all axes; orchestrator loop wires them through; `applyAxisDefault` → `applyAxisDefaults` with per-axis validation; flatten-to-notes block deleted; multi-axis warn deleted.
   - Tests: 12 existing single-axis tests mechanically converted via `singleAxis(name, fn)` helper; 4 new multi-axis core tests (3-axis grouping, per-axis dedup, order preservation, defensive empty); Bug-2 inferred-axes test rewritten to assert `axes.length === 3`; 3 new figma normalizer tests (REST 2-set collapse regression, 3-VARIANT cpd grouping, multi-axis defaults).

3. **Task 4: MDX multi-axis render regression** — `abde135` (test)
   - Files: `packages/mdx/tests/fixtures/ir/multi-axis-button.ts` (new), `packages/mdx/tests/render.test.ts`.
   - 4 new render assertions: schematic root tag carries all 3 attributes in cpd order; Variants table renders 3 rows with per-axis defaults; YAML frontmatter serializes all 3 axes with `default` keys; rendered MDX contains NO legacy flatten note.
   - NO MDX runtime code changes — confirms RESEARCH §4 prediction that schematic.ts / tables.ts / serialize.ts were already multi-axis-capable.

4. **Task 5: bundled MAJOR changeset + test-description sweep** — `8a8e00e` (chore)
   - Files: `.changeset/multi-axis-variants.md` (new), `packages/mdx/tests/render.test.ts` (one test description reworded so grep gate stays clean).
   - Bundled MAJOR changeset documents BREAKING (groupVariants API), FIX (REST node.key collapse), REMOVED (flatten-to-notes string + warn) per the six-package fixed-versioning set.

## Files Created

- `packages/core/tests/fixtures/multi-axis-variants.ts` — 12 Button siblings across variant × size × state plus one unrelated Component; exercises multi-axis dedup + order preservation.
- `packages/mdx/tests/fixtures/ir/multi-axis-button.ts` — single Button Component with 3 axes (variant × size × state) and per-axis defaults; canonical multi-axis MDX render fixture.
- `.changeset/multi-axis-variants.md` — bundled MAJOR changeset for the six fixed-versioned packages.

## Files Modified

### Production code

- `packages/figma/src/extractor/components.ts` — Added internal `resolveNodeKey(node, components, componentSets)` helper (4-branch priority). Changed `extractComponentNodes` signature to `(document, components, componentSets)`. Walker shallow-spreads each pushed node with the resolved key. parentSetKey threading uses the resolved set key. Updated `buildComponentKeyToName` to `meta.key ?? outerKey`. JSDoc updated with REST↔plugin parity contract.
- `packages/figma/src/normalizer/index.ts` — Updated `defaultNormalizer` call site to pass the two Records. Rewrote orchestrator loop to thread all axes through `groupVariantsHelper`. Rewrote `pickVariantAxis` to return `{ axes }` in cpd insertion order with three branches (VARIANT entries, inferred-from-child-names, no-VARIANT-no-inferred). Renamed `applyAxisDefault` → `applyAxisDefaults` with per-axis validation. Deleted flatten-to-notes injection block. Deleted multi-axis "grouped on primary only" warn. JSDoc rewritten with the new multi-axis contract.
- `packages/core/src/transforms/groupVariants.ts` — Added `export interface AxisSpec`. Changed `GroupVariantsOpts.into` to `{ name; axes: AxisSpec[] }`. Replaced single-axis construction with multi-axis loop: `for (const spec of opts.into.axes) { values = Array.from(new Set(sorted.map(spec.valueFromName))); mergedAxes.push({ name: spec.name, values }) }`. Helper does NOT validate / write `spec.defaultValue` (RESERVED field). Empty axes array → `variants: null`. JSDoc updated with multi-axis contract + order-preservation invariant.
- `packages/core/src/transforms/index.ts` — Added `export type { AxisSpec, GroupVariantsOpts }` via split-form barrel.

### Test code

- `packages/core/tests/transforms/groupVariants.test.ts` — Mechanical conversion of 12 existing tests via a local `singleAxis(name, fn)` helper. New `describe('multi-axis grouping')` block with 4 tests (three-axis grouping, per-axis dedup, order preservation, defensive empty-axes).
- `packages/figma/tests/normalizer/index.test.ts` — Rewrote the Bug-2 inferred-axes test to assert `axes.length === 3` with per-axis names (the empty-cpd inferred-axes warn assertion survives). Added 3 new tests: REST 2-COMPONENT_SET collapse regression, multi-axis 3-VARIANT cpd grouping, multi-axis per-axis defaults validation.
- `packages/figma/tests/extractor/components.test.ts` — Updated existing 4 tests to the new 3-arg signature. Added 6 new tests: REST COMPONENT_SET key resolution; REST COMPONENT key + parentSetKey threading; plugin parity (first branch wins); orphan-node fallback; REST `buildComponentKeyToName` (hash wins over nodeId); plugin-parity `meta.key ?? outerKey`.
- `packages/figma/tests/normalizer/components.test.ts`, `packages/figma/tests/normalizer/props.test.ts`, `packages/figma/tests/normalizer/slots.test.ts`, `packages/figma/tests/normalizer/tokenRefs.test.ts` — Mechanical conversion of `extractComponentNodes(fixture.document)` → `extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {})`. Assertions unchanged.
- `packages/mdx/tests/render.test.ts` — Added `import { multiAxisButton }` + new `describe('multi-axis component render')` block with 4 assertions.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocker] Combined Task 2 + Task 3 production rewrites into one commit**
- **Found during:** Task 2 completion (core API change shipped, figma adapter still on old API).
- **Issue:** Task 2's breaking change to `groupVariantsHelper`'s `GroupVariantsOpts.into` shape leaves `@designspec/figma`'s typecheck broken (the existing figma normalizer passed `into.axis + valueFromName`, now invalid). Pre-commit hook runs `pnpm -r typecheck` workspace-wide; CLAUDE.md mandates fixing typecheck errors in the same commit that introduces the signature change.
- **Fix:** Merged the production code rewrite for Task 3 (figma normalizer: `pickVariantAxis`, orchestrator loop, `applyAxisDefaults`, flatten-to-notes deletion) into the same commit as Task 2's core API change. Also merged Task 3's figma test rewrites into the same commit because the existing inferred-axes test asserted on the `"flattened into notes"` string which no longer exists in production — leaving the test unchanged would have produced a test-red commit.
- **Files modified:** `packages/figma/src/normalizer/index.ts`, `packages/figma/tests/normalizer/index.test.ts` (folded into commit `6a4dee1`).
- **Commit:** `6a4dee1`
- **Net effect:** 4 atomic commits instead of the planned 5. Each commit individually keeps the workspace typecheck-clean and test-green per its package's verify gate. Task 5 (changeset + JSDoc sweep) ships separately as planned.

**2. [Plan adherence — minor] Test-description grep-gate alignment**
- **Found during:** Task 5 verification gate run.
- **Issue:** One MDX test description literally contained the forbidden string `"flattened into notes"` so the cross-package grep gate counted 1 reference (the test assertion was negative — checking the substring is NOT in the rendered output — but the test name itself surfaced the literal).
- **Fix:** Reworded the test name to `'rendered output does not contain the legacy multi-axis flatten note anywhere'` so the gate counts 0. Assertion body unchanged.
- **Files modified:** `packages/mdx/tests/render.test.ts`.
- **Commit:** `8a8e00e`.

No other deviations. CONTEXT lock decisions honored verbatim. No architectural changes proposed.

## Authentication Gates

None. No external services touched.

## Verification

All Task 5 gates green:

| Gate | Command | Result |
|------|---------|--------|
| Full build | `pnpm -r build` | ✓ all 7 packages built |
| Full test suite | `pnpm test` | ✓ 894 tests pass across 89 test files |
| Workspace typecheck | `pnpm -r typecheck` | ✓ clean (also runs in pre-commit) |
| `flattened into notes` leftovers (filtered) | `find packages/{core,figma,mdx}/{src,tests} ... \| grep -v '^[[:space:]]*[*/]' \| grep -c 'flattened into notes'` | ✓ 0 |
| `secondaryAxisNames` leftovers | `find packages/figma -name '*.ts' -exec grep -l 'secondaryAxisNames' {} \;` | ✓ empty |
| Changeset present | `test -f .changeset/multi-axis-variants.md && grep -c '...major' ...` | ✓ exists, 6 packages at major |

## Manual Reverify (Out of Plan Scope)

Per RESEARCH `<verification>` § "Out-of-plan manual reverify":

```bash
cd sandbox/smoketest && designspec pull
# Expect: button.mdx schematic with all 3 axes (variant/size/state); Variants
# table has variant/size/state rows; per-axis defaults visible; no flatten note.
```

This is the smoketest end-to-end check that motivated the work; the structural assertion (`axes.length === 3` on a 3-VARIANT cpd fixture) is in Task 3's regression test, so the in-suite proof is locked in even if a future Figma source file regression breaks the manual command.

## Acceptance Criteria

- **ACC-1 (smoketest Button IR has `axes.length === 3`):** Verified by Task 2's `'three VARIANT cpd entries → variants.axes.length === 3'` figma normalizer test.
- **ACC-2 (button.mdx schematic renders multi-axis JSX):** Verified by Task 4's `'schematic renders all three axes as pipe-joined attributes ...'` render test.
- **ACC-3 (button.mdx Variants table has one row per axis):** Verified by Task 4's `'Variants table renders one row per axis with per-axis defaults'` test.
- **ACC-4 (no "flattened into notes" in Component.notes):** Verified by Task 5's cross-package grep gate AND Task 4's negative MDX-render assertion.
- **ACC-5 (REST key-absent file produces correct per-set grouping):** Verified by Task 1's `extractComponentNodes` REST regression tests AND Task 2's `defaultNormalizer` REST 2-set collapse regression test.

## Next Release Cut

`.changeset/multi-axis-variants.md` bumps all six fixed-versioned packages to MAJOR. Combined with the prior unreleased changes (260513-l2q, 260515-b29) this is the v1.0 → v2.0 (or v0.x → v1.0 depending on the prior baseline) release. Run `pnpm changeset version` to consume.

## Self-Check: PASSED

Verified the following claims:
- ✓ Commit `e82462e` exists (`fix(quick-260515-cfa): resolve REST node.key-absent collapse in extractor`)
- ✓ Commit `6a4dee1` exists (`feat(quick-260515-cfa)!: ship multi-axis variant grouping across core + figma`)
- ✓ Commit `abde135` exists (`test(quick-260515-cfa): multi-axis MDX render regression`)
- ✓ Commit `8a8e00e` exists (`chore(quick-260515-cfa): bundled MAJOR changeset + test-description sweep`)
- ✓ `.changeset/multi-axis-variants.md` exists and lists all 6 packages at major
- ✓ `packages/core/tests/fixtures/multi-axis-variants.ts` exists
- ✓ `packages/mdx/tests/fixtures/ir/multi-axis-button.ts` exists
- ✓ `pnpm -r build && pnpm test` green: 894 tests pass across 89 test files
- ✓ Cross-package grep gates green: 0 `flattened into notes`, 0 `secondaryAxisNames`
