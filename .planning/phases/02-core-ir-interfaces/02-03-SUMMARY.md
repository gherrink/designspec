---
phase: 02-core-ir-interfaces
plan: 03
subsystem: api
tags: [typescript, interfaces, config, pipeline-types, semver-from-v1]

# Dependency graph
requires:
  - phase: 01-repo-scaffolding
    provides: "tsconfig.base.json (strict + verbatimModuleSyntax + noUncheckedIndexedAccess); module: NodeNext; antfu eslint config"
  - phase: 02-core-ir-interfaces (Wave 1 / Plan 02-02)
    provides: "packages/core/src/ir/types.ts — canonical Ir type (and 9 sibling types) used by SourceAdapter.pull, Emitter.emit, and Transform signatures"
provides:
  - "packages/core/src/interfaces/{adapter,emitter,issue,logger,index}.ts — the four public-contract interfaces (semver-from-v1 per ADR-0007) + warn/error/info helpers + consoleLogger reference impl"
  - "packages/core/src/pipeline/{types,index}.ts — Transform + TransformContext types only; runner deferred to Phase 3 C1"
  - "packages/core/src/config/{types,defineConfig}.ts — Config + ResolvedConfig types and identity-only defineConfig (no validation, no resolution, no merge)"
  - "Byte-exact security warning 'MUST NOT pass secrets' in Logger TSDoc — Phase 4 Figma adapter MUST observe (threat T-02-03-01)"
  - "Type-only forward-cycle pattern: pipeline/types.ts ⇄ config/types.ts resolved on-disk in a single plan"
affects: [02-04, 02-05, 02-06, 02-07, phase-3-pipeline, phase-4-figma, phase-5-mdx, phase-6-style-dictionary, phase-7-cli]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Pitfall 6 split-form barrels: type-only re-exports use 'export type { … } from \"…\"' AND runtime re-exports use 'export { … } from \"…\"' on separate lines under verbatimModuleSyntax"
    - "Type-only re-exports use .ts specifier (erased); runtime re-exports use .js specifier (NodeNext-resolvable without allowImportingTsExtensions)"
    - "ResolvedConfig as 'extends Config' empty-body interface — TSDoc carries the absolute-paths invariant, no branded AbsPath type (D2-15 default)"
    - "defineConfig as one-line identity (D2-17) — no logic, no surprise semantics"
    - "Issue convenience helpers (warn/error/info) return Omit<Issue, 'source'> so transforms can pass results straight to ctx.report; the runner stamps source"
    - "consoleLogger uses two-arg console.X(msg, meta) form (Open Question 2 default) — browser/util.inspect-friendly, omits second arg when meta undefined"

key-files:
  created:
    - packages/core/src/interfaces/adapter.ts
    - packages/core/src/interfaces/emitter.ts
    - packages/core/src/interfaces/issue.ts
    - packages/core/src/interfaces/logger.ts
    - packages/core/src/interfaces/index.ts
    - packages/core/src/pipeline/types.ts
    - packages/core/src/pipeline/index.ts
    - packages/core/src/config/types.ts
    - packages/core/src/config/defineConfig.ts
  modified: []

key-decisions:
  - "Use .js specifier on the two runtime re-export lines in interfaces/index.ts ('export { error, info, warn } from \"./issue.js\"' / 'export { consoleLogger } from \"./logger.js\"') to satisfy module: NodeNext without enabling allowImportingTsExtensions (which would conflict with tsup's emitting build)."
  - "File-level 'eslint-disable no-console' directive in logger.ts is required because the antfu/eslint-config restricts console to warn/error only, but D2-13 mandates that consoleLogger call console.debug + console.info verbatim."
  - "ResolvedConfig body is the empty / TSDoc-only form ('extends Config { /* same structure, documented invariant */ }') — no outDir? redeclaration. The absolute-paths invariant is contract-level, not type-system-level, per D2-15."

patterns-established:
  - "Pattern: split-form barrel under verbatimModuleSyntax — one 'export type { … }' per source-file pair, one 'export { … }' per runtime-symbol-bearing source. interfaces/index.ts ships 4 type-only lines + 2 runtime lines (issue + logger)."
  - "Pattern: type-only forward-reference between sibling files — pipeline/types.ts imports type ResolvedConfig from ../config/types.ts BEFORE config/types.ts exists at commit time of the pipeline-task. Cycle resolves on-disk by the closing-typecheck task."
  - "Pattern: identity-helper = one-line return — defineConfig is exactly 'return config'. Anti-pattern: any logic in this function (validate, resolve, merge — explicitly forbidden by D2-17)."

