---
phase: 7
plan: 8
subsystem: cli-integration
tags: [bin-shim, readme, changeset, phase-closing]
dependency_graph:
  requires:
    - "packages/cli/src/runCli.ts (Plan 07-06 — buildProgram + main(argv))"
    - "packages/cli/dist/cli.mjs (built from src/cli.ts via tsup; consumed by bin shim)"
    - "All Phase 7 plans 01..07 — public surface, commands, manifest, e2e tests"
  provides:
    - "packages/cli/bin/designspec.mjs — production bin shim (replaces Phase 1 placeholder)"
    - "packages/cli/src/cli.ts — stable tsup build-output entry; re-exports main + buildProgram from runCli.js"
    - "packages/cli/README.md — user-facing docs for install, commands, exit codes, change manifest, programmatic API"
    - ".changeset/phase-07-cli-integration.md — bundled minor changeset bumping all 5 packages 0.5.0 -> 0.6.0"
  affects:
    - "Releasable Phase 7 — `pnpm changeset version && pnpm publish` (run separately) will publish designspec@0.6.0 + the four @designspec/*@0.6.0 packages"
    - "ROADMAP success criteria #1, #2, #3, #4, #6 — observable via the `designspec` binary in any consumer project"
    - "Bin shim is now ESLint-clean (Plan 01 pattern preserved: `import process from 'node:process'`)"
tech-stack:
  added: []
  patterns:
    - "Thin bin-shim trampoline pattern (D7-13 + RESEARCH Pattern 1): bin shim is 8 non-blank lines + shebang. The shim only does (1) `import { main }`, (2) `main(argv).then(code => process.exit(code))`, (3) `.catch(err => stderr + exit 1)`. ALL real logic — argv parsing, command dispatch, error mapping — lives in `main(argv)` (testable, never calls process.exit)"
    - "Stable build-output address indirection: bin shim imports `../dist/cli.mjs`, NOT `../dist/runCli.mjs`. `src/cli.ts` is the tsup entry that re-exports `runCli.ts`'s `main`. This decouples the published bin shim from the test-friendly module path"
    - "ESLint `node/prefer-global/process` rule honored across both the runtime entry and the bin shim — explicit `import process from 'node:process'` (matches Plan 01's runCli.ts pattern)"
key-files:
  created:
    - "packages/cli/README.md (177 lines — install, quickstart, 5 commands, 8-row exit-code table, change manifest schema, programmatic API, see also, license)"
    - ".changeset/phase-07-cli-integration.md (bundled minor changeset for the 5 packages, 0.5.0 -> 0.6.0)"
    - ".planning/phases/07-cli-integration/07-08-SUMMARY.md (this file)"
  modified:
    - "packages/cli/bin/designspec.mjs (Phase 1 placeholder -> production trampoline; +import process from 'node:process')"
    - "packages/cli/src/cli.ts (Wave 0 placeholder -> stable build-output entry with TSDoc explaining the indirection; re-exports main + buildProgram)"
key-decisions:
  - "RESEARCH Open Question 1 RESOLVED — dual ESM+CJS for cli entry. The build emits both dist/cli.mjs (29 KB ESM) and dist/cli.cjs (32 KB CJS) without configuration changes. The CJS bundle prints the harmless tsup warning `You need to set the output format to esm for import.meta to work correctly` (loadConfig.ts uses createJiti(import.meta.url)) — this only affects the CJS bundle which the bin shim never imports. Per Plan 01's resolution: dual format ships fine; ESM-only fallback is unnecessary"
  - "Bin shim is ESM-only (`.mjs`) per the project's `\"type\": \"module\"` package and the reality that the shim is invoked directly by Node's loader (no userland import path), so format choice is purely an extension-on-disk question"
  - "src/cli.ts re-exports BOTH `main` and `buildProgram` (Plan 01 only had `main`). Reason: future tests / wrappers that want to drive the underlying commander program (e.g. for help-text snapshotting) can import via `from 'designspec/cli'` semantics if a subpath export is ever added. For Phase 7 this is forward-compat; the dist artifact carries both symbols at zero size cost"
  - "init-template SD `sourceDir` collision NOT fixed in this plan — see Deferred Items below (Plan 07-07's deferred-item A carried forward to Phase 8)"
  - "Bin shim catch-all writes `err.stack ?? err.message ?? String(err)` to stderr — exact wording matches RESEARCH Pattern 1's recommendation. T-7-14 (DoS via unhandled rejection keeping the event loop alive) mitigated: the `.catch()` always reaches `process.exit(1)`"
  - "Changeset narrative MIRRORS the prior phase-NN-*.md siblings (phase-2..phase-06): YAML frontmatter with `\"<package>\": minor` lines, single-paragraph lead, bulleted feature list, closing line about fixed-versioning. T-7-15 mitigation"
