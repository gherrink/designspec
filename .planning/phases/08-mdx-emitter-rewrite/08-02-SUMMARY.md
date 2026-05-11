---
phase: 08-mdx-emitter-rewrite
plan: 02
subsystem: figma-extractor
tags: [figma, extractor, normalizer, instance-walk, variant-default, post-mutation]

# Dependency graph
requires:
  - phase: 08-mdx-emitter-rewrite
    plan: 01
    provides: "Component.composition?: string[] + VariantMatrix.axes[i].default?: string IR fields"
  - phase: 04-figma-source-adapter
    provides: "extractComponentNodes / buildComponentKeyToName / normalizeComponent / defaultNormalizer / groupVariantsHelper consumer scaffolding"
provides:
  - "collectInstanceDescendants(node) — exported INSTANCE walker with slot-boundary stop"
  - "Component.composition populated end-to-end through the figma defaultNormalizer (alphabetical, deduped, with warn Issue on unresolved keys)"
  - "VariantMatrix.axes[0].default populated via post-mutation in the figma normalizer (no @designspec/core surface change; Pitfall 6 satisfied)"
affects:
  - "08-03+ (mdx fixtures, emitter rewrite — IR consumers now receive populated composition + per-axis defaults)"
  - "CLI e2e fixtures (the figma normalizer's IR output now carries the two new fields end-to-end; existing CLI tests stay green because both fields are additive and use the canonical optional shape)"

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Pure tree-walker with type-discriminated stop rule (collectInstanceDescendants — SLOT stops, INSTANCE leafs, everything else recurses)"
    - "Post-mutation pattern for cross-package IR plumbing — per-axis variant default is wired figma-side after groupVariantsHelper returns, keeping @designspec/core's signature unchanged (RESEARCH.md Pitfall 6)"
    - "Cast-through-unknown for INSTANCE-only fields — FigmaNodeBase declares only universal fields per D4-04; readInstanceKey() reads componentKey/componentId via an unknown cast to avoid polluting the base type"
    - "Inline synthetic FigmaComponentNode trees for tests — avoids adding JSON fixtures for one-off shapes (matches the existing inline-tree pattern in extractor/components.test.ts test 3)"

key-files:
  created:
    - "packages/figma/tests/normalizer/index.test.ts (211 LOC, 4 tests under `per-axis variant default (D8-05)` describe block)"
  modified:
    - "packages/figma/src/extractor/components.ts (+44 LOC — collectInstanceDescendants exported helper + private walker)"
    - "packages/figma/src/normalizer/components.ts (+66 LOC — extractComposition / readInstanceKey + wiring into normalizeComponent)"
    - "packages/figma/src/normalizer/index.ts (+116 LOC — pickVariantAxis returns primaryDefaultValue, applyAxisDefault post-mutation site)"
    - "packages/figma/tests/extractor/components.test.ts (+185 LOC — 5 tests under `composition extraction (D8-04)` describe block)"

key-decisions:
  - "Post-mutation (not signature extension) for per-axis defaults. Pitfall 6 surfaced two options; the post-mutation site in the figma normalizer wins on three axes: (a) single-package change (no @designspec/core touch), (b) public-surface drift test stays green without modification, (c) the validation reads the post-merge `axes[0].values` (which is what variant siblings actually shipped) — this catches drift between the property-definition `variantOptions` and the child names, which a helper-signature approach would miss."
  - "Composition wiring lives in normalizeComponent (per-component) rather than defaultNormalizer (per-set). Reason: the walker + resolver pair is a per-Component concern (every Component — COMPONENT_SET children or top-level — has its own composition). When groupVariantsHelper merges variant siblings, its existing composition-merge logic (Plan 01: Set + dedupe + sort) naturally folds the per-component lists. No second pass needed at the set level."
  - "INSTANCEs treated as leaves (do not recurse into their internal structure). The walker stops at INSTANCE nodes — any nested INSTANCEs are the referenced component's concern, not the host's. This preserves ADR-0008's scope contract: a component renders ONLY its own slot tree and immediate composition leaves."
  - "Validation reads post-merge axes[0].values, not the property def's variantOptions. The merged values list reflects what siblings actually shipped (synthesized from Figma child names via extractAxisValueFromFigmaName); the property def's variantOptions could disagree in degenerate fixtures. Reading the merged list catches that drift as part of the warn case."