requirements-completed: [REQ-typescript-config]
# REQ-constraints partially satisfied (the IR-export half landed in Plan 02-02; the
# defineConfig + interfaces half lands here). Marking it 'completed' is left to the
# orchestrator after Plan 06 ships the public-surface barrel.

# Metrics
duration: ~6 min
completed: 2026-05-07
---

# Phase 2 Plan 3: Interfaces, Pipeline Types & Config Types Summary

**Nine files shipped under packages/core/src/{interfaces,pipeline,config}/ — the four semver-from-v1 public interface contracts (SourceAdapter, Emitter, Logger, Issue) plus warn/error/info helpers, the consoleLogger reference impl, the Transform / TransformContext types-only pipeline surface, and the Config / ResolvedConfig types + the one-line defineConfig identity helper. End-to-end pnpm --filter @designspec/core typecheck exit 0.**

## Performance

- **Duration:** ~6 min
- **Started:** 2026-05-07T09:42:38Z
- **Completed:** 2026-05-07T09:48:42Z
- **Tasks:** 3 / 3
- **Files created:** 9 / 9
- **Files modified:** 0

## Accomplishments

### Task 1 — Interfaces (5 files)

- `interfaces/adapter.ts` — `SourceAdapter`, `SourceContext` interfaces (semver-from-v1 per ADR-0007).
- `interfaces/emitter.ts` — `Emitter`, `EmitContext`, `EmitResult` interfaces (semver-from-v1).
- `interfaces/issue.ts` — `Issue`, `IssueLocation` types AND three runtime helpers (`warn`, `error`, `info`) each returning `Omit<Issue, 'source'>` so they feed `ctx.report(...)` directly (D2-11).
- `interfaces/logger.ts` — `Logger` synchronous interface (D2-12 — async forbidden by ADR-0004) AND `consoleLogger` reference implementation (D2-13). TSDoc carries the byte-exact security warning **`Callers MUST NOT pass secrets to `meta`.`** (threat T-02-03-01).
- `interfaces/index.ts` — split-form sub-barrel (Pitfall 6) — 4 `export type { ... }` lines + 2 `export { ... }` lines for runtime symbols.

### Task 2 — Pipeline types (2 files)

- `pipeline/types.ts` — `Transform = (ir: Ir, ctx: TransformContext) => Ir` (synchronous, ADR-0004) AND `TransformContext = { config: ResolvedConfig, report: (Omit<Issue,'source'>) => void, log: Logger }`. Zero runtime exports.
- `pipeline/index.ts` — single-line type-only barrel (`export type { Transform, TransformContext } from './types.ts'`). Phase 3 will rewrite this barrel to the split form when `runPipeline` lands.

### Task 3 — Config types + defineConfig (2 files)

- `config/types.ts` — `Config` interface (`source: SourceAdapter`, `emitters: Emitter[]`, `pipeline: Transform[]`, `outDir?: string`) AND `ResolvedConfig extends Config { /* same structure, documented invariant */ }` (D2-15). The absolute-paths invariant is documented in TSDoc only — no field redeclaration, no branded type.
- `config/defineConfig.ts` — pure one-line identity helper `(config: Config): Config => config` (D2-17). Function body is exactly `return config`; no validation, no resolution, no merge.

### Cross-task verifications

- All 9 files exist and the directory layout matches D2-10.
- `pnpm --filter @designspec/core typecheck` exits **0** (clean — closes the type-only cycle between `pipeline/types.ts` and `config/types.ts`).
- `pnpm exec eslint packages/core/src/` exits 0 (no rule violations on any of the 9 new files).
- `interfaces/index.ts` uses split-form re-exports: 4 `export type {` lines (≥4 required by acceptance criterion).
- `logger.ts` does NOT import `chalk`, `picocolors`, or `ora` (precise import-line grep confirms).
- `defineConfig.ts` function-body grep confirms no `validate|resolve|merge` tokens (the words appear only in TSDoc commentary that the plan itself prescribed).
- No file deletions occurred during any of the three commits.
- No stubs introduced; the only Phase-1 placeholder (`__designspec_core_placeholder` in `packages/core/src/index.ts`) remains untouched and is owned by Plan 06's public-surface barrel rewrite.