patterns-established:
  - "Bin shim production pattern — 7-line trampoline: shebang -> `import process from 'node:process'` -> `import { main }` from dist/cli.mjs -> `main(argv).then(code => process.exit(code)).catch(err => stderr + exit 1)`"
  - "Public README structure: title + one-liner, install, quickstart, commands (one ### per command with flags + behavior), exit codes (table + priority hierarchy), change manifest (schema fenced + identity-matching note), programmatic API (canonical config shape), see also, license"
threat_model:
  - "T-7-14 (Denial of Service — bin shim catch-all). MITIGATED. The .catch() always reaches process.exit(1) after writing to stderr; no `unhandledRejection` listener races (Node would already terminate, but the .catch() is the explicit upstream). Verified by inspection of the 8-line shim"
  - "T-7-15 (Tampering — README exit-code documentation). MITIGATED. The README documents all 8 exit codes (0-7) AND the priority hierarchy `2 > 3 > 4 > 5 > 6 > 7 > 1`. Each code is asserted in tests (Plan 06's exitCode.test.ts has 22 unit cases; Plan 07's e2e.test.ts hits exits 0/1/6/7 end-to-end). Documentation drift would require breaking those tests"
requirements-completed:
  - REQ-cli-commands
metrics:
  duration: ~10min
  tasks_completed: 3
  files_created: 3
  files_modified: 2
  commits: 3
  completed: "2026-05-10"
---

# Phase 7 Plan 8: Bin shim + README + bundled changeset Summary

**One-liner:** Phase 7 closes — `designspec` is now runnable as a binary (`pnpm exec designspec --version` → `0.6.0`), README documents every command + flag + exit code, and the bundled minor changeset is queued for the synchronized 0.5.0 → 0.6.0 release of all five packages under ADR-0007 fixed-versioning.

## What This Plan Delivered

The final integration step that converts the testable `main(argv)` entry (Plan 07-06) into a real, installable binary:

- **`packages/cli/bin/designspec.mjs`** — production bin shim. Replaces the Phase 1 `console.log('designspec v0.0.0 — not yet implemented')` placeholder. The shim is 8 non-blank lines + shebang:

  ```js
  #!/usr/bin/env node

  import process from 'node:process'
  import { main } from '../dist/cli.mjs'

  main(process.argv).then((code) => {
    process.exit(code)
  }).catch((err) => {
    process.stderr.write(`${err.stack ?? err.message ?? String(err)}\n`)
    process.exit(1)
  })
  ```

  All real logic — argv parsing, command dispatch via commander, error → exit-code mapping — lives in `main(argv)`. The shim is the only place `process.exit` is called (D7-13 contract).

- **`packages/cli/src/cli.ts`** — stable tsup build-output entry. Replaces Plan 01's Wave 0 placeholder. Re-exports `main` and `buildProgram` from `./runCli.js` so tsup's `'cli': 'src/cli.ts'` entry produces `dist/cli.mjs` (and `dist/cli.cjs`, unused). The TSDoc explains why the indirection exists: `runCli.ts` is the test-friendly path; `cli.ts` is the stable address the published bin shim depends on.

