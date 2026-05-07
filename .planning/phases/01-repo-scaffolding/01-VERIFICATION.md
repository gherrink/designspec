---
phase: 01-repo-scaffolding
status: human_needed
verified: 2026-05-07
must_have_score: 4/4
human_verification:
  - test: "GitHub Actions matrix green on first PR"
    expected: "All 6 cells (ubuntu-latest, macos-latest, windows-latest × Node 22, 24) pass lint → typecheck → build → check-dist → test"
    why_human: "macOS and Windows runners cannot be exercised locally on a Linux dev machine; only GitHub Actions can confirm cross-platform portability. This is the structural validation for SC#1 (CI matrix) and the only remaining piece of REQ-non-functional portability that local checks cannot cover."
  - test: "Lefthook pre-commit hook activates on a fresh clone (Windows + Unix)"
    expected: "After `git clone` + `pnpm install`, `.git/hooks/pre-commit` becomes a lefthook shim (verified by `grep lefthook .git/hooks/pre-commit`); editing a TS source file and `git commit` runs both jobs (lint-staged + typecheck) without errors"
    why_human: "The current worktree was bootstrapped with `lefthook install --force` to honour the harness's pre-set `core.hooksPath`. A fresh clone runs `prepare` → `lefthook install` (no `--force`); cross-platform Windows shell semantics for the pnpm-based hook are not exercisable on Linux. Both the lefthook shim and the live invocation behave correctly here (pre-commit ran cleanly with `pnpm exec lefthook run pre-commit`), but the fresh-clone activation path on Windows specifically remains unverified."
  - test: "`pnpm changeset` interactive prompt"
    expected: "Running `pnpm changeset` opens an editor and writes a `.changeset/<random-slug>.md` file once the maintainer answers the prompts"
    why_human: "Changesets is fully wired (`.changeset/config.json` declares `fixed` group of 5 packages; `pnpm exec changeset --version` returns 2.31.0; `pnpm exec changeset status` exits 0); the interactive prompt itself can only be exercised by a human."
  - test: "Release workflow remains inert (no publish) when `NPM_TOKEN` is absent"
    expected: "On the first push to `main` after merge, the `Release` workflow runs but only opens a 'Version Packages' PR; the `publish:` step does not execute because the input is commented out (line 44 of release.yml)"
    why_human: "The release workflow's behaviour is observable only by triggering a push-to-main event and observing GitHub Actions; cannot be tested locally without the GitHub event."
---

# Phase 1: Repo Scaffolding — Verification Report

**Phase Goal:** A working pnpm workspace with the five package directories in place, lint/typecheck/tests running locally and in CI on Node 22 + 24, changesets configured for synchronized fixed-versioning releases, and the legal/foundational documents committed.

**Verified:** 2026-05-07
**Status:** human_needed
**Re-verification:** No — initial verification.

The phase goal is achieved at the codebase level: every observable truth that can be checked from a Linux dev machine passes. The remaining gates (cross-platform CI matrix, fresh-clone hook activation, interactive `pnpm changeset` prompt, push-to-main release-workflow inertness) are explicitly listed as Manual-Only Verifications in `01-VALIDATION.md` and require human observation on GitHub.

## Goal Achievement

### Phase 1 Success Criteria (from ROADMAP, lines 26–35)

