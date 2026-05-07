---
phase: 03-pipeline-built-in-transforms
plan: 05
subsystem: pipeline
tags: [transforms, groupVariants, variant-matrix, tdd, pure-function]

requires:
  - phase: 03-pipeline-built-in-transforms
    provides: "TransformContext, Transform type, Issue helpers (warn/info), Ir/Component types"

provides:
  - "groupVariants(opts): Transform factory — collapses loose Figma variant components into one parametric Component with VariantMatrix"
  - "groupVariantsHelper(ir, opts): { ir, issues } — pure helper for Phase 4 Figma normalizer reuse (D3-21)"
  - "GroupVariantsOpts interface (single-axis, v1)"
  - "12 C4 acceptance tests covering D3-19 through D3-22"

affects:
  - 03-pipeline-built-in-transforms (plan 07 barrel wiring)
  - 04-figma-normalizer (groupVariantsHelper reuse)

tech-stack:
  added: []
  patterns:
    - "Pure helper pattern: groupVariantsHelper returns { ir, issues } without ctx; factory wraps and dispatches issues via ctx.report (D3-21)"
    - "Deterministic sort: [...matches].sort((a, b) => a.name.localeCompare(b.name)) before any merge (D3-20)"
    - "Union-by-name merge: Map<name, prop> with first-wins on same-name-different-kind conflict + warn emission"

key-files:
  created:
    - packages/core/src/transforms/groupVariants.ts
    - packages/core/tests/transforms/groupVariants.test.ts
  modified: []

key-decisions:
  - "groupVariantsHelper is a pure function (no ctx) returning Omit<Issue, 'source'>[] so Phase 4 normalizer can reuse the algorithm — issues have no source stamp, caller stamps (D3-21)"
  - "entries: {} in Phase 3 happy path (all matched components structurally identical except name); richer diffing deferred to Phase 4 per plan note"
  - "Merge position: merged component replaces the FIRST matched component in iteration order (preserves non-matched component ordering)"

patterns-established:
  - "Pure helper pattern for cross-phase algorithm reuse: helper returns { ir, issues }, factory wraps with ctx dispatch"

requirements-completed:
  - REQ-pipeline-transforms

duration: 4min
completed: 2026-05-07
---

# Phase 03 Plan 05: groupVariants Transform Summary

**`groupVariants` factory + `groupVariantsHelper` pure function implementing D3-19 through D3-22: collapses loose Figma variant components into a single parametric Component with a sorted single-axis VariantMatrix, with Phase 4-reusable pure helper interface**

## Performance

- **Duration:** ~4 min
- **Started:** 2026-05-07T16:10:00Z
- **Completed:** 2026-05-07T16:13:33Z
- **Tasks:** 2 (RED + GREEN)
- **Files modified:** 2

## Accomplishments

- Shipped `groupVariants(opts): Transform` factory that collapses 3 loose-variant Button/<Tone> components into a single parametric `Button` with `axes: [{ name: 'tone', values: ['danger', 'primary', 'secondary'] }]` (sorted alphabetically — determinism D3-20)
- Shipped `groupVariantsHelper(ir, opts): { ir, issues }` pure function with `Omit<Issue, 'source'>[]` return type — Phase 4 Figma normalizer can import and dispatch issues through its own channel (D3-21)
- 12 C4 acceptance tests covering determinism, ID slug derivation, empty entries, non-matched component preservation, no-op behavior (<2 matches), helper export, factory-wrapper equivalence, prop conflict warn+first-wins, source determinism, notes dedup

## Signatures Shipped

```typescript
export interface GroupVariantsOpts {
  match: (c: Component) => boolean
  into: {
    name: string
    axis: string
    valueFromName: (c: Component) => string
  }
}

export function groupVariantsHelper(ir: Ir, opts: GroupVariantsOpts): {
  ir: Ir
  issues: Omit<Issue, 'source'>[]
}

export function groupVariants(opts: GroupVariantsOpts): Transform
```

Helper reachable at `'../../src/transforms/groupVariants.js'` (Plan 07 will re-export through the barrel).

## D3-XX Coverage

