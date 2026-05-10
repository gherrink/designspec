---
phase: 7
plan: 1
subsystem: cli-foundation
tags: [scaffold, public-surface, error-mapping, tdd]
requires:
  - "@designspec/core public surface (Phase 2)"
  - "FigmaApiError @ packages/figma/src/client/errors.ts (Phase 4)"
  - "SdConfigMissingError @ packages/style-dictionary/src/runner/errors.ts (Phase 6)"
  - "tsup + post-build.mjs rename (Phase 1)"
provides:
  - "@designspec/cli public surface — defineConfig, transforms (runtime); Config, ResolvedConfig, ChangeManifest, ChangeManifestComponentBuckets, ChangeManifestTokenBuckets (types)"
  - "ConfigNotFoundError, ConfigLoadError, ConfigValidationError CLI-local error classes"
  - "mapErrorToExitCode(errors, allIssues) → number — D7-20 priority hierarchy"
  - "buildProgram() + main(argv) testable entry stub (no process.exit)"
  - "tests/helpers/runCli.ts + tests/helpers/silentLogger.ts (Phase 7 D7-29)"
  - "@designspec/figma public surface +FigmaApiError, +FigmaApiErrorOpts"
  - "@designspec/style-dictionary public surface +SdConfigMissingError, +SdConfigMissingErrorOpts"
affects:
  - "All Wave 1 plans (07-02..07-06) — they import from `errors/index.ts`, `errors/exitCode.ts`, `runCli.ts`, and the helpers shipped here."
  - "Phase 4 D4-22 drift test — runtime count: 2 → 3; type count: 2 → 3"
  - "Phase 6 D6-25 drift test — runtime count: 2 → 3; type count: 1 → 2"
tech-stack:
  added:
    - "commander@^14.0.3 (CLI argv parser; ESM-only since v12)"
    - "jiti@^2.7.0 (TS config loader for designspec.config.ts; consumed by Plan 02)"
    - "chalk@^5.6.2 (terminal coloring; ESM-only since v5)"
    - "ora@^9.4.0 (spinners for long-running commands; ESM-only since v8)"
  patterns:
    - "max-priority error mapping (Math.min over non-generic candidates)"
    - "instanceof discrimination across package boundary via shared class identity"
    - "program.exitOverride() for testable commander programs (RESEARCH Pitfall 2)"
    - "monkey-patch process.stdout/stderr.write in try/finally for in-process CLI tests"
key-files:
  created:
    - "packages/cli/src/errors/index.ts (CLI error classes)"
    - "packages/cli/src/errors/exitCode.ts (exit-code mapper)"
    - "packages/cli/src/errors/exitCode.test.ts (16 unit tests, GREEN)"
    - "packages/cli/src/manifest/schema.ts (placeholder type stubs — Plan 04 fills in Zod runtime)"
    - "packages/cli/src/runCli.ts (buildProgram + main(argv))"
    - "packages/cli/src/cli.ts (Wave 0 placeholder for tsup `cli` entry — Plan 07-08 replaces with bin shim)"
    - "packages/cli/tests/helpers/runCli.ts (in-process CLI runner)"
    - "packages/cli/tests/helpers/silentLogger.ts (per-package copy of capturing Logger)"
    - "packages/cli/tests/public-surface.test.ts (D7-30 drift test)"
  modified:
    - "packages/cli/package.json (+test script, +4 deps, +cli post-build)"
    - "packages/cli/tsup.config.ts (+cli entry)"
    - "packages/cli/src/index.ts (placeholder → D7-02 public surface)"
    - "packages/figma/src/index.ts (+FigmaApiError, +FigmaApiErrorOpts)"
    - "packages/figma/tests/public-surface.test.ts (drift test bumped to 3 runtime + 3 type)"
    - "packages/style-dictionary/src/index.ts (+SdConfigMissingError, +SdConfigMissingErrorOpts)"
    - "packages/style-dictionary/tests/public-surface.test.ts (drift test bumped to 3 runtime + 2 type)"
    - "pnpm-lock.yaml (jiti hoist via new direct dep on commander/jiti/chalk/ora)"
  removed:
    - "packages/cli/tests/smoke.test.ts (Phase 1 placeholder — replaced by drift test)"
