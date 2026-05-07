---
phase: 02-core-ir-interfaces
plan: 05
subsystem: core-config
tags: [zod, zod-4, prettifyError, satisfies, z-custom, tdd, pin-test, vi-spyOn, two-arg-logger, verbatimModuleSyntax]

# Dependency graph
requires:
  - phase: 02-core-ir-interfaces
    provides: "Plan 02-03 — Config / ResolvedConfig types, defineConfig identity helper, Issue + IssueLocation types + warn/error/info helpers, Logger interface + consoleLogger reference impl, SourceAdapter / Emitter / EmitContext / EmitResult interfaces, Transform / TransformContext types"
  - phase: 02-core-ir-interfaces
    provides: "Plan 02-01 — packages/core/tests/ scaffolding (fixtures + types/equals.ts) reused indirectly"
provides:
  - "ConfigSchema (Zod 4) at src/config/schema.ts — Pattern 1 postfix `satisfies z.ZodType<Config>`, sub-schemas for SourceAdapter / Emitter / Transform via `z.custom<T>(predicate)` for opaque function values"
  - "validateConfig(input: unknown): Config at src/config/validate.ts — wraps ConfigSchema.safeParse with z.prettifyError; throws plain Error prefixed `Invalid Config:` (NOT ZodError); returns Config (NOT ResolvedConfig — D2-16)"
  - "config/ sub-barrel at src/config/index.ts — split-form per Pitfall 6 (type-only re-exports use `.ts` specifier; runtime use `.js`); ready for Plan 06's top-level barrel"
  - "8 vitest cases pinning validateConfig contract (3 happy + 5 invalid)"
  - "3 vitest cases pinning defineConfig identity contract (D2-17)"
  - "5 vitest cases pinning warn/error/info Issue helper contract (D2-11) including B4 cross-subsystem identity assertion"
  - "6 vitest cases pinning consoleLogger contract (D2-13 + RESEARCH.md Open Q2 two-arg form): each method routes to its same-name console method; meta forwarded as a SECOND positional arg only when defined; meta object forwarded by reference (no JSON stringification)"
affects:
  - "Plan 02-06 (top-level public-surface barrel) — now able to re-export everything from ./config/index.ts"
  - "Phase 7 G2 (CLI config-loader) — calls validateConfig(rawInput) before resolveConfig(); the prettified Error.message surfaces verbatim to end users"
  - "Phase 4 Figma adapter / Phase 5 MDX emitter / Phase 6 Style-Dictionary emitter — when consumed via designspec.config.ts, their adapter/emitter values are structurally validated by ConfigSchema (`z.custom` checks `typeof v === 'function'` for `pull` / `emit` / pipeline transforms)"

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "RESEARCH Pattern 1: postfix `satisfies z.ZodType<T>` for non-recursive Zod schemas (Config + 2 sub-schemas)"
    - "RESEARCH Pattern 3: validateConfig wraps safeParse with z.prettifyError — mirrors validateIr from Plan 02-04"
    - "z.custom<T>(predicate) escape hatch for opaque function values (z.function() deprecated in Zod 4 for structural-shape checks)"
    - "Pitfall 6 split-form sub-barrel: `export type {}` lines separate from `export {}` lines under verbatimModuleSyntax"
    - "TDD with runtime-error stub: when strict pre-commit typecheck blocks 'imports nonexistent file' RED, stub the source so the failure is a runtime assertion mismatch (per references/tdd.md and Plan 02-04 SUMMARY)"
    - "Pin tests for already-shipped contracts: tests committed under `test(02-05): pin — ...` (not RED) when implementation pre-exists; documented in Plan 02-05 <implementation> Step 1"
    - "Two-arg console logger form (RESEARCH.md Open Q2 default): `console.X(msg, meta)` when meta defined, `console.X(msg)` when meta undefined — verified via `vi.spyOn` + `mock.calls[0]` shape assertion"

