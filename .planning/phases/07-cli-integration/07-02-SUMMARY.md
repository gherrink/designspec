---
phase: 7
plan: 2
subsystem: cli-integration
tags: [cli, config, jiti, tdd, error-handling]
dependency_graph:
  requires:
    - "@designspec/core (validateConfig, defineConfig, Config, ResolvedConfig — Phase 2 D2-09 / D2-15 / D2-17)"
    - "packages/cli/src/errors/index.ts (ConfigNotFoundError, ConfigLoadError, ConfigValidationError — Plan 07-01)"
    - "jiti ^2.7.0 (in-process TS/ESM/CJS loader — D7-08)"
  provides:
    - "loadConfig({ cwd, configOverride? }): Promise<{ config, configPath, configDir }> — public surface for Plans 03/04/05"
    - "resolveConfig(config, configDir): ResolvedConfig & { outDir: string } — pure transform"
    - "LoadConfigOptions, LoadedConfig — public types"
  affects:
    - "Plans 07-03 (init), 07-04 (pull), 07-05 (validate) — every CLI command will call loadConfig first"
tech_stack:
  added:
    - "jiti v2.7.0 — already installed in Plan 07-01; first runtime use here"
  patterns:
    - "Walk-up ancestor search with `.git/` boundary (D7-09 step 1)"
    - "Symlink fixtures into tmpDir to preserve workspace package resolution (RESEARCH Pitfall 4 mitigation)"
    - "Wrap-and-rethrow at trust boundary (Pitfall 1: plain Error → ConfigValidationError)"
    - "Type narrowing at the boundary (`ResolvedConfig & { outDir: string }`)"
key_files:
  created:
    - "packages/cli/src/config/loadConfig.ts"
    - "packages/cli/src/config/resolveConfig.ts"
    - "packages/cli/src/config/loadConfig.test.ts"
    - "packages/cli/tests/fixtures/configs/valid-minimal.config.ts"
    - "packages/cli/tests/fixtures/configs/invalid-missing-source.config.ts"
    - "packages/cli/tests/fixtures/configs/with-relative-outDir.config.ts"
  modified: []
decisions:
  - "Combined RED+GREEN into a single commit (precedent: Plan 07-01) — lefthook's pre-commit `tsc --noEmit` rejects RED-only commits where tests import not-yet-exported modules."
  - "Tests **symlink** fixtures into tmpDir (NOT copy) so jiti resolves @designspec/core from the symlink's realpath inside the workspace (Pitfall 4)."
  - "`LoadedConfig.config` is typed `ResolvedConfig & { outDir: string }` — narrowed at the CLI boundary so downstream Plans 03/04/05 do not non-null-assert. Upstream `@designspec/core`'s `Config.outDir?: string` (and its `ResolvedConfig extends Config`) stays unchanged per the plan's 'DO NOT modify' interface comment."
  - "findConfig walks up checking ALL extensions per directory level before ascending (.ts → .js → .mjs → .cjs); `.git/` boundary is checked AFTER the FILENAMES loop so a config in the same dir as `.git/` still resolves."
metrics:
  duration: "~10 minutes"
  completed_date: "2026-05-10"
---

# Phase 7 Plan 2: TDD Config Loader (loadConfig + resolveConfig) Summary

`loadConfig` walks up from a caller-supplied `cwd` to find the user's `designspec.config.{ts,js,mjs,cjs}`, loads it in-process via jiti v2, validates the default export through `@designspec/core`'s `validateConfig`, and produces a `ResolvedConfig` with absolute paths — wrapping every failure mode in CLI-local typed errors (`ConfigNotFoundError`, `ConfigLoadError`, `ConfigValidationError`) so the Plan 01 exit-code mapper reaches priority 5 cleanly.

## Tasks

### Task 1 — TDD loadConfig + resolveConfig (commit `a40a45e`)

**Files:**
- `packages/cli/src/config/loadConfig.ts` — public surface (`loadConfig`, `LoadConfigOptions`, `LoadedConfig`).
- `packages/cli/src/config/resolveConfig.ts` — pure transform; outDir absolute-vs-relative resolution.
- `packages/cli/src/config/loadConfig.test.ts` — 12 `it('test N — …')` blocks covering walk-up, override, missing-config, syntax-error, validation-failure, extension-priority, abs/rel/missing outDir, and `.git/` boundary stop.
- `packages/cli/tests/fixtures/configs/valid-minimal.config.ts` — happy-path fixture using `defineConfig`.
- `packages/cli/tests/fixtures/configs/invalid-missing-source.config.ts` — deliberately missing `source`; exercises validateConfig throw path.
- `packages/cli/tests/fixtures/configs/with-relative-outDir.config.ts` — `outDir: './specs'`; exercises D2-15 invariant.

