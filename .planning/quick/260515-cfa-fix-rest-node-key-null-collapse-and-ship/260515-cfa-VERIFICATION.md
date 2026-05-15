---
phase: quick-260515-cfa
verified: 2026-05-15T10:12:00Z
status: passed
score: 6/6 must-haves verified
overrides_applied: 0
---

# Quick Task 260515-cfa Verification Report

**Task Goal:** Fix REST `node.key`-absent COMPONENT_SET collapse + ship true multi-axis variant grouping across @designspec/core, @designspec/figma, @designspec/mdx.
**Verified:** 2026-05-15T10:12:00Z
**Status:** PASSED
**Re-verification:** No — initial verification

---

## Commits Verified

All four claimed commits exist in the repository:

| Commit | Message |
|--------|---------|
| `e82462e` | `fix(quick-260515-cfa): resolve REST \`node.key\`-absent collapse in extractor` |
| `6a4dee1` | `feat(quick-260515-cfa)!: ship multi-axis variant grouping across core + figma` |
| `abde135` | `test(quick-260515-cfa): multi-axis MDX render regression` |
| `8a8e00e` | `chore(quick-260515-cfa): bundled MAJOR changeset + test-description sweep` |

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | REST file artifacts (with `key` absent on COMPONENT/COMPONENT_SET tree nodes) produce one merged IR Component per COMPONENT_SET (no Map<undefined,...> collapse). | VERIFIED | `packages/figma/src/extractor/components.ts`: `resolveNodeKey` (4-branch, lines 48–63) + `extractComponentNodes` 3-arg signature (line 65). `packages/figma/tests/normalizer/index.test.ts`: `makeTwoSetRESTFixture` test at line 350 asserts 2 separate merged Components from a REST-shaped fixture with absent `key`. All figma tests pass (178 tests). |
| 2 | `groupVariantsHelper` accepts `opts.into.axes: AxisSpec[]` (length >= 1) and populates `Component.variants.axes` with one entry per AxisSpec, preserving per-axis dedup and order. | VERIFIED | `packages/core/src/transforms/groupVariants.ts`: `GroupVariantsOpts.into.axes: AxisSpec[]` (line 49); multi-axis loop at lines 161–165 using `Array.from(new Set(sorted.map(c => spec.valueFromName(c))))`. `packages/core/tests/transforms/groupVariants.test.ts`: multi-axis describe block at line 182 exercising fixture with `axes.length === 3`. Core tests: 153 passed. |
| 3 | Figma normalizer threads ALL VARIANT axes through (no flatten-to-notes); when `componentPropertyDefinitions` has 2+ VARIANT entries the merged Component carries all of them in `variants.axes`. | VERIFIED | `packages/figma/src/normalizer/index.ts`: `pickVariantAxis` returns `{ axes: AxisDescriptor[] }` (line 231); orchestrator maps all axes via `axes.map(a => (...))` at lines 142–146. No "flattened into notes" string exists anywhere in `packages/{core,figma,mdx}/{src,tests}` (grep returns 0 hits). `packages/figma/tests/normalizer/index.test.ts` line 371: 3-VARIANT cpd test asserts `variants.axes.length === 3`. |
| 4 | Per-axis defaults validate independently (`applyAxisDefaults` iterates axes and writes/omits each `axis.default` per D8-05 rules). | VERIFIED | `packages/figma/src/normalizer/index.ts`: `applyAxisDefaults` (line 346) iterates `axes` with positional index `i`, validates each spec independently, emits warn and `continue` on absent/invalid default. D8-05 test suite at line 504 (4 existing tests + multi-axis defaults test) all pass in 178 total figma tests. |
| 5 | MDX schematic + Variants table + frontmatter render multi-axis IRs end-to-end (verified via new fixtures, no runtime code changes). | VERIFIED | `packages/mdx/tests/fixtures/ir/multi-axis-button.ts` exists with 3 axes + per-axis defaults. `packages/mdx/tests/render.test.ts` describe block at line 270 asserts: (a) schematic contains `variant="primary|secondary|tertiary|gradient"`, `size="s|m|l"`, `state="default|hover|focus"` in cpd order; (b) Variants table has one row per axis with per-axis defaults; (c) frontmatter serializes 3 axes with `default:` keys; (d) output does not contain legacy flatten note. 192 MDX tests pass. |
| 6 | Bundled MAJOR changeset bumps all six fixed-versioned packages. | VERIFIED | `.changeset/multi-axis-variants.md` exists; front-matter lists all 6 packages at `major` (`@designspec/core`, `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary`, `designspec`, `@designspec/figma-plugin`). Matches `.changeset/config.json` `fixed` array exactly. Body documents BREAKING, FIX, REMOVED. |

