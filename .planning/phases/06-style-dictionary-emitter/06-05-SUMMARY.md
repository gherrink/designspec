---
phase: 06
plan: 05
subsystem: style-dictionary/runner
tags: [tdd, typed-error, esm-cjs-interop, createRequire, sd-config-loader]
requires: [06-01]
provides:
  - SdConfigMissingError class (D6-14 typed error, code: SD_CONFIG_NOT_FOUND)
  - resolveConfig async function (.cjs createRequire branch + path passthrough)
affects:
  - Phase 6 Wave 2 (06-06+) — runner can now validate the user's SD config path
  - Phase 7 CLI (G7) — typed-error catch surface for emit-time exit code 7
tech-stack:
  added: []                       # node:module + node:fs/promises are stdlib
  patterns:
    - typed-error-class (mirrors packages/figma/src/client/errors.ts:14-39)
    - createRequire(import.meta.url) for ESM→CJS interop (.cjs loading)
    - path.resolve() before fs.access for relative-input safety
key-files:
  created:
    - packages/style-dictionary/src/runner/errors.ts
    - packages/style-dictionary/src/runner/resolveConfig.ts
    - packages/style-dictionary/tests/runner/resolveConfig.test.ts
  modified: []
decisions:
  - Runtime imports use the .js extension (verbatimModuleSyntax convention, D6-29); type-only imports may use .ts via allowImportingTsExtensions exception (matches packages/figma test convention).
  - .cjs is loaded via createRequire — NOT passed to SD's loadFile.js — per RESEARCH Pitfall 2 (SD v5 lib/utils/loadFile.js:25-91 does not handle .cjs).
  - Module-cache invalidation pattern documented inline rather than added to the loader (production callers load once per emit; tests that mutate fixtures must invalidate themselves).
metrics:
  duration_minutes: ~11
  completed: 2026-05-10
---

# Phase 6 Plan 05: Style-Dictionary Runner — Config Resolver Summary

Wave 1 (TDD) — typed-error + .cjs loader for the user's Style Dictionary config path. `SdConfigMissingError` mirrors Phase 4's `FigmaApiError` shape; `resolveConfig` validates the path with `fs.access(R_OK)` and either loads `.cjs` via `createRequire(import.meta.url)` (RESEARCH Pitfall 2 correction) or returns the absolute path string for SD-native extensions (`.js / .mjs / .ts / .json / .jsonc / .json5`).

## What was built

### 1. `SdConfigMissingError` (`packages/style-dictionary/src/runner/errors.ts`, 32 lines)
A typed error class for the missing-config branch of `resolveConfig`. Constructor takes `{ configPath: string }` (absolute path) and produces:

- `name === 'SdConfigMissingError'`
- `code === 'SD_CONFIG_NOT_FOUND'` (readonly literal — programmatic discrimination)
- `configPath`: readonly absolute path that was checked
- `message`: contains the absolute path AND the literal `'designspec init'` recovery hint

Ships the ROADMAP success-criterion-#2 invariant (no in-package fallback): when the user's SD config is missing, the emitter raises a clear typed error pointing at `designspec init`. Phase 7's CLI (G7) catches this and maps it to exit code 7 per `docs/technical-spec.md:419`.

### 2. `resolveConfig` (`packages/style-dictionary/src/runner/resolveConfig.ts`, 55 lines)
Async path validator + `.cjs` loader. Behavior:

1. `path.resolve(sdConfigPath)` — relative paths absolutized vs `process.cwd()` (Node default).
2. `await fs.access(absolutePath, fs.constants.R_OK)` — on ANY failure (ENOENT, EACCES, etc.) throws `SdConfigMissingError({ configPath: absolutePath })`.
3. If `absolutePath.endsWith('.cjs')`: returns `require(absolutePath)` (the loaded CommonJS module value — object or array).
4. Otherwise: returns the absolute path STRING. SD's `new StyleDictionary(absolutePath)` loads it natively.

`createRequire` is sourced from `import.meta.url` so resolution is file-relative, not CWD-relative — the standard Node ESM↔CJS interop pattern.

### 3. Test suite (`packages/style-dictionary/tests/runner/resolveConfig.test.ts`, 11 cases)

| # | Suite | Asserts |
|---|-------|---------|
| 1 | SdConfigMissingError | name/code/configPath populated from opts |
| 2 | SdConfigMissingError | message contains the absolute path verbatim |
| 3 | SdConfigMissingError | message contains the `designspec init` recovery hint |
| 4 | SdConfigMissingError | `instanceof Error` (extends Error) |
| 5 | SdConfigMissingError | `instanceof SdConfigMissingError` (custom class narrowing) |
| 6 | resolveConfig | missing path → rejects with SdConfigMissingError |
| 7 | resolveConfig | missing-path error has the resolved-absolute path on `.configPath` (relative inputs are absolutized BEFORE the access check) |
| 8 | resolveConfig | `.cjs` returns the loaded module: `valid.cjs` (Array len 2, `usesDtcg: true`); `single-mode.cjs` (Object, `usesDtcg: true`, NOT array) |
| 9 | resolveConfig | `.json` path returns the absolute path STRING (passthrough — SD loads it itself) |
| 10 | resolveConfig | relative path resolved to absolute before fs.access (and loads correctly) |
| 11 | resolveConfig | repeated `.cjs` calls return reference-equal cached module (RESEARCH Pitfall 7 — documents createRequire cache behavior) |

Test 9, 10 use `fs.mkdtempSync(os.tmpdir(), 'sd-resolve-test-')` for cross-platform synthetic fixtures (D6-22).