- **`packages/cli/README.md`** — 177-line user-facing documentation (sole CLI doc until Phase 8 expands `docs/`):
  - `## Install` — `pnpm add -D designspec`; Node.js >= 22.
  - `## Quickstart` — env-var setup + `init` + `pull` walk-through.
  - `## Commands` — one `###` subsection each for `init`, `pull`, `pull tokens`, `pull components`, `validate` with all flags (`--force`, `--dry-run`, `--json`, `--config`).
  - `## Exit Codes` — 8-row table + priority hierarchy paragraph (`2 > 3 > 4 > 5 > 6 > 7 > 1`).
  - `## Change Manifest` — `schemaVersion: 1` schema fenced, identity-matching by Figma keys, `ChangeManifest` type re-export note.
  - `## Programmatic API` — canonical `defineConfig + figmaSource + mdxEmitter + styleDictionaryEmitter` import block.
  - `## See also` — pointers to Phase 8 deliverables.
  - `## License` — MIT.

- **`.changeset/phase-07-cli-integration.md`** — bundled minor changeset listing all five packages (`@designspec/core`, `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary`, `designspec`) at `minor`. Body summarizes the user-visible Phase 7 surface verbatim per the plan's task-3 outline.

## Smoke-Test Outputs

`node packages/cli/bin/designspec.mjs --version`:

```text
0.6.0
```

`node packages/cli/bin/designspec.mjs --help`:

```text
Usage: designspec [options] [command]

Capture design intent as structured, diff-friendly specs

Options:
  -V, --version        output the version number
  -c, --config <path>  path to designspec.config.{ts,js,mjs,cjs}
  -h, --help           display help for command

Commands:
  init [options]       Scaffold designspec.config.ts,
                       style-dictionary.config.cjs, and AGENT.md in the current
                       directory
  pull [options]       Pull source IR, run pipeline, write outputs
  validate [options]   Validate Figma file hygiene; reports Issue[] in text or
                       --json
  help [command]       display help for command
```

Both exit 0. Bin shim → `dist/cli.mjs` → `main(argv)` → commander → returned code → `process.exit(code)` chain end-to-end verified.

## Final Tsup Build Configuration (RESEARCH Open Q1 RESOLVED)

**Result: dual ESM+CJS shipped successfully**, same as Plan 07-01's resolution.

`pnpm -w build` emits, for the `cli` entry:

| Artifact          | Size     | Consumer                                              |
| ----------------- | -------- | ----------------------------------------------------- |
| `dist/cli.mjs`    | 30.3 KB  | `bin/designspec.mjs` (the only production consumer)   |
| `dist/cli.cjs`    | 32.6 KB  | Built but unused — kept for symmetry with the other 4 entries |
| `dist/cli.d.mts`  | 1.7 KB   | Type-only re-export of `main` + `buildProgram`        |
| `dist/cli.d.cts`  | 1.7 KB   | Same, CJS sibling                                     |

The CJS build prints a harmless tsup warning:

```text
You need to set the output format to "esm" for "import.meta" to work correctly.
```

This is in the CJS transpilation of `loadConfig.ts`'s `createJiti(import.meta.url)`. The CJS bundle is never imported by the bin shim — it's only built so `dist/cli.cjs` exists for symmetry. ESM-only fallback is unnecessary; both Plan 01 and Plan 07-08 confirm the dual format ships fine.

## Final Exit-Code Documentation Table

