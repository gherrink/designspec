---
phase: 07
slug: cli-integration
status: passed
score: 22/22
created: 2026-05-10
verified: 2026-05-10T16:25:00Z
---

# Phase 7: CLI Integration — Verification Report

**Phase Goal:** The `designspec` CLI orchestrates source + pipeline + emitters end-to-end, providing the user-facing `init`, `pull` (with `--dry-run`, partial-failure semantics, and the change manifest), and `validate` (with `--json`) commands. This is where v1 acceptance criteria 1–4 and 6 are observable.

**Verified:** 2026-05-10
**Status:** passed
**Re-verification:** No — initial verification (post code-review fixes)
**Workspace gates:** `pnpm -w build` ✓ • `pnpm -w typecheck` ✓ • `pnpm -w test` ✓ (661 tests pass; CLI: 205/205 in 21 files)

---

## Goal Achievement

### Observable Truths — ROADMAP Success Criteria (6/6)

| # | Truth (from ROADMAP) | Status | Evidence |
|---|----------------------|--------|----------|
| 1 | End-to-end happy path: `designspec init && designspec pull` produces ≥3 component MDX + non-empty tokens/ + 0 errors; `init` writes the 3 documented files and refuses to overwrite | ✓ VERIFIED | `tests/e2e.test.ts:57-113` ("init && pull happy path"). Verified manually: `bin/designspec.mjs init` writes `designspec.config.ts`, `style-dictionary.config.cjs`, `AGENT.md`; second `init` warns and exits 1 ("0 files written, 3 skipped"). MDX written: `button.mdx`, `card.mdx`, `modal.mdx`. SD source under `tokens/source/<collection>/<mode>.json`. |
| 2 | Determinism: re-running `pull` on unchanged Figma → zero file changes; `source.pulledAt` stripped from emitted output | ✓ VERIFIED | `tests/e2e.test.ts:115-170` ("determinism"). `stripPulledAt` enforced at `src/commands/pull.ts:175` (called BEFORE emitters see IR). E2E test asserts byte-identical MDX + SD source on repeated pulls. |
| 3 | Localized diff + change manifest accuracy: single-component variant change → diff localized to that one MDX file; `last-pull.json` lists exactly that component under `components.modified` keyed by Component.id (NOT name) | ✓ VERIFIED | `tests/e2e.test.ts:172-201` ("localized diff"). Identity matching at `src/manifest/types.ts:130-156` (`diffById`) keys by `id`; `name` is only the human-facing label per the canonical schema (`docs/technical-spec.md:511-545`, REQ-change-manifest). E2E asserts `manifest.components.modified === ['Card']`, other MDX byte-identical. |
| 4 | Removal flow: deleting a component in Figma → MDX file deleted, listed under `components.removed` | ✓ VERIFIED | `tests/e2e.test.ts:203-230` ("removal flow"). Asserts `manifest.components.removed === ['Card']`, `card.mdx` deleted, `button.mdx` + `modal.mdx` retained. MDX cleanup is Phase 5 contract; CLI honors it via `runEmitters`. |
| 5 | Validate command: structured Issue[] with severity + figmaUrl deep links; `--json` emits `{ issues: Issue[] }`; `validate` writes nothing | ✓ VERIFIED | `tests/e2e.test.ts:232-261` ("validate broken"). `decorateWithFigmaUrl` at `src/commands/validate.ts:89-105`. `formatIssuesJson` at `src/format/jsonFormatter.ts`. Validate explicitly invokes NO emitters (`runValidate` step 5 only runs `runChecks`; no `runEmitters` call). |
| 6 | Failure semantics + exit codes + partial failure: token + component flows independent; exit codes per CON-error-handling (auth=2, fig=3, rate=4, cfg=5, ir=6, emit=7, gen=1); manifest schema versioned under semver from v1 | ✓ VERIFIED | Partial failure at `src/runEmitters.ts:35-49` (per-emitter try/catch). Exit-code mapping at `src/errors/exitCode.ts:86-186` covers all 7 priority categories. Manifest schemaVersion at `src/manifest/schema.ts:28` (`MANIFEST_SCHEMA_VERSION = 1 as const`). E2E partial-failure scenario at `tests/e2e.test.ts:263-318` confirms exit 7 + MDX still written + manifest still written when SD config missing. |