key-files:
  created:
    - "packages/core/src/config/schema.ts (50 lines)"
    - "packages/core/src/config/validate.ts (31 lines)"
    - "packages/core/src/config/index.ts (15 lines)"
    - "packages/core/tests/config/validate.test.ts (88 lines, 8 cases)"
    - "packages/core/tests/config/defineConfig.test.ts (82 lines, 3 cases)"
    - "packages/core/tests/interfaces/issue.test.ts (40 lines, 5 cases)"
    - "packages/core/tests/interfaces/logger.test.ts (56 lines, 6 cases)"
  modified: []

key-decisions:
  - "Adopted `.js` extension for runtime imports across new files (matching Plan 02-04 SUMMARY decision and the existing convention in src/ir/index.ts and src/interfaces/index.ts). Type-only imports use `.ts` (erased at compile time). Plan's <implementation> examples used `.ts` everywhere; switched to `.js` for runtime to satisfy module: NodeNext without enabling `allowImportingTsExtensions` (which would conflict with tsup's emit build)."
  - "Used the runtime-error stub pattern for the RED commit (per Plan 02-04 SUMMARY's documented TDD pattern). The pre-commit hook runs `pnpm -r typecheck` over the whole monorepo, which would fail if a test file imported a nonexistent source. Wrote a stub `validate.ts` that returns `throw new Error('validateConfig not implemented')` so the file compiles but every meaningful assertion fails at runtime — RED is honest (7 of 8 cases failed; the 1 passing was the trivial throw-Error gate). Replaced with the real implementation in the GREEN commit."
  - "Split the four test files across two commits per the orchestrator's TDD-gate requirement: `test(02-05): RED — ...` for validateConfig (strict RED-then-GREEN), and `test(02-05): pin — ...` for the three already-shipped contracts (defineConfig / Issue helpers / consoleLogger). The plan permits a single combined RED commit; the orchestrator's spawn message specifically asked for the split form so the strict gate sequence is unambiguous."

patterns-established:
  - "Config-side mirror of validateIr — same Pattern 3 wrapper shape (`safeParse` + `z.prettifyError` + plain `throw new Error`); error message prefix differs (`Invalid Config:` vs `Invalid IR:`) but the contract is otherwise identical."
  - "z.custom<T>(predicate) for opaque function values — applied 3× in schema.ts (SourceAdapter.pull, Emitter.emit, Transform). Establishes the precedent for any future Plan that needs to shape-check a configuration field whose value is a function or other non-introspectable runtime type."

requirements-completed: [REQ-typescript-config]

# Metrics
duration: ~7 min wall clock (4 commits in TDD order; baseline build time excluded)
completed: 2026-05-07
---

# Phase 02 Plan 05: Config schema + validateConfig + interface-side unit tests Summary

**Three Config-runtime files (ConfigSchema, validateConfig, sub-barrel) plus four unit-test files (validateConfig RED→GREEN; defineConfig / Issue helpers / consoleLogger pinning) — completes the `@designspec/core` validation surface and pins every Plan 02-03 runtime helper to its documented contract.**

## Performance

- **Duration:** ~7 minutes wall clock (RED commit at 11ba07d → REFACTOR at 25da67e); baseline `pnpm install` + `pnpm -r build` ran once at start (excluded from plan duration).
- **Started:** 2026-05-07T10:25Z (RED commit)
- **Completed:** 2026-05-07T10:32Z (refactor commit)
- **Tasks:** 4 commits — strict TDD order: RED → GREEN → PIN → REFACTOR
- **Files created:** 7 (3 src + 4 tests)
- **Files modified:** 0
- **Lines added:** 362
- **Tests added:** 22 (8 validate + 3 defineConfig + 5 issue + 6 logger). Full core suite now **47/47** (was 25 from Plan 02-04 + smoke; +22 from this plan).

## Accomplishments

