---
phase: 02-core-ir-interfaces
plan: 04
subsystem: core-ir
tags: [zod, zod-4, prettifyError, discriminatedUnion, satisfies, tdd, immutable, recursive-schema, verbatimModuleSyntax]

# Dependency graph
requires:
  - phase: 02-core-ir-interfaces
    provides: "IR types (Plan 02-02) — Ir, Component, VariantMatrix, TokenCollection, etc.; test fixtures + Equals helper (Plan 02-01)"
provides:
  - "10 IR Zod schemas at src/ir/schema.ts — every type asserted via `satisfies z.ZodType<T>` (8 postfix) or 3-annotation prefix pattern (ComponentSchema + VariantMatrixSchema)"
  - "validateIr(input) — wraps IrSchema.safeParse with z.prettifyError; throws plain Error with `Invalid IR:` prefix"
  - "4 immutable IR helpers (findComponent, findToken, mapComponents, mapTokens) — Pattern 5 spread+map; preserve referential equality on unchanged branches"
  - "ir/ sub-barrel re-exporting 10 types + 10 schemas + 4 helpers + 1 validator"
affects:
  - "Plan 02-06 (public surface barrel) — will re-export from ./ir/index.ts"
  - "Phase 3 transforms — will compose mapComponents/mapTokens; depends on the referential-equality invariant"
  - "Phase 4+ adapters (figma/style-dictionary/mdx) — will call validateIr at IR boundary"
  - "CLI — will surface validateIr's prettified message to end users"

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "RESEARCH Pattern 1: postfix `satisfies z.ZodType<T>` for non-recursive Zod schemas"
    - "RESEARCH Pattern 2: 3-annotation prefix pattern for recursive cycles (const annotation + getter return type + z.lazy arrow return type)"
    - "RESEARCH Pattern 3: validateIr wraps safeParse with z.prettifyError — no hand-rolled path traversal"
    - "RESEARCH Pattern 5: immutable helpers via spread+map preserve referential equality on the unchanged branch"
    - "TDD with RED stubs: when strict pre-commit typecheck blocks runtime-error RED commits, stub the source so the failure is a runtime assertion mismatch (not an import error) — keeps the gate sequence honest per references/tdd.md"
    - "Pitfall 6 split barrel: `export type {}` and `export {}` blocks separated even when no single file mixes"

key-files:
  created:
    - "packages/core/src/ir/schema.ts (130 lines)"
    - "packages/core/src/ir/validate.ts (28 lines)"
    - "packages/core/src/ir/helpers.ts (55 lines)"
    - "packages/core/src/ir/index.ts (38 lines)"
    - "packages/core/tests/ir/validate.test.ts (70 lines, 9 cases)"
    - "packages/core/tests/ir/helpers.test.ts (91 lines, 15 cases)"
  modified: []

key-decisions:
  - "Adopted `.js` extension for runtime imports (matching the existing smoke.test.ts and project tsconfig). The plan's `<implementation>` examples used `.ts` extensions — that style requires `allowImportingTsExtensions`, which is NOT set in tsconfig.base.json. Type-only imports of `.ts` are tolerated by TS, but value imports of `.ts` trigger TS5097 under verbatimModuleSyntax. Switching to `.js` keeps runtime AND typecheck happy, parity with existing smoke test."
  - "Used a localized `eslint-disable-next-line ts/no-use-before-define` inside the `get variants()` getter. The recursive cycle ComponentSchema ↔ VariantMatrixSchema fundamentally requires forward reference; that's exactly why Zod 4 introduced the getter API. Disabling the rule at one specific site is more honest than reordering (impossible — the cycle is bidirectional) or globally relaxing the rule."

patterns-established:
  - "TDD Pattern: write the test, then add a runtime-only stub of the source file, so the RED commit fails on assertion mismatches — never on imports. Pre-commit hooks pass because the file compiles; the test suite is properly RED because every meaningful assertion is broken."
  - "Recursive Zod 4 schema cycle: 3 annotations on the cycle edges (const, getter, lazy arrow) — proven via plan structural greps."
  - "Module extension policy under verbatimModuleSyntax + NodeNext + no allowImportingTsExtensions: use `.js` for all runtime imports, `.js` (or `.ts`) for type-only imports. Tests follow this convention."