**Score:** 6/6 ROADMAP criteria verified

### Observable Truths — Plan-Level Must-Haves (4/4 plans verified)

| # | Plan | Must-Haves Truths | Status | Evidence |
|---|------|-------------------|--------|----------|
| 7 | 07-01 | Package builds; vitest runs; CLI error classes; mapErrorToExitCode; runCli helper; public-surface drift test | ✓ VERIFIED | Build emits 5 entries × 4 formats. `src/errors/index.ts` + `src/errors/exitCode.ts` exist. `tests/public-surface.test.ts` passes. `tests/helpers/runCli.ts` exists. |
| 8 | 07-02 | loadConfig walk-up; --config override; ConfigNotFoundError/ConfigLoadError/ConfigValidationError; resolveConfig absolute paths | ✓ VERIFIED | `src/config/loadConfig.ts` + `src/config/resolveConfig.ts` exist; tests pass. |
| 9 | 07-03 | init writes 3 files; per-file refusal; --force; serializeCjs Array path; closure-bearing functions throw | ✓ VERIFIED | `src/commands/init.ts:97-127`. `src/serialize/serializeCjs.ts:81-95` throws on functions without `allowFunctions`. |
| 10 | 07-04 | pull orchestration; partial failure; --dry-run; manifest schema; LoggerWithCapture; stripPulledAt; id-based 4-bucket diff | ✓ VERIFIED | `src/commands/pull.ts` (240+ lines). `src/manifest/buildManifest.ts` + `types.ts`. `src/log/loggerCapture.ts` + `src/determinism/stripPulledAt.ts` exist. |
| 11 | 07-05 | validate runs same source+pipeline as pull but writes nothing; 3-stream aggregation; figmaUrl decoration; text + JSON formatters; hygiene checks | ✓ VERIFIED | `src/commands/validate.ts` (240+ lines). `src/validate/checks/*.ts`. `src/format/{textFormatter,jsonFormatter}.ts`. |
| 12 | 07-06 | main(argv) wires init/pull/validate; ExitError handling; CommanderError handling; max-priority co-occurrence | ✓ VERIFIED | `src/runCli.ts:83-102` with 3-branch catch (CommanderError → exitCode; ExitError → code; else → mapErrorToExitCode). `runCli.test.ts` covers full matrix. |
| 13 | 07-07 | 6 hermetic e2e tests against committed Figma JSON; tmpProject helper | ✓ VERIFIED | `tests/e2e.test.ts` (319 lines, 6 describe blocks). 4 fixtures committed under `tests/__fixtures__/`. `tests/helpers/tmpProject.ts` exists. |
| 14 | 07-08 | bin shim trampoline; src/cli.ts re-export; README; bundled minor changeset | ✓ VERIFIED | `bin/designspec.mjs` (12 lines, imports from `dist/cli.mjs`); `src/cli.ts` re-exports `main` + `buildProgram`. `README.md` (177 lines, all sections present: Install, Quickstart, Commands, Exit Codes, Change Manifest, Programmatic API). `.changeset/phase-07-cli-integration.md` bumps all 5 packages minor. |

### Observable Truths — Code-Review Fixes (CR-01 + 7 warnings) (8/8)