- `ConfigSchema` ships at `packages/core/src/config/schema.ts` with the postfix `satisfies z.ZodType<Config>` cross-check (Pattern 1) and 3 internal sub-schemas (`SourceAdapterSchema`, `EmitterSchema`, `TransformFn`) using `z.custom<T>(v => typeof v === 'function')` for the opaque function values that `z.function()` (deprecated in Zod 4 for structural checks) cannot handle.
- `validateConfig(input: unknown): Config` ships at `packages/core/src/config/validate.ts` — Pattern 3 mirror of `validateIr`: `ConfigSchema.safeParse` + `z.prettifyError` + plain `throw new Error('Invalid Config:\n…')`. Per **D2-16** the return type is `Config` (NOT `ResolvedConfig` — Phase 7 G2 owns the resolve step).
- `config/index.ts` sub-barrel ships in split form (Pitfall 6) with type-only `Config` / `ResolvedConfig` re-exports plus the 3 runtime values (`defineConfig`, `ConfigSchema`, `validateConfig`). Plan 06's top-level barrel can now re-export from `./config/index.ts` directly.
- Four test files pin every behaviour the plan called out:
  - `tests/config/validate.test.ts` — 8 cases, RED-then-GREEN. The 5 invalid-path cases each trigger a different prettifyError path (`source`, `emitters`, `source.pull`, `pipeline[0]`); the 3 happy-path cases prove round-trip preservation of the user-written shape including optional `outDir` and pipeline transform functions.
  - `tests/config/defineConfig.test.ts` — 3 cases, pin. Referential equality (`Object.is` via `.toBe()`), property preservation, and a compile-time type-inference smoke (`const cfg: Config = defineConfig({...})` — fails typecheck if the signature drifts).
  - `tests/interfaces/issue.test.ts` — 5 cases, pin. Each helper returns `Omit<Issue, 'source'>` with the right severity literal; helpers do NOT include `source`; **B4 cross-subsystem identity** verified at compile time via a typed const that flows the same Issue value through `EmitResult.issues[number]` and `Omit<Issue, 'source'>`.
  - `tests/interfaces/logger.test.ts` — 6 cases, pin. **RESEARCH Open Q2 two-arg form** verified: `consoleLogger.debug('msg', meta)` calls `console.debug` with `['msg', meta]`; `consoleLogger.debug('msg')` calls `console.debug` with `['msg']` (exactly one positional arg — no `undefined` second-arg padding); each method routes to its same-name console method; the `meta` object reference is forwarded verbatim with no JSON stringification.

## Verification

`pnpm --filter @designspec/core test --run`:

| File | Cases | Status |
|------|-------|--------|
| `tests/config/validate.test.ts` | 8 | 8 / 8 |
| `tests/config/defineConfig.test.ts` | 3 | 3 / 3 |
| `tests/interfaces/issue.test.ts` | 5 | 5 / 5 |
| `tests/interfaces/logger.test.ts` | 6 | 6 / 6 |
| Plan 02-04 (validate + helpers) | 24 | 24 / 24 |
| Smoke (Phase 1) | 1 | 1 / 1 |
| **Total** | **47** | **47 / 47** |

`pnpm --filter @designspec/core typecheck` exits 0. `pnpm exec eslint packages/core/` exits 0.

### Plan structural checks

| Plan `<verify>` line | Expected | Actual |
|----------------------|----------|--------|
| `grep -q 'satisfies z\.ZodType<Config>' packages/core/src/config/schema.ts` | OK | **OK** |
| `grep -q 'z\.prettifyError' packages/core/src/config/validate.ts` | OK | **OK** |
| `! grep -E 'z\.transform\|z\.preprocess\|z\.coerce' packages/core/src/config/schema.ts` | NONE | **NONE in code** (one TSDoc reference at line 23 — comment that explicitly states the prohibition; same false-positive Plan 02-03 SUMMARY documented for `! grep` lines that match the plan-prescribed commentary). Precise-form check `grep -E 'z\.transform\(\|z\.preprocess\(\|z\.coerce\(' packages/core/src/config/schema.ts` returns ZERO matches — no actual call sites. |
| `grep -q "export { ConfigSchema } from './schema.ts'"` | OK | **OK** with `.js` specifier (decision documented above; matches Plan 02-04 SUMMARY decision and the convention already in `interfaces/index.ts` and `ir/index.ts`). |
| `grep -q "export { validateConfig } from './validate.ts'"` | OK | **OK** with `.js` specifier (same decision). |
| `grep -q "export { defineConfig } from './defineConfig.ts'"` | OK | **OK** with `.js` specifier (same decision). |
| `grep -q "export type { Config, ResolvedConfig } from './types.ts'"` | OK | **OK** (type re-export keeps the `.ts` specifier — erased at compile time). |
| `grep -c 'vi\.spyOn(console' packages/core/tests/interfaces/logger.test.ts` | ≥ 6 | **7** (6 distinct cases × ≥1 spy each; one case spies on two consoles). |