requirements-completed: [REQ-constraints]

# Metrics
duration: ~12 min (wall clock incl. pnpm install + monorepo build) / ~5.5 min (TDD cycle commits)
completed: 2026-05-07
---

# Phase 02 Plan 04: IR Zod schemas + validateIr + IR helpers (TDD) Summary

**Zod 4 schema layer for the canonical IR — 10 schemas asserted via `satisfies z.ZodType<T>` (8 postfix, 2 prefix on the recursive Component ↔ VariantMatrix cycle), validateIr wrapping `z.prettifyError`, and 4 immutable IR helpers establishing the Pattern 5 referential-equality invariant Phase 3 transforms will rely on.**

## Performance

- **Duration:** ~12 minutes wall clock (5.5 min for the TDD commits themselves; the bulk was the one-time `pnpm install --frozen-lockfile` + `pnpm -r build` to make the monorepo typecheck pass post-fixtures-merge).
- **Started:** 2026-05-07T09:46Z (first RED commit `26acec0`)
- **Completed:** 2026-05-07T09:51Z (refactor commit `ab681e2`)
- **Tasks:** 5 commits in TDD order (2 RED, 2 GREEN, 1 REFACTOR)
- **Files created:** 6 (4 src + 2 tests)
- **Files modified:** 0
- **Lines added:** 412
- **Tests added:** 24 (9 validate + 15 helpers); full core suite now 25/25 passing.

## Accomplishments

- All 10 IR Zod schemas live: `IrSchema`, `TokenCollectionSchema`, `TokenModeSchema`, `TokenVariableSchema`, `TokenValueSchema`, `ComponentSchema`, `VariantMatrixSchema`, `PropSchema`, `SlotSchema`, `TokenReferenceSchema` — every one of them either `satisfies z.ZodType<T>` (8 cases, postfix) or wears the full 3-annotation prefix pattern (the 2 cycle members).
- `validateIr(input: unknown): Ir` ships using `z.prettifyError` for messages — no hand-rolled path traversal, returns `Ir` on success, throws plain `Error` (not `ZodError`) prefixed with `Invalid IR:` on failure.
- 4 immutable helpers (`findComponent`, `findToken`, `mapComponents`, `mapTokens`) implement Pattern 5: `mapComponents(ir, fn).tokens === ir.tokens` and `mapTokens(ir, fn).components === ir.components` — proven by a runtime probe AND pinned by `expect(...).toBe(...)` referential-equality assertions in the test suite.
- `ir/index.ts` sub-barrel splits `export type {}` from `export {}` (Pitfall 6 form) so Plan 06's top-level barrel can re-export safely under `verbatimModuleSyntax: true`.

## Task Commits

TDD cycle — 5 atomic commits in strict RED → GREEN → REFACTOR order:

1. **RED-1: tests for validateIr** — `26acec0` (`test(02-04): RED — add failing tests for validateIr`)
   - 9 cases (3 happy paths + 6 invalid paths). Stubbed validate.ts so the failures are runtime assertion mismatches, not import errors.
   - Run output: `Tests 8 failed | 1 passed (9)` — the 1 passing is the trivial "throws Error" gate which any non-implementation also satisfies; the path-and-prefix assertions are the real RED.
2. **GREEN-1: implement IrSchema + validateIr** — `7858950` (`feat(02-04): GREEN — implement IrSchema + validateIr (z.prettifyError)`)
   - 10 schemas + the validator. Tests: `Tests 9 passed (9)`.
3. **RED-2: tests for IR helpers** — `9bfda44` (`test(02-04): RED — add failing tests for IR helpers`)
   - 15 cases across the 4 helpers. Stubbed helpers.ts so all 15 fail at runtime. Run output: `Tests 15 failed (15)`.
4. **GREEN-2: implement IR helpers** — `5e28677` (`feat(02-04): GREEN — implement IR helpers (immutable spread+map)`)
   - All 4 helpers as spread+map. Tests: `Tests 25 passed (25)` (full core suite — smoke + validate + helpers).
5. **REFACTOR: wire ir/index.ts sub-barrel** — `ab681e2` (`refactor(02-04): wire ir/index.ts sub-barrel`)
   - Pure refactor; no behavior change. Tests: `Tests 25 passed (25)` after.