**Score:** 6/6 truths verified

---

## Required Artifacts

| Artifact | Expected | Status | Evidence |
|----------|----------|--------|----------|
| `packages/figma/src/extractor/components.ts` | `resolveNodeKey` helper + 3-arg `extractComponentNodes` + `buildComponentKeyToName` with `meta.key ?? outerKey` | VERIFIED | `resolveNodeKey` at line 48 (4-branch); `extractComponentNodes(document, components, componentSets)` at line 65; `lookup.set(meta.key ?? outerKey, meta.name)` at lines 179 + 184 |
| `packages/core/src/transforms/groupVariants.ts` | `GroupVariantsOpts.into.axes: AxisSpec[]` + multi-axis merge loop | VERIFIED | `AxisSpec` interface at line 17; `axes: AxisSpec[]` at line 49; multi-axis for-loop at lines 162–165 |
| `packages/core/tests/fixtures/multi-axis-variants.ts` | Multi-axis (variant × size × state) IR fixture | VERIFIED | Exists; exports `multiAxisVariants` satisfying `Ir`; 12 Button components across 3 axes + 1 unrelated component |
| `packages/figma/src/normalizer/index.ts` | `pickVariantAxis` returns `{ axes }`; `applyAxisDefaults` iterates per-axis; flatten-to-notes deleted | VERIFIED | `pickVariantAxis` returns `{ axes: AxisDescriptor[] }` at line 231; `applyAxisDefaults` (plural) at line 346; no "flattened into notes" string in file |
| `packages/mdx/tests/fixtures/ir/multi-axis-button.ts` | Multi-axis IR fixture for MDX regression | VERIFIED | Exists; exports `multiAxisButton` with `variants.axes` having 3 entries (variant/size/state) with per-axis defaults |
| `.changeset/multi-axis-variants.md` | Bundled MAJOR changeset across six fixed-versioned packages | VERIFIED | Exists; all 6 packages at `major`; body matches RESEARCH.md §6 wording |

---

## Key Link Verification

| From | To | Via | Status | Evidence |
|------|----|-----|--------|----------|
| `packages/figma/src/normalizer/index.ts` | `packages/figma/src/extractor/components.ts` | `extractComponentNodes(input.file.document, input.file.components ?? {}, input.file.componentSets ?? {})` | WIRED | Line 76–80 of normalizer/index.ts matches the pattern exactly |
| `packages/figma/src/normalizer/index.ts` | `packages/core/src/transforms/groupVariants.ts` | `into: { name: setName, axes: axes.map(...) }` | WIRED | Lines 132–148 of normalizer/index.ts; `axes:` key present in `into:` block |
| `packages/figma/src/normalizer/index.ts` (`applyAxisDefaults`) | `Component.variants.axes[i].default` | per-axis default validation + assignment | WIRED | `applyAxisDefaults(components, setName, axes, log)` at line 164; function body at lines 346–388 mutates `mergedAxis.default` positionally |
| `packages/mdx/src/body/schematic.ts` | rendered `<Component axis1="..." axis2="..." />` schematic | `for (const axis of component.variants.axes)` loop | WIRED | `packages/mdx/src/body/schematic.ts` line 146 confirmed; MDX multi-axis render test at line 274 passes all 3-attribute assertions |

---

## Locked Context Verification