## Plan-required output items

(a) **TDD commit log:**

| # | Commit | Type | Files | Status |
|---|--------|------|-------|--------|
| 1 | `11ba07d` | `test(02-05): RED — add failing tests for validateConfig` | `validate.ts` (stub) + `validate.test.ts` | RED — 7/8 fail (the 1 passing is the trivial throw-Error gate) |
| 2 | `ff30c53` | `feat(02-05): GREEN — implement ConfigSchema + validateConfig (z.prettifyError)` | `schema.ts` + `validate.ts` (real) | GREEN — 8/8 pass |
| 3 | `f05c90f` | `test(02-05): pin — defineConfig / Issue helpers / consoleLogger contracts` | 3 test files | 14/14 pass on first run (pinning Plan 02-03 implementation to its contract) |
| 4 | `25da67e` | `refactor(02-05): wire config/index.ts sub-barrel` | `index.ts` | 47/47 still pass |

The strict TDD gate (RED → GREEN for the validateConfig path) is honoured: commit 1 is `test(02-05): RED — …`, commit 2 is `feat(02-05): GREEN — …`. The three pinning tests for already-shipped Plan 02-03 helpers commit as `test(02-05): pin — …` (not RED) per the orchestrator's spawn-message instruction.

(b) **Test count for each of the 4 test files:**
- `tests/config/validate.test.ts` — **8** vitest cases (3 happy + 5 invalid).
- `tests/config/defineConfig.test.ts` — **3** vitest cases (referential equality, property preservation, type-inference smoke).
- `tests/interfaces/issue.test.ts` — **5** vitest cases (return shape × 4 + cross-subsystem identity).
- `tests/interfaces/logger.test.ts` — **6** vitest cases (debug-with-meta, debug-without-meta, info, warn-not-error, error, meta-by-reference).

(c) **`validateConfig` returns `Config` (NOT `ResolvedConfig`).** Confirmed by inspecting the function signature in `packages/core/src/config/validate.ts`:
```ts
export function validateConfig(input: unknown): Config {
  const result = ConfigSchema.safeParse(input)
  // …
}
```
Per **D2-16** Phase 2 deliberately leaves the resolve step (path resolution + env-var interpolation) for Phase 7 G2's `resolveConfig()`.

(d) **`consoleLogger.debug('msg')` calls `console.debug` with exactly one argument.** The behaviour is gated by the `if (meta !== undefined)` branch in `packages/core/src/interfaces/logger.ts`:
```ts
debug(message, meta) {
  if (meta !== undefined)
    console.debug(message, meta)
  else console.debug(message)
}
```
Pinned by `tests/interfaces/logger.test.ts` line: `expect(spy.mock.calls[0]).toEqual(['msg'])`. If logger.ts ever drifts to `console.debug(message, meta)` unconditionally, the assertion fails because `mock.calls[0]` would equal `['msg', undefined]`.