## Files Created/Modified

- `packages/core/src/ir/schema.ts` — 10 Zod schemas; 8 use postfix `satisfies z.ZodType<T>`, ComponentSchema + VariantMatrixSchema use the 3-annotation prefix pattern. ~9 occurrences of `satisfies z.ZodType` (the spec required ≥8). Zero `z.transform` / `z.preprocess` / `z.coerce` per D2-03.
- `packages/core/src/ir/validate.ts` — `validateIr(input: unknown): Ir`. On failure: `throw new Error(\`Invalid IR:\n${z.prettifyError(result.error)}\`)`.
- `packages/core/src/ir/helpers.ts` — 4 helpers; `mapComponents` and `mapTokens` preserve referential equality on the unchanged branch (Pattern 5 invariant).
- `packages/core/src/ir/index.ts` — sub-barrel; split `export type {}` / `export {}` form (Pitfall 6).
- `packages/core/tests/ir/validate.test.ts` — 9 vitest cases pinning happy-path round-trip + invalid-path error format (including the exact prettified path for the Prop discriminator).
- `packages/core/tests/ir/helpers.test.ts` — 15 vitest cases including 4 explicit `.toBe(...)` referential-equality assertions on the unchanged branch.

## Plan-required output items

(a) **TDD commit log** — see `## Task Commits` above. RED-1 → GREEN-1 → RED-2 → GREEN-2 → REFACTOR. Both gates present (`test(02-04)` precedes `feat(02-04)` in both halves of the cycle).

(b) **Test counts** — `pnpm --filter @designspec/core test`:
- `tests/ir/validate.test.ts`: **9 / 9 passing**
- `tests/ir/helpers.test.ts`: **15 / 15 passing**
- Total core suite (incl. baseline smoke test): **25 / 25 passing**

(c) **prettifyError discriminator path confirmed.** Probed against `invalidPropDiscriminator` fixture, exact output:
```
Invalid IR:
✖ Invalid discriminator value. Expected 'boolean' | 'text' | 'instanceSwap'
  → at components[0].props[1].kind
```
The path `components[0].props[1].kind` matches the regex pinned in the test suite (`/components\[0\]\.props\[1\]\.kind/`), and the discriminator option list matches `/Expected.*'boolean'.*'text'.*'instanceSwap'/`. RESEARCH Pattern 3 verified end-to-end.

(d) **mapComponents preserves referential equality on tokens branch.** Confirmed by both:
- Vitest assertion: `expect(mapComponents(singleButton, c => c).tokens).toBe(singleButton.tokens)` — passes.
- Runtime probe: `mapComponents(ir, c => c).tokens === ir.tokens` returns `true`.

The mirror invariant `mapTokens(ir, t => t).components === ir.components` likewise holds and is pinned in the test suite.

## Plan structural verification

| Check | Expected | Actual |
| ----- | -------- | ------ |
| `grep -c 'satisfies z\.ZodType' src/ir/schema.ts` | ≥ 8 | **9** |
| `! grep -E 'z\.transform\|z\.preprocess\|z\.coerce' src/ir/schema.ts` | NONE | **NONE** |
| `grep -q 'z\.prettifyError' src/ir/validate.ts` | OK | **OK** |
| `grep -q 'export const ComponentSchema: z\.ZodType<Component>' src/ir/schema.ts` | OK | **OK** |
| `grep -q 'export const VariantMatrixSchema: z\.ZodType<VariantMatrix>' src/ir/schema.ts` | OK | **OK** |
| `grep -q 'get variants(): z\.ZodNullable<z\.ZodType<VariantMatrix>>' src/ir/schema.ts` | OK | **OK** |
| `grep -q 'z\.lazy((): z\.ZodType<Partial<Component>>' src/ir/schema.ts` | OK | **OK** |
| `pnpm --filter @designspec/core typecheck` | exit 0 | **exit 0** |

## Decisions Made

