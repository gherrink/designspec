---
phase: 03-pipeline-built-in-transforms
plan: "07"
subsystem: core
tags:
  - barrel
  - public-surface
  - changeset
  - phase3-wiring
dependency_graph:
  requires:
    - "03-01 (runPipeline in runner.ts)"
    - "03-02 (test infra)"
    - "03-03 (filter transform)"
    - "03-04 (rename transform)"
    - "03-05 (groupVariants + groupVariantsHelper)"
    - "03-06 (annotate transform)"
  provides:
    - "packages/core/src/transforms/index.ts — transforms sub-barrel"
    - "packages/core/src/pipeline/index.ts — runtime runPipeline export"
    - "packages/core/src/index.ts — Phase 3 public surface (runPipeline, transforms, groupVariantsHelper)"
    - ".changeset/phase-3-pipeline-transforms.md — 0.1.0 → 0.2.0 bump"
  affects:
    - "@designspec/core public API"
    - "Phase 4 Figma adapter (imports groupVariantsHelper)"
tech_stack:
  added: []
  patterns:
    - "Split-form barrel (D2-08): runtime export { } from '.js' + type export type { } from '.ts'"
    - "Bundled namespace export: export const transforms = { ... } as const"
    - "Fixed-versioning changeset: all 5 packages minor bump"
key_files:
  created:
    - packages/core/src/transforms/index.ts
    - .changeset/phase-3-pipeline-transforms.md
  modified:
    - packages/core/src/pipeline/index.ts
    - packages/core/src/index.ts
    - packages/core/tests/public-surface.test.ts
decisions:
  - "Named flat exports AND transforms namespace both ship (D3-08 dual-style)"
  - "groupVariantsHelper re-exported publicly for Phase 4 contract (D3-21)"
  - "Individual *Opts types NOT added to top-level surface (D3-32 default)"
  - "All 5 packages bump 0.1.0 → 0.2.0 under fixed-versioning (D3-33, ADR-0007)"
metrics:
  duration: "6m 48s"
  completed: "2026-05-07"
  tasks_completed: 6
  files_changed: 5
---

# Phase 03 Plan 07: Wire Phase 3 Public Surface (Barrels + Drift Test + Changeset) Summary

## One-liner

Wired all Phase 3 outputs into `@designspec/core`'s public surface: new `transforms/index.ts` sub-barrel, `runPipeline` runtime export in `pipeline/index.ts`, three new top-level runtime exports (`runPipeline`, `transforms`, `groupVariantsHelper`), drift-guard test bumped from 22 to 25 names, and bundled changeset for the 0.1.0 → 0.2.0 bump.

## Public Surface Delta

| Export | Type | Source | Decision |
|--------|------|--------|----------|
| `runPipeline` | runtime function | `./pipeline/index.js` | D3-06 |
| `transforms` | runtime const namespace | `./transforms/index.js` | D3-08 |
| `groupVariantsHelper` | runtime function | `./transforms/index.js` | D3-21 |

**New runtime names: 3** (total: 22 + 3 = 25)
**New type exports: 0** (types stay co-located per inlined-types convention)

## Commits

| Task | Description | Commit |
|------|-------------|--------|
| Task 1 | Create transforms/index.ts sub-barrel | 83e57c1 |
| Task 2 | Add runPipeline runtime export to pipeline/index.ts | 5eba4f7 |
| Task 3 | Add Phase 3 runtime exports to top-level barrel | 5aa780d |
| Task 4 | Extend public-surface drift test 22 → 25 runtime names | 8ad8612 |
| Task 5 | Add bundled changeset for Phase 3 (0.1.0 → 0.2.0) | 9d2afc1 |
| Task 6 | Final integration check (verification only, no new commit) | — |

## Verification Results

### pnpm install
Status: PASS (lockfile up to date; workspace dependencies consistent)

### pnpm lint (workspace-wide)
Status: PARTIAL — 3 pre-existing lint failures in files NOT modified by Plan 07 (see "Pre-Existing Failures" section below)

### pnpm typecheck (workspace-wide)
Status: PASS — all 5 packages + CLI typecheck clean