(e) **The cross-subsystem identity test pins B4 acceptance.** The `tests/interfaces/issue.test.ts` final case constructs `const issue: Issue = { ...warn('x'), source: 'emitter' }` and then assigns it into `EmitResult.issues[]` AND verifies the same `Omit<Issue, 'source'>` shape (without re-stamping `source`) satisfies `TransformContext.report`'s argument type. Phase 2 success criterion #2 + B4 acceptance: the same Issue value flows through every consumer surface unchanged. Verified at compile time by typed const assignments — no runtime branch is needed for the identity proof.

## Files Created/Modified

- `packages/core/src/config/schema.ts` (50 lines) — ConfigSchema + 3 sub-schemas; postfix `satisfies` × 3; zero `z.transform`/`preprocess`/`coerce` call sites.
- `packages/core/src/config/validate.ts` (31 lines) — Pattern 3 wrapper; `Invalid Config:\n${z.prettifyError(...)}` message; returns `Config` (D2-16).
- `packages/core/src/config/index.ts` (15 lines) — split-form sub-barrel; type-only re-exports use `.ts`, runtime use `.js`.
- `packages/core/tests/config/validate.test.ts` (88 lines, 8 cases).
- `packages/core/tests/config/defineConfig.test.ts` (82 lines, 3 cases).
- `packages/core/tests/interfaces/issue.test.ts` (40 lines, 5 cases).
- `packages/core/tests/interfaces/logger.test.ts` (56 lines, 6 cases).

## Decisions Made

- **`.js` extension for runtime imports.** Matches the Plan 02-04 SUMMARY decision and the existing convention in `src/ir/index.ts` and `src/interfaces/index.ts`. The plan's `<implementation>` examples used `.ts` everywhere — that style requires `allowImportingTsExtensions` which conflicts with tsup's emit build. Type-only re-exports keep `.ts` (erased at compile time, no impact).
- **Runtime-error stub for the RED commit.** Pre-commit `pnpm -r typecheck` runs over the whole monorepo and would fail if `validate.test.ts` imported a nonexistent `validate.ts`. Wrote a stub that throws `'validateConfig not implemented'` so every meaningful assertion (Error prefix, path messages, prettify formatting) fails at runtime. The trivial `throw Error` gate trivially passes — only 1 of 8 — so the RED is honest. Replaced with the real implementation in the next commit.
- **Two test commits, not one.** The plan permits a single combined RED test commit; the orchestrator's spawn message asked for the split form so the strict TDD gate sequence is unambiguous (`test(02-05): RED — …` → `feat(02-05): GREEN — …` for the validateConfig path; `test(02-05): pin — …` for the three already-shipped contracts).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Replaced `.ts` import extensions with `.js` for runtime imports**
- **Found during:** RED-1 commit attempt; pre-commit `pnpm -r typecheck` would have raised TS5097 ("An import path can only end with a `.ts` extension when `allowImportingTsExtensions` is enabled") on every value import in the new files.
- **Issue:** Plan's `<implementation>` examples used `.ts` extensions on all imports. tsconfig.base.json deliberately doesn't enable `allowImportingTsExtensions`. The convention already in place (Plan 02-03, Plan 02-04, plus the original Phase 1 smoke test) is `.js` for runtime imports / `.ts` for type-only.
- **Fix:** Used `.js` for runtime imports, `.ts` for type-only imports throughout. No semantic difference; vitest resolves `../src/config/X.js` to `../src/config/X.ts` at dev time.
- **Files:** All 7 new files in this plan.
- **Verification:** typecheck and tests pass at every commit.

**2. [Rule 1 — Lint compliance] ESLint `perfectionist/sort-imports` autofix**
- **Found during:** RED-1 commit prep + after writing `issue.test.ts`.
- **Issue:** The antfu/eslint-config enforces import sort order (type imports first, then value imports — perfectionist/sort-imports). The hand-written import order placed `vitest` before `Config` type-only imports.
- **Fix:** Ran `pnpm exec eslint --fix` (deterministic auto-rewrite). No semantic change.
- **Files:** `packages/core/tests/config/validate.test.ts`, `packages/core/tests/interfaces/issue.test.ts` (re-ordered imports), `packages/core/src/config/validate.ts` (re-ordered).

