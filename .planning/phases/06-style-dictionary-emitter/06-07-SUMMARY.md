---
phase: 06
plan: 07
subsystem: style-dictionary
tags: [release, public-surface, drift-test, round-trip, changeset, fixed-versioning, barrel]
requires:
  - 06-06  # styleDictionaryEmitter, defaultSdConfig, SdEmitterOptions
provides:
  - Public-surface barrel for @designspec/style-dictionary (split-form, 2 runtime + 1 type-only)
  - Public-surface drift test (D6-25) — guards the locked tuple
  - Round-trip integration test (D6-23) — observable proof of ROADMAP success criterion #3
  - Bundled minor changeset (0.4.0 → 0.5.0 across all five packages, ADR-0007 fixed-versioning)
affects:
  - Phase 7 init command (will import defaultSdConfig + styleDictionaryEmitter from the package barrel)
  - Phase 8 release wave (will run `pnpm changeset version` to consume the bundled minor entry)
tech-stack:
  added: []
  patterns:
    - "Split-form barrel re-export: `.js` for runtime + `.ts` for types under verbatimModuleSyntax (D2-08 / D5-02 / D6-02)"
    - "Public-surface drift test mirroring per-package convention (D5-23 / D6-25)"
    - "Round-trip integration test with temp-materialized config (rewrites relative globs to absolute tmp-dir paths)"
    - "Bundled minor changeset for fixed-versioning packages (ADR-0007 / D5-28 / D6-30)"
key-files:
  created:
    - packages/style-dictionary/tests/public-surface.test.ts
    - packages/style-dictionary/tests/round-trip.test.ts
    - .changeset/phase-06-style-dictionary-emitter.md
  modified:
    - packages/style-dictionary/src/index.ts  # placeholder → real split-form barrel
  deleted:
    - packages/style-dictionary/tests/smoke.test.ts  # Phase 1 placeholder smoke test (D6-03 / Phase 5 precedent)
decisions:
  - "Followed plan exactly: 2 runtime exports (styleDictionaryEmitter, defaultSdConfig) + 1 type-only (SdEmitterOptions). The orchestrator-prompt context mentioned a 3rd runtime export (SdConfigMissingError), but the plan body, frontmatter must_haves, and interfaces block all unambiguously specified 2 runtime + 1 type-only — plan is the source of truth (executor follows the plan, not orchestrator hints)."
  - "Round-trip test imports use `.js` (runtime) for fixtures + helpers + src modules; only true type-only imports get `.ts`. Matches the convention used across all other tests in the package and required by tsc strictness (`allowImportingTsExtensions` is off)."
  - "Bundled changeset includes the root `designspec` package even though it currently has version 0.0.0 — required by the changesets `fixed` array in `.changeset/config.json` (all five packages are linked under fixed-versioning)."
  - "Did NOT run `pnpm changeset version` per plan instructions — that's a release-time step. The changeset file alone is the deliverable; `version` runs in a separate release plan."
metrics:
  duration_seconds: 312
  duration_human: "~5 minutes"
  tasks_completed: 4
  files_changed: 4
  files_created: 3
  files_modified: 1
  files_deleted: 1
  total_tests_in_package: 95
  total_test_files_in_package: 13
  repo_total_tests: 446
  repo_total_test_files: 57
completed: 2026-05-10
---

# Phase 06 Plan 07: Release — public-surface barrel + drift test + round-trip + bundled changeset

**`@designspec/style-dictionary` ships its first real public surface (split-form barrel of `styleDictionaryEmitter` + `defaultSdConfig` runtime + `SdEmitterOptions` type), guarded by a per-package drift test mirroring Phase 5's pattern; ROADMAP success criterion #3 is now observable via a round-trip integration test that proves multi-mode IR + `defaultSdConfig` produces both `tokens.light.css` and `tokens.dark.css` with the expected selectors and CSS custom properties; one bundled minor changeset bumps all five packages 0.4.0 → 0.5.0 under fixed-versioning per ADR-0007 / D6-30.**

## Performance

- **Duration:** ~5 minutes (312s wall-clock)
- **Started:** 2026-05-10T07:57:09Z
- **Completed:** 2026-05-10T08:02:21Z
- **Tasks:** 4 of 4 complete
- **Files changed:** 4 (3 created, 1 modified, 1 deleted)

## Accomplishments