| # | Fix | Status | Evidence |
|---|-----|--------|----------|
| 15 | CR-01: figmaSource exposes fileId; manifest writes real fileId; figmaUrl deep links work in production | ✓ VERIFIED | `packages/figma/src/source.ts:42-44, 63-66` — `FigmaSourceAdapter extends SourceAdapter` with `readonly fileId: string`. `pull.ts:262-274` reads `config.source.fileId` directly (no `.opts` fishing). `validate.ts:124-136` mirrors. |
| 16 | WR-01: pull and validate map source-Issue exit codes identically | ✓ VERIFIED | `validate.ts:220` calls `mapErrorToExitCode([], decorated)` — same mapper as `pull.ts:241`. `exitCode.ts:157-173` per-source escalation: `source` → 3, `transform`/`validate` → 6, `emitter` → 7. Both commands now produce identical exit codes for identical Issue.source. |
| 17 | WR-02: package.json version is 0.6.0 matching the changeset bump | ✓ VERIFIED | `packages/cli/package.json:4` says `"version": "0.6.0"`. `runCli.ts:47-65` reads version dynamically via tsup `define` substitution OR runtime fallback through `createRequire`. `node bin/designspec.mjs --version` prints `0.6.0`. |
| 18 | WR-03: manifest readers distinguish ENOENT from corruption (re-throw) | ✓ VERIFIED | `buildManifest.ts:122-150` — ENOENT silently returns `undefined`; non-ENOENT I/O errors re-throw with annotated message; JSON parse errors re-throw; schemaVersion mismatch re-throws. Same treatment for `readPreviousIr`. |
| 19 | WR-04: namingConvention regex accepts `color.500`, `space.16`, etc. | ✓ VERIFIED | `validate/checks/namingConvention.ts:36` — `DOT_PATH = /^[a-z][a-z0-9]*(?:\.[a-z0-9]+)*$/` (loosened so non-first segments may start with a digit). |
| 20 | WR-05: runChecks isolates per-check errors | ✓ VERIFIED | `validate/checks/index.ts:31-43` — `safeCheck()` wrapper try/catches each check, emitting a `severity: 'error', source: 'validate'` Issue on throw. `runChecks` composes via `safeCheck`. |
| 21 | WR-06: serializeCjs throws on closure-bearing functions | ✓ VERIFIED | `serialize/serializeCjs.ts:81-95` — throws when `typeof value === 'function'` unless `options.allowFunctions === true`; throw message includes 80-char source preview. |
| 22 | WR-07: init warns when --config is passed (informational, not failing) | ✓ VERIFIED | `commands/init.ts:158-163` — reads `cmd.parent?.opts().config`; if present, writes a `⚠ --config has no effect on \`init\`` warning to stderr. The warning is informational; the command still succeeds. |

---

## Required Artifacts (8/8 plans + key files)