| #   | Success Criterion                                                                                                                                                              | Status                | Evidence                                                                                                                                                                                                                                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | `pnpm install` from a clean checkout succeeds; `pnpm lint`, `pnpm typecheck`, `pnpm test` all run on macOS/Linux/Windows on Node 22 + 24 (CI matrix).                          | PARTIAL (Linux green; macOS+Windows pending CI) | Local Linux: `pnpm install --frozen-lockfile` exits 0; `pnpm lint` exits 0 ("ESLint: No issues found"); `pnpm -r typecheck` exits 0 (5/5 packages); `pnpm test` exits 0 (5/5 smoke tests pass); `pnpm -r build` + `node scripts/check-dist.mjs` exit 0 (all 32 dist files present). CI matrix `[ubuntu-latest, macos-latest, windows-latest] × [22, 24]` is wired in `.github/workflows/ci.yml` lines 20–21. macOS/Windows green: HUMAN. |
| 2   | Five packages with valid package.json; ADR-0007 dependency direction; tsup produces ESM + CJS + .d.mts + .d.cts.                                                              | VERIFIED              | All 5 packages exist (`packages/{core,figma,mdx,style-dictionary,cli}`). Dependency direction confirmed via `jq`: core has zero internal deps; figma/mdx/style-dictionary each declare `"@designspec/core": "workspace:*"`; cli declares all four `@designspec/*` workspace deps. All 5 packages emit `dist/index.{mjs,cjs,d.mts,d.cts}`; CLI additionally emits 12 subpath files for `./figma`, `./mdx`, `./style-dictionary`. Zero flat `.d.ts` files (Pitfall 1 protected). The dist contract is satisfied via `tsup` + `scripts/post-build.mjs` rename (deviation documented in 01-03-SUMMARY). |
| 3   | LICENSE (MIT), README.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md committed; changesets in fixed-versioning mode with all 5 packages.                                              | VERIFIED              | `LICENSE` first line is `MIT License`; contains `Copyright (c) 2026 gherrink`. `README.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` (Contributor Covenant version 2.1) all present. `.changeset/config.json` `fixed[0]` is exactly `["@designspec/core", "@designspec/figma", "@designspec/mdx", "@designspec/style-dictionary", "designspec"]` — length 5, includes both `@designspec/core` and `designspec`. `access: "public"`, `baseBranch: "main"`, `commit: false`, `bumpVersionsWithWorkspaceProtocolOnly: true`. |
| 4   | `@antfu/eslint-config` flat config governs lint and formatting (no separate Prettier); Biome note documented as future revisit candidate.                                      | VERIFIED              | `eslint.config.mjs` imports from `@antfu/eslint-config`, applies `type: 'lib'`, `typescript: true`, `vue: false`, `react: false`. No Prettier config files at root (`.prettierrc`, `.prettierrc.json`, `prettier.config.js` all absent). Eslint config does NOT mention "biome" (case-insensitive). `CONTRIBUTING.md` line 63 contains the Biome-future-revisit note (D1-18 honoured: note in CONTRIBUTING.md, NOT in eslint.config.mjs). |

**Score: 4/4 success criteria verified at the codebase level.** SC#1 has a deferred-to-human portion (macOS+Windows on CI) per VALIDATION.md "Manual-Only Verifications".

### Phase Requirements

| Requirement        | Description                                                                                                                                       | Status   | Evidence                                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| REQ-non-functional | CI / portability / determinism gates established at Phase 1 (runtime guarantees accrue across later phases).                                     | SATISFIED | CI workflow exists with the 6-cell matrix; `.gitattributes` enforces LF EOL; `engine-strict=true` in `.npmrc`; `engines.node: ">=22"` on every package; `pnpm-lock.yaml` is in sync (`pnpm install --frozen-lockfile` exits 0). Cross-platform observable runs (REQ-non-functional portability) await first PR — human-verification item. |

## Truth-Check Script Results

Ran the verification context's truth-check script (with workarounds for shell-output filtering on `head`):

```
=== SC#1 (workspace install + checks) ===
install: OK            (pnpm install --frozen-lockfile exits 0)
lint: OK               (pnpm lint exits 0)
typecheck: OK          (pnpm -r typecheck — 5/5 packages green)
build: OK              (pnpm -r build — 5/5 packages produce dist)
dist contract: OK      (node scripts/check-dist.mjs prints "All packages emitted expected dist files.")
test: OK               (pnpm test — 5 passed (5))
test:live: OK          (pnpm test:live — No test files found, exiting with code 0)

=== SC#2 (5 packages valid + dependency direction + tsup dual emit) ===
packages/core: exists
packages/figma: exists
packages/mdx: exists
packages/style-dictionary: exists
packages/cli: exists
core internal deps: 0 (OK)
figma → core: OK
mdx → core: OK
style-dictionary → core: OK
cli → core: OK
cli → figma: OK
cli → mdx: OK
cli → style-dictionary: OK
packages/{core,figma,mdx,style-dictionary,cli}/dist/index.{mjs,cjs,d.mts,d.cts}: all OK (20/20)

=== SC#3 (foundational docs + changesets fixed mode) ===
LICENSE first line "MIT License": OK    (verified via awk 'NR==1' since head is RTK-filtered)
LICENSE 2026 gherrink copyright: OK
README.md: OK
CONTRIBUTING.md: OK
CoC 2.1: OK
changesets fixed mode 5 pkgs: OK

=== SC#4 (antfu eslint, no Prettier, Biome note in CONTRIBUTING) ===
antfu config: OK
no Prettier config: OK
no Biome note in eslint.config.mjs: OK
Biome note in CONTRIBUTING.md: OK (D1-18)

=== Additional sanity: GH Actions workflows wired ===
ci.yml: OK
pnpm/action-setup@v6 (NOT corepack): OK
matrix node: [22, 24]: OK     (file uses `node:` matrix key, not `node-version:`; reference to ${{ matrix.node }} in setup-node)
release.yml inert (no active publish): OK   (only commented `# publish: pnpm release` exists at line 44)
CODEOWNERS: OK