patterns-established:
  - "Pattern: Cross-package post-mutation for IR plumbing. When a downstream IR field requires data only the source adapter has (e.g. figma's defaultValue on a per-axis basis), wire the population AT the adapter AFTER any cross-package helper returns. Keeps @designspec/core helpers signature-stable and the per-package public-surface drift tests green."
  - "Pattern: Optional-field-aware Component construction. Component.composition is optional in the IR type (Plan 01 D8-06); the figma adapter always populates it (sometimes as `[]`), but other producers can omit it without TypeScript errors. The mdx emitter (Plan 03+) handles the optional shape via `c.composition ?? []`."
  - "Pattern: Type-narrowing for adapter-specific fields. FigmaNodeBase declares the universal Figma node fields only (D4-04). When code needs INSTANCE-only fields (`componentKey`, `componentId`), cast through `unknown` in a narrow helper (`readInstanceKey`) — the helper is the only file that knows about the cast, and the base type stays clean."

requirements-completed:
  - "REQ-component-extract (D8-04 composition extraction populated end-to-end through the figma normalizer; alphabetized, deduped, slot-boundary-stop honored; unresolved keys produce warn Issues stamped source:'source')"
  - "REQ-component-extract (D8-05 per-axis variant default threaded onto VariantMatrix.axes[0].default via figma-side post-mutation; missing/invalid defaults omit + warn; no first-value synthesis)"

# Metrics
duration: ~15min
completed: 2026-05-11
---

# Phase 8 Plan 02: Figma extractor INSTANCE-walk + per-axis defaultValue Summary

**Wires the two IR additions from Plan 01 (`Component.composition`, `VariantMatrix.axes[i].default`) end-to-end through the figma extractor + normalizer, using a slot-aware INSTANCE walker plus a figma-side post-mutation for per-axis defaults — zero changes to `@designspec/core`'s public surface, all 121 figma tests + 728 workspace tests pass.**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-05-11T20:27:00Z (approximate, after worktree branch check)
- **Completed:** 2026-05-11T20:38:00Z
- **Tasks:** 4 (2 RED + 2 GREEN, no REFACTOR needed)
- **Commits:** 4
- **Files modified:** 5 (3 source, 2 test)

## Accomplishments

- **D8-04 INSTANCE-descendant collection.** New exported helper `collectInstanceDescendants(node)` walks `node.children` recursively, stopping at SLOT-typed children (per ADR-0008 scope contract) and treating INSTANCE nodes as leaves. Wired into `normalizeComponent` via a per-component `extractComposition()` step that resolves each instance's `componentKey` via the existing `buildComponentKeyToName` lookup, deduplicates by name, alphabetizes, and assigns the result to `Component.composition`. Unresolved keys produce a single `warn` Issue per occurrence carrying `componentName` location; the figma adapter boundary stamps `source: 'source'` per D4-29.
- **D8-05 per-axis `defaultValue` threading.** `pickVariantAxis` now returns `primaryDefaultValue` alongside the existing axis name/key data, read from the primary VARIANT property's `componentPropertyDefinitions.<axis>.defaultValue`. A new `applyAxisDefault()` helper post-mutates `Component.variants.axes[0].default` AFTER `groupVariantsHelper` returns the merged Component: assigns when the source value is a string AND is in `axes[0].values`; otherwise omits `default` and emits a warn Issue. **No first-value synthesis** — absent defaults stay absent so the mdx emitter can render the "no default" surface honestly (D8-05 explicit prohibition).
- **Pitfall 6 satisfied.** `groupVariantsHelper`'s signature in `@designspec/core` is **unchanged**. The post-mutation pattern keeps the figma extension single-package; `@designspec/core`'s public-surface drift test stays green at 35/35; `@designspec/figma`'s stays green at 8/8.
- **Test coverage.** Five new tests for composition (extractor/components.test.ts) + four for per-axis defaults (new tests/normalizer/index.test.ts). All 121 figma tests pass; workspace-wide 728/728 pass; `pnpm typecheck` and `pnpm lint` both green.

## Task Commits

1. **Task 1 (RED): Tests for INSTANCE-descendant collection + slot-boundary stop + unresolved-warn** — `12f2899` (test)
2. **Task 2 (RED): Tests for per-axis defaultValue threading + warn on missing/invalid** — `fd76404` (test)
3. **Task 3 (GREEN): Implement INSTANCE-descendant walker + composition population** — `2d940e6` (feat)
4. **Task 4 (GREEN): Thread per-axis defaultValue into VariantMatrix.axes[i].default via post-mutation** — `f61c08a` (feat)

_No REFACTOR commits — both GREEN passes landed clean with no follow-up cleanup needed. Existing test scaffolding (silentLogger, inline FigmaComponentNode tree-builder pattern from test 3) absorbed all the new fixtures without auxiliary helpers._

## Files Created/Modified