- **Public-surface barrel** replaced the Phase 1 placeholder. Split-form per Phase 2 D2-08 / Phase 4 D4-07 / Phase 5 D5-02: separate `export type` and `export {}` lines, `.js` for runtime imports, `.ts` for type-only imports under `verbatimModuleSyntax: true`. Exactly 2 runtime exports (`styleDictionaryEmitter`, `defaultSdConfig`) + 1 type-only (`SdEmitterOptions`). The placeholder constant `__designspec_style_dictionary_placeholder` is deleted (D6-03). Linter (perfectionist/sort-exports) reordered the runtime exports alphabetically post-write — kept the linter's ordering.
- **Smoke test deleted.** Phase 5 sets the precedent — `public-surface.test.ts` fully covers the contract; the Phase 1 smoke stub adds nothing.
- **Drift test** (`tests/public-surface.test.ts`) mirrors `packages/mdx/tests/public-surface.test.ts` exactly: locks runtime tuple length, asserts factory shape (`{ name: 'style-dictionary', emit: function }`), asserts `defaultSdConfig` is `Array<Config>` (RESEARCH Pitfall 1 hardening), asserts placeholder gone. 7 tests, all pass.
- **Round-trip integration test** (`tests/round-trip.test.ts`) — ROADMAP success criterion #3 is now observable. The test materializes `defaultSdConfig` into a `.cjs` file in `os.tmpdir()` with `tokens/source` paths rewritten to an absolute temp-dir path, then runs `styleDictionaryEmitter({ sdConfig: <materialized>, sourceDir: <tmp> }).emit(multiModeTokens, ctx)`. Asserts:
  - `tokens.light.css` exists on disk and contains `:root {`, `--color-bg-primary: #ffffff`, and `--color-surface: var(--color-bg-primary)` (alias preserved by `outputReferences: true`).
  - `tokens.dark.css` exists on disk and contains `[data-theme="dark"] {`, `--color-bg-primary: #111111`, and the same surface alias.
  - Both CSS files appear in `EmitResult.written`.
  - No error-severity Issues surface.
- **Bundled minor changeset** at `.changeset/phase-06-style-dictionary-emitter.md` lists all five packages (`@designspec/core`, `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary`, `designspec`) at `minor` per ADR-0007 fixed-versioning + D6-30. Verified with `pnpm changeset status` — all five packages enumerated under "Packages to be bumped at minor". Body documents Phase 6 scope (Token IR → DTCG SD JSON, defaultSdConfig as Array<Config>, function-local dynamic import, `.cjs` createRequire loader, full pipeline emitter factory, SdConfigMissingError, determinism, multi-mode round-trip, sourceDir cleanup).
- **Final quality gate** green: `pnpm typecheck` clean across 5 workspace projects; `pnpm lint` clean (ESLint: no issues); `pnpm test` passes 446/446 tests across 57 files; `@designspec/style-dictionary` alone runs 95 tests across 13 files (acceptance: ≥50 — exceeded by ~75%).

## Task Commits

Each task was committed atomically:

1. **Task 1: Public-surface barrel + drift test; delete Phase 1 placeholder + smoke stub** — `b7e1f04` (feat)
2. **Task 2: Round-trip integration test (ROADMAP success criterion #3)** — `13c50d5` (test)
3. **Task 3: Full quality gate** — no commit (gate-only task; nothing to fix)
4. **Task 4: Bundled minor changeset (0.4.0 → 0.5.0 across all five packages)** — `92da217` (chore)

## Files Created / Modified / Deleted

### Created

- `packages/style-dictionary/tests/public-surface.test.ts` — Drift test (7 tests). Locks the runtime tuple `['styleDictionaryEmitter', 'defaultSdConfig']`, asserts factory shape, asserts `Array.isArray(defaultSdConfig)` (RESEARCH Pitfall 1 hardening), asserts placeholder deleted. Compile-time `_AssertTypeExports` tuple guards the type-only export from drifting.
- `packages/style-dictionary/tests/round-trip.test.ts` — End-to-end integration test (1 test). Materializes `defaultSdConfig` into a temp `.cjs` config, runs the full emit pipeline against `multi-mode-tokens` IR, reads SD's CSS output back from disk, asserts selectors + custom properties + alias preservation for both modes.
- `.changeset/phase-06-style-dictionary-emitter.md` — Bundled minor changeset, all 5 packages under YAML frontmatter; body summarizes Phase 6 scope.

### Modified

- `packages/style-dictionary/src/index.ts` — Replaced the Phase 1 placeholder constant with the real split-form barrel: `export { defaultSdConfig } from './defaultSdConfig.js'`, `export { styleDictionaryEmitter } from './emitter.js'`, `export type { SdEmitterOptions } from './emitter.ts'`. Linter (perfectionist/sort-exports) reordered the runtime exports alphabetically — accepted.

### Deleted

- `packages/style-dictionary/tests/smoke.test.ts` — Phase 1 placeholder smoke test removed per D6-03 + Phase 5 precedent (Phase 5's `@designspec/mdx` ships only `public-surface.test.ts`, no smoke stub).

## Verification

| Gate | Result | Evidence |
|------|--------|----------|
| `pnpm --filter @designspec/style-dictionary test tests/public-surface.test.ts` | PASS | 7/7 tests pass |
| `pnpm --filter @designspec/style-dictionary test tests/round-trip.test.ts` | PASS | 1/1 test pass — both CSS files produced with expected selectors |
| `pnpm typecheck` (repo-wide) | PASS | 5 workspace projects clean |
| `pnpm lint` (repo-wide) | PASS | ESLint: No issues found |
| `pnpm test` (repo-wide) | PASS | 446/446 tests pass across 57 files |
| `@designspec/style-dictionary` total tests | PASS | 95 tests / 13 files (acceptance ≥50) |
| `pnpm changeset status` | PASS | Lists all 5 packages bumping at minor |
| `grep -q "__designspec_style_dictionary_placeholder" packages/style-dictionary/src/index.ts` | EXIT 1 | Placeholder GONE per D6-03 |
| `[ ! -f packages/style-dictionary/tests/smoke.test.ts ]` | EXIT 0 | Smoke test deleted |

## Deviations from Plan

**None — plan executed exactly as written**, with two trivial environmental adaptations:

1. **Linter reordered runtime exports alphabetically** in `src/index.ts` post-Write (the `perfectionist/sort-exports` rule from antfu's eslint config). The plan's example showed `styleDictionaryEmitter` before `defaultSdConfig`; the committed file has them in alphabetical order with the linter's reorder. Functional content identical, drift test passes either way (test asserts tuple membership, not order).

2. **Type-only import path correction in round-trip test.** Initial draft used `.ts` extensions for runtime imports (mirroring the plan's interface example which used `.ts` for the type-only export). `tsc` rejected with `TS5097: An import path can only end with a '.ts' extension when 'allowImportingTsExtensions' is enabled`. Switched to `.js` for runtime imports per the convention used across all other tests in the package (`cleanup.test.ts`, `determinism.test.ts`, etc.). [Rule 3 - Blocking: missing typecheck consideration in plan example] — fix was a one-character change per import line; not architectural.

No auth gates encountered. No architectural decisions needed. No analysis paralysis. No deferred items.

## Plan-Level TDD Gate Compliance

This plan does not have `type: tdd` frontmatter (it's `type: execute` — release plan), so the per-plan RED → GREEN → REFACTOR gate sequence does not apply. The drift test and round-trip test are integration tests written alongside the public-surface they guard; they did not require a separate failing-first RED phase since the underlying `styleDictionaryEmitter` + `defaultSdConfig` were already shipped in 06-06. Per-task `tdd="true"` annotation is absent on all four tasks — none of them implement new behavior; they ship public surface + tests + a release artifact.

## Self-Check: PASSED

**Files:**
- `packages/style-dictionary/src/index.ts` — FOUND (modified)
- `packages/style-dictionary/tests/public-surface.test.ts` — FOUND
- `packages/style-dictionary/tests/round-trip.test.ts` — FOUND
- `packages/style-dictionary/tests/smoke.test.ts` — ABSENT (deleted, expected)
- `.changeset/phase-06-style-dictionary-emitter.md` — FOUND

**Commits:**
- `b7e1f04` — FOUND in `git log` (Task 1: barrel + drift test + smoke stub deletion)
- `13c50d5` — FOUND in `git log` (Task 2: round-trip integration test)
- `92da217` — FOUND in `git log` (Task 4: bundled minor changeset)

All claimed artifacts exist; all claimed commits land in the linear history on `main`.

## Phase 6 Closure

This plan closes Phase 6. Roadmap success criteria status:

- **#1: SD source JSON written deterministically per (collection, mode)** — proved by `determinism.test.ts` (Plan 06-06).
- **#2: Missing SD config raises a clear error pointing the user at `designspec init`, not a soft Issue** — proved by `runner/missing-config.test.ts` (Plan 06-05) — `SdConfigMissingError` thrown with the resolved-absolute path on `.configPath`.
- **#3: Multi-mode tokens (e.g. light/dark) round-trip through SD with the default config** — proved by `round-trip.test.ts` (this plan) — both CSS files produced with correct selectors and alias preservation.

All three observable. Phase 6 is in releasable state. Phase 8 (or a dedicated release plan) will run `pnpm changeset version` to consume the bundled minor entry and roll `0.0.0 → 0.5.0` across all five packages.