| Artifact | Expected | Status | Details |
|----------|---------|--------|---------|
| `packages/cli/package.json` | name=designspec, version=0.6.0, bin entry, all 4 deps | ✓ VERIFIED | Verified: name+version+bin+commander+jiti+chalk+ora |
| `packages/cli/bin/designspec.mjs` | 7-line trampoline imports dist/cli.mjs main | ✓ VERIFIED | 12 lines including blanks; imports main, calls process.exit(code) |
| `packages/cli/src/cli.ts` | tsup entry re-exports main + buildProgram | ✓ VERIFIED | One-line re-export from runCli.js |
| `packages/cli/src/runCli.ts` | main(argv): Promise<number> + buildProgram() with init/pull/validate registered | ✓ VERIFIED | 102 lines; 3-branch catch; reads version from package.json |
| `packages/cli/src/errors/{exitCode,index}.ts` | ConfigNotFoundError/Load/Validation; mapErrorToExitCode 7-priority + per-source escalation | ✓ VERIFIED | exitCode.ts (186 lines) covers all 7 priorities + per-source escalation |
| `packages/cli/src/config/{loadConfig,resolveConfig}.ts` | jiti walk-up + ConfigValidationError wrap + absolute outDir | ✓ VERIFIED | Both files present; tests pass |
| `packages/cli/src/commands/init.ts` | runInit + per-file overwrite + --force + --config warning | ✓ VERIFIED | 181 lines including registerInitCommand |
| `packages/cli/src/commands/pull.ts` | runPull + scope filter + --dry-run + manifest write + ExitError | ✓ VERIFIED | 300+ lines; `resolveFileId` reads `config.source.fileId` per CR-01 |
| `packages/cli/src/commands/validate.ts` | runValidate + 3-stream aggregation + figmaUrl + --json | ✓ VERIFIED | 240+ lines; uses `mapErrorToExitCode` per WR-01 |
| `packages/cli/src/serialize/serializeCjs.ts` | Array<Config>-aware; throws on functions w/o allowFunctions | ✓ VERIFIED | 142 lines; WR-06 fail-loud guard at line 86 |
| `packages/cli/src/manifest/{schema,buildManifest,types}.ts` | semver-locked schemaVersion=1; id-keyed diff; ENOENT-only silence | ✓ VERIFIED | All 3 files present; WR-03 re-throw on parse errors |
| `packages/cli/src/log/loggerCapture.ts` | LoggerWithCapture proxy; debug NOT captured; meta whitelist | ✓ VERIFIED | 89 lines; coerceLocation whitelists 4 IssueLocation fields |
| `packages/cli/src/determinism/stripPulledAt.ts` | strips source.pulledAt from IR | ✓ VERIFIED | Present, exported, used in pull.ts:175 |
| `packages/cli/src/validate/checks/*.ts` | 2 hygiene checks + safeCheck composer | ✓ VERIFIED | namingConvention.ts (WR-04) + slotWithoutPreferredComponents.ts + index.ts (WR-05) |
| `packages/cli/src/validate/figmaUrl.ts` | buildFigmaUrl(fileId, nodeId) | ✓ VERIFIED | Present, tested |
| `packages/cli/src/format/{textFormatter,jsonFormatter}.ts` | text + JSON renderers | ✓ VERIFIED | Both present, tested |
| `packages/cli/src/index.ts` | public-surface barrel: defineConfig + transforms (runtime); 5 types | ✓ VERIFIED | Runtime exports verified via dist import: `['defineConfig','transforms']` |
| `packages/cli/tests/e2e.test.ts` | 6 hermetic e2e tests | ✓ VERIFIED | 319 lines; 6 describe blocks for criteria #1-4, #6, partial-failure |
| `packages/cli/tests/__fixtures__/figma-{snapshot,snapshot-modified,snapshot-removed,broken}.json` | 4 committed Figma JSON fixtures | ✓ VERIFIED | All 4 present + designspec.config.template.ts |
| `packages/cli/tests/helpers/{runCli,silentLogger,fakeFigmaSource,tmpProject}.ts` | 4 test helpers | ✓ VERIFIED | All present |
| `packages/cli/README.md` | install + 5 commands + exit codes + change manifest + programmatic API | ✓ VERIFIED | 177 lines, all 13 sections present |
| `.changeset/phase-07-cli-integration.md` | bundled minor for all 5 packages | ✓ VERIFIED | All 5 packages get `minor` bump |

---

## Key Link Verification

| From | To | Via | Status | Details |
|------|-----|-----|--------|---------|
| `pull.ts` | `figmaSource.fileId` | direct field read | ✓ WIRED | CR-01: pull.ts:269 reads `config.source.fileId` typed via FigmaSourceAdapter |
| `validate.ts` | `figmaSource.fileId` | direct field read | ✓ WIRED | CR-01: validate.ts:131 reads `config.source.fileId` |
| `pull.ts` | `mapErrorToExitCode` | import | ✓ WIRED | pull.ts:35 + line 241 |
| `validate.ts` | `mapErrorToExitCode` | import | ✓ WIRED | validate.ts:220 (WR-01) |
| `runCli.ts` | `registerInitCommand`/`registerPullCommand`/`registerValidateCommand` | imports + call | ✓ WIRED | runCli.ts:31-33, 77-79 |
| `bin/designspec.mjs` | `dist/cli.mjs` `main` | dynamic import | ✓ WIRED | bin/designspec.mjs:4 |
| `pull.ts` | `runEmitters` | import | ✓ WIRED | pull.ts:44, 185 |
| `pull.ts` | `LoggerWithCapture` | import | ✓ WIRED | pull.ts:36, 150 |
| `pull.ts` | `stripPulledAt` | import | ✓ WIRED | pull.ts:34, 175 |
| `pull.ts` | `buildManifest`/`writeManifest`/`readPreviousIr`/`readPreviousManifest` | imports | ✓ WIRED | pull.ts:37-43, 213-230 |
| `validate.ts` | `LoggerWithCapture` | import | ✓ WIRED | validate.ts (uses captureLog) |
| `validate.ts` | `runChecks`/`buildFigmaUrl` | imports | ✓ WIRED | validate.ts:185, 102 |
| `init.ts` | `defaultSdConfig`/`emitSdConfigCjs` | imports | ✓ WIRED | init.ts:42, 44, 103 |
| `init.ts` | `cmd.parent?.opts().config` | runtime read | ✓ WIRED | init.ts:158 (WR-07 warning path) |
| `serializeCjs.ts` | function value guard | runtime check | ✓ WIRED | serializeCjs.ts:81-95 (WR-06) |
| `manifest/buildManifest.ts` | ENOENT branch | runtime check | ✓ WIRED | buildManifest.ts:128-133 (WR-03) |