decisions:
  - "Pinned versions reflect RESEARCH § State of the Art (planning_context bumps over CONTEXT D7-04 stale pins): commander@^14.0.3, jiti@^2.7.0, chalk@^5.6.2, ora@^9.4.0."
  - "Cross-package error classes promoted to public surface (Rule 2 deviation) — see Deviations section."
  - "src/cli.ts shipped in Plan 01 as 1-line re-export of main; Plan 07-08 will replace with bin-shim wrapper. Forward-compatible: Plan 07-08 keeps the re-export and adds the wrapper."
  - "RED+GREEN combined into a single commit (3b826e9) due to workspace pre-commit hook constraint — see TDD Gate Compliance section."
  - "cli.ts ships dual ESM+CJS (RESEARCH Open Question 1 resolved — no fallback to ESM-only needed; tsup compiled both formats successfully)."
metrics:
  duration: "~25 minutes"
  tasks_completed: 3
  files_created: 9
  files_modified: 8
  files_removed: 1
  commits: 3
  tests_added: 23
  tests_total_workspace: 479
  completed: "2026-05-10"
---

# Phase 7 Plan 1: Foundational CLI Scaffold Summary

**One-liner:** Wave 0 scaffolding for `@designspec/cli` — installs commander/jiti/chalk/ora, ships the D7-20 exit-code mapper (proven by 16 TDD-driven unit tests), the testable `main(argv)` entry via `program.exitOverride()`, and the D7-30 public-surface drift test that locks the public API tuple for the rest of Phase 7.

## What This Plan Delivered

A buildable, testable foundation for Phase 7's CLI work. Every downstream plan (02..08) imports from the modules shipped here:

- **Error classes** (`src/errors/index.ts`): `ConfigNotFoundError`, `ConfigLoadError`, `ConfigValidationError`. Each carries a typed `code` literal (`'CONFIG_NOT_FOUND'` / `'CONFIG_LOAD_FAILED'` / `'CONFIG_INVALID'`) plus structured fields (`searchedFrom` / `configPath` / `cause`).

- **Exit-code mapper** (`src/errors/exitCode.ts`): `mapErrorToExitCode(errors, allIssues): number` collapses heterogeneous errors + Issues into a single exit code per the D7-20 priority hierarchy. Max-priority wins when multiple categories co-occur (lowest non-generic number = highest urgency).

- **CLI entry** (`src/runCli.ts`): `main(argv)` returns a `Promise<number>` and never terminates the process. `buildProgram()` returns mutable commander state that Wave 1 plans extend with subcommands.

- **Test helpers** (`tests/helpers/{runCli,silentLogger}.ts`): in-process CLI runner that captures stdout/stderr via try/finally monkey-patch, plus a capturing `Logger` for assertion. Both are imported by every Wave 1 plan's test suites.

- **Public surface** (`src/index.ts`): D7-02 locked tuple — 2 runtime + 5 type-only exports. The drift test (`tests/public-surface.test.ts`) catches accidental regressions in both Object.keys() count and TypeScript-only type drift.

- **Manifest schema stubs** (`src/manifest/schema.ts`): type-only `ChangeManifest*` interfaces so the public-surface drift test can lock now. Plan 07-04 ships the concrete Zod runtime per `docs/technical-spec.md:511-545`.

## Exit-Code Priority Table (D7-20)