**3. [Rule 1 — Lint compliance] `test/prefer-lowercase-title` autofix on `describe('Issue helpers — D2-11 contract', …)`**
- **Found during:** Pre-commit lint of the pin-tests commit.
- **Issue:** vitest-eslint preset enforces lowercase `describe` titles. Capital `I` in "Issue" tripped the rule.
- **Fix:** ESLint `--fix` rewrote to "issue helpers — D2-11 contract". Cosmetic only; the test names and assertions are unchanged.
- **Files:** `packages/core/tests/interfaces/issue.test.ts`.

**4. [Rule 3 — Blocking, ENVIRONMENTAL] Ran `pnpm install --frozen-lockfile` and `pnpm -r --filter '!designspec' build` once at start**
- **Found during:** Initial verification commands.
- **Issue:** Worktree was spawned without `node_modules` populated and without sibling `dist/` directories. The pre-commit hook runs `pnpm -r typecheck`, which depends on the CLI package being able to resolve `@designspec/figma`/`mdx`/`style-dictionary` workspace deps (whose `dist/index.d.mts` files only exist post-build). Same environmental fix Plan 02-03 and Plan 02-04 documented.
- **Fix:** Ran the two commands once. `lefthook install` warned about `core.hooksPath` (worktree mode — main repo owns the hooks path); install otherwise succeeded.
- **Files:** None tracked (`node_modules/` and `dist/` are gitignored).
- **Verification:** Subsequent commits' pre-commit hooks all passed (lint-staged + `pnpm -r typecheck`).

---

**Total deviations:** 4 auto-fixed (3 × Rule 1/3 lint/typecheck compliance, 1 × Rule 3 environmental). All four were necessary to satisfy the existing pre-commit pipeline; none affect plan semantics. None modified files outside this plan's scope.

### Verification notes (plan `<verify>` false-positive)