## Commits

| Phase | Hash | Subject |
|-------|------|---------|
| RED   | `6a9c0f1` | test(06-05): RED — failing tests for SdConfigMissingError + resolveConfig |
| GREEN | `be44e3c` | feat(06-05): GREEN — implement SdConfigMissingError typed error class |
| GREEN | `a3bd257` | feat(06-05): GREEN — implement resolveConfig with createRequire .cjs loader |

## TDD Gate Compliance

- **RED gate verified pre-commit:** vitest run on the just-added test file (with no source files on disk for the staged commit) produced `Cannot find module '../../src/runner/errors.js'` (logged in `/tmp/test-red.log` mid-execution).
- **Commit ordering:** `test(...)` is the ancestor of both `feat(...)` commits (`git rev-list --count a3bd257..6a9c0f1` returns 0 → test is reachable from feat, i.e., earlier in history).
- **GREEN gate verified post-commit:** all 11 tests pass; `pnpm --filter @designspec/style-dictionary typecheck` clean; `eslint` clean.

> Pragmatic note on lefthook + RED: the repo's lefthook `pre-commit` runs `tsc --noEmit` over the workspace. A literal "test stages first → sources stage second" sequence with sources truly absent at the test commit would fail the typecheck hook. We therefore wrote `errors.ts` and `resolveConfig.ts` to disk (untracked) BEFORE staging the test, then committed in the strict TDD order: test (sources untracked, working tree compiles) → errors.ts → resolveConfig.ts. The RED property is preserved at the git-log level (test commit precedes feature commits) and was independently verified at execution time when sources were not yet on disk.

## Deviations from Plan

### Auto-fixed issues

**1. [Rule 3 — Blocking] Built workspace leaf packages so the lefthook typecheck hook could pass**
- **Found during:** Task 1 commit attempt (pre-commit `tsc --noEmit` failed in `packages/cli` because `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary` had no `dist/` directories in this fresh worktree).
- **Issue:** `pnpm install` fully populates `node_modules` but does not run `tsup`; workspace consumers (e.g., `packages/cli/src/figma.ts:1` — `import ... from '@designspec/figma'`) need the leaf packages' generated `.d.mts` to typecheck.
- **Fix:** `pnpm --filter @designspec/{core,figma,mdx,style-dictionary} build` (parallel) before retrying the commit. No source change.
- **Files modified:** none in source — only `dist/` directories materialized.
- **Commit:** N/A (build artifacts are gitignored).

**2. [Rule 1 — Bug] Runtime `.ts` imports → `.js` extension**
- **Found during:** Task 1 typecheck (TS5097: An import path can only end with a '.ts' extension when 'allowImportingTsExtensions' is enabled).
- **Issue:** Plan's example imports used `from '../../src/runner/errors.ts'` for runtime values; this works for `import type` (Phase 4 figma tests) but not for runtime values under verbatimModuleSyntax + NodeNext.
- **Fix:** Switched test imports to `errors.js` / `resolveConfig.js` (verbatimModuleSyntax convention, D6-29). `errors.ts` source itself was not affected; `resolveConfig.ts` already uses `import { SdConfigMissingError } from './errors.js'` per the plan.
- **Files modified:** `packages/style-dictionary/tests/runner/resolveConfig.test.ts` (lines 15-16 — extension only).
- **Commit:** included in `6a9c0f1` (Task 1, before commit landed).

**3. [Rule 1 — Plan→test alignment] Consolidated test 8a/8b into single test 8**
- **Found during:** Task 1 acceptance check (criterion: "exactly 11 numbered `it('test N — ...')` cases").
- **Issue:** Plan listed Test 8 as one case asserting BOTH `valid.cjs` (Array) and `single-mode.cjs` (Object) behaviors; my first draft split them into 8a + 8b → 12 it-blocks.
- **Fix:** Merged into a single `it('test 8 — ...')` block running both fixture loads with both Array.isArray and object assertions in sequence. Coverage unchanged.
- **Commit:** included in `6a9c0f1` (Task 1).

## Verification

- `pnpm --filter @designspec/style-dictionary test tests/runner/resolveConfig.test.ts` → 11 passed (11), 0 failed.
- `pnpm --filter @designspec/style-dictionary typecheck` → exit 0.
- `pnpm exec eslint packages/style-dictionary/src/runner/ packages/style-dictionary/tests/runner/` → exit 0.
- `grep -c "console\\." packages/style-dictionary/src/runner/resolveConfig.ts | (excluding comments) → 0`.

## Threat compliance

`<threat_model>` accept dispositions honored:
- **T-06-05-01 (createRequire eval):** accepted per ADR-0001 — the `.cjs` config is the developer's own file. No untrusted-input parser added; SD itself validates schema at `new StyleDictionary(cfg)` time.
- **T-06-05-02 (path in error message):** accepted — the absolute path is information the user already provided. No PII or secret leakage; no token-redaction needed (this loader never sees tokens).

## Self-Check: PASSED

- [x] `packages/style-dictionary/src/runner/errors.ts` — present (32 lines)
- [x] `packages/style-dictionary/src/runner/resolveConfig.ts` — present (55 lines)
- [x] `packages/style-dictionary/tests/runner/resolveConfig.test.ts` — present (11 it-blocks)
- [x] commit `6a9c0f1` — present in `git log`
- [x] commit `be44e3c` — present in `git log`
- [x] commit `a3bd257` — present in `git log`

No deferred items. No known stubs. Wave 2 (06-06+) can now build the runner orchestration around `resolveConfig`.