(Mirrors `packages/cli/README.md`'s `## Exit Codes` section verbatim.)

| Code | Category    | Triggered by                                                                                              |
| ---- | ----------- | --------------------------------------------------------------------------------------------------------- |
| 0    | success     | Command completed without errors and no `severity: 'error'` issues.                                       |
| 1    | generic     | Unknown error, OR `init` skipped one or more files without `--force`.                                     |
| 2    | auth        | Figma API returned `401` or `403`. Check `FIGMA_TOKEN`.                                                   |
| 3    | figma-api   | Figma API returned a non-auth, non-rate-limit error (5xx, transient 429 within retry budget, etc.).       |
| 4    | rate-limit  | Figma API returned `429` and the 3 retries with exponential backoff + jitter were exhausted.              |
| 5    | config      | `designspec.config.{ts,js,mjs,cjs}` not found, failed to load, or failed schema validation.               |
| 6    | ir/transform | A pipeline transform threw, OR `validate` found one or more `error`-severity issues.                     |
| 7    | emitter     | An emitter threw (e.g. `SdConfigMissingError` when `style-dictionary.config.cjs` is missing).             |

**Priority hierarchy:** `2 > 3 > 4 > 5 > 6 > 7 > 1`. Generic (1) is the explicit fallback only when nothing more specific is observed.

## Phase 7 Closing Summary

| Outcome                                                                | Status                       |
| ---------------------------------------------------------------------- | ---------------------------- |
| 5 packages at 0.6.0                                                    | ✅ queued via changeset       |
| `designspec` CLI shipped (bin shim runnable end-to-end)                 | ✅ Plan 07-08                 |
| ROADMAP success criterion #1 (init && pull happy path)                  | ✅ Plan 07-07 e2e Test 1      |
| ROADMAP success criterion #2 (determinism)                              | ✅ Plan 07-07 e2e Test 2      |
| ROADMAP success criterion #3 (localized diff + manifest accuracy)       | ✅ Plan 07-07 e2e Test 3      |
| ROADMAP success criterion #4 (removal flow)                             | ✅ Plan 07-07 e2e Test 4      |
| ROADMAP success criterion #6 (validate command)                         | ✅ Plan 07-07 e2e Test 6      |
| Partial-failure semantics (REQ-cli-commands criterion 6)                | ✅ Plan 07-07 e2e Test 5      |
| Public surface drift test (D7-30) — 2 runtime + 5 type-only             | ✅ Plan 07-01, all phases pass |
| Bundled changeset for synchronized 0.6.0 release (ADR-0007)             | ✅ Plan 07-08                 |

After this plan, `pnpm changeset version && pnpm publish` (run separately by the maintainer) will release `designspec@0.6.0` to npm alongside the four `@designspec/*@0.6.0` packages.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking issue] ESLint required explicit `process` import in bin shim**

- **Found during:** Task 1 commit (lint-staged pre-commit hook caught it).
- **Issue:** ESLint config (`@antfu/eslint-config` flat) enforces `node/prefer-global/process`. The bin shim's first commit attempt used the global `process` directly, producing 4 errors:
  ```text
  packages/cli/bin/designspec.mjs
    5:6  error  Unexpected use of the global variable 'process'. Use 'require("process")' instead  node/prefer-global/process
    6:3  error  Unexpected use of the global variable 'process'. Use 'require("process")' instead  node/prefer-global/process
    8:3  error  Unexpected use of the global variable 'process'. Use 'require("process")' instead  node/prefer-global/process
    9:3  error  Unexpected use of the global variable 'process'. Use 'require("process")' instead  node/prefer-global/process
  ```
- **Fix:** Added `import process from 'node:process'` at the top of `bin/designspec.mjs`. Same pattern Plan 01 applied to `tests/helpers/runCli.ts`.
- **Files modified:** `packages/cli/bin/designspec.mjs`
- **Commit:** `65b6c83`

### Deferred Items

**A. Init template's SD `sourceDir`/`outDir` collision** (carried forward from Plan 07-07's deferred-item A)

- **Issue:** `packages/cli/src/templates/designspec.config.template.ts` calls `styleDictionaryEmitter({ sdConfig: './style-dictionary.config.cjs' })` with no `sourceDir` override. The SD emitter then defaults `sourceDir` to `EmitContext.outDir` (= `./specs`), and SD's `fs.rm(sourceDir, ...)` cleanup pass would wipe MDX files written by `mdxEmitter` to the same directory. Phase 7's e2e tests dodge this by setting `sourceDir: './tokens/source'` explicitly in the test fixture template.
- **Why deferred:** Out of scope for this plan (`<files>` declares only `bin/designspec.mjs`, `src/cli.ts`, `README.md`, and the changeset). Fixing the init template is Plan 07-03's territory and would require either (a) editing `designspec.config.template.ts` to add `sourceDir: './tokens/source'`, or (b) editing `defaultSdConfig` in `@designspec/style-dictionary` to default `sourceDir` to a non-colliding subdirectory. Both are larger surgery than this closing plan should attempt.
- **Logged to:** This file (07-08-SUMMARY.md). Phase 8's worked-example validation (`examples/basic/`) will exercise the actual `init` flow end-to-end against a real Figma file and is the natural place to prove the fix.