=== Pre-commit hook gating ===
pnpm exec lefthook run pre-commit: exit 0 (both jobs ran; skipped because no staged files)
.git/hooks/pre-commit: exists, executable, contains "lefthook" (lefthook shim)

=== .gitattributes for cross-platform EOL (research A9) ===
.gitattributes: OK   (contains "* text=auto eol=lf")

=== Engines and packageManager pins ===
packageManager pnpm@10.33.4: OK
engines.node >=22 (root): OK
engines.node >=22 (core, figma, mdx, style-dictionary, cli): all OK
```

## Required Artifacts (per-plan must_haves)

| Artifact                                                  | Expected                                              | Status     | Details                                                                                          |
| --------------------------------------------------------- | ----------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------ |
| `package.json`                                            | Root manifest, packageManager, engines, scripts       | VERIFIED   | `pnpm@10.33.4`, `engines.node: ">=22"`, `private: true`, `type: "module"`, all scripts present. |
| `pnpm-workspace.yaml`                                     | `packages/*` glob                                     | VERIFIED   | 27 bytes; `packages: - 'packages/*'`.                                                           |
| `.npmrc`                                                  | `engine-strict=true`                                   | VERIFIED   | Single line.                                                                                     |
| `.nvmrc`                                                  | `22`                                                   | VERIFIED   | 3 bytes.                                                                                         |
| `.gitattributes`                                          | LF normalization                                      | VERIFIED   | `* text=auto eol=lf`, `*.bat eol=crlf`, `*.cmd eol=crlf`.                                       |
| `.gitignore`                                              | Standard Node + monorepo                              | VERIFIED   | Includes `node_modules`, `dist`, `coverage`, `.changeset/*.md` with `!.changeset/{README.md,config.json}` negations. |
| `pnpm-lock.yaml`                                          | In sync with package.json                             | VERIFIED   | `pnpm install --frozen-lockfile` exits 0 idempotently.                                          |
| `tsconfig.base.json`                                      | NodeNext + strict + dts-emit-off                      | VERIFIED   | `module: NodeNext`, `moduleResolution: NodeNext`, `target: ES2022`, `strict: true`, `noUncheckedIndexedAccess: true`, `verbatimModuleSyntax: true`, `declaration: false`. |
| `packages/{core,figma,mdx,style-dictionary,cli}/package.json` | Types-first exports, files, sideEffects:false, engines:>=22 | VERIFIED   | All 5 manifests valid; CLI has `bin: { designspec: "./bin/designspec.mjs" }` and 4 subpath exports. |
| `packages/<name>/tsconfig.json`                           | Extends `../../tsconfig.base.json`                    | VERIFIED   | All 5 extend the base.                                                                           |
| `packages/<name>/tsup.config.ts`                          | `outExtension` callback, dts:true, dual format         | VERIFIED   | All 5 configs include the `outExtension` callback (the actual `.d.mts` rename happens in `scripts/post-build.mjs` per Plan 01-03 deviation). |
| `packages/<name>/src/index.ts`                            | Placeholder constant                                  | VERIFIED   | `__designspec_<name>_placeholder = 'phase-1-scaffold'` for all 5 packages (smoke tests assert the value). |
| `packages/cli/src/{figma,mdx,style-dictionary}.ts`        | Subpath re-exports                                    | VERIFIED   | Three `export * from '@designspec/<name>'` files.                                                |
| `packages/cli/bin/designspec.mjs`                         | Placeholder bin printing v0.0.0                       | VERIFIED   | Executable shebang; `node packages/cli/bin/designspec.mjs` outputs `designspec v0.0.0 — not yet implemented` and exits 0. |
| `scripts/post-build.mjs`                                  | Rename `.d.ts` → `.d.mts` (tsup 8.5.x workaround)     | VERIFIED   | Wired into all 5 package `build` scripts (`tsup && node ../../scripts/post-build.mjs ...`). Build output confirms "post-build: renamed N ESM .d.ts → .d.mts". |
| `scripts/check-dist.mjs`                                  | Dist contract test (Pitfall 1 protection)             | VERIFIED   | Exits 0 with "All packages emitted expected dist files."                                        |
| `vitest.config.ts` (root)                                 | `test.projects` array of 5 explicit per-package paths | VERIFIED   | All 5 entries; `packages/figma/vitest.live.config.ts` intentionally absent.                     |
| `packages/<name>/vitest.config.ts` (5 unit configs)       | `defineProject` with unique `name`                    | VERIFIED   | Names `core`, `figma`, `mdx`, `style-dictionary`, `cli`.                                        |
| `packages/figma/vitest.live.config.ts`                    | Separate live-test config (project name `figma-live`) | VERIFIED   | Excluded from root projects array (Pattern 10 / two-config-file mechanism).                     |
| `packages/<name>/tests/smoke.test.ts` (5 tests)           | Asserts placeholder constant                          | VERIFIED   | All 5 pass; `pnpm test` reports 5/5.                                                            |
| `eslint.config.mjs`                                       | antfu flat config, no Prettier, no Biome              | VERIFIED   | Imports `@antfu/eslint-config`; ignores expanded with `.planning/**` and `docs/**` (Plan 01-05 deviation, accepted). Second config block disables `pnpm/yaml-enforce-settings` for `pnpm-workspace.yaml` (Plan 01-05 Rule-4 surfaced decision). |
| `lefthook.yml`                                            | Two parallel pre-commit jobs                          | VERIFIED   | `pre-commit:` + `parallel: true` + jobs `lint-staged` and `typecheck`. No `stage_fixed`, no `commit-msg`, no `pre-push`. |
| `lint-staged.config.mjs`                                  | `eslint --fix` on JS/TS extensions                    | VERIFIED   | Single glob `*.{js,ts,mjs,cjs,tsx,jsx}` → `['eslint --fix']`. No Prettier.                     |
| `.changeset/config.json`                                  | Fixed group of 5 packages, public access, main branch | VERIFIED   | `fixed[0]` is the exact 5-name array; all field values match D1-14.                             |
| `.changeset/README.md`                                    | Stock changesets-init README                          | VERIFIED   | Mentions "fixed versioning"; explains the workflow.                                             |
| `.github/workflows/ci.yml`                                | 3×2 matrix, pnpm/action-setup@v6, no corepack         | VERIFIED   | `os: [ubuntu-latest, macos-latest, windows-latest]`, `node: [22, 24]`. `pnpm/action-setup@v6` precedes `actions/setup-node@v6` with `cache: pnpm`. Steps run lint → typecheck → build → check-dist → test. No `corepack` (case-insensitive). No Node 20. |
| `.github/workflows/release.yml`                           | Inert mode (no `publish:`)                            | VERIFIED   | `changesets/action@v1` with `version: pnpm version-packages` only. Comment `# publish: pnpm release` (commented out) on line 44. No `secrets.NPM_TOKEN`, no `env.NPM_TOKEN` references. |
| `.github/CODEOWNERS`                                      | `* @gherrink`                                          | VERIFIED   | Single line.                                                                                    |
| `LICENSE`                                                 | Verbatim MIT, 2026, gherrink                           | VERIFIED   | First line `MIT License` (verified via awk; head is RTK-filtered in this verifier shell).      |
| `README.md`                                               | Project intro + /docs links + package table          | VERIFIED   | First line `# designspec`; links to `docs/vision.md`, `docs/prd.md`; `MIT` + 5 package paths. |
| `CONTRIBUTING.md`                                         | Local dev + changesets + Biome note + lefthook + CI  | VERIFIED   | First line `# Contributing to designspec`; contains `pnpm changeset`, `@antfu/eslint-config`, `Biome` (line 63), `fixed`, `lefthook`. |
| `CODE_OF_CONDUCT.md`                                      | Verbatim Contributor Covenant 2.1                      | VERIFIED   | First line `# Contributor Covenant Code of Conduct`; contains `version 2.1`; the `[INSERT CONTACT METHOD]` placeholder is fully substituted with the GitHub security-advisory URL. |

## Key-Link (Wiring) Verification

| From                                       | To                                                  | Via                                                                         | Status   | Detail                                                                                                                       |
| ------------------------------------------ | --------------------------------------------------- | --------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `package.json`                             | `pnpm-workspace.yaml`                              | pnpm reads `pnpm-workspace.yaml` from package.json's directory               | WIRED    | `pnpm install --frozen-lockfile` recognizes 6 workspace projects (root + 5 packages); `pnpm-lock.yaml` includes 5 importers. |
| `package.json`                             | `.npmrc`                                            | `engines.node` + `engine-strict=true`                                       | WIRED    | Both files present at root; install honours engines (no version errors at install time on Node 22.19+).                      |
| `tsconfig.base.json`                       | per-package `tsconfig.json`                        | `extends: "../../tsconfig.base.json"`                                       | WIRED    | All 5 per-package tsconfigs include the extends; `pnpm -r typecheck` exits 0.                                                |
| per-package `package.json#exports.types`   | `dist/index.d.{mts,cts}`                            | types-first ordering inside import/require condition blocks                  | WIRED    | Files exist on disk after `pnpm -r build`; `check-dist.mjs` confirms.                                                        |
| `packages/cli/package.json#dependencies`   | 4 `@designspec/*` workspace packages                | `workspace:*` protocol                                                      | WIRED    | All 4 declared; `pnpm-lock.yaml` resolves to `link:` entries; CLI's `tsc --noEmit` succeeds (would fail with TS2307 if broken). |
| `packages/cli/src/{figma,mdx,sd}.ts`       | corresponding `@designspec/*` package               | `export * from '@designspec/<name>'`                                        | WIRED    | All 3 re-export files exist; CLI build emits 12 subpath dist files.                                                          |
| root `vitest.config.ts`                    | each `packages/<name>/vitest.config.ts`             | explicit file path in `test.projects` array                                 | WIRED    | All 5 entries; live config absent from list; `pnpm test` runs 5/5 unit smoke tests; `figma-live` does NOT appear in output.  |
| `packages/<name>/tests/smoke.test.ts`      | `packages/<name>/src/index.ts`                      | `import ... from '../src/index.js'` (NodeNext rule)                          | WIRED    | All 5 tests pass; placeholder constant assertion is non-trivial validation.                                                  |
| `scripts/check-dist.mjs`                   | every `packages/<name>/dist/*`                      | `existsSync` per-file check                                                 | WIRED    | Run after build; exits 0 with "All packages emitted expected dist files."                                                    |
| `eslint.config.mjs`                        | every `packages/<name>/src/*.ts`                    | single root flat config governs all subdirectories                          | WIRED    | `pnpm lint` (which runs `eslint .` at root) exits 0 across the entire tree.                                                  |
| `lefthook.yml`                             | `lint-staged.config.mjs`                            | `pnpm exec lint-staged` job auto-discovers the config                       | WIRED    | `pnpm exec lefthook run pre-commit` exits 0; `.git/hooks/pre-commit` is a lefthook shim and runs both jobs.                  |
| `lefthook.yml`                             | `package.json#scripts.prepare`                      | `pnpm install` runs `prepare` → `lefthook install`                          | WIRED (current worktree, fresh-clone HUMAN) | Hook installed via `lefthook install --force` here (worktree harness sets `core.hooksPath`). Fresh-clone path on Windows: human-verify. |
| `.changeset/config.json`                   | every `packages/<name>/package.json`                | `fixed[0]` array enumerates all 5 package names                             | WIRED    | All 5 names present in the `fixed` array; `pnpm exec changeset status` exits 0.                                              |
| `.changeset/config.json`                   | `.gitignore`                                         | `!.changeset/config.json` negation                                          | WIRED    | `git ls-files .changeset/config.json` shows the file as tracked.                                                             |
| `.github/workflows/ci.yml`                 | `pnpm-lock.yaml`                                    | `pnpm install --frozen-lockfile` step                                       | WIRED    | Lockfile in sync (`pnpm install --frozen-lockfile` exits 0 locally).                                                         |
| `.github/workflows/ci.yml`                 | `scripts/check-dist.mjs`                             | `node scripts/check-dist.mjs` step after `pnpm -r build`                    | WIRED    | Step at line 50; runs after build (line 47).                                                                                 |
| `.github/workflows/release.yml`            | `.changeset/config.json`                            | `changesets/action@v1` reads the config                                     | WIRED (inert in Phase 1) | Action present; `version:` only, no `publish:` (commented at line 44 per A8/D1-15).                                          |

## Data-Flow Trace (Level 4)

The artifact set is configuration files + scaffolding + a placeholder CLI bin. Most artifacts do not render dynamic data; the relevant flows for Phase 1 are:

| Artifact                            | Data Variable                              | Source                                  | Produces Real Data | Status   |
| ----------------------------------- | ------------------------------------------ | --------------------------------------- | ------------------ | -------- |
| `packages/cli/bin/designspec.mjs`   | `'designspec v0.0.0 — not yet implemented'` (static string) | hardcoded `console.log`                 | Yes (static-by-design per D1-13) | FLOWING (placeholder) |
| `packages/<name>/src/index.ts`      | `__designspec_<name>_placeholder` constant | hardcoded `'phase-1-scaffold' as const`  | Yes (placeholder-by-design)      | FLOWING (placeholder) |
| `packages/<name>/tests/smoke.test.ts` | imported placeholder constant            | `../src/index.js` (post-build dist via tsup) | Yes — value asserted to equal `'phase-1-scaffold'` | FLOWING |
| `scripts/check-dist.mjs`             | dist file paths to check                  | hardcoded array of 5 packages + 12 cli subpaths | Yes (config-by-design)           | FLOWING |

**Data flow status:** All Phase 1 artifacts are configuration or static placeholders by design (Phase 2+ replaces). The placeholder constant flowing through `tsc → tsup → dist → import` is the strongest end-to-end data-flow signal Phase 1 can produce, and it is verified by `pnpm test` reporting 5/5 passing smoke tests that assert the value.

## Behavioural Spot-Checks

| Behaviour                                           | Command                                                                  | Result                                              | Status   |
| --------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------- | -------- |
| `pnpm install --frozen-lockfile` is idempotent      | `pnpm install --frozen-lockfile`                                         | exit 0; "Already up to date"                       | PASS     |
| `pnpm lint` runs without errors                     | `pnpm lint`                                                              | exit 0; "ESLint: No issues found"                   | PASS     |
| `pnpm -r typecheck` runs without errors             | `pnpm -r typecheck`                                                      | exit 0; 5/5 packages pass `tsc --noEmit`            | PASS     |
| `pnpm -r build` succeeds                            | `pnpm -r build`                                                          | exit 0; all dist files emitted including `.d.mts` via post-build rename | PASS     |
| Dist contract is satisfied                          | `node scripts/check-dist.mjs`                                            | exit 0; "All packages emitted expected dist files." | PASS     |
| Smoke tests pass                                    | `pnpm test`                                                              | exit 0; "Test Files 5 passed (5)"                   | PASS     |
| Live-tests run zero (Phase 4 fills it)              | `pnpm test:live`                                                         | exit 0; "No test files found, exiting with code 0"  | PASS     |
| No flat `.d.ts` files (Pitfall 1 protection)        | `find packages/*/dist -maxdepth 2 -name "*.d.ts" -not -name "*.d.mts" -not -name "*.d.cts" \| wc -l` | `0`                                                | PASS     |
| `pnpm exec changeset --version`                      | `pnpm exec changeset --version`                                          | `2.31.0`                                            | PASS     |
| CLI placeholder bin runs                             | `node packages/cli/bin/designspec.mjs`                                   | `designspec v0.0.0 — not yet implemented`           | PASS     |
| Pre-commit hook is installed and runs               | `pnpm exec lefthook run pre-commit`                                      | exit 0; both jobs run (skipped — no staged files)   | PASS     |
| Vitest config does not include figma-live           | `pnpm test 2>&1 \| grep -c "figma-live"`                                  | `0`                                                | PASS     |

## Anti-Patterns Scanned

Files modified during this phase were scanned for stub markers, TODO/FIXME comments, hardcoded empty data flowing to UX, etc.

| File                                | Pattern                            | Severity | Impact                                                                                                       |
| ----------------------------------- | ---------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------ |
| `packages/cli/bin/designspec.mjs`   | "not yet implemented" string       | INFO     | Intentional Phase 1 placeholder per D1-13. Phase 7 replaces with the real CLI. **Not a stub** — the string is the contract. |
| `packages/<name>/src/index.ts`      | placeholder constant + 'phase-1-scaffold' literal | INFO     | Intentional Phase 1 placeholder per D1-07/Plan 01-03. Phase 2 replaces in core; Phases 4/5/6 replace in adapters. **Not a stub** — the constant is exercised by smoke tests. |

No blockers, no warnings. The "placeholder" semantics are the explicit Phase 1 contract (CONTEXT.md `<domain>` section: "every package ships an empty `src/index.ts` placeholder; no real code, no Figma logic, no IR, no transforms — that is Phase 2+ work").

## Deviations Flagged in SUMMARY.md (Verifier review)

The execution SUMMARYs called out two deviations that materially affect verification posture:

| Deviation                                                                                                                                              | Plan        | Verifier disposition                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/post-build.mjs` renames `.d.ts` → `.d.mts` because tsup 8.5.x silently ignores the `outExtension.dts` field.                                  | 01-03       | ACCEPTED — the dist contract per ROADMAP SC#2 is "tsup produces ESM + CJS + `.d.ts` for each on `pnpm build`" (the verification context confirms `.d.mts`/`.d.cts` is the actual contract). The contract is satisfied: `dist/index.d.mts` and `dist/index.d.cts` exist for every package; `check-dist.mjs` confirms; `tsc --noEmit` in the CLI (which resolves the workspace-symlinked types) succeeds. The mechanism (rename helper) is documented in tsup.config.ts NOTE comments and in the Plan 01-03 SUMMARY. |
| `pnpm lint:fix` reordered `compilerOptions` keys in `tsconfig.base.json` and several `package.json` files (jsonc/sort-keys autofix during Plan 01-05). | 01-05       | ACCEPTED — pure re-ordering; `tsc --showConfig` parses the base config; all per-package builds and typechecks succeed. The documented re-order does not change semantics (TypeScript merges `compilerOptions` order-independently; `package.json` field order is informational).                                                                                                                                          |
| `pnpm-workspace.yaml` lint rule `pnpm/yaml-enforce-settings` disabled (Plan 01-05 Rule-4 decision).                                                    | 01-05       | ACCEPTED — `shellEmulator: true` and `trustPolicy: 'no-downgrade'` are deliberate-maintainer-decision settings, correctly NOT auto-applied. Documented in 01-05-SUMMARY decisions.                                                                                                                                                                                                                                         |
| `eslint.config.mjs` `ignores` expanded with `.planning/**` and `docs/**` (Plan 01-05 Rule-3 deviation).                                                | 01-05       | ACCEPTED — antfu lints code blocks inside markdown by default; without these ignores, `pnpm lint:fix` would mutate planning artifacts (research notes, plan files) and produce hundreds of pseudo-syntax errors. Symmetric to the existing `**/.changeset` ignore.                                                                                                                                                          |
| First `pnpm install` run with `--ignore-scripts` due to worktree-shared `core.hooksPath` (Plans 01-01, 01-02, 01-03, 01-04, 01-06 environmental).      | several     | ACCEPTED (environmental) — this is a worktree-harness accommodation; on a fresh-clone CI runner there is no pre-set `core.hooksPath`, so `prepare` → `lefthook install` runs cleanly. Lefthook's actual installation in this worktree was performed via `lefthook install --force` (Plan 01-05) and is verified working (`pnpm exec lefthook run pre-commit` exits 0; the shim exists at `.git/hooks/pre-commit`). |