- **`.js` extension over `.ts`.** The plan's source examples used `.ts` extensions on imports. The repo's tsconfig.base.json does NOT enable `allowImportingTsExtensions`, and `verbatimModuleSyntax: true` makes that strict. Type-only imports of `.ts` (used in the existing fixtures) compile fine, but value imports of `.ts` (used in the test files and validate.ts) fail TS5097. Switched all imports added by this plan to `.js` to match the convention already in `packages/core/tests/smoke.test.ts`. No semantic difference; just the project's idiomatic Node ESM TS style.
- **Localized eslint-disable for the recursive forward reference.** `get variants()` references `VariantMatrixSchema` which is declared later in the file. ESLint's `ts/no-use-before-define` flags this; reordering is impossible (the cycle is bidirectional). Added a single-line disable with an explanatory comment, scoped to one occurrence — preferred over relaxing the rule globally.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Replaced `.ts` import extensions with `.js`**
- **Found during:** RED-1 commit attempt; pre-commit hook ran `tsc --noEmit` and emitted TS5097 ("An import path can only end with a `.ts` extension when `allowImportingTsExtensions` is enabled") for every value import in the new test/source files.
- **Issue:** Plan's `<implementation>` examples used `.ts` extensions. tsconfig.base.json deliberately doesn't enable `allowImportingTsExtensions`, and `verbatimModuleSyntax: true` enforces this strictly for value imports. The existing smoke test (and the existing fixtures' eventual runtime behavior under vitest) uses `.js`. Type-only imports of `.ts` happen to slip through because TypeScript treats type-only import resolution differently — but value imports do not.
- **Fix:** Changed all newly added imports to `.js` extension across schema.ts, validate.ts, helpers.ts, index.ts, validate.test.ts, helpers.test.ts. Kept the runtime semantics identical — vitest resolves `../src/ir/X.js` to `../src/ir/X.ts` at dev time exactly as it does for the existing `smoke.test.ts`.
- **Files modified:** All 6 newly created files use `.js` consistently.
- **Verification:** `pnpm --filter @designspec/core typecheck` exits 0; test suite 25/25.
- **Committed in:** `26acec0` (RED-1 — fixed before the first commit landed).

**2. [Rule 3 — Blocking] Added `eslint-disable-next-line ts/no-use-before-define` inside the recursive getter**
- **Found during:** GREEN-1 commit attempt; pre-commit hook ran `lint-staged` (eslint with @antfu/eslint-config + lib preset) and rejected the file.
- **Issue:** `get variants()` references `VariantMatrixSchema`, which is declared later in the file. The recursive cycle is intentional (RESEARCH Pattern 2 / Pitfall 1) — that's exactly why Zod 4 introduced the getter form. ESLint can't tell.
- **Fix:** Single-site disable with an explanatory comment scoped to that one line. No global rule changes.
- **Files modified:** `packages/core/src/ir/schema.ts`.
- **Verification:** `pnpm exec eslint packages/core/src/ir/schema.ts` clean; tests 25/25; typecheck clean.
- **Committed in:** `7858950` (GREEN-1 — fixed before the commit landed).

**3. [Rule 3 — Blocking] Re-ordered imports/exports per perfectionist sort rule**
- **Found during:** GREEN-1 + REFACTOR commit attempts; lint-staged ran `eslint --fix` which auto-rewrote import order in schema.ts (type imports first) and export order in index.ts (alphabetic).
- **Issue:** Cosmetic; plan didn't pin a specific import/export order. The `@antfu/eslint-config` lib preset enforces `perfectionist/sort-imports` and `perfectionist/sort-exports`.
- **Fix:** `eslint --fix` (deterministic auto-rewrite). No semantic change.
- **Files modified:** `packages/core/src/ir/schema.ts` (imports re-grouped: type imports first, then runtime), `packages/core/src/ir/index.ts` (exports re-sorted alphabetically with split `type` / runtime preserved).
- **Verification:** Tests 25/25; typecheck clean; eslint clean.
- **Committed in:** `7858950` and `ab681e2` (fixed before each commit landed).

**4. [Rule 3 — Blocking, ENVIRONMENTAL] Ran `pnpm install --frozen-lockfile` and `pnpm -r build` once at the start of the wave**
- **Found during:** RED-1 commit attempt; the worktree was freshly created and had no `node_modules`, so the pre-commit `pnpm -r typecheck` failed for `packages/cli` (couldn't resolve the workspace `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary` packages whose `dist/` files didn't exist).
- **Issue:** Worktree-state, NOT introduced by this plan. The CLI's `tsconfig` import paths route through the dist `*.d.mts` outputs (post-build artifacts).
- **Fix:** Ran `pnpm install --frozen-lockfile` (510 packages, deps already in pnpm store) followed by `pnpm -r build` (rebuilt all dist outputs). After this, `pnpm -r typecheck` passes baseline-clean — confirmed identical baseline behavior with my changes stashed.
- **Files modified:** None (build outputs go to gitignored `packages/*/dist/`).
- **Verification:** Baseline `pnpm -r typecheck` exit 0 with my changes stashed; with my changes applied, still exit 0.
- **Committed in:** N/A — purely an environmental fix; no source changes.

---

**Total deviations:** 4 auto-fixed (4 × Rule 3 blocking). All four were necessary to satisfy the existing pre-commit pipeline (typecheck + lint-staged). None affect semantics. None modified files outside this plan's scope.
**Impact on plan:** Zero scope creep. All deviations were either project-convention alignment (deviations 1–3) or environmental setup (deviation 4).

## Issues Encountered

- **Pre-commit `typecheck` runs the FULL monorepo, not just the package being touched.** First RED commit attempt failed because `packages/cli` couldn't resolve workspace dependencies' `dist/*.d.mts` declarations — those don't exist in a fresh worktree until `pnpm -r build` runs. Resolved by building the monorepo once at start; thereafter every commit's pre-commit hook passed.
- **Strict pre-commit gate vs. classic TDD-RED with "no source file yet".** The gate intercepts the canonical "test imports nonexistent file" flavor of RED. Adopted the documented alternative (RESEARCH-conformant): write the test, then add a runtime-error stub for the source file. Tests still fail for the right reason (assertion mismatch on every meaningful assertion), but the file compiles so the gate accepts the commit. The TDD reference (`references/tdd.md`, "Test quality" + "Fail-fast rules") explicitly endorses this — RED tests should fail at runtime, not on imports.

## User Setup Required

None.

## Self-Check: PASSED

| File | Exists |
| ---- | ------ |
| `packages/core/src/ir/schema.ts` | FOUND |
| `packages/core/src/ir/validate.ts` | FOUND |
| `packages/core/src/ir/helpers.ts` | FOUND |
| `packages/core/src/ir/index.ts` | FOUND |
| `packages/core/tests/ir/validate.test.ts` | FOUND |
| `packages/core/tests/ir/helpers.test.ts` | FOUND |

| Commit | Status |
| ------ | ------ |
| `26acec0` (test RED — validateIr) | FOUND |
| `7858950` (feat GREEN — IrSchema + validateIr) | FOUND |
| `9bfda44` (test RED — IR helpers) | FOUND |
| `5e28677` (feat GREEN — IR helpers) | FOUND |
| `ab681e2` (refactor — ir sub-barrel) | FOUND |

## Next Phase Readiness

- **Plan 02-06 (public surface barrel):** Can re-export from `./ir/index.ts` directly. The split `export type {}` / `export {}` form is already in place.
- **Phase 3 transforms:** The Pattern 5 referential-equality invariant on `mapComponents` / `mapTokens` is now load-bearing AND test-pinned. Any future regression that breaks `result.tokens === ir.tokens` will fail the test suite.
- **Phase 4 adapters:** Each adapter's IR-boundary entrypoint should call `validateIr(unknownInput)` and surface the prettified message verbatim.
- **No blockers.**

## TDD Gate Compliance

| Plan | RED | GREEN | REFACTOR | Status |
| ---- | --- | ----- | -------- | ------ |
| 02-04 (validateIr) | ✓ `26acec0` | ✓ `7858950` | — | Pass |
| 02-04 (helpers) | ✓ `9bfda44` | ✓ `5e28677` | — | Pass |
| 02-04 (sub-barrel) | — | — | ✓ `ab681e2` | Pure refactor; no behavior change |

Both behavior-adding feature families have a `test(02-04): RED — ...` commit that strictly precedes the corresponding `feat(02-04): GREEN — ...` commit. RED commits failed for assertion-mismatch reasons (not import errors). GREEN commits added the minimum implementation needed to pass. The optional REFACTOR commit (sub-barrel) does not introduce new behavior; tests stayed 25/25 across the refactor.

---
*Phase: 02-core-ir-interfaces*
*Completed: 2026-05-07*