---

## Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|--------------|--------|-------------------|--------|
| `pull.ts` manifest writer | `fileId` | `config.source.fileId` (typed via `FigmaSourceAdapter`) | YES — Figma adapter exposes `fileId` post-CR-01 | ✓ FLOWING |
| `validate.ts` figmaUrl decorator | `fileId` | same as above | YES | ✓ FLOWING |
| `manifest.components.{added,removed,modified,renamed}` | `IndexedItem.id`+`name`+`hash` | `indexComponents(ir)` from `Component.id` (Figma key) | YES — id-driven identity per REQ-change-manifest | ✓ FLOWING |
| `last-pull.json.issues[]` | `Issue.source` field | LoggerWithCapture + pipeline + emitters | YES — preserved verbatim per REQ-change-manifest | ✓ FLOWING |
| `--version` output | version literal | tsup `define` → package.json.version | YES — verified `0.6.0` | ✓ FLOWING |

---

## Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| `pnpm -w build` | tsup builds 5 entries × 2 formats | ESM + CJS + DTS all built; 5 dist outputs | ✓ PASS |
| `pnpm -w typecheck` | tsc --noEmit across all 5 packages | All 5 pass | ✓ PASS |
| `pnpm -w test` | vitest run | 661 tests pass in 77 files | ✓ PASS |
| `pnpm --filter designspec test` | CLI-only suite | 205 tests in 21 files pass | ✓ PASS |
| `node bin/designspec.mjs --version` | bin shim version | `0.6.0` (matches package.json) | ✓ PASS |
| `node bin/designspec.mjs --help` | bin shim help | Shows name, 3 subcommands, --config | ✓ PASS |
| `cd /tmp/empty && node bin/designspec.mjs init` | init in fresh dir | Writes 3 files; exit 0 | ✓ PASS |
| `cd /tmp/has-files && node bin/designspec.mjs init` | init refuses overwrite | Warns 3 files skipped; exit 1 | ✓ PASS |
| Public surface runtime exports | `import * from 'dist/index.mjs'` | `['defineConfig', 'transforms']` (exact set) | ✓ PASS |

---

## Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|------------|-------------|-------------|--------|----------|
| REQ-cli-commands | 07-01..07-08 (all) | `init`, `pull` (incl. tokens/components), `validate` with `--dry-run`/`--json`; partial-failure; --config flag | ✓ SATISFIED | All 5 commands wired; partial-failure at runEmitters.ts; --dry-run + --json + --config + --force flags all in CLI surface |
| REQ-error-messages | 07-01, 07-04, 07-06 | Categorized exit codes (auth=2..emitter=7); 429 retry/backoff (Phase 4) | ✓ SATISFIED | exitCode.ts:86-186 covers all 7 priorities; max-priority resolution at line 181-185; per-source escalation at WR-01 |
| REQ-validate-hygiene | 07-05, 07-07 | Issue[] from validate; figmaUrl deep links; --json shape; writes nothing | ✓ SATISFIED | validate.ts produces Issue[] across 3 streams; figmaUrl decorator at line 89-105; jsonFormatter; no `runEmitters` call in validate (writes nothing); e2e test asserts JSON shape |
| REQ-change-manifest | 07-04, 07-07 | last-pull.json after every pull; semver-from-v1 schema; id-based identity; 4 buckets per category; renames as {from,to}; issues[] preserves source | ✓ SATISFIED | schemaVersion=1 stamped from typed const at schema.ts:28; diffById id-keyed at types.ts:130; 4-bucket diff; renames as {from,to}; issues[] flows through buildManifest preserving source per types.ts:84 |

