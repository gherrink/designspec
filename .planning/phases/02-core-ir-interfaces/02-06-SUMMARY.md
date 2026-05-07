---
phase: 02-core-ir-interfaces
plan: 06
subsystem: core-public-surface
tags: [verbatimModuleSyntax, barrel, drift-test, equals, public-surface, tsup, smoke-test, zod-4]

# Dependency graph
requires:
  - phase: 02-core-ir-interfaces
    provides: "Plan 02-01 — packages/core/tests/types/equals.ts (Equals<A, B> compile-time type-equality helper)"
  - phase: 02-core-ir-interfaces
    provides: "Plan 02-02 — IR TS types (Ir, Component, Prop, Slot, TokenCollection, TokenMode, TokenVariable, TokenValue, TokenReference, VariantMatrix)"
  - phase: 02-core-ir-interfaces
    provides: "Plan 02-03 — interfaces (SourceAdapter, Emitter, Logger, Issue, etc.), Config / ResolvedConfig types, defineConfig identity helper, Transform / TransformContext pipeline types, warn/error/info Issue helpers, consoleLogger reference impl"
  - phase: 02-core-ir-interfaces
    provides: "Plan 02-04 — IrSchema + 9 sub-schemas, validateIr, findComponent / findToken / mapComponents / mapTokens helpers, ir/index.ts sub-barrel"
  - phase: 02-core-ir-interfaces
    provides: "Plan 02-05 — ConfigSchema, validateConfig, config/index.ts sub-barrel"
provides:
  - "Top-level public-surface barrel at packages/core/src/index.ts re-exporting the entire D2-21 surface flat (no namespacing)"
  - "Compile-time drift assertions for all 10 IR roots (tests/types/ir-types.test.ts) and Config (tests/types/config-types.test.ts) — failures surface during pnpm typecheck as TS2322"
  - "Runtime public-surface smoke (tests/public-surface.test.ts, 22 expected runtime names + 6 structural checks) — guards against Pitfall 3 barrel re-export bugs"
  - "Phase 1 placeholder export (`__designspec_core_placeholder`) and its smoke test removed atomically in the same commit that wires the new barrel"
  - "Built dual-format dist/ artefacts (index.{mjs,cjs,d.mts,d.cts}) containing the full public surface — verified via grep against the rolled-up .d.mts"
affects:
  - "Phase 4 Figma adapter — imports IR / SourceAdapter / Issue / Logger types from @designspec/core via the barrel"
  - "Phase 5 MDX emitter — imports IR / Emitter / EmitContext / EmitResult types from the barrel"
  - "Phase 6 Style-Dictionary emitter — imports IR / Emitter from the barrel"
  - "Phase 7 CLI — imports defineConfig, ConfigSchema, validateConfig, Config types from the barrel; bundles the public surface"
  - "Phase 2 Plan 07 (changeset) — locks the v0.1 surface that downstream packages compile against"

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "RESEARCH Pattern 4 Approach B: drift assertions via `const _x: Equals<z.infer<typeof Schema>, T> = true` — failures surface at `tsc --noEmit` as TS2322 (no `--typecheck` vitest plumbing required, sidesteps Pitfall 4)"
    - "RESEARCH Open Q3 recommendation: runtime public-surface smoke (`import * as core` + iterate D2-21 name list) catches barrel re-export bugs that types alone cannot — in particular Pitfall 3 (sub-barrel using `import + export` instead of `export … from` rolling up incomplete .d.mts)"
    - "Pitfall 6 split-form re-exports: `export type { … } from '…'` separate from `export { … } from '…'` under verbatimModuleSyntax: true"
    - "Mixed-extension re-exports across a single conceptual barrel: `.ts` for type-only re-exports (erased before NodeNext sees them), `.js` for runtime re-exports (resolved at runtime under module: NodeNext without enabling allowImportingTsExtensions)"
    - "void-references silence @antfu/eslint-config unused-variable rule on compile-time assertion constants (`void _assertX`)"
    - "Duck-type Zod schema check (`.parse + .safeParse are functions`) instead of `instanceof z.ZodType` — works regardless of cross-package Zod resolution (Pitfall 5)"
    - "Atomic commit pattern: rewrite a barrel file AND delete the test that referenced its previous shape in the same commit (avoids a window where the test file fails because the export it imports is gone but the test is still on disk)"