## Verification — `pnpm --filter @designspec/core typecheck` (green state)

```
> @designspec/core@0.0.0 typecheck packages/core
> tsc --noEmit
```
(no diagnostic output — exit 0)

## Verification — grep summary (post-commit)

```
$ ls packages/core/src/interfaces/
adapter.ts emitter.ts index.ts issue.ts logger.ts
$ ls packages/core/src/pipeline/
index.ts types.ts
$ ls packages/core/src/config/
defineConfig.ts types.ts

$ grep -E '^export type \{' packages/core/src/interfaces/index.ts | wc -l
4

$ grep -F 'MUST NOT pass secrets' packages/core/src/interfaces/logger.ts | wc -l
1

$ grep -c "Omit<Issue, 'source'>" packages/core/src/interfaces/issue.ts
3   # (one per warn/error/info)

$ grep -c 'return config' packages/core/src/config/defineConfig.ts
1

$ grep -E '^export (function|const|class)' packages/core/src/pipeline/types.ts
(no matches — types-only file confirmed)
```

## Task Commits

1. **Task 1: Interfaces (adapter / emitter / issue / logger + barrel)** — `8419ffd` (feat)
2. **Task 2: Pipeline types (Transform, TransformContext) + barrel** — `519deb1` (feat)
3. **Task 3: Config types + defineConfig identity helper** — `d89407f` (feat)

## Files Created/Modified

| Path | Lines | Notes |
|------|-------|-------|
| `packages/core/src/interfaces/adapter.ts` | 26 | SourceAdapter + SourceContext (semver-from-v1) |
| `packages/core/src/interfaces/emitter.ts` | 43 | Emitter + EmitContext + EmitResult (semver-from-v1) |
| `packages/core/src/interfaces/issue.ts` | 53 | Issue + IssueLocation + 3 helpers (warn/error/info) |
| `packages/core/src/interfaces/logger.ts` | 58 | Logger interface + consoleLogger reference impl; file-level `eslint-disable no-console` for legitimate console.debug / console.info routing |
| `packages/core/src/interfaces/index.ts` | 6 | Split-form barrel: 4 `export type { … }` + 2 `export { … }` lines |
| `packages/core/src/pipeline/types.ts` | 35 | Transform + TransformContext, types only |
| `packages/core/src/pipeline/index.ts` | 1 | Type-only barrel one-liner |
| `packages/core/src/config/types.ts` | 50 | Config + ResolvedConfig (TSDoc-only invariant) |
| `packages/core/src/config/defineConfig.ts` | 30 | Pure identity helper, function body: `return config` |

Total: 9 files, 302 lines.

## Decisions Made

- **`.js` specifier on runtime re-exports.** The plan's Pitfall 6 example used `.ts` specifiers everywhere (`export { error, info, warn } from './issue.ts'`), but TS5097 fires under `module: NodeNext` without `allowImportingTsExtensions: true`. Enabling that flag would conflict with tsup's compile build (the flag requires `noEmit`/`emitDeclarationOnly`). Standardized on **`.ts` for type-only re-exports** (those are erased) and **`.js` for runtime re-exports** (those resolve at runtime). This matches the convention in `packages/core/tests/smoke.test.ts` which already uses `.js` for the runtime import of the placeholder.
- **File-level `eslint-disable no-console` in logger.ts.** The repo's antfu/eslint-config restricts `console` to `warn`/`error` only, but D2-13 mandates that the reference implementation call `console.debug`, `console.info`, `console.warn`, and `console.error`. The disable directive carries an explanation comment so the maintainer who added the rule can see why it was overridden.
- **`ResolvedConfig` empty body, TSDoc-only invariant.** Followed D2-15 explicitly — no `outDir?: string` redeclaration. Adding it would have been a no-op type override (same shape) but would also have suggested the invariant is type-system-checked, which it is not (Phase 7 G2 enforces at runtime).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] `node_modules` not present in worktree on spawn**
- **Found during:** Task 1 first attempt at `pnpm --filter @designspec/core typecheck`.
- **Issue:** Worktree was spawned from a base commit prior to `pnpm install`; `tsc` was not on `node_modules/.bin`, so the typecheck verification command could not run.
- **Fix:** Ran `pnpm install --frozen-lockfile` (510 packages added). The `prepare` lifecycle's `lefthook install` errored because `core.hooksPath` is set globally for the parent repo (expected in worktree mode — the main repo owns the hooks path). Install otherwise completed.
- **Files modified:** None tracked (`node_modules/` is `.gitignore`d).
- **Verification:** `pnpm --filter @designspec/core typecheck` then ran cleanly.