All 4 phase-declared requirements: SATISFIED.
No orphaned requirements (REQUIREMENTS.md table at line 100-103 lists exactly these 4 for Phase 7).

---

## Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `packages/core/package.json:4` | 4 | `"version": "0.0.0"` while CLI is `0.6.0` | ℹ️ Info | Expected — changesets bumps applied at release time only; `.changeset/phase-07-cli-integration.md` is queued. CLI version was eagerly bumped to fix WR-02; the other 4 will sync on next `pnpm changeset version`. Documented in changeset frontmatter. Not a blocker. |
| `packages/cli/src/serialize/serializeCjs.ts:23-44` | 23-44 | "Phase 7 WR-06" extensive header comment | ℹ️ Info | Defensive documentation — explains why functions throw by default. Not an issue. |
| `packages/cli/tsup.config.ts:4-12` | 4-12 | NOTE comment about tsup outExtension dts ignore | ℹ️ Info | Documents the post-build script; not a TODO/placeholder. |
| `packages/cli/src/commands/pull.ts:60-75` | 60-75 | `__test*` seams documented inline | ℹ️ Info | Tests use these properly; production code never sets them. Not an anti-pattern (test seams are expected for hermetic e2e). |

No BLOCKER anti-patterns. No FIXME / placeholder / unimplemented stubs in production code paths. The `'unknown'` fallback at `pull.ts:273` for non-Figma sources is intentional sentinel behavior documented at lines 256-260 (only reached when source is neither `figma` nor exposes `fileId` — production `figmaSource()` always exposes it post-CR-01).

---

## Build Warning Note

The build emits one cosmetic warning during tsup CJS:
```
"import.meta" is not available with the "cjs" output format and will be empty
  src/config/loadConfig.ts:139:26: createJiti(import.meta.url)
```

This is benign: tsup builds BOTH ESM (`.mjs`) and CJS (`.cjs`) for compatibility, but the `bin/designspec.mjs` shim only consumes ESM (`dist/cli.mjs`). The CLI runtime path never imports the CJS variant of loadConfig. The CJS dist is published for type re-export consumers only. Not a regression vs. Phase 6.

---

## Human Verification Required

None. All ROADMAP success criteria are observable through hermetic e2e tests + workspace gates. The "live Figma file" manual check noted in `07-VALIDATION.md` Manual-Only section is intentionally deferred to Phase 8 (worked example) and is NOT a Phase 7 success criterion.

---

## Gaps Summary

No gaps. Phase 7 goal achieved end-to-end:

- All 6 ROADMAP success criteria covered by automated e2e tests against committed Figma snapshots.
- All 4 REQUIREMENTS.md IDs (REQ-cli-commands, REQ-error-messages, REQ-validate-hygiene, REQ-change-manifest) satisfied.
- All 8 plans' must-have truths verified.
- Code-review BLOCKER (CR-01) fixed: `figmaSource()` exposes `fileId` on returned adapter; production `pull` and `validate` resolve it without structural duck-typing.
- All 7 code-review warnings (WR-01..WR-07) fixed and verified in source.
- Workspace gates green: `pnpm -w build` ✓, `pnpm -w typecheck` ✓, `pnpm -w test` ✓ (661/661).
- Bin shim trampoline confirmed working: `node bin/designspec.mjs --version` → `0.6.0`; `init` writes 3 files in fresh dir, refuses overwrite on second run with exit 1.
- Public surface drift test green: exact set `[defineConfig, transforms]` runtime + 5 type-only re-exports.

The minor inconsistency between `packages/cli/package.json` (`0.6.0`) and the other 4 packages' (`0.0.0`) is the expected pre-release state — `.changeset/phase-07-cli-integration.md` queues the bundled minor bump for all 5 to land on next `pnpm changeset version`. Not a phase-blocking gap.

---

_Verified: 2026-05-10T16:25:00Z_
_Verifier: Claude (gsd-verifier)_