- The plan's `! grep -E 'z\.transform\|z\.preprocess\|z\.coerce' packages/core/src/config/schema.ts` line matches the TSDoc comment at schema.ts line 23 that EXPLICITLY documents the D2-03 prohibition. The intent (no actual call sites) is satisfied — `grep -E 'z\.transform\(\|z\.preprocess\(\|z\.coerce\(' packages/core/src/config/schema.ts` returns ZERO matches. Plan 02-03 SUMMARY documented the same false-positive class for its own `! grep` checks.

## Issues Encountered

- **Pre-commit `pnpm -r typecheck` runs the whole monorepo.** First commit attempt failed because the worktree lacked sibling `dist/` outputs that the CLI consumes. Resolved by running `pnpm -r --filter '!designspec' build` once (same fix Plan 02-03 / 02-04 documented).
- **Strict pre-commit gate vs. canonical TDD-RED with "no source file yet".** Same as Plan 02-04: the gate intercepts the canonical "test imports nonexistent file" RED. Adopted the documented stub-with-runtime-error alternative.

## Authentication Gates

None — this plan ships pure compile- and runtime-time artifacts; no external service or auth surface.

## User Setup Required

None.

## Threat Flags

None — the threat surface is the one already documented in Phase 2's `<threat_model>` (T-02-03-01 through T-02-03-05). All five threats remain mitigated:

| Threat ID | Coverage in this plan |
|-----------|------------------------|
| T-02-03-01 (consoleLogger.meta secret leakage) | Pinned by `logger.test.ts` "forwards meta verbatim" case — proves meta is forwarded by reference (which is exactly what enables a careless caller to leak secrets if they log credentials). The TSDoc warning in `logger.ts` (Plan 02-03) carries the operational guard. No source change here. |
| T-02-03-02 (Issue helpers wrong shape) | Pinned by 5 cases in `issue.test.ts` (return shape × 3 + no-source-field × 1 + cross-subsystem identity × 1). |
| T-02-03-03 (defineConfig accidentally validates / transforms) | Pinned by referential-equality `expect(defineConfig(cfg)).toBe(cfg)` — any added validation/resolution would either mutate or copy, breaking `.toBe`. |
| T-02-03-04 (Async Logger introduced) | Pinned at compile time: Logger interface declares `(...) => void`; tests use sync `expect(spy).toHaveBeenCalledWith(...)`. |
| T-02-03-05 (verbatimModuleSyntax violation in barrel) | Pinned by sub-barrel split form; `pnpm --filter @designspec/core typecheck` exits 0. |

## Known Stubs

None. The earlier RED-step stub `validate.ts` was replaced in commit `ff30c53` with the real implementation; the replacement is the file currently on disk. The Phase-1 placeholder `__designspec_core_placeholder` in `packages/core/src/index.ts` remains untouched — Plan 02-06 owns its replacement.

## Next Phase Readiness

- **Plan 02-06 (top-level public-surface barrel)** is fully unblocked for the Config slice. It can now `export type { Config, ResolvedConfig }` and `export { ConfigSchema, validateConfig, defineConfig }` from `./config/index.ts`.
- **Phase 7 G2** owns `resolveConfig()`: the resolve step is the documented gap between `validateConfig(rawInput): Config` and `TransformContext.config: ResolvedConfig`. Plan 05 keeps that gap explicit and well-typed.
- **Phase 4–6 adapters/emitters** are untouched but the validation surface they'll be measured against is now in place: any user `designspec.config.ts` that references their factories is structurally validated by `ConfigSchema`.
- **No blockers.**

## TDD Gate Compliance

| Plan path | RED | GREEN | REFACTOR | Status |
|-----------|-----|-------|----------|--------|
| 02-05 (validateConfig) | `11ba07d` `test(02-05): RED — …` | `ff30c53` `feat(02-05): GREEN — …` | `25da67e` (sub-barrel — pure refactor, no behaviour change) | **Pass — strict gate** |
| 02-05 (defineConfig pin) | — (already shipped Plan 02-03) | `f05c90f` `test(02-05): pin — …` | — | Pin pattern (3/3 first-run pass) |
| 02-05 (Issue helpers pin) | — (already shipped Plan 02-03) | `f05c90f` `test(02-05): pin — …` | — | Pin pattern (5/5 first-run pass) |
| 02-05 (consoleLogger pin) | — (already shipped Plan 02-03) | `f05c90f` `test(02-05): pin — …` | — | Pin pattern (6/6 first-run pass) |

Strict gate sequence (`test(02-05): RED — …` → `feat(02-05): GREEN — …`) is satisfied for the only behaviour-adding feature in this plan (validateConfig). The three pin commits do NOT add new behaviour — the implementations were shipped in Plan 02-03; the tests pin those existing contracts to the documented behaviours. This is the documented pin pattern from the plan's `<implementation>` Step 1 ("If the file passes immediately, that's acceptable — TDD's 'RED' requirement is that the test EXPRESSES the contract, not that it must initially fail").

## Self-Check: PASSED

| File | Exists |
|------|--------|
| `packages/core/src/config/schema.ts` | FOUND |
| `packages/core/src/config/validate.ts` | FOUND |
| `packages/core/src/config/index.ts` | FOUND |
| `packages/core/tests/config/validate.test.ts` | FOUND |
| `packages/core/tests/config/defineConfig.test.ts` | FOUND |
| `packages/core/tests/interfaces/issue.test.ts` | FOUND |
| `packages/core/tests/interfaces/logger.test.ts` | FOUND |

| Commit | Status |
|--------|--------|
| `11ba07d` (test RED — validateConfig) | FOUND |
| `ff30c53` (feat GREEN — ConfigSchema + validateConfig) | FOUND |
| `f05c90f` (test pin — defineConfig / Issue / consoleLogger) | FOUND |
| `25da67e` (refactor — config/index.ts sub-barrel) | FOUND |

---
*Phase: 02-core-ir-interfaces*
*Plan: 05*
*Completed: 2026-05-07*