None of these deviations cause goal-level failure. All four ROADMAP success criteria remain satisfied at the codebase level.

## Manual Items Carried to Human

(Repeated from the frontmatter `human_verification` block.)

### 1. GitHub Actions matrix green on first PR

**Test:** Open the first PR after Phase 1 closes; observe the GitHub Actions "CI" workflow's matrix view.
**Expected:** All 6 cells (`ubuntu-latest`, `macos-latest`, `windows-latest` × Node 22, 24) succeed at every step (install → lint → typecheck → build → check-dist → test).
**Why human:** macOS and Windows runners cannot be exercised on a Linux dev machine; the matrix is the only way to validate the cross-platform half of Phase 1 SC#1 + REQ-non-functional portability. Plan 01-07 records this as the only manual verification item still owed by Phase 1.

### 2. Lefthook pre-commit activates on a fresh clone (Windows specifically)

**Test:** On a Windows machine, `git clone <repo>`, `pnpm install`, then attempt a commit that modifies a `.ts` file with a deliberate lint error.
**Expected:** `pnpm install` runs `prepare` → `lefthook install` (without `--force` because there's no worktree-shared `core.hooksPath`); `.git/hooks/pre-commit` becomes a lefthook shim; the commit attempt runs both `lint-staged` (which fails) and `typecheck` (which depends on the lint failure).
**Why human:** The current worktree was bootstrapped with `lefthook install --force` because the Claude Code harness pre-sets `core.hooksPath`. The fresh-clone path is verified-by-design (the standard prepare-script workflow) but cannot be exercised on this Linux dev machine; the Windows shell-quoting semantics for `pnpm exec lint-staged` is the specifically-untested edge.

### 3. `pnpm changeset` interactive prompt

**Test:** Run `pnpm changeset` locally; answer the prompts; verify a `.changeset/<random-slug>.md` file is written.
**Expected:** Editor opens, file is created with the chosen bump and summary, file is NOT gitignored (the `.gitignore` rule excludes `.changeset/*.md` but the new file should still be visible to `git status` because contributors typically `git add` it explicitly).
**Why human:** Interactive prompt cannot be tested non-interactively. CLI is wired correctly; reachability is confirmed by `pnpm exec changeset --version` returning 2.31.0 and `pnpm exec changeset status` exiting 0.

### 4. Release workflow remains inert (no publish step) on first push to main

**Test:** Observe the first GitHub Actions "Release" workflow run after merging this Phase 1 PR.
**Expected:** Workflow runs to completion. The `Create Release Pull Request` step (using `changesets/action@v1`) opens a "Version Packages" PR if any pending changesets exist (none yet — Phase 1 ships no changesets). The `publish:` input is not set, so npm-publish never runs (T-01-07-02 mitigation).
**Why human:** Workflow behaviour is observable only through GitHub Actions UI on a real `push` event; cannot be tested locally without manufacturing a fake event.

## Cross-Plan Closure Map

| Plan        | Wave | Status                                                                                                            |
| ----------- | ---- | ----------------------------------------------------------------------------------------------------------------- |
| 01-01       | 1    | DONE — workspace shell (root config files + lockfile).                                                            |
| 01-02       | 2    | DONE — `tsconfig.base.json`.                                                                                      |
| 01-03       | 3    | DONE — 5 package skeletons + dist contract (post-build.mjs deviation accepted).                                   |
| 01-04       | 4    | DONE — vitest configs (root + 5 + figma-live separate) + smoke tests + check-dist.                                |
| 01-05       | 4    | DONE — eslint.config.mjs + lefthook.yml + lint-staged.config.mjs + live hook activation (5 deviations accepted).  |
| 01-06       | 4    | DONE — `.changeset/{config.json,README.md}` (fixed[0] = 5 packages).                                              |
| 01-07       | 5    | DONE — `.github/workflows/{ci.yml,release.yml}` + `.github/CODEOWNERS` (3 Rule-1 fixes accepted).                 |
| 01-08       | 2    | DONE — `LICENSE` + `README.md` + `CONTRIBUTING.md` + `CODE_OF_CONDUCT.md` (verbatim canonical text).              |

All 8 plans landed; their per-plan `must_haves.truths` are all VERIFIED in the codebase.

## Status Determination

- All 4 phase success criteria met at the codebase level.
- All per-plan must-haves verified.
- All key links wired.
- All behavioural spot-checks PASS.
- No anti-patterns flagged as blockers (only intentional Phase-1 placeholders).
- 4 manual-only items remain per VALIDATION.md (cross-platform CI, fresh-clone hook on Windows, interactive `pnpm changeset`, release-workflow inert behaviour on push to main).

Per the Step 9 decision tree:
- No FAILED truths or anti-pattern blockers → not `gaps_found`.
- Manual verification items exist → status MUST be `human_needed` (cannot be `passed` while human items are non-empty).

**Final status: `human_needed`** with `must_have_score: 4/4`.

## VERIFICATION COMPLETE
