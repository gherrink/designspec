---
phase: 06
plan: 02
subsystem: style-dictionary/source-builder
tags: [tdd, source-builder, strip, determinism, pre-pass, sd-emitter]
dependency_graph:
  requires:
    - "06-01 (Wave 0 — fixtures + helper + style-dictionary@^5.4.0 dep)"
    - "@designspec/core (Ir, TokenCollection, TokenMode, TokenVariable types)"
  provides:
    - "stripForEmit(ir): SerializableIr — pure pre-pass that drops volatile source fields and sorts the token slice deterministically"
    - "SerializableIr / SerializableTokenCollection / SerializableIrSource type exports for downstream mapTokens.ts (Wave 1 Plan 06-03)"
  affects:
    - "Plan 06-03 (mapTokens.ts will consume SerializableIr instead of raw Ir)"
tech_stack:
  added: []
  patterns:
    - "Phase 5 stripForEmit analog (D5-11) reused for the TOKEN slice (D6-09)"
    - "Phase 4 D4-08 RED-stub convention: typecheck-green stub at the source-file path so monorepo `pnpm -r typecheck` pre-commit hook passes while the failing tests still surface at vitest time"
    - "Locale-free comparator `(a, b) => a < b ? -1 : a > b ? 1 : 0` instead of `localeCompare` for D6-12 byte-identical determinism"
    - "Internal runtime imports use `.js` extension; cross-package imports use bare package name (D1-05 verbatimModuleSyntax + D6-29)"
key_files:
  created:
    - "packages/style-dictionary/src/source-builder/strip.ts"
    - "packages/style-dictionary/tests/source-builder/strip.test.ts"
  modified: []
decisions:
  - "Followed Phase 4 D4-08 RED-stub pattern (commit 900b8a4): RED commit ships a typecheck-green stub that throws at runtime, not a missing-module RED. Required because the monorepo's `pnpm -r typecheck` pre-commit hook blocks commits that would leave any package un-typecheckable. The stub-pattern keeps typecheck clean across the monorepo while preserving the RED gate (tests fail at vitest time)."
  - "Used `.js` extensions on runtime imports (not `.ts` as the plan instructed) — Phase 5 precedent at packages/mdx/src/frontmatter/stripForEmit.ts confirms that under D1-05 (verbatimModuleSyntax: true, module: NodeNext) the established convention is `.js` for runtime, `.ts` only for type-only imports. The plan's instruction to use `.ts` for all internal imports contradicted this convention."
  - "SerializableTokenCollection uses `TokenCollection['id']` / `TokenCollection['name']` indexed-access types instead of inlining `string` so the documented relation 'structurally identical to TokenCollection' is encoded in the type system. Justifies the `TokenCollection` import the plan's acceptance criterion requires."
metrics:
  duration_minutes: 9
  completed_date: "2026-05-10"
---

# Phase 6 Plan 06-02: stripForEmit (TDD) Summary

Pure pre-pass `stripForEmit(ir: Ir): SerializableIr` at `packages/style-dictionary/src/source-builder/strip.ts` — drops `source.{pulledAt,fileName,designspecVersion}`, sorts collections by name, variables by name, modes by id; returns NEW objects without mutating input. Mirrors Phase 5 D5-11 for the TOKEN slice. Two commits: RED test stub failing → GREEN implementation passing 7 tests.

## Tasks Completed

| Task | Name                                              | Commit  | Files                                                                                         |
|------|---------------------------------------------------|---------|-----------------------------------------------------------------------------------------------|
| 1    | RED — failing tests for stripForEmit              | da641ba | tests/source-builder/strip.test.ts (new) + src/source-builder/strip.ts (RED stub)             |
| 2    | GREEN — implement stripForEmit                    | 566d9ab | src/source-builder/strip.ts (replace stub body)                                               |

## TDD Gate Compliance

Verified in git log:
- RED gate: `test(06-02): RED — strip.test.ts failing assertions for stripForEmit pre-pass` (da641ba)
- GREEN gate: `feat(06-02): GREEN — implement stripForEmit with deterministic sort` (566d9ab)