| Decision | Test(s) | Covered |
|----------|---------|---------|
| D3-19: single-axis VariantMatrix, axes[0] populated | Test 1 | Yes |
| D3-20: sort by localeCompare determinism | Test 1 (axis values sorted), Test 11 (source from first sorted) | Yes |
| D3-20: props union-by-name first-wins on conflict | Test 10 | Yes |
| D3-20: tokensUsed tuple-union | (merged in groupVariantsHelper loop) | Impl covered |
| D3-20: notes concat+dedupe | Test 12 | Yes |
| D3-20: id from slug of into.name | Test 3 | Yes |
| D3-20: entries sparse {} when structurally identical | Test 4 | Yes |
| D3-21: groupVariantsHelper callable as pure function | Tests 7, 8, 9 | Yes |
| D3-22: no-op + info Issue when <2 matches | Test 6 | Yes |

## Task Commits

1. **Task 1: RED — failing groupVariants acceptance suite** - `d0d0f4c` (test)
2. **Task 2: GREEN — implement groupVariants + groupVariantsHelper** - `06d8ba9` (feat)
3. **Auto-fix: test file lint (sort imports, remove unused emptyIr import)** - `21c8fc1` (fix)

## Files Created/Modified

- `packages/core/src/transforms/groupVariants.ts` — groupVariants factory + groupVariantsHelper pure function + GroupVariantsOpts interface
- `packages/core/tests/transforms/groupVariants.test.ts` — 12 C4 acceptance tests (D3-19 through D3-22)

## Decisions Made

- **Helper pure function pattern**: `groupVariantsHelper` does not take `ctx` and returns `Omit<Issue, 'source'>[]` so Phase 4 can dispatch issues with its own source stamp. Factory wrapper stamps via `ctx.report`. This keeps the algorithm reusable without cross-phase coupling.
- **Merge position**: The merged parametric Component replaces the first encountered matched component in `ir.components` iteration order (not sorted order). This preserves the relative position of non-matched components in the output array, satisfying Test 5.
- **entries: {}**: Phase 3 happy path (all matched components structurally identical except name) emits empty entries. Richer diffing deferred per plan note — Phase 4 normalizer testing will drive it.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed import order in groupVariants.ts and removed unused import + fixed import order in test file**
- **Found during:** Task 2 (lint verification)
- **Issue:** `perfectionist/sort-imports` required `../interfaces/issue.ts` before `../ir/types.ts` in implementation. Test file had `_helpers.js` after `fixtures/loose-variants.js` (wrong order) and an unused `emptyIr` import (included in the plan template but no test uses emptyIr directly).
- **Fix:** Swapped import order in implementation; removed `emptyIr` import from test file and corrected import order.
- **Files modified:** `packages/core/src/transforms/groupVariants.ts`, `packages/core/tests/transforms/groupVariants.test.ts`
- **Verification:** `pnpm exec eslint src/transforms/groupVariants.ts tests/transforms/groupVariants.test.ts` returns 0 errors
- **Committed in:** `06d8ba9` (implementation), `21c8fc1` (test file lint fix)

---

**Total deviations:** 1 auto-fixed (Rule 1 — lint/import-order)
**Impact on plan:** No scope creep. Lint fixes are correctness requirements per project ESLint config.

## Issues Encountered

- Pre-existing TypeScript errors in `packages/core` (`src/config/schema.ts`, `src/ir/schema.ts`, `tests/types/`) from missing `zod` type declarations — confirmed pre-existing and NOT introduced by this plan (verified by running `tsc --noEmit` before adding any files).

## Known Stubs

None — all merge logic is fully wired. The `entries: {}` behavior for structurally-identical components is intentional per the plan (not a stub), documented in key-decisions above.

## Threat Flags

None. No new network endpoints, auth paths, file access patterns, or schema changes introduced. The only trust boundary added (`user-config → groupVariants opts`) is documented in the plan's threat model as T-03-17 (accepted — user predicate throws propagates per D3-04).

## Next Phase Readiness

- `groupVariants` and `groupVariantsHelper` are ready for barrel wiring in Plan 07
- `groupVariantsHelper` is importable at `packages/core/src/transforms/groupVariants.js` for Phase 4's Figma normalizer
- No blockers

---
*Phase: 03-pipeline-built-in-transforms*
*Completed: 2026-05-07*