| Exit Code | Category    | Trigger Examples                                                                          |
| --------- | ----------- | ----------------------------------------------------------------------------------------- |
| 0         | success     | No errors and no `severity: 'error'` Issues                                               |
| 1         | generic     | Any unrecognized `Error` (fallback only when nothing more specific is present)            |
| 2         | auth        | `FigmaApiError({ status: 401 })`, `FigmaApiError({ status: 403 })`                        |
| 3         | figma-api   | `FigmaApiError({ status: 500 })`, transient 429 `retryable: true`, generic Figma fail     |
| 4         | rate-limit  | `FigmaApiError({ status: 429, retryable: false })` OR `figmaMessage` includes "rate limit exhausted" |
| 5         | config      | `ConfigNotFoundError` / `ConfigLoadError` / `ConfigValidationError`                       |
| 6         | IR/transform | Generic `Error` with `entry.kind === 'pipeline'` (Plan 04 stamps the kind)                |
| 7         | emitter     | `SdConfigMissingError` OR any `Issue` with `severity: 'error'` from `allIssues`           |

**Priority hierarchy:** `2 < 3 < 4 < 5 < 6 < 7 < 1` (lower number = higher urgency). When a `FigmaApiError(401)` and a `SdConfigMissingError` both occur, the mapper returns `2` — auth fail is the upstream blocker; fix the token first, then retry, then deal with emitter config.

**Implementation:** Mapper collects per-error `candidates: number[]`, then `Math.min` over `candidates.filter(c => c !== 1)` returns the highest-urgency category. Generic (1) is fallback-only — returned when nothing more specific is in the list (covered by Test 13).

## Public Surface Frozen for Phase 7 (D7-02 / D7-30)

```ts
// Runtime (2)
defineConfig    // re-exported from @designspec/core
transforms      // re-exported from @designspec/core

// Type-only (5)
Config          // re-exported from @designspec/core
ResolvedConfig  // re-exported from @designspec/core
ChangeManifest                   // ./manifest/schema.ts (placeholder, Plan 04 ships concrete shape)
ChangeManifestComponentBuckets   // ./manifest/schema.ts
ChangeManifestTokenBuckets       // ./manifest/schema.ts
```

The drift test asserts:
1. `Object.keys(designspec).sort()` exactly matches `['defineConfig', 'transforms']`.
2. The compile-time `[Config, ResolvedConfig, ChangeManifest, ChangeManifestComponentBuckets, ChangeManifestTokenBuckets]` tuple is non-`never` (TS2305 catches missing type re-exports).
3. The Phase 1 placeholder `__designspec_cli_placeholder` is gone.
4. The subpath barrels (`./figma`, `./mdx`, `./style-dictionary`) still re-export their package surfaces.

Subpath barrels are intentionally NOT in the index (ADR-0007 single-install UX) — users do `import { figmaSource } from 'designspec/figma'`, not `import { figmaSource } from 'designspec'`.

## Tech-Stack Choices

All four runtime deps are MIT-licensed and ESM-only (matches Node 22+ engines requirement). Versions reflect RESEARCH § State of the Art (planning_context allowed bumps over the stale CONTEXT D7-04 pins):

| Dep       | Version  | Why                                                                                  |
| --------- | -------- | ------------------------------------------------------------------------------------ |
| commander | ^14.0.3  | Stricter excess-arg validation (Pitfall 5); modern subcommand chaining               |
| jiti      | ^2.7.0   | Fastest TS-config loader; native ESM support; consumed by Plan 02 config-loader     |
| chalk     | ^5.6.2   | ESM-only (since v5); consumed by render-error.ts in Plans 03/05                      |
| ora       | ^9.4.0   | ESM-only (since v8); spinners for `pull` long-running operations (Plan 04)           |

No `zod` direct dep — consumed transitively via `@designspec/core` (RESEARCH Pitfall 1: validateConfig throws plain `Error`, not `ZodError`).

## RESEARCH Open Question 1 Resolution

**Question:** Does `cli.ts` ship dual ESM+CJS or fall back to ESM-only?