## Verification Results

| Check                                                          | Result                       |
| -------------------------------------------------------------- | ---------------------------- |
| `pnpm --filter designspec build` exits 0 (via `pnpm -w build`) | ✅ pass                       |
| `node packages/cli/bin/designspec.mjs --version` prints `0.6.0` | ✅ pass                       |
| `node packages/cli/bin/designspec.mjs --help` lists init/pull/validate | ✅ pass                |
| `pnpm --filter designspec test --run`                          | ✅ 191/191                    |
| `pnpm --filter designspec typecheck`                           | ✅ pass                       |
| `pnpm exec changeset status` reports 5 packages bumping minor  | ✅ pass                       |
| `git status --porcelain` shows only the 4 expected files (now 0 — committed) | ✅ pass         |
| `dist/cli.mjs` exists and exposes `{ buildProgram, main }`      | ✅ pass                       |
| `bin/designspec.mjs` is executable (mode 775)                  | ✅ pass                       |
| `bin/designspec.mjs` does NOT contain "not yet implemented"     | ✅ pass                       |
| `bin/designspec.mjs` contains `import { main } from`            | ✅ pass                       |

## TDD Gate Compliance

Plan-level TDD gate is N/A — this plan is `type: execute` per its frontmatter. The plan's `<objective>` block states explicitly:

> This plan is `type: execute` (not TDD) because the bin shim is a 6-line trampoline whose behavior is already covered by the runCli helper tests (Plan 06) — the shim calls `process.exit(code)`; the shim's catch-all is exercised manually by running the binary against an unhandled-error scenario, which Plan 07's e2e tests cannot reach (they invoke `main(argv)` directly, bypassing the shim).

All upstream tests (191 in the CLI package, including Plan 07-06's runCli integration matrix) continue to pass.

## Threat Flags

None. Both threat-register entries (T-7-14, T-7-15) are mitigated by design and verified.

No new security-relevant surface. The bin shim is a pure trampoline — it does NOT touch the filesystem, NOT execute any user input, and NOT modify env vars.

## Known Stubs

None. Every code path in this plan is fully wired:
- The bin shim has no placeholder strings (`grep "not yet implemented"` → 0 matches).
- `src/cli.ts` re-exports both `main` and `buildProgram` from a real, populated module.
- README has no `TODO` / `FIXME` / `placeholder` markers (the "Phase 8 deliverable" mentions are forward-references to documentation that will be authored in Phase 8 — not stubs in this plan's deliverables).
- Changeset is well-formed and `pnpm exec changeset status` confirms it.

## Self-Check: PASSED

**Files created (verified present):**
- `packages/cli/README.md` ✅
- `.changeset/phase-07-cli-integration.md` ✅
- `.planning/phases/07-cli-integration/07-08-SUMMARY.md` ✅ (this file)

**Files modified (verified):**
- `packages/cli/bin/designspec.mjs` ✅ (production trampoline; executable bit set; placeholder removed)
- `packages/cli/src/cli.ts` ✅ (re-exports main + buildProgram with TSDoc)

**Commits exist (`git log --oneline`):**
- `65b6c83` (Task 1 — bin shim + cli.ts) ✅
- `1e69d02` (Task 2 — README) ✅
- `1a2e02e` (Task 3 — changeset) ✅

## Next Plan Readiness

- **Phase 8 (documentation + worked example)** — `examples/basic/` will exercise `designspec init && designspec pull` against a real Figma fixture. The deferred init-template `sourceDir` collision (item A above) is the natural acceptance criterion for that worked example. After Phase 8 ships and the maintainer runs `pnpm changeset version && pnpm publish`, the v1.0 release surface is complete.

---
*Phase: 07-cli-integration*
*Plan: 08*
*Completed: 2026-05-10*