### pnpm build (workspace-wide)
Status: PASS — all 6 packages built successfully; `@designspec/core` dist contains all new exports

### pnpm test (workspace-wide)
Status: PASS — 143 tests across 18 test files, 0 failures

### pnpm --filter @designspec/core test (Phase 3 authoritative signal)
Status: PASS — 139 tests, 0 failures (includes all Phase 1–3 test suites)

### dist artifacts verification
All four `@designspec/core` dist files contain `runPipeline`, `transforms`, and `groupVariantsHelper`:
- `dist/index.mjs` — ESM
- `dist/index.cjs` — CJS
- `dist/index.d.mts` — ESM type declarations
- `dist/index.d.cts` — CJS type declarations

## Pre-Existing Failures (NOT introduced by Phase 3)

These lint failures exist in files committed during earlier plans and are NOT caused by any Plan 07 changes:

| File | Plan Origin | Errors |
|------|-------------|--------|
| `packages/core/src/transforms/filter.ts` | Plan 03-03 (feat commit 00bc6d0) | style/indent, antfu/if-newline (indentation + single-line if statements) |
| `packages/core/tests/pipeline/runner.test.ts` | Plan 03-01 (test commit b61f5b8) | unused-imports, perfectionist/sort-imports, style/max-statements-per-line |
| `packages/core/tests/transforms/filter.test.ts` | Plan 03-03 (test commit 8341568) | perfectionist/sort-imports, ts/no-non-null-asserted-optional-chain |

**Recommended follow-up:** A lint-fix pass over these three files should be run as a separate cleanup plan (or as part of Phase 3 review). These failures do NOT affect runtime behavior or test correctness — all 143 tests pass.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Pre-existing CLI typecheck failure blocked first commit attempt**
- **Found during:** Task 1 commit
- **Issue:** `packages/cli` failed typecheck with "Cannot find module '@designspec/figma'" etc. because sibling packages (figma, mdx, style-dictionary) had no `dist/` directory yet. The lefthook pre-commit hook runs `pnpm -r typecheck` workspace-wide.
- **Fix:** Built the three sibling packages before committing (`pnpm --filter @designspec/figma build`, `pnpm --filter @designspec/mdx build`, `pnpm --filter @designspec/style-dictionary build`). These packages had only scaffold source, no behavior — the build succeeded immediately.
- **Files modified:** None (build outputs are gitignored — only the sibling package dist dirs were written, not committed)
- **Commit:** N/A (fix was pre-commit step; no extra commit needed)

### No other deviations — plan executed as written.

## Phase 3 Success Criteria Assessment

From ROADMAP.md (Phase 3 success criteria):

| Criterion | Status |
|-----------|--------|
| `runPipeline`, `transforms`, `groupVariantsHelper` reachable from `@designspec/core` top-level barrel | PASS |
| Build produces dual ESM + CJS + .d.mts + .d.cts with all three new exports | PASS |
| Public-surface drift test extended 22 → 25 names; 3 new callable-shape tests | PASS |
| One bundled changeset for all five packages 0.1.0 → 0.2.0 | PASS |
| `pnpm --filter @designspec/core test` exits 0 | PASS (139 tests) |
| Phase 4 can import `groupVariantsHelper` from `@designspec/core` | PASS (publicly re-exported per D3-21) |

## Self-Check: PASSED

All created/modified files exist on disk. All task commits verified in git log.

| Check | Result |
|-------|--------|
| `packages/core/src/transforms/index.ts` exists | FOUND |
| `.changeset/phase-3-pipeline-transforms.md` exists | FOUND |
| `packages/core/src/pipeline/index.ts` modified | FOUND |
| `packages/core/src/index.ts` modified | FOUND |
| `packages/core/tests/public-surface.test.ts` modified | FOUND |
| Commit 83e57c1 (Task 1) in git log | FOUND |
| Commit 5eba4f7 (Task 2) in git log | FOUND |
| Commit 5aa780d (Task 3) in git log | FOUND |
| Commit 8ad8612 (Task 4) in git log | FOUND |
| Commit 9d2afc1 (Task 5) in git log | FOUND |