### Created

- `packages/figma/tests/normalizer/index.test.ts` (211 LOC) — Four tests under `per-axis variant default (D8-05)`:
  - test 1: COMPONENT_SET with valid `defaultValue` → `axes[0].default === 'Primary'`.
  - test 2: missing `defaultValue` → `default` strictly `undefined` AND one warn Issue with componentName.
  - test 3: invalid `defaultValue` (not in axis.values) → `default` strictly `undefined` AND warn referencing the bad value.
  - test 4: no first-value synthesis guard — `axes[0].values[0] === 'Primary'` but `axes[0].default !== 'Primary'`.
  - Fixture builder `makeButtonSetFixture(opts)` parameterizes the `defaultValue` scenario; `emptyVariables()` produces a no-op variables response so the test focuses on the COMPONENT_SET path.

### Modified

- `packages/figma/src/extractor/components.ts` (+44 LOC) — New exported helper `collectInstanceDescendants(node)` + private `collectInstancesWalk(node, out)`. Pure walk; slot-boundary stop; INSTANCE-as-leaf semantics.
- `packages/figma/src/normalizer/components.ts` (+66 LOC) — Imports `collectInstanceDescendants` + `warn` from `@designspec/core`. New `readInstanceKey(node)` (unknown-cast for INSTANCE-only fields) + `extractComposition(node, lookup, issues)` (the resolver+dedup+sort) wired into `normalizeComponent`'s Component literal as `composition`.
- `packages/figma/src/normalizer/index.ts` (+116 LOC) — `pickVariantAxis` return shape extended with `primaryDefaultValue: string | undefined`; new `applyAxisDefault(components, setName, primaryDefaultValue, log)` post-mutation helper invoked after each COMPONENT_SET's `groupVariantsHelper` call.
- `packages/figma/tests/extractor/components.test.ts` (+185 LOC) — Five tests under `composition extraction (D8-04)` describe block (tests 6-10). Inline tree-builders; `lookupWithLeaves()` seeds a synthetic `componentKeyToName` map; `emptyMeta()` provides the no-op metadata Record.

## Decisions Made

1. **Composition population lives in `normalizeComponent`, not `defaultNormalizer`.** Considered wiring composition at the set-level (after `groupVariantsHelper` returns the merged Component) but rejected: every Component — COMPONENT_SET children AND top-level COMPONENTs — has its own composition. The per-component site catches both cases. When `groupVariantsHelper` merges variant siblings, its existing Plan-01 composition-merge logic (Set + dedupe + sort) naturally folds the per-component lists; no separate set-level pass needed.

2. **INSTANCEs are leaves in the walker.** The walker stops descending once it hits an INSTANCE — any further INSTANCEs nested inside are the referenced component's concern, not the host's. This is the strict reading of ADR-0008's scope contract: a component renders ONLY its own slot tree and immediate composition leaves. Walking deeper would re-introduce the descendant-leak failure mode.

3. **Post-mutation (not signature extension) for per-axis defaults.** Per RESEARCH.md Pitfall 6 the planner left the choice open. Chose post-mutation because: (a) the change stays single-package, (b) `@designspec/core`'s public-surface drift test (35/35) stays green without modification, and (c) the validation reads the post-merge `axes[0].values` (what siblings actually shipped) rather than the property def's `variantOptions` (which could disagree in degenerate fixtures). Helper-signature extension would have lost (c).

4. **String-only `defaultValue` acceptance.** `FigmaPropertyDef.defaultValue` is typed `boolean | string | number` for the union, but VARIANT defaults are always strings (variant option names are strings). The `pickVariantAxis` extractor narrows to `string | undefined` via `typeof rawDefault === 'string' ? rawDefault : undefined` — non-string values fall to the "missing" branch and produce the standard warn Issue. This catches type-mismatch cases (e.g. Figma sending `defaultValue: true` on a VARIANT property) without a separate validation step.

5. **Inline synthetic trees for composition tests (no new JSON fixtures).** Test 3 in the existing `extractComponentNodes` describe block already established the pattern: assemble a minimal `FigmaNodeBase` tree literal inline. Composition tests reuse the same pattern, casting child literals to `FigmaComponentNode` through `unknown` where the INSTANCE-only `componentKey` field is needed. Keeps the fixture surface small.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Fresh-worktree dependency install + workspace build**