**Verification:** `cd packages/cli && pnpm vitest run src/config/loadConfig.test.ts` → 12/12 PASS. Full CLI suite: 35/35. Repo-wide typecheck (`pnpm -r typecheck`): clean across all 5 packages.

## Final loadConfig signature

```ts
export interface LoadConfigOptions {
  /** Caller-supplied cwd; pass `process.cwd()` from the CLI entry point. */
  cwd: string
  /** `--config <path>` override. Absolute used verbatim; relative resolved against cwd. */
  configOverride?: string
}

export interface LoadedConfig {
  /** Validated + path-resolved configuration. `outDir` narrowed to required-string. */
  config: ResolvedConfig & { outDir: string }
  /** Absolute path to the resolved config file. */
  configPath: string
  /** Absolute path to the directory containing the config file. */
  configDir: string
}

export async function loadConfig(opts: LoadConfigOptions): Promise<LoadedConfig>
```

The `outDir` narrowing in `LoadedConfig.config` is a deliberate boundary refinement: `loadConfig` always sets `outDir` (defaults to `configDir` when the user omits it), so Plans 03/04/05 can read `result.config.outDir` directly without `?.` or `!`. Upstream `@designspec/core` types remain unchanged per the plan's "DO NOT modify" instruction.

## Walk-up termination behavior

Two stop conditions, evaluated in order at every directory level after the FILENAMES probe:

1. **Git root marker** (`.git/` directory present in `dir`) — Test 12 exercises this with a nested layout: `tmpDir/designspec.config.ts` + `tmpDir/inner/.git/` + `cwd = tmpDir/inner/sub`. The walk-up stops at `tmpDir/inner` (its `.git/`) and **does not** ascend to find the outer config — proving the project-boundary guarantee.
2. **Filesystem root** (`path.dirname(dir) === dir`) — Test 1 exercises this implicitly: tmpDir has only `.git/`, so the first iteration probes the filenames, finds none, sees the `.git/` marker, and throws. (A separate test that disables the git marker would hit the filesystem-root branch; not part of this plan's RED list because the public observable is identical — `ConfigNotFoundError`.)

Tests 2, 3, 5, 8, 9, 10, 11 implicitly verify the FILENAMES probe runs **before** the boundary check at the same level — a config sitting next to `.git/` is still resolved (which is the common project-root case).

## jiti v2 + `createJiti(import.meta.url)` behavior verified

- jiti v2.7.0 (already in `packages/cli/package.json` deps from Plan 07-01) loads `.ts`, `.js`, and inline malformed content (Test 6) uniformly through the same `await jiti.import(absolutePath)` call.
- `createJiti(import.meta.url)` is constructed per call (not module-level) so each invocation gets a fresh instance — no cache leakage between unrelated CLI runs. Per Pitfall 9, the per-`createJiti` cache is keyed by absolute path, and tests use a fresh `tmpDir` per `beforeEach`, so cache hits never cross test boundaries.
- **Symlink resolution** (Pitfall 4 mitigation): Tests symlink fixtures from `tests/fixtures/configs/*.config.ts` into `tmpDir`; Node's NodeNext loader follows the symlink to its realpath (inside the workspace), and resolution of `import { defineConfig } from '@designspec/core'` walks up from the realpath to find the workspace's `node_modules/@designspec/core`. Verified by Tests 2, 3, 5, 8, 9, 10 all loading the symlinked valid-minimal/with-relative-outDir fixtures successfully.

## Pitfall 1 mitigation (validateConfig throws plain Error)

`@designspec/core`'s `validateConfig` throws `new Error('Invalid Config:\n<prettifiedZod>')` — a plain `Error`, **not** a `ZodError`. The CLI's loader wraps that throw in a `ConfigValidationError`:

```ts
try {
  validated = validateConfig(mod.default)
}
catch (err) {
  throw new ConfigValidationError(configPath, err as Error)
}
```

This guarantees:
- The exit-code mapper (`packages/cli/src/errors/exitCode.ts`) sees `instanceof ConfigValidationError` and returns priority 5 (config) — never priority 1 (generic).
- Test 7 asserts `err instanceof ConfigValidationError`, `err.configPath === <symlinked-path>`, and `err.cause.message` starts with `"Invalid Config:"` — all three contracts.

`grep -c "instanceof ZodError" packages/cli/src/config/loadConfig.ts` returns `0` (acceptance criterion).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Type narrowing for `outDir` at the CLI boundary**
- **Found during:** Task 1 typecheck after first GREEN pass.
- **Issue:** `@designspec/core`'s `ResolvedConfig` extends `Config` without overriding `outDir`, so `outDir` stays `string | undefined` at the type level even though Phase 2 D2-15 documents it as always-absolute. Tests 9 and 10 fail with TS2345 because `path.isAbsolute(config.outDir)` rejects `undefined`.
- **Fix:** Narrowed `LoadedConfig.config` to `ResolvedConfig & { outDir: string }` and `resolveConfig`'s return to the same. Upstream `@designspec/core` is **not** touched per the plan's "DO NOT modify" instruction; the refinement lives at the CLI's trust boundary, where the runtime invariant becomes a type-level guarantee for downstream Plans 03/04/05.
- **Files modified:** `packages/cli/src/config/loadConfig.ts`, `packages/cli/src/config/resolveConfig.ts`.
- **Commit:** `a40a45e` (same commit as the initial implementation).

**2. [Rule 3 — Blocking] Lint sort-imports auto-fix**
- **Found during:** Post-implementation `eslint` run.
- **Issue:** `perfectionist/sort-imports` (antfu config) flagged 5 import-order issues across loadConfig.ts, resolveConfig.ts, and the two valid fixtures (type-only imports needed to be hoisted above runtime imports).
- **Fix:** `pnpm exec eslint --fix` reordered cleanly with no semantic change.
- **Files modified:** `packages/cli/src/config/loadConfig.ts`, `packages/cli/src/config/resolveConfig.ts`, `packages/cli/tests/fixtures/configs/valid-minimal.config.ts`, `packages/cli/tests/fixtures/configs/with-relative-outDir.config.ts`.
- **Commit:** `a40a45e`.

### Plan adjustments (no rule trigger — clarifications, not deviations)

- **Fixture import strategy:** The plan's REFACTOR note correctly identifies that fixtures `import { defineConfig } from '@designspec/core'` and that jiti resolves from the fixture's location. The plan's `copyFixture` helper (in the action sketch) would defeat that — copying breaks the realpath link to the workspace. Tests use `fs.symlinkSync` instead; Node follows the symlink to realpath, preserving package resolution. Behavior matches the plan's stated intent; only the helper differs.
- **Test 11 (absolute outDir):** Used an inline `fs.writeFileSync` config (no `@designspec/core` import) instead of a fixture, because the test only needs to verify pass-through of an absolute path through `resolveConfig` — adding a 4th fixture would be overkill.

## Acceptance criteria check

| Criterion | Status |
|-----------|--------|
| 12+ `it(` blocks in `loadConfig.test.ts` | ✓ (12) |
| `export async function loadConfig` in `loadConfig.ts` | ✓ |
| `import { createJiti } from 'jiti'` in `loadConfig.ts` | ✓ |
| `import { validateConfig } from '@designspec/core'` in `loadConfig.ts` | ✓ |
| `throw new ConfigNotFoundError` substring | ✓ (3 occurrences) |
| `throw new ConfigLoadError` substring | ✓ |
| `throw new ConfigValidationError` substring | ✓ |
| `export function resolveConfig` in `resolveConfig.ts` | ✓ |
| `pnpm --filter designspec test src/config/loadConfig.test.ts --run` exits 0 | ✓ (12/12 pass) |
| All 3 fixture files exist | ✓ |
| `grep -c "instanceof ZodError" loadConfig.ts` equals 0 (Pitfall 1) | ✓ (0) |

## Threat surface scan

No new threat surface introduced beyond the plan's threat register (T-7-03, T-7-04). The walk-up boundary is exercised by Test 12; the error messages embed `configPath` only (no env-var leakage).

## Commit Hashes

| Task | Description | Commit | Files |
|------|-------------|--------|-------|
| 1 | TDD loadConfig + resolveConfig (RED+GREEN combined) | `a40a45e` | 6 created |

## Self-Check: PASSED

- File `packages/cli/src/config/loadConfig.ts` — FOUND
- File `packages/cli/src/config/resolveConfig.ts` — FOUND
- File `packages/cli/src/config/loadConfig.test.ts` — FOUND
- File `packages/cli/tests/fixtures/configs/valid-minimal.config.ts` — FOUND
- File `packages/cli/tests/fixtures/configs/invalid-missing-source.config.ts` — FOUND
- File `packages/cli/tests/fixtures/configs/with-relative-outDir.config.ts` — FOUND
- Commit `a40a45e` — FOUND in `git log`