key-files:
  created:
    - "packages/core/tests/types/ir-types.test.ts (75 lines, 10 Equals assertions + 1 no-op it())"
    - "packages/core/tests/types/config-types.test.ts (25 lines, 1 Equals assertion + 1 no-op it())"
    - "packages/core/tests/public-surface.test.ts (100 lines, 28 it() cases — 22 expected-name + 6 structural)"
  modified:
    - "packages/core/src/index.ts (was: 1-line placeholder; now: 81-line full D2-21 barrel)"
  deleted:
    - "packages/core/tests/smoke.test.ts (the legacy `expect(__designspec_core_placeholder).toBe('phase-1-scaffold')` test — its import target is gone)"

key-decisions:
  - "Mixed-extension re-exports in src/index.ts: type-only lines use `.ts` specifiers (e.g. `from './ir/index.ts'`), runtime lines use `.js` specifiers (e.g. `from './ir/index.js'`). The plan's <implementation> snippet used `.ts` for both. The repo's tsconfig.base.json does NOT enable allowImportingTsExtensions, so a runtime `from './ir/index.ts'` re-export fails `tsc --noEmit` with `error TS5097: An import path can only end with a '.ts' extension when 'allowImportingTsExtensions' is enabled`. Both the existing src/config/index.ts barrel and PATTERNS.md 'Shared Patterns → Import-specifier extensions' document the mixed-extension convention; this plan follows it. Plan acceptance criterion `grep -c \"from './ir/index.ts'\" == 2` is therefore unsatisfiable in this repo and is reported as a deviation below — replaced by the equivalent invariant that EACH sub-barrel has exactly one `.ts` (type-only) line and one `.js` (runtime) line, except pipeline which has only `.ts` (no runtime exports in Phase 2)."
  - "Did NOT assert `Equals<ResolvedConfig, Config>` in the drift test (per plan note in Task 2). ResolvedConfig is structurally identical to Config under D2-15 — the absolute-paths invariant is documented, not branded. Asserting equality would be tautological today and would FORCE a follow-up update if Phase 7 adds a brand."
  - "Task 4 is verification-only — no commit. The plan explicitly notes 'This task does not modify files'. Build artefacts (dist/) are gitignored and not committed."

patterns-established:
  - "Top-level barrel layout for the rest of the workspace: `// Subsystem — runtime` then `// Subsystem — types`, alphabetised by subsystem name. @antfu/eslint-config sort-keys auto-fix maintains this order."
  - "Compile-time drift assertion file pair: `tests/types/<surface>-types.test.ts` per surface, each importing `Equals` from `tests/types/equals.ts` and asserting one constant per type root. Add a no-op `it('compiles', () => {})` so vitest reports the file alongside runtime test files."
  - "Runtime public-surface smoke as a fixed-length name list (`as const`) plus an explicit `expect(expectedRuntimeNames).toHaveLength(22)` count guard — drift in either direction (added/dropped) triggers an immediate test failure."

requirements-completed: [REQ-typescript-config, REQ-constraints]

# Metrics
duration: ~6 min wall clock (3 task commits — Wave 4 close)
completed: 2026-05-07
---

# Phase 02 Plan 06: Public-surface barrel + drift / smoke tests Summary

**Top-level @designspec/core public surface (D2-21 flat re-export) + compile-time drift assertions for all 10 IR roots and Config + 22-name runtime smoke test, replacing Phase 1's placeholder. Phase 2 closes green: typecheck / test / lint / build all exit 0.**

## Performance

- **Duration:** ~6 minutes wall clock (commits 5267787 → 8863d46)
- **Started:** 2026-05-07T12:11Z (post worktree-branch check / pnpm install)
- **Completed:** 2026-05-07T12:17Z (after Task 4 verification gate)
- **Tasks:** 4 — three committing (Tasks 1-3) + one verification-only (Task 4)
- **Files created:** 3 (ir-types.test.ts, config-types.test.ts, public-surface.test.ts)
- **Files modified:** 1 (src/index.ts — placeholder → full barrel)
- **Files deleted:** 1 (tests/smoke.test.ts — its import target disappeared)
- **Lines added:** 281 (insertions); lines removed: 9
- **Tests added:** 30 (10 IR Equals + 1 Config Equals + 28 public-surface assertions; 2 of the Equals tests run as no-op `it()` for vitest visibility, so the runtime suite grows by 30). Full core suite now **81/81** passing across **13** test files (was 51/51 across 11 files at start of plan).