**2. [Rule 3 — Blocking] Sibling package `dist/` not present, breaks pre-commit `pnpm -r typecheck`**
- **Found during:** Pre-commit hook on Task 1 (lefthook runs `pnpm -r typecheck`, which includes the `cli` package — its source imports `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary` whose `dist/` outputs and `.d.mts` declarations did not exist in this fresh worktree).
- **Issue:** Pre-existing scaffolding behaviour from Phase 1 — the CLI consumes built sibling packages, not source — also surfaced in Plan 02-02's worktree. Not introduced by this plan.
- **Fix:** Ran `pnpm -r --filter '!designspec' build` to populate `packages/{core,figma,mdx,style-dictionary}/dist/`. The CLI typecheck then resolved the workspace imports.
- **Files modified:** None tracked (`dist/` directories are `.gitignore`d).
- **Verification:** Subsequent commits (`8419ffd`, `519deb1`, `d89407f`) all completed lefthook pre-commit (lint-staged + `pnpm -r typecheck`) successfully.

**3. [Rule 3 — Blocking] Plan example used `.ts` specifier on runtime re-exports → TS5097**
- **Found during:** Task 1 verification (`pnpm --filter @designspec/core typecheck` after writing all five interfaces files).
- **Issue:** The plan's Task 1 action block specified `interfaces/index.ts` as `export { error, info, warn } from './issue.ts'` and `export { consoleLogger } from './logger.ts'`. Under `module: NodeNext` + `tsup`-emitting build, TypeScript raised:
  ```
  src/interfaces/index.ts(4,35): error TS5097: An import path can only end with a '.ts' extension when 'allowImportingTsExtensions' is enabled.
  src/interfaces/index.ts(6,31): error TS5097: An import path can only end with a '.ts' extension when 'allowImportingTsExtensions' is enabled.
  ```
  Enabling `allowImportingTsExtensions` would force `noEmit`/`emitDeclarationOnly`, conflicting with tsup's actual compile build. The pre-existing `packages/core/tests/smoke.test.ts` already uses `.js` for its runtime import of the placeholder — there is a project-wide precedent.
- **Fix:** Changed only the two **runtime** re-export lines in `interfaces/index.ts` to `.js` (`./issue.js`, `./logger.js`). The four type-only re-export lines remained `.ts` (those are erased at compile time and are not subject to TS5097). Acceptance criterion #7 (≥4 lines starting `export type {`) still holds.
- **Files modified:** `packages/core/src/interfaces/index.ts`.
- **Verification:** `pnpm --filter @designspec/core typecheck` exits 0; the split-form acceptance grep returns 4 type-only lines.
- **Committed in:** `8419ffd` (Task 1).

**4. [Rule 1 — Bug fix] ESLint `no-console` blocks the consoleLogger reference impl**
- **Found during:** Task 1 verification (`pnpm exec eslint packages/core/src/interfaces/`).
- **Issue:** The repo's `eslint.config.mjs` (extends `@antfu/eslint-config` with `type: 'lib'`) restricts `console` to `warn` and `error` only. `consoleLogger` necessarily calls `console.debug` and `console.info` per D2-13's reference-impl spec — 4 errors total (2 × `console.debug`, 2 × `console.info`).
- **Fix:** Added a file-level `/* eslint-disable no-console -- consoleLogger is the minimal console-backed reference Logger (D2-13); console.debug / console.info are required here. */` directive at the top of `packages/core/src/interfaces/logger.ts`. The TSDoc-style comment carries the rationale so the rule remains active everywhere else.
- **Files modified:** `packages/core/src/interfaces/logger.ts`.
- **Verification:** `pnpm exec eslint packages/core/src/` exits 0; no other file disables the rule.
- **Committed in:** `8419ffd` (Task 1).