**Resolution:** **Dual ESM+CJS shipped successfully.** `pnpm --filter designspec build` emitted both `dist/cli.mjs` and `dist/cli.cjs` (plus matching `.d.mts` / `.d.cts`) without any tsup configuration changes. The Wave 0 placeholder (1-line re-export of `main`) has no problematic CJS-incompatible imports. Plan 07-08 will revisit this when the actual bin shim adds `chalk` / `ora` interop logic.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 — Missing critical functionality] Promoted `FigmaApiError` and `SdConfigMissingError` to public surfaces**

- **Found during:** Task 2 (RED gate setup)
- **Issue:** Plan 07-01's `<interfaces>` block prescribed `import { FigmaApiError } from '@designspec/figma'` and `import { SdConfigMissingError } from '@designspec/style-dictionary'` for both the mapper and its tests. Neither class was in the corresponding package's public surface. Both packages' `package.json` only expose `.` (no subpath exports), and pnpm's deep-import attempts return `ERR_PACKAGE_PATH_NOT_EXPORTED`.
- **Fix:** Added the runtime class + opts type to each public surface barrel. Updated drift tests in both packages to expect the new exports (`@designspec/figma` runtime: 2 → 3; types: 2 → 3. `@designspec/style-dictionary` runtime: 2 → 3; types: 1 → 2).
- **Why this is missing-critical-functionality, not architectural:** Both error classes' file headers ALREADY document Phase 7's CLI as the intended consumer:
    - `packages/figma/src/client/errors.ts:13-14` — "Phase 7 G7's CLI uses this to map exit codes (auth=2, Figma API=3, rate-limit-after-retries=4)."
    - `packages/style-dictionary/src/runner/errors.ts:9-12` — "Phase 7's CLI catches this typed error and maps it to exit code 7 (emitter)."
- **Files modified:** `packages/figma/src/index.ts`, `packages/figma/tests/public-surface.test.ts`, `packages/style-dictionary/src/index.ts`, `packages/style-dictionary/tests/public-surface.test.ts`
- **Commit:** `3b826e9` (combined RED+GREEN — see TDD Gate Compliance below)

**2. [Rule 3 — Fix blocking issue] Created `src/cli.ts` Wave-0 placeholder**

- **Found during:** Task 3 step 8 (build verification)
- **Issue:** Task 1 added `'cli': 'src/cli.ts'` to `tsup.config.ts`, but the file `src/cli.ts` is owned by Plan 07-08 ("Replace bin shim + add src/cli.ts entry"). Without it, `pnpm --filter designspec build` would fail with `ENOENT: src/cli.ts`.
- **Fix:** Shipped `src/cli.ts` as a 1-line `export { main } from './runCli.js'` placeholder. This is forward-compatible with Plan 07-08 — that plan's bin-shim wrapper imports `main` from this file and adds the `process.exit(returnedCode)` glue.
- **Files modified:** `packages/cli/src/cli.ts` (created)
- **Commit:** `6ac66ef`

### Linter-driven Adjustments (auto-applied by lint-staged hook)

- ESLint required `import process from 'node:process'` and `import { Buffer } from 'node:buffer'` in `tests/helpers/runCli.ts` (rule: `node/prefer-global/process`). Imports added; behavior unchanged.
- ESLint preferred `Array<{ from: string, to: string }>` over `Array<{ from: string; to: string }>` in `manifest/schema.ts` (separator preference inside object types). Auto-fixed.
- Initial `@ts-expect-error` directives on the stream-write monkey-patches in `runCli.ts` were unused (TypeScript actually accepted the assignments). Replaced with explicit `as typeof process.stdout.write` casts.

## TDD Gate Compliance

**RED commit:** ❌ NOT a separate commit (combined with GREEN as `3b826e9`).

**Why:** The workspace's `lefthook` pre-commit hook runs `tsc --noEmit` across all packages. A pure RED commit (test file + nothing else) fails typecheck because the test imports `./exitCode.js` and `./index.js` modules that don't yet exist (TS2307). The protocol instruction "Never skip hooks unless the user explicitly asks for it" prevents `--no-verify`.

**TDD spirit preserved:** The test was written FIRST and run locally to confirm RED status before implementation:

```text
$ pnpm --filter designspec test src/errors/exitCode.test.ts --run
 FAIL  |cli| src/errors/exitCode.test.ts
Error: Cannot find module './index.js' imported from .../exitCode.test.ts
```

The implementation (`errors/index.ts`, `errors/exitCode.ts`) was then written to make the 16 tests pass:

```text
 Test Files  1 passed (1)
      Tests  16 passed (16)
```

**GREEN commit:** ✅ `3b826e9` — `feat(7-1): exit-code mapper + CLI error classes + manifest stubs (TDD GREEN)`

**REFACTOR commit:** ⏭️ Not needed — `mapErrorToExitCode` is 50 LOC, well under the threshold for extracting a `pickHighestPriority` helper.

**Recommendation for future plans:** Either disable typecheck for test-only commits in the pre-commit hook, or accept that RED+GREEN will combine into a single commit when the test imports modules-not-yet-shipped. The latter preserves the discipline (test-first thinking, observed RED locally) without fighting the hook infrastructure.

## Verification Results

| Check                                                          | Result          |
| -------------------------------------------------------------- | --------------- |
| `pnpm --filter designspec test --run`                          | ✅ 23/23 pass    |
| `pnpm --filter designspec typecheck`                           | ✅ pass          |
| `pnpm --filter designspec build`                               | ✅ pass (dual ESM+CJS for cli entry) |
| `pnpm test --run` (full workspace, 58 files)                   | ✅ 479/479 pass  |
| `dist/cli.mjs` + `dist/cli.cjs` + `dist/cli.d.mts` + `dist/cli.d.cts` exist | ✅ all 4 present |
| `dist/index.mjs` reflects new public surface                   | ✅ (1.43 KB, includes defineConfig + transforms) |
| Phase 4 D4-22 drift test (3 runtime + 3 type)                  | ✅ 8/8 pass      |
| Phase 6 D6-25 drift test (3 runtime + 2 type)                  | ✅ 9/9 pass      |
| Phase 7 D7-30 drift test (2 runtime + 5 type)                  | ✅ 7/7 pass      |
| `grep -c "process.exit(" packages/cli/src/runCli.ts`           | ✅ 0 (no actual call; only doc text) |
| `grep -c "exitOverride" packages/cli/src/runCli.ts`            | ✅ 2 (docstring + the call itself) |

## Self-Check: PASSED

**Files created (verified present):**
- `packages/cli/src/errors/index.ts` ✅
- `packages/cli/src/errors/exitCode.ts` ✅
- `packages/cli/src/errors/exitCode.test.ts` ✅
- `packages/cli/src/manifest/schema.ts` ✅
- `packages/cli/src/runCli.ts` ✅
- `packages/cli/src/cli.ts` ✅
- `packages/cli/tests/helpers/runCli.ts` ✅
- `packages/cli/tests/helpers/silentLogger.ts` ✅
- `packages/cli/tests/public-surface.test.ts` ✅

**Files removed (verified absent):**
- `packages/cli/tests/smoke.test.ts` ✅

**Commits exist:**
- `eddca93` (Task 1) ✅
- `3b826e9` (Task 2 RED+GREEN) ✅
- `6ac66ef` (Task 3) ✅

## Foundation Ready for Wave 1

Every Wave 1 plan can now:

```ts
// Plan 07-02 — config loader
import { ConfigNotFoundError, ConfigLoadError, ConfigValidationError } from '../errors/index.js'

// Plan 07-03 — init command
import { buildProgram } from '../runCli.js'
import { runCli } from '../tests/helpers/runCli.js'  // for tests

// Plan 07-04 — pull command
import type { ChangeManifest } from '../manifest/schema.js'  // type imports work; Plan 04 ships runtime
import { mapErrorToExitCode } from '../errors/exitCode.js'

// Plan 07-05 — validate command
import { silentLogger } from '../../tests/helpers/silentLogger.js'  // for tests
```