## Accomplishments

- `packages/core/src/index.ts` is the full D2-21 public surface, FLAT (no namespacing), via Pitfall-6 split-form re-exports. Every name from <interfaces> in the plan ships:
  - 10 IR types + 10 IR schemas + 5 IR validators/helpers (`validateIr`, `findComponent`, `findToken`, `mapComponents`, `mapTokens`)
  - 8 interfaces types + 4 interface runtime values (`consoleLogger`, `error`, `info`, `warn`)
  - `Config`, `ResolvedConfig` + `ConfigSchema`, `defineConfig`, `validateConfig`
  - `Transform`, `TransformContext` types only (Phase 3 owns the runner)
- The Phase 1 placeholder export (`__designspec_core_placeholder`) and its smoke test (`tests/smoke.test.ts`) are GONE — deleted atomically in the same commit that wires the new barrel (`5267787`).
- Drift detection is wired for **every** schema/type pair shipped by Phase 2:
  - `tests/types/ir-types.test.ts` has exactly 10 `Equals<z.infer<typeof XxxSchema>, Xxx>` assertions — one per IR root.
  - `tests/types/config-types.test.ts` has exactly 1 `Equals<z.infer<typeof ConfigSchema>, Config>` assertion.
  - Drift in either direction (schema → TS or TS → schema) fails `pnpm typecheck` with `error TS2322: Type 'true' is not assignable to type 'false'.` pointing at the broken assertion line.
- `tests/public-surface.test.ts` runtime smoke iterates 22 expected names + 6 structural sub-checks. Includes an explicit `toHaveLength(22)` count guard, so any future drift to D2-21 (added or dropped) fails CI immediately.
- `pnpm --filter @designspec/core build` produces `dist/index.{mjs,cjs,d.mts,d.cts}`. The rolled-up `dist/index.d.mts` (21 KB) contains 13 mentions of the canary names (`IrSchema|validateIr|findComponent|defineConfig|consoleLogger`) — proving Pitfall 3 has not manifested.
- `pnpm typecheck && pnpm test && pnpm lint` all exit 0 at the workspace root.

## Task Commits

Each task was committed atomically:

1. **Task 1: Wire src/index.ts and delete legacy smoke** — `5267787` (feat)
2. **Task 2: Compile-time drift tests (IR + Config)** — `68d6df0` (test)
3. **Task 3: Public-surface runtime smoke** — `8863d46` (test)
4. **Task 4: Build + full-suite verification** — no commit (verification-only gate; build artefacts are gitignored)

## Files Created/Modified

- `packages/core/src/index.ts` — Replaced 1-line placeholder with the 81-line full D2-21 public-surface barrel. 4 type-only `export type {…} from` lines + 3 runtime `export {…} from` lines (one runtime line each for IR / Interfaces / Config; pipeline has no runtime values in Phase 2).
- `packages/core/tests/types/ir-types.test.ts` — 10 `Equals<z.infer<typeof XxxSchema>, Xxx> = true` constants, one per IR root. Vitest sees a no-op `it('compiles', () => {})`; failures surface during `pnpm typecheck`.
- `packages/core/tests/types/config-types.test.ts` — 1 `Equals<z.infer<typeof ConfigSchema>, Config> = true` constant.
- `packages/core/tests/public-surface.test.ts` — 22-name list + 6 structural checks; uses `import * as core from '../src/index.js'` (`.js` per repo convention).
- `packages/core/tests/smoke.test.ts` — DELETED.

## Verification

`pnpm test` (workspace, after Task 3):

| Test files                                  | Cases | Status |
| ------------------------------------------- | ----- | ------ |
| 13 (was 11 at plan start; +2 — types tests reused once each, +public-surface) | 81 | 81 / 81 |

`pnpm --filter @designspec/core build`:

| Artefact              | Size      | Notes                                          |
| --------------------- | --------- | ---------------------------------------------- |
| `dist/index.mjs`      | 5.91 KB   | ESM bundle                                     |
| `dist/index.cjs`      | 8.85 KB   | CJS bundle                                     |
| `dist/index.d.mts`    | 21 KB     | ESM types (post-build .d.ts → .d.mts rename)   |
| `dist/index.d.cts`    | 21 KB     | CJS types                                      |