**5. [Rule 1 — Lint compliance] ESLint `antfu/if-newline` autofix on if/else single-line statements**
- **Found during:** Task 1 verification (`pnpm exec eslint`).
- **Issue:** The plan's prescribed `consoleLogger` body wrote each branch as `if (meta !== undefined) console.X(message, meta); else console.X(message)` on two physical lines per branch (one for the `if`, one for the `else`). antfu/eslint-config's `antfu/if-newline` rule flagged the `if (cond) statement` form (statement on same line as condition — should be on the next line).
- **Fix:** Ran `pnpm exec eslint --fix packages/core/src/interfaces/`. ESLint rewrote each branch to the multi-line form:
  ```ts
  debug(message, meta) {
    if (meta !== undefined)
      console.debug(message, meta)
    else console.debug(message)
  }
  ```
  Same semantic, lint-compliant.
- **Files modified:** `packages/core/src/interfaces/logger.ts` (and a sibling reordering of `interfaces/index.ts` to put runtime exports above type-only exports — the antfu config has its own ordering rule).
- **Verification:** `pnpm exec eslint packages/core/src/` exits 0; the four `console.X` calls are still byte-equivalent and the security warning grep still passes.
- **Committed in:** `8419ffd` (Task 1).

### Verification Notes (false-positive plan checks — NOT material deviations)

The plan's `<verify>` block contains two `! grep` checks that match TSDoc commentary the plan itself prescribed; these are over-strict checks, not real defects. The intent (D2-13 / D2-17) is satisfied:

- **Task 1 verify line `! grep -i 'chalk\|picocolors\|ora' packages/core/src/interfaces/logger.ts`** matches the comment text "no chalk, picocolors, or ora" that D2-13 itself prescribes. The intent is "the file does not import any of those libraries" — re-checked precisely with `! grep -E "from\s+['\"](chalk|picocolors|ora)['\"]" packages/core/src/interfaces/logger.ts` (passes).
- **Task 3 verify line `! grep -E '\bvalidate\b|\bresolve\b|\bmerge\b' packages/core/src/config/defineConfig.ts`** matches the docblock the plan itself prescribed ("does NOT validate", "does NOT resolve paths", "does NOT merge defaults"). The intent is "the function body contains none of those tokens" — re-checked with `sed -n '/^export function defineConfig/,/^}/p' | grep -E '...' && fail || pass` against just the function body (passes).

Both checks are documented here for the next executor's awareness; the spirit of D2-13 / D2-17 is fully satisfied by what was shipped.

---

**Total deviations:** 5 auto-fixed (2 environment-blocking, 3 lint/typecheck compliance), all under Rules 1 and 3 (no architectural change required, no Rule 4 trigger).
**Impact on plan:** No scope creep. No file added or removed beyond the 9 prescribed. No type signature changed. No public API surface altered.

## Issues Encountered

- **`lefthook prepare` reports core.hooksPath conflict.** Same harmless behaviour as Plan 02-02's worktree — main repo owns the hooks path, the worktree's `prepare` script can't (re)install hooks but the hooks themselves still run (lefthook reads its config from the worktree's `lefthook.yml`).

## Authentication Gates

None — this plan introduces type declarations and pure-runtime helpers only; no external service or auth surface.

## User Setup Required

None — no env vars, no service accounts, no manual configuration introduced by this plan.

## Threat Flags

None new — the threat surface is the one already documented in `<threat_model>` (T-02-03-01 through T-02-03-05). All five threats have their `mitigate` disposition realized in the shipped files:

| Threat ID | Realization in this plan |
|-----------|--------------------------|
| T-02-03-01 (consoleLogger.meta secret leakage) | Byte-exact `MUST NOT pass secrets` warning in `interfaces/logger.ts` TSDoc |
| T-02-03-02 (Issue helpers wrong shape) | All three helpers return `Omit<Issue, 'source'>` (verified by grep × 3 + typecheck) |
| T-02-03-03 (defineConfig accidentally validates / transforms) | Function body is exactly `return config`; D2-17 checked via body-only grep |
| T-02-03-04 (Async Logger introduced) | Logger methods explicitly typed `(...) => void`; verbatimModuleSyntax + tsc would catch a Promise return type |
| T-02-03-05 (verbatimModuleSyntax violation in barrel) | Split-form barrel verified (4 `export type {` lines + 2 `export {` lines); `pnpm typecheck` exits 0 |

