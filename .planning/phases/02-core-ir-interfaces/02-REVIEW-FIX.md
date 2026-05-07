---
phase: 02
fixed_at: 2026-05-07T10:50:31Z
review_path: .planning/phases/02-core-ir-interfaces/02-REVIEW.md
iteration: 1
findings_in_scope: 2
fixed: 2
skipped: 0
status: all_fixed
---

# Phase 2: Code Review Fix Report

**Fixed at:** 2026-05-07T10:50:31Z
**Source review:** `.planning/phases/02-core-ir-interfaces/02-REVIEW.md`
**Iteration:** 1
**Scope:** Critical + Warning (default; `--all` was NOT requested, so the 6 Info findings IN-01 … IN-06 are intentionally untouched)

**Summary:**

- Findings in scope: 2 (0 Critical + 2 Warning)
- Fixed: 2
- Skipped: 0

**Pre-fix baseline:** 81 tests, 13 test files, `pnpm typecheck` + `pnpm lint` green.
**Post-fix state:** 82 tests, 13 test files, `pnpm typecheck` + `pnpm lint` green. +1 new test (the WR-01 negative case); WR-02 is compile-time-only so the runtime test count is unchanged.

## Fixed Issues

### WR-01: `Ir.source.pulledAt` schema accepts any string — TSDoc claims "ISO timestamp"

**Files modified:**

- `packages/core/src/ir/schema.ts`
- `packages/core/tests/fixtures/invalid-ir.ts`
- `packages/core/tests/ir/validate.test.ts`

**Commit:** `0d063b9` — `fix(02-review): WR-01 enforce ISO format on Ir.source.pulledAt`

**Applied fix:**

- Replaced `pulledAt: z.string()` with `pulledAt: z.iso.datetime()` inside `IrSchema.source` (`packages/core/src/ir/schema.ts:129`). Added a comment block explaining that `z.iso.datetime()` is a pure string-format validator (no `transform` / `preprocess` / `coerce`), so D2-03 is unaffected and the `satisfies z.ZodType<Ir>` cross-check on line 134 stays sound.
- Confirmed compatibility: probed `z.iso.datetime()` against the installed `zod@4.4.3` — `'2026-05-07T00:00:00.000Z'` (the format used by every existing fixture) parses; `'tomorrow'` rejects with `code: 'invalid_format', format: 'datetime'`.
- Added an `invalidSourcePulledAt` fixture to `tests/fixtures/invalid-ir.ts` (`pulledAt: 'tomorrow'`) per the D2-26 fixtures-driven negative-test pattern.
- Added a test in `tests/ir/validate.test.ts` named `'rejects source.pulledAt that is not an ISO timestamp (WR-01)'` that asserts both (a) `validateIr` throws and (b) the `z.prettifyError` output includes the `source.pulledAt` path so consumers can localise the failure.

**Verification:**

- `pnpm --filter @designspec/core typecheck` → green (`satisfies z.ZodType<Ir>` still holds).
- `pnpm test` → 82 / 82 (was 81 / 81; +1 new).
- `pnpm lint` → green.

---

### WR-02: `public-surface.test.ts` only covers 22 runtime names; the 22 type-only re-exports are unguarded

**Files modified:**

- `packages/core/tests/public-surface.test.ts`

**Commit:** `af60ddb` — `fix(02-review): WR-02 add compile-time guard for D2-21 type-only exports`

**Applied fix:**

- Added an `import type { … } from '../src/index.ts'` block at the top of `public-surface.test.ts` listing all 22 D2-21 type-only exports: 10 IR types (`Component, Ir, Prop, Slot, TokenCollection, TokenMode, TokenReference, TokenValue, TokenVariable, VariantMatrix`) + 8 contract interfaces (`EmitContext, EmitResult, Emitter, Issue, IssueLocation, Logger, SourceAdapter, SourceContext`) + 2 Config (`Config, ResolvedConfig`) + 2 Pipeline (`Transform, TransformContext`).
- Referenced all 22 names in a `_AssertTypeExports` tuple type, plus a `_Touch` non-`never` check assigned to `const _assertTypes: _Touch = true; void _assertTypes` so @antfu/eslint-config's unused-types rule stays quiet without `// eslint-disable` comments.
- Updated the file's header comment to call out that BOTH runtime AND type-only exports are now guarded by D2-21.
- Probed the assertion mechanism by importing a deliberately-missing name (`NotARealExport`) — TypeScript correctly reports `TS2305: Module '…/src/index.ts' has no exported member 'NotARealExport'`. Confirmed the regression class the file's header (lines 11–13) promises to catch is now actually caught.
- `eslint --fix` reformatted the tuple to one element per line per @antfu's `consistent-list-newline` rule (16 auto-fixed errors). The category-grouping comments survived.

**Verification:**

- `pnpm --filter @designspec/core typecheck` → green.
- Workspace-wide `pnpm typecheck` → green across all 5 packages (after `pnpm -r build` populated the missing `dist/` artefacts the worktree needed for sibling-package resolution; this is a worktree-environment requirement, not a fix-induced issue).
- `pnpm test` → 82 / 82 (no new runtime tests added; the assertion is compile-time only).
- `pnpm lint` → green.

---

## Skipped Issues

None — all in-scope (Critical + Warning) findings were fixed.

The 6 Info findings (IN-01 … IN-06) remain in `02-REVIEW.md` and are intentionally left for a follow-up `--all` pass or for the developer to address manually. They are quality / consistency nits, not correctness issues:

- IN-01: mixed `.ts` / `.js` specifier convention for non-barrel `import type` lines (consistency).
- IN-02: order-sensitive Prop discriminator regex (test fragility).
- IN-03: `mapTokens` per-collection `modes` referential-equality assertion missing (test coverage tightening).
- IN-04: `consoleLogger.warn` meta-forwarding test missing (symmetric-coverage gap).
- IN-05: internal `SourceSchema` could be renamed `ComponentSourceSchema` for clarity (readability).
- IN-06: `consoleLogger` falsy-meta edge case `meta = null` (defensive-programming preference).

---

## Working-tree state

Both fixes were applied inside an isolated worktree (`/tmp/sv-02-reviewfix-…`) attached to a temporary branch `gsd-reviewfix/02-NNN`. The cleanup tail fast-forwards `main` to that branch and removes the worktree, so the two `fix(02-review): WR-NN …` commits land on `main` directly. `02-REVIEW.md` was untracked in the main working tree at the start of this run and remains untracked after — this report does not commit it.

Final repo state after the cleanup tail runs:

- `main` advances by 2 commits: `0d063b9` (WR-01) → `af60ddb` (WR-02).
- The worktree at `/tmp/sv-02-reviewfix-…` is removed.
- The temporary branch `gsd-reviewfix/02-NNN` is deleted (fast-forward succeeded).
- The recovery sentinel at `.planning/phases/02-core-ir-interfaces/.review-fix-recovery-pending.json` is removed.

---

_Fixed: 2026-05-07T10:50:31Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