Sequence: `test(...)` precedes `feat(...)`. RED commit verified failing (7/7 tests fail with the stub's `Error('stripForEmit: not implemented (RED stub …)')`). GREEN commit verified passing (7/7 tests pass).

REFACTOR phase: not needed. The GREEN implementation is already minimal — single comparator helper, single pure transform. No extracted helpers, no duplication, no dead code.

## Acceptance Criteria

| Criterion                                                                              | Status |
|----------------------------------------------------------------------------------------|--------|
| File `packages/style-dictionary/src/source-builder/strip.ts` exists                    | PASS   |
| `pnpm --filter @designspec/style-dictionary test tests/source-builder/strip.test.ts` exits 0 with 7 tests passing | PASS   |
| `pnpm --filter @designspec/style-dictionary typecheck` exits 0                         | PASS   |
| `grep -q "export function stripForEmit"` exits 0                                       | PASS   |
| `grep -q "export interface SerializableIr"` exits 0                                    | PASS   |
| `grep -q "import type { Ir, TokenCollection, TokenMode, TokenVariable } from '@designspec/core'"` exits 0 | PASS   |
| No `console.*` in source code (D6-15)                                                  | PASS (0 matches) |
| ESLint clean on the source file                                                        | PASS   |

## Tests

7 numbered tests in `packages/style-dictionary/tests/source-builder/strip.test.ts`:

1. drops `source.pulledAt` / `fileName` / `designspecVersion` — surviving keys exactly `['fileId', 'fileVersion']`
2. sorts top-level `tokens` (collections) by `name` ASCII-lexicographic
3. within each collection, sorts `variables` by `name`
4. within each collection, sorts `modes` by `id`
5. returns NEW objects; input is not mutated (reference equality on `ir.tokens`, `tokens[0].variables`, `tokens[0].modes`; original first-element values still in pre-sort positions)
6. preserves all per-variable fields verbatim (`id`, `type`, `description`, `values`)
7. empty IR (`tokens: []`) returns `{ source: {fileId, fileVersion}, tokens: [] }` without error

Tests use the Wave 0 fixtures (`multiModeTokens`, `emptyIr`) for non-sort-order assertions and an inline two-collection / two-mode fixture for the sort-order assertions (multi-mode-tokens has only one collection so it does not exercise collection-level sort by itself).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] RED-stub convention required for typecheck pre-commit hook compatibility**
- **Found during:** Task 1 commit attempt
- **Issue:** Plan 06-02 Task 1's RED gate ("test fails because src file doesn't exist") is incompatible with the monorepo's `pnpm -r typecheck` pre-commit hook. A genuinely missing source file fails typecheck across the whole package, which blocks the commit at the pre-commit hook layer. Phase 4 D4-08 (commit 900b8a4 — `packages/figma/src/normalizer/components.ts`) established the workaround precedent.
- **Fix:** Shipped a typecheck-green RED stub at `packages/style-dictionary/src/source-builder/strip.ts` that exports the full `SerializableIr` / `SerializableTokenCollection` / `SerializableIrSource` types and a `stripForEmit` function whose body is `throw new Error('stripForEmit: not implemented (RED stub — Plan 06-02 Task 2 implements)')`. Typecheck stays clean across the monorepo; the 7 failing tests still surface at vitest time with the stub's runtime error. Task 2 (GREEN) replaced the stub body.
- **Files modified:** packages/style-dictionary/src/source-builder/strip.ts (added in RED commit, body replaced in GREEN)
- **Commit:** da641ba (RED stub) and 566d9ab (GREEN body)