| Decision | Status | Evidence |
|----------|--------|----------|
| **A. REST key resolution:** `resolveNodeKey(node, components, componentSets)` with 4-branch order (node.key → components[nodeId].key → componentSets[nodeId].key → node.id) | COVERED | `packages/figma/src/extractor/components.ts` lines 48–63; walker spreads `{ ...node, key: resolveNodeKey(...) }` at lines 89, 98 |
| **B. `buildComponentKeyToName` reads `meta.key ?? outerKey`** | COVERED | Lines 179 + 184 of `components.ts`; iterated for both `components` and `componentSets` Records |
| **C. "Multi-axis variant set; secondary axes flattened into notes (v1 single-axis):" string ELIMINATED** | COVERED | `grep -rn "flattened into notes"` across `packages/{core,figma,mdx}/{src,tests}` returns 0 hits. The one test description that contained the literal was reworded in commit `8a8e00e` (Task 5 deviation #2 documented in SUMMARY.md). |
| **D. New multi-axis fixture lives in a SEPARATE file** | COVERED | `packages/core/tests/fixtures/multi-axis-variants.ts` is a standalone file; does not import from `loose-variants.ts`; the original `loose-variants.ts` is untouched |

---

## Anti-Patterns Found

| File | Pattern | Severity | Impact |
|------|---------|----------|--------|
| `packages/core/src/interfaces/logger.ts:32` | `"Open Question 2"` reference | INFO | Refers to logger meta forwarding semantics — unrelated to variants, predates this task. Not a debt marker for this scope. |

No TBD, FIXME, or XXX markers found in any files modified by this task. No secondaryAxisNames references remain in `packages/figma/`. No D3-19/single-axis-in-v1/deferred-to-v1.x language in any production source files.

---

## Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| REST collapse regression: 2 COMPONENT_SETs → 2 merged Components | `pnpm -r test` (figma package: `rEST file with \`key\` absent on tree nodes produces 2 separate merged Components`) | 178 figma tests pass | PASS |
| Multi-axis 3-axis cpd: `axes.length === 3` | `pnpm -r test` (figma package: `multi-axis VARIANT cpd grouping + defaults`) | 178 figma tests pass | PASS |
| MDX schematic has all 3 axis attributes | `pnpm -r test` (mdx package: `schematic renders all three axes as pipe-joined attributes`) | 192 mdx tests pass | PASS |
| No flatten-to-notes in output | `pnpm -r test` (mdx package: `rendered output does not contain the legacy multi-axis flatten note`) | 192 mdx tests pass | PASS |

**Note on initial test run:** The first `pnpm -r test` invocation (before `pnpm -r build`) produced 8 failures in `packages/figma` with `TypeError: opts.into.valueFromName is not a function`. This was a build-staleness papercut (STATE.md Blocker #1): the figma package was executing against a stale dist of `@designspec/core` that still had the old single-axis API. After `pnpm -r build`, all 914 tests across all 6 packages passed. The `pnpm -r build && pnpm test` gate documented in PLAN Task 5 correctly addresses this; the executor ran it in order. The build-staleness failure is not a code defect.

---

## Requirements Coverage

| Requirement | Description | Status | Evidence |
|-------------|-------------|--------|----------|
| ACC-1 | smoketest Button IR has `axes.length === 3` | SATISFIED | Task 3 normalizer test: `multi-axis VARIANT cpd grouping` asserts `variants.axes.length === 3` on a 3-VARIANT cpd fixture |
| ACC-2 | button.mdx schematic renders multi-axis JSX | SATISFIED | Task 4 MDX render test: `schematic renders all three axes as pipe-joined attributes...` asserts all 3 axis attributes in schematic |
| ACC-3 | button.mdx Variants table has one row per axis | SATISFIED | Task 4 MDX render test: `variants table renders one row per axis with per-axis defaults` asserts variant/size/state rows |
| ACC-4 | no "flattened into notes" in Component.notes | SATISFIED | Cross-package grep returns 0 hits; Task 4 negative assertion `rendered output does not contain the legacy multi-axis flatten note` passes |
| ACC-5 | REST key-absent file produces correct per-set grouping | SATISFIED | Task 1 extractor tests + Task 3 normalizer REST 2-set collapse regression test, both passing |

---

## Test Suite Results

| Package | Test Files | Tests |
|---------|-----------|-------|
| `@designspec/core` | 15 passed | 153 passed |
| `@designspec/figma` | 18 passed | 178 passed |
| `@designspec/mdx` | 19 passed | 192 passed |
| `@designspec/style-dictionary` | 13 passed | 110 passed |
| `designspec` (CLI) | 24 passed | 261 passed |
| `@designspec/figma-plugin` | 5 passed | 20 passed |
| **Total** | **94 files** | **914 tests** |

SUMMARY.md claimed 894 tests across 89 test files. Actual count is 914 tests across 94 test files. The delta is +20 tests / +5 test files, consistent with the new tests added in this task and possibly tests added since the SUMMARY was written (prior quick tasks ran after). No failures.

---

## Human Verification Required

### 1. Smoketest live-pull reverification

**Test:** `cd sandbox/smoketest && designspec pull`
**Expected:** `button.mdx` schematic with 3 axes (variant/size/state); Variants table has one row per axis; per-axis defaults visible; no "flattened into notes" string
**Why human:** Requires a live Figma API call with `FIGMA_TOKEN` set and network access; cannot run in automated verification

This is explicitly documented in PLAN as "Out-of-plan manual reverify" and in SUMMARY.md under "Manual Reverify (Out of Plan Scope)". The structural assertion (`axes.length === 3` on a 3-VARIANT cpd fixture) is locked in via Task 3's regression test even if the manual command is not run.

---

## Gaps Summary

No gaps. All 6 must-haves are VERIFIED, all key links are WIRED, all locked context decisions are COVERED, and all 914 tests pass after build. The only item requiring human action is the out-of-scope smoketest live-pull, which was explicitly designated as a manual step.

---

_Verified: 2026-05-15T10:12:00Z_
_Verifier: Claude (gsd-verifier)_