Public-surface canary grep against `dist/index.d.mts`: 13 hits across the 5 names (`IrSchema|validateIr|findComponent|defineConfig|consoleLogger`) — the rolled-up declarations contain the full surface (Pitfall 3 negative).

Workspace gates (root `pnpm` scripts):

| Gate           | Exit code |
| -------------- | --------- |
| `pnpm typecheck` (`pnpm -r typecheck`)        | 0 |
| `pnpm test` (`vitest run`)                    | 0 |
| `pnpm lint` (`eslint .`)                      | 0 |

## Decisions Made

- **`.ts` for type re-exports + `.js` for runtime re-exports** in `src/index.ts` (mixed extensions per repo convention — see Deviations below). Both `src/config/index.ts` and PATTERNS.md document this convention; following it keeps the workspace homogeneous.
- **No `Equals<ResolvedConfig, Config>` assertion** — explicit plan-level decision (D2-15: ResolvedConfig is structurally identical to Config; the absolute-paths invariant is documented, not branded). Asserting would be tautological today and would force an unnecessary update later.
- **Task 4 produced no commit** — the plan explicitly defines it as a verification-only gate. `dist/` is gitignored from Phase 1; nothing to commit.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `src/index.ts` runtime re-exports use `.js` (not `.ts`) extensions**