**2. [Rule 3 - Blocking] `.js` instead of `.ts` extensions for runtime imports**
- **Found during:** Task 1 typecheck (TS5097: "An import path can only end with a '.ts' extension when 'allowImportingTsExtensions' is enabled.")
- **Issue:** Plan 06-02 Task 1 explicitly instructed `.ts` extensions on runtime imports (e.g. `from '../../src/source-builder/strip.ts'` and `from '../fixtures/ir/multi-mode-tokens.ts'`). This contradicts Phase 5's established convention (`packages/mdx/tests/frontmatter/stripForEmit.test.ts` uses `.js`) and the project's TS config (`module: NodeNext` + `verbatimModuleSyntax: true` per D1-05) which requires `.js` for runtime specifiers. The `.ts` extension is only valid in `import type ...` positions in this configuration.
- **Fix:** Changed the test file's three runtime imports from `.ts` to `.js`:
  - `from '../../src/source-builder/strip.ts'` → `from '../../src/source-builder/strip.js'`
  - `from '../fixtures/ir/empty-ir.ts'` → `from '../fixtures/ir/empty-ir.js'`
  - `from '../fixtures/ir/multi-mode-tokens.ts'` → `from '../fixtures/ir/multi-mode-tokens.js'`
- **Files modified:** packages/style-dictionary/tests/source-builder/strip.test.ts
- **Commit:** da641ba (RED)

### Other Adjustments

- **Build dependent packages before commit.** The pre-commit hook's `pnpm -r typecheck` requires all packages with `package.json#exports` pointing at `./dist/...` (`@designspec/core`, `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary`) to have been built at least once. The worktree was freshly checked out with no dist directories, causing the CLI package's typecheck to fail with `TS2307: Cannot find module '@designspec/<X>'`. Ran `pnpm -r --filter '!designspec' build` once to populate `dist/`. This is environmental setup, not a code change — no commit was needed for it. Future agents working in fresh worktrees should expect to run `pnpm -r build` (or the filtered variant) before their first commit.

- **`SerializableTokenCollection` typed via indexed-access** (`TokenCollection['id']`, `TokenCollection['name']`) instead of inlining `string`. This justifies the `TokenCollection` import that the plan's acceptance criterion (line 240) explicitly mandates, while encoding the documented "structurally identical to TokenCollection" relation in the type system. The two indexed-access positions are `id: TokenCollection['id']` and `name: TokenCollection['name']`. ESLint and tsc clean.

## Auth Gates

None — pure refactoring task with no external services.

## Threat Model Compliance

Plan 06-02 lists no threats specific to this pure-function plan ("Pure transformation of in-memory IR (already validated upstream by `core.validateIr`)"). The implementation:

- Pure function: no FS, no `Date.now()`, no env reads, no network, no `process.*` access.
- Returns NEW objects: never mutates input arrays or objects (verified by Test 5 — reference equality preserved on `ir.tokens`, `tokens[i].variables`, `tokens[i].modes`).
- Locale-free comparator: uses explicit `<` / `>` instead of `localeCompare`, eliminating locale-dependent ordering as a source of non-determinism (D6-12 byte-identical gate).

No new threat surface introduced. No `## Threat Flags` section needed.

## Verification Output

```
$ pnpm --filter @designspec/style-dictionary test tests/source-builder/strip.test.ts
 RUN  v4.1.5
 Test Files  1 passed (1)
      Tests  7 passed (7)
   Duration  133ms

$ pnpm --filter @designspec/style-dictionary typecheck
> @designspec/style-dictionary@0.0.0 typecheck
> tsc --noEmit
(no output — exit 0)

$ pnpm lint packages/style-dictionary/src/source-builder/strip.ts
ESLint: No issues found

$ pnpm --filter @designspec/style-dictionary test
 Test Files  2 passed (2)
      Tests  8 passed (8)   # 7 strip + 1 smoke
```

## Self-Check: PASSED

- File `packages/style-dictionary/src/source-builder/strip.ts` — FOUND
- File `packages/style-dictionary/tests/source-builder/strip.test.ts` — FOUND
- Commit da641ba (RED) — FOUND in git log
- Commit 566d9ab (GREEN) — FOUND in git log
- All 7 tests pass; typecheck clean; lint clean