- **Found during:** Task 1 (first `pnpm test` attempt).
- **Issue:** The worktree spawned without dependencies installed; `pnpm test` failed with the `lefthook prepare` error documented in Plan 01 (`core.hooksPath` conflict). Pre-commit `pnpm typecheck` also requires `dist/index.d.mts` artifacts across all packages (existing test-build-orchestration papercut).
- **Resolution:** `pnpm install --ignore-scripts --prefer-offline` followed by `pnpm -r build` once at the start. Documented in Plan 01 as standard worktree-agent bootstrap; same workflow inherited.
- **Files modified:** None (environmental setup only).
- **Verification:** `pnpm test --run` passes 121/121 figma tests; `pnpm typecheck` exits 0.
- **Committed in:** N/A (environmental).

**2. [Rule 3 — Blocking] Worktree path-safety adjustment for Edit tool**

- **Found during:** Task 1 (after first Edit pair appeared to succeed but tests didn't pick up changes).
- **Issue:** Initial Edit calls used absolute paths starting `/home/maurice/Projects/gherrink-designspec/packages/...` — those resolved to the **main repo** path, not the worktree. The Edit tool reported success on the main repo file, leaving the worktree file unchanged. This is the documented worktree-path-safety risk (#3099): absolute paths derived from environment context can hit the wrong checkout.
- **Resolution:** Reverted the inadvertent main-repo modification (`git checkout -- packages/figma/tests/extractor/components.test.ts` in the main repo working tree, no commit there). Re-applied all Edit calls using the **worktree-absolute path** `/home/maurice/Projects/gherrink-designspec/.claude/worktrees/agent-ab68a6e4a64aaa032/...`. Confirmed via `stat -c %s` that the worktree file grew to the expected size and the main repo file stayed at the baseline 3309 bytes.
- **Files modified:** Reverted main-repo `packages/figma/tests/extractor/components.test.ts` (no commit); re-applied edits to the worktree copy of the same file. No net pollution of the main repo working tree.
- **Verification:** `git status --short packages/figma/tests/extractor/components.test.ts` in the main repo shows clean; the worktree's `git status` shows the file as modified-and-committed.
- **Committed in:** Task 1 commit `12f2899`.

**3. [Rule 1 — Bug] Lint-rule `style/max-statements-per-line` on inline function body**

- **Found during:** First commit attempt of Task 1 (pre-commit `lint-staged` hook).
- **Issue:** ESLint config (`@antfu/eslint-config`) flags `function emptyMeta(): Record<string, never> { return {} as Record<string, never> }` as two statements on one line (max 1).
- **Resolution:** Reformatted to multi-line:
  ```typescript
  function emptyMeta(): Record<string, never> {
    return {} as Record<string, never>
  }
  ```
- **Files modified:** `packages/figma/tests/extractor/components.test.ts`.
- **Verification:** Pre-commit hook re-ran and passed; Task 1 commit succeeded as `12f2899`.
- **Committed in:** Task 1 commit `12f2899`.

---

**Total deviations:** 3 auto-fixed (all Rule 3/Rule 1 blocking/environment fixes)
**Impact on plan:** None — all auto-fixes were either environmental (worktree bootstrap, path-safety) or trivial lint compliance. No scope creep; no plan-task description changes; all original acceptance criteria met as written.

## Issues Encountered

- **Worktree absolute-path hazard.** The Edit tool will silently target the main repo when given an absolute path that starts with the main-repo prefix instead of the worktree prefix. The system prompt's worktree-path-safety guidance prescribes deriving absolute paths from `git rev-parse --show-toplevel` inside the worktree, or using relative paths. Logged for future tasks — applies any time the orchestrator handed us absolute paths from outside the worktree.

- **`pnpm test <filename> --run` substring matching.** Vitest's filename filter is a substring match against the full path. `pnpm test components.test.ts --run` matches BOTH `extractor/components.test.ts` AND `normalizer/components.test.ts`, leading to confusing test counts. Workaround: use the directory-qualified form (`extractor/components.test.ts` or `normalizer/components.test.ts`). Not a Phase 8 concern but worth surfacing.

## User Setup Required

None — this plan extends the figma adapter's internal pipeline. No new env vars, no auth flows, no external service config. Existing `FIGMA_TOKEN` reads are unchanged.

## Threat Flags

Reviewed against the plan's `<threat_model>` (T-08-02-01..T-08-02-03). All three mitigations implemented as designed:

- **T-08-02-01 Tampering (INSTANCE walker)** — mitigated as designed. `collectInstanceDescendants` stops at SLOT-typed children (slot-boundary stop rule); unresolved INSTANCE keys produce a `warn` Issue, never a silent drop. Tests 8 (slot-boundary stop) and 9 (unresolved warn) cover both behaviors.
- **T-08-02-02 Information disclosure (extractor warn messages)** — mitigated as designed. Warn messages include `componentName` + the suffix of the unresolved key only; no Figma token, no full API URL. The figma adapter's `routeIssue` helper is the single boundary that lifts `Omit<Issue, 'source'>` to `Issue` with `source: 'source'` — the warn payload structure is unchanged from D4-29 precedent.
- **T-08-02-03 Tampering (axis default validation)** — mitigated as designed. `applyAxisDefault` performs strict `axes[0].values.includes(primaryDefaultValue)` check; any defaultValue not in the official value set (including type-mismatched non-string values via `pickVariantAxis`'s narrowing) is rejected. No first-value synthesis. Test 3 (invalid 'phantom') and test 2 (missing) cover both rejection paths.

No additional threat flags discovered during execution.

## Known Stubs

None. Both new IR fields are wired end-to-end through the figma adapter:

- `Component.composition` is populated for every Component the figma normalizer produces (atomic components get `[]`; components with INSTANCE descendants get the alphabetized resolved-name list).
- `VariantMatrix.axes[0].default` is populated when Figma supplies a valid `defaultValue`; absent when it doesn't (with a warn Issue surfacing the gap).

The downstream consumer (mdx emitter, Plan 03+) is responsible for omit-empty rendering per D8-08 — that's design, not a stub.

## Next Plan Readiness

- **Plan 03+ (mdx fixtures / emitter rewrite)** unblocked. The figma normalizer now ships IR with `composition: []` (or populated arrays) and `axes[].default` (or absent). Plan 03's fixture sweep can extend the IR `.ts` fixtures under `packages/mdx/tests/fixtures/ir/` with the new fields and observe the figma adapter's actual output shape.
- **CLI e2e tests** stay green (RESEARCH.md finding 1: no committed MDX goldens to regenerate). The CLI's `tmpProject` helper consumes IR from the figma adapter; both new fields are additive, so existing pre-baked Figma JSON snapshots continue to produce the same downstream output until Plan 03 updates the mdx emitter.
- **No additional cross-package coordination needed.** `@designspec/core`'s public surface is unchanged (drift test 35/35 green); `@designspec/figma`'s is unchanged (drift test 8/8 green); workspace-wide 728/728 tests pass.

## Self-Check: PASSED

Verified before finalizing:

- `packages/figma/tests/extractor/components.test.ts` — FOUND; contains `composition extraction (D8-04)` describe block with 5 tests (tests 6-10). Three+ occurrences of `composition` in test bodies. Tests reference `INSTANCE`, `out-of-scope`, slot-boundary.
- `packages/figma/tests/normalizer/index.test.ts` — FOUND; contains `per-axis variant default (D8-05)` describe block with 4 tests. Four+ occurrences of `default` across test bodies; test 4 explicitly asserts `axes[0].default` strict-equals `undefined` for missing-defaultValue case.
- `packages/figma/src/extractor/components.ts` — FOUND; exports `collectInstanceDescendants`; the walker contains a slot-boundary stop check (`if (node.type === 'SLOT') return`) and filters by `node.type === 'INSTANCE'`.
- `packages/figma/src/normalizer/components.ts` — FOUND; sets `c.composition` via the new `extractComposition` helper after dedup + sort; unresolved keys produce `warn(...)` Issues that the caller routes via `routeIssue` at the defaultNormalizer boundary.
- `packages/figma/src/normalizer/index.ts` — FOUND; contains the `defaultValue` read on `componentPropertyDefinitions.<axis>` (via `pickVariantAxis`) AND the post-mutation site `applyAxisDefault` with explicit `primaryAxis.values.includes(primaryDefaultValue)` check (no first-value synthesis).
- Commit `12f2899` (Task 1 RED) — FOUND in `git log`.
- Commit `fd76404` (Task 2 RED) — FOUND in `git log`.
- Commit `2d940e6` (Task 3 GREEN) — FOUND in `git log`.
- Commit `f61c08a` (Task 4 GREEN) — FOUND in `git log`.
- `pnpm --filter @designspec/figma test` — 121/121 passing.
- `pnpm --filter @designspec/figma typecheck` — exit 0.
- `pnpm --filter @designspec/figma lint` — `ESLint: No issues found`.
- `pnpm --filter @designspec/figma test public-surface.test.ts` — 8/8 (drift unchanged — D8-06).
- `pnpm --filter @designspec/core` public-surface drift test — 35/35 (no spillover — Pitfall 6 satisfied).
- `pnpm test` workspace-wide — 728/728 passing across 82 test files.

---
*Phase: 08-mdx-emitter-rewrite*
*Plan: 02*
*Completed: 2026-05-11*