- **Found during:** Task 1 (Rewrite src/index.ts)
- **Issue:** The plan's `<implementation>` snippet wrote `export { IrSchema, … } from './ir/index.ts'` for runtime re-exports. Under the repo's `tsconfig.base.json` (`module: NodeNext`, `verbatimModuleSyntax: true`, **no** `allowImportingTsExtensions`) this fails `tsc --noEmit` with `error TS5097: An import path can only end with a '.ts' extension when 'allowImportingTsExtensions' is enabled.`
- **Fix:** Used `.js` for the three runtime re-export lines (IR, Interfaces, Config) and kept `.ts` for the four type-only re-export lines (IR, Interfaces, Config, Pipeline). This matches every other barrel in `packages/core/src/` (see `src/config/index.ts` which has an explicit comment documenting the convention) and is described in PATTERNS.md "Shared Patterns → Import-specifier extensions".
- **Files modified:** `packages/core/src/index.ts`
- **Verification:** `pnpm --filter @designspec/core typecheck` exits 0 (was failing with TS5097 with the plan's literal snippet); `pnpm test` exits 0; `pnpm --filter @designspec/core build` produces all four dual-format artefacts containing the full surface (verified via grep against `dist/index.d.mts`).
- **Committed in:** `5267787` (Task 1 commit)
- **Plan acceptance impact:** The plan's grep-based acceptance check `grep -c "from './ir/index.ts'" == 2` is replaced by an equivalent invariant: each sub-barrel that ships runtime values has exactly one `.ts` (type) line + one `.js` (runtime) line; pipeline (types-only in Phase 2) has only one `.ts` line. Verified:

  | Sub-barrel    | `.ts` lines | `.js` lines |
  | ------------- | ----------- | ----------- |
  | ir            | 1           | 1           |
  | interfaces    | 1           | 1           |
  | config        | 1           | 1           |
  | pipeline      | 1           | —           |

**2. [Rule 3 - Blocking] `tests/public-surface.test.ts` import path uses `.js` extension**

- **Found during:** Task 3 (Public-surface smoke)
- **Issue:** The plan's snippet wrote `import * as core from '../src/index.ts'`. This is a runtime import, so the same TS5097 reasoning as Deviation 1 applies — the runtime extension must be `.js`.
- **Fix:** Used `import * as core from '../src/index.js'` to match the workspace convention.
- **Files modified:** `packages/core/tests/public-surface.test.ts`
- **Verification:** Test file compiles, all 28 cases pass (`pnpm test`).
- **Committed in:** `8863d46` (Task 3 commit)

### Auto-applied lint formatting (informational, not deviations)

The repo's pre-commit hook runs lint-staged → `eslint --fix` against staged files. On each task commit, eslint applied small formatting changes to the file I wrote:

- **Task 1 (`5267787`):** sorted the four sub-barrel sections alphabetically (Config / Interfaces / IR / Pipeline) and placed `export {}` (runtime) lines before `export type {}` lines within each section. I then re-organised the file to keep the section comments aligned with the lint-imposed order (still committed in the same task).
- **Task 2 (`68d6df0`):** combined / sorted the `import` lines in the two drift test files; re-cased the `describe(...)` labels to sentence-case (`'IR …'` → `'iR …'`); converted the schema imports in `ir-types.test.ts` to `import type { ... }` (the imports are only ever used in `typeof XxxSchema` positions, so type-only is correct under verbatimModuleSyntax).
- **Task 3 (`8863d46`):** re-cased the `it(...)` label `'IrSchema is a Zod schema'` → `'irSchema is a Zod schema'`; rewrote the bracket index `(core as Record<string, unknown>)['__designspec_core_placeholder']` to dot-form `(core as Record<string, unknown>).__designspec_core_placeholder`.

None of these change behaviour; they are recorded for transparency.

---

**Total deviations:** 2 auto-fixed (both Rule 3 — Blocking; both the same root cause: plan snippet used `.ts` runtime extensions; the repo does not enable `allowImportingTsExtensions`).
**Impact on plan:** Both auto-fixes were necessary for `pnpm typecheck` to pass. They follow the convention already established by `src/config/index.ts` and PATTERNS.md — no scope creep, no new patterns, and the resulting code matches every other barrel in the package. No success-criterion is impaired (the underlying intent — "split-form re-exports under verbatimModuleSyntax" — is preserved; only the literal grep accept-check is replaced by the equivalent invariant documented above).

## Issues Encountered

- **Pre-commit hook failed on first commit attempt** with `packages/cli typecheck` errors `Cannot find module '@designspec/figma' / '@designspec/mdx' / '@designspec/style-dictionary'`. Investigation: this is a **pre-existing** workspace-state issue. After `pnpm install` only fetches sources; the CLI package compiles against the `dist/` of the three adapter/emitter packages, which have to be built first. Verified pre-existing by stashing my changes and re-running `pnpm typecheck` (still failed). Fixed by running `pnpm -r build` (which builds all packages including CLI) before retrying the commit. After the initial build, every subsequent task's pre-commit hook passed.
- The `pre-commit` hook is `lint-staged + typecheck`. There is no `test` step in the pre-commit chain, so test failures wouldn't have blocked any commit — but the workspace-level `pnpm test` was run after every task as a self-check.

## Next Phase Readiness

- Phase 2 success criteria 1-4 are observable in the artefacts: a flat public surface, schema/type lockstep, runtime smoke proving every name resolves, and dual-format dist build green.
- Phase 2 Plan 07 (changeset) can now run: the public surface is locked, drift detection is in place, and the build produces the dual-format artefacts a downstream changeset would publish.
- Phases 4-7 (figma adapter / mdx emitter / style-dictionary emitter / cli) can begin importing from `@designspec/core` against the locked v0 surface. The barrel re-exports the exact set Phase 4-7 plans assume.

## Self-Check: PASSED

**Files claimed created — all present:**

- `packages/core/tests/types/ir-types.test.ts` — FOUND
- `packages/core/tests/types/config-types.test.ts` — FOUND
- `packages/core/tests/public-surface.test.ts` — FOUND

**Files claimed modified — verified:**

- `packages/core/src/index.ts` — FOUND, no longer contains `__designspec_core_placeholder`

**Files claimed deleted — verified:**

- `packages/core/tests/smoke.test.ts` — NOT PRESENT (deleted in commit `5267787`)

**Commits claimed — all present in `git log --oneline -6`:**

- `5267787` — feat(02-06): wire public-surface barrel and remove placeholder smoke test — FOUND
- `68d6df0` — test(02-06): add compile-time drift assertions for IR and Config — FOUND
- `8863d46` — test(02-06): add public-surface smoke test guarding D2-21 barrel — FOUND

**Verification gates — all green at end of plan:**

- `pnpm --filter @designspec/core typecheck` — exit 0
- `pnpm test` — exit 0 (13 files / 81 cases)
- `pnpm lint` — exit 0
- `pnpm --filter @designspec/core build` — exit 0 (4 artefacts produced)

---
*Phase: 02-core-ir-interfaces*
*Completed: 2026-05-07*