## Known Stubs

None. The Phase-1 placeholder export `__designspec_core_placeholder` in `packages/core/src/index.ts` remains untouched (Plan 06 owns its replacement with the public-surface barrel re-exporting the 9 files this plan ships plus the IR types from Plan 02-02 and the schemas from Plan 02-04).

## Next Phase Readiness

- **Plan 02-04 (`packages/core/src/ir/{schema,validate,helpers,index}.ts`)** is unblocked — it ships in parallel in this same wave and only consumes `ir/types.ts` (already in place from Plan 02-02). It does NOT consume any file from this plan.
- **Plan 02-05 (`packages/core/src/config/{schema,validate,index}.ts`)** is unblocked — `Config` and `defineConfig` are now in place; Plan 05 adds `ConfigSchema` (`satisfies z.ZodType<Config>`), `validateConfig`, and the `config/index.ts` barrel that re-exports types + the new schema runtime.
- **Plan 02-06 (public-surface barrel)** is unblocked for the interfaces / pipeline / config slice — it can now `export type { Logger, … } from './interfaces/index.ts'`, `export { consoleLogger, warn, error, info } from './interfaces/index.ts'`, `export type { Transform, TransformContext } from './pipeline/index.ts'`, `export type { Config, ResolvedConfig } from './config/types.ts'`, and `export { defineConfig } from './config/defineConfig.ts'`.
- **Phase 3 C1 (`runPipeline`)** is unblocked at the type level — Phase 3 will add `pipeline/runner.ts` with the `(ir, transforms, ctx) => Ir` runner and the `report` closure that stamps `source: 'transform'`. Phase 3 will then update `pipeline/index.ts` to the split form and add `export { runPipeline } from './runner.js'`.
- **Phase 4 Figma adapter** can implement `SourceAdapter` against the now-shipped interface and MUST observe the `MUST NOT pass secrets` warning (no `FIGMA_TOKEN` in `log.X(msg, meta)` calls).
- **Phase 7 G2** owns the `resolveConfig()` runtime that materializes `ResolvedConfig` from `Config`. The TSDoc invariant is the contract Phase 7 must enforce.

## Self-Check

- File existence:
  - `packages/core/src/interfaces/adapter.ts` → FOUND
  - `packages/core/src/interfaces/emitter.ts` → FOUND
  - `packages/core/src/interfaces/issue.ts` → FOUND
  - `packages/core/src/interfaces/logger.ts` → FOUND
  - `packages/core/src/interfaces/index.ts` → FOUND
  - `packages/core/src/pipeline/types.ts` → FOUND
  - `packages/core/src/pipeline/index.ts` → FOUND
  - `packages/core/src/config/types.ts` → FOUND
  - `packages/core/src/config/defineConfig.ts` → FOUND
- Commit hashes (verified via `git log --oneline`):
  - `8419ffd` (Task 1) → FOUND on branch `worktree-agent-aa6a14416f78af4b2`
  - `519deb1` (Task 2) → FOUND on branch `worktree-agent-aa6a14416f78af4b2`
  - `d89407f` (Task 3) → FOUND on branch `worktree-agent-aa6a14416f78af4b2`
- Repeat verifications:
  - `grep -E '^export type \{' packages/core/src/interfaces/index.ts | wc -l` = 4
  - `grep -F 'MUST NOT pass secrets' packages/core/src/interfaces/logger.ts` = 1 hit
  - `grep -c "Omit<Issue, 'source'>" packages/core/src/interfaces/issue.ts` = 3 (one per helper)
  - `grep -c 'return config' packages/core/src/config/defineConfig.ts` = 1
  - `grep 'extends Config' packages/core/src/config/types.ts` = 1 hit
  - Function-body grep on `defineConfig` (sed range from `^export function` to `^}`) = no `validate|resolve|merge`
  - Precise import grep on `logger.ts` (`from\s+['\"](chalk|picocolors|ora)['\"]`) = no matches
  - `pnpm --filter @designspec/core typecheck` exits 0
  - `pnpm exec eslint packages/core/src/` exits 0

## Self-Check: PASSED

---
*Phase: 02-core-ir-interfaces*
*Plan: 03*
*Completed: 2026-05-07*
