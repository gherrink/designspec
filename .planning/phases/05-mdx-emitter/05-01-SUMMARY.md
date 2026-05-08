---
phase: 05-mdx-emitter
plan: "01"
subsystem: mdx
tags: [scaffolding, test-fixtures, wave-0, ir-fixtures, vitest]
dependency_graph:
  requires: []
  provides:
    - packages/mdx/tests/fixtures/ir/*.ts (7 IR fixtures for Wave 1+ TDD plans)
    - packages/mdx/tests/helpers/silentLogger.ts (test logger utility)
    - yaml ~2.8.0 runtime dependency
    - vitest test script wired
  affects:
    - packages/mdx/package.json
    - pnpm-lock.yaml
tech_stack:
  added:
    - yaml@2.8.4 (runtime dep for MDX frontmatter serialization)
  patterns:
    - per-package silentLogger copy (D2-26 / D5-22)
    - satisfies Ir fixtures importing from @designspec/core barrel (D5-19)
key_files:
  created:
    - packages/mdx/tests/helpers/silentLogger.ts
    - packages/mdx/tests/fixtures/ir/single-button.ts
    - packages/mdx/tests/fixtures/ir/single-button-with-notes.ts
    - packages/mdx/tests/fixtures/ir/single-button-without-notes.ts
    - packages/mdx/tests/fixtures/ir/multi-component.ts
    - packages/mdx/tests/fixtures/ir/slot-with-nodeid.ts
    - packages/mdx/tests/fixtures/ir/with-pulledat.ts
    - packages/mdx/tests/fixtures/ir/empty-ir.ts
  modified:
    - packages/mdx/package.json (yaml dep + test script)
    - packages/mdx/tests/smoke.test.ts (D5-03 Wave 0 bridge)
    - pnpm-lock.yaml (yaml@2.8.4 entry)
decisions:
  - "D5-03 bridge smoke test: kept __designspec_mdx_placeholder import; Plan 05 Task 3 will replace with real mdxEmitter() assertion"
  - "satisfies Ir (not as Ir): enforces structural type-checking on all fixtures"
  - "per-package silentLogger copy per D2-26 / D5-22: no shared test-helpers package until 3+ duplicates"
metrics:
  duration: ~12 minutes
  completed: 2026-05-08
  tasks_completed: 4
  files_created: 8
  files_modified: 3
---

# Phase 5 Plan 01: Wave 0 Scaffolding Summary

Wave 0 scaffold for Phase 5 — wired the yaml runtime dependency, test script, per-package silentLogger helper, and seven typed IR fixtures that all downstream Wave 1–4 TDD plans consume.

## Tasks Completed

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | Add yaml ~2.8.0 + test script to package.json | 4f36988 | packages/mdx/package.json, pnpm-lock.yaml |
| 2 | Copy silentLogger helper | 8df82c4 | packages/mdx/tests/helpers/silentLogger.ts |
| 3 | Create seven IR fixtures | 5473275 | packages/mdx/tests/fixtures/ir/*.ts (7 files) |
| 4 | Replace smoke test with D5-03 bridge | 0f03d3d | packages/mdx/tests/smoke.test.ts |

## Verification Results

All plan verification steps pass:

1. `pnpm --filter @designspec/mdx test` — 1 test file, 1 test passed, exit 0
2. `pnpm --filter @designspec/mdx typecheck` — exit 0, all `satisfies Ir` constraints pass
3. `yaml` resolvable from mdx package — prints `true`
4. `find packages/mdx/tests/fixtures/ir -name '*.ts' | wc -l` — returns 7
5. `find packages/mdx/tests/helpers -name '*.ts' | wc -l` — returns 1

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Worktree missing built dist/ for all packages**

- **Found during:** Task 1 (first commit attempt, pre-commit typecheck hook failed)
- **Issue:** The git worktree was created from a commit that has no `dist/` directories (those are gitignored). The `pnpm -r typecheck` pre-commit hook requires `@designspec/core` and other packages to have a `dist/` so TypeScript can resolve `@designspec/core` in workspace-linked packages. The first `pnpm install` also failed on `lefthook install` due to `core.hooksPath` misconfiguration (this is a pre-existing worktree issue not affecting functionality).
- **Fix:** Built all packages before committing: `pnpm --filter @designspec/core build`, `pnpm --filter @designspec/figma build`, `pnpm --filter @designspec/mdx build`, `pnpm --filter @designspec/style-dictionary build`. Also ran `pnpm install --ignore-scripts` to install zod (needed by core typecheck) before the full build.
- **Files modified:** Only built dist/ (gitignored, not tracked)
- **Commit:** No separate commit needed (dist/ is gitignored); resolved before task 1 commit

## Fixture Structure Conformance

All seven fixtures follow the plan spec exactly:

| Fixture | Key Fields | Purpose |
|---------|-----------|---------|
| `single-button.ts` | `Slot.nodeId: '1:3'`, `pulledAt`, `notes`, `variants` | Full-featured, all branches exercised |
| `single-button-with-notes.ts` | `notes: ['Zebra', 'Apple', 'Mango']` | Order preservation test (D5-10) |
| `single-button-without-notes.ts` | `notes: []` | `## Notes` section omit test (D5-07) |
| `multi-component.ts` | 3 components + `multiComponentWithoutCard` export | Cleanup/deletion tests (D5-13) |
| `slot-with-nodeid.ts` | `Slot.nodeId: 'figma:123'` | Stripping test T-5-01 |
| `with-pulledat.ts` | `pulledAt: '2026-05-08T12:34:56.789Z'` | Determinism test (D5-11 / T-5-01) |
| `empty-ir.ts` | `components: []` | Empty-input test |

No `satisfies Ir` constraint forced any field additions not anticipated in the plan.

## Wave 1+ Executor Notes

1. **`@designspec/core` must be built** before running `pnpm -r typecheck` in the worktree (dist/ is gitignored and not present in the worktree at creation). Run `pnpm --filter @designspec/core build` first if the pre-commit hook fails with "Cannot find module '@designspec/core'".

2. **silentLogger JSDoc** mentions `consoleLogger` and `console.*` in comment text — the acceptance criteria's comment-filtering grep correctly ignores this. No actual `console.*` calls exist in non-comment code.

3. **`multi-component.ts` linter expansion:** The ESLint pre-commit hook expanded the single-line object literals (`props: [], slots: [], tokensUsed: [], variants: null, notes: []`) to multi-line format. The committed version reflects this expansion. The exported constants (`multiComponent`, `multiComponentWithoutCard`) are semantically unchanged.

4. **`with-pulledat.ts` linter expansion:** Same as above — single-line component expanded to multi-line by ESLint linter during pre-commit.

## Known Stubs

None. Plan 01 ships test infrastructure only (no `src/` changes). The `src/index.ts` placeholder (`__designspec_mdx_placeholder`) is an intentional stub that Plan 06 will remove during the barrel rewrite.

## Threat Surface Scan

No new network endpoints, auth paths, file access patterns, or schema changes introduced. Plan 01 creates test fixtures and a test helper only — no runtime code changes.

## Self-Check: PASSED

- packages/mdx/package.json — modified with yaml dep + test script
- packages/mdx/tests/helpers/silentLogger.ts — exists
- packages/mdx/tests/fixtures/ir/single-button.ts — exists
- packages/mdx/tests/fixtures/ir/single-button-with-notes.ts — exists
- packages/mdx/tests/fixtures/ir/single-button-without-notes.ts — exists
- packages/mdx/tests/fixtures/ir/multi-component.ts — exists
- packages/mdx/tests/fixtures/ir/slot-with-nodeid.ts — exists
- packages/mdx/tests/fixtures/ir/with-pulledat.ts — exists
- packages/mdx/tests/fixtures/ir/empty-ir.ts — exists
- packages/mdx/tests/smoke.test.ts — modified
- Commits 4f36988, 8df82c4, 5473275, 0f03d3d all present in git log
