---
phase: quick-260513-l2q
plan: 01
subsystem: cli
tags: [cli, init, figma, templates, file-id, parseFigmaUrl, tdd]

# Dependency graph
requires:
  - phase: quick-260513-kfm
    provides: ".designspec/figma artifact root referenced by the init guidance block"
  - phase: quick-260513-jh0
    provides: "plugin guidance block + sourcedFromPlugin gate; quick-260513-l2q revises its FIGMA_FILE_ID line to FIGMA_TOKEN"
  - phase: 08.1-figma-plugin-and-source-artifacts
    provides: "non-TTY init flags scaffolding (--source-for-file, --source-for-variables, --commit-artifacts), __testAnswers seam, gatherAnswers resolution ladder"
provides:
  - "parseFigmaUrl(input) extractor — accepts bare id OR Figma URL, returns canonical bare id, throws ConfigValidationError('--file-id') on empty / unextractable input"
  - "designspec init asks for the Figma file id BEFORE the source-preference question (TTY path) or via --file-id <id|url> (non-TTY path)"
  - "Scaffolded designspec.config.ts contains `fileId: '<resolvedId>'` as a single-quoted literal; `process.env.FIGMA_FILE_ID!` placeholder removed for new configs"
  - "Plugin-guidance stdout block confirms the id is in designspec.config.ts and points users at FIGMA_TOKEN (not FIGMA_FILE_ID) as the only remaining env-var"
  - "Existing __testAnswers seam extended with required fileId: string"
affects:
  - "Future figma source-adapter work (FIGMA_FILE_ID env var no longer the source of truth for newly-scaffolded configs; token stays env-only per D-21)"
  - "Plan 04+ pull docs / READMEs that still reference FIGMA_FILE_ID env-var setup may want updating"
  - "Sandbox / smoketest README references to FIGMA_FILE_ID in init context"

# Tech tracking
tech-stack:
  added: []  # No new dependencies; existing @inquirer/prompts grew an `input` call
  patterns:
    - "URL builder + extractor colocation in `validate/figmaUrl.ts` (CONTEXT.md §Claude's Discretion — single-module URL-shape ownership keeps future canonical-form changes scoped)"
    - "Test seam (__testAnswers) field tightening across two atomic commits: optional in Task 2 GREEN with a transitional placeholder branch, then required in Task 3 GREEN once the production-path resolution is wired"
    - "Inquirer `input` prompt with `validate` callback that delegates to a pure helper (try/catch around `parseFigmaUrl`) so the prompt loops inline on parse failure instead of throwing on first submit"
    - "Non-TTY flag-quad pattern: any-set-but-not-all-set surfaces as a single `ConfigValidationError` enumerating all four flag names (D3 lock-in)"

key-files:
  created: []  # All work lands in existing files
  modified:
    - "packages/cli/src/validate/figmaUrl.ts (parseFigmaUrl extractor + file-level docblock)"
    - "packages/cli/src/validate/figmaUrl.test.ts (7 new parseFigmaUrl tests)"
    - "packages/cli/src/templates/designspec.config.template.ts (fileId arg, single-quoted literal in body, FIGMA_FILE_ID removed)"
    - "packages/cli/src/commands/init.ts (--file-id flag, pre-source input prompt, gatherAnswers quad ladder, validateFlagEnumValues runs parseFigmaUrl, guidance block updated)"
    - "packages/cli/src/commands/init.test.ts (new fileId assertions, --file-id flag tests, FIGMA_FILE_ID → FIGMA_TOKEN flips, all __testAnswers callsites extended)"
    - "packages/cli/tests/commands/init.test.ts (13 __testAnswers callsites extended, non-TTY tests updated for quad contract, error-message regex updated)"
    - "packages/cli/src/runCli.test.ts (test 13 init exit-1 case adds --file-id)"
    - "packages/cli/tests/e2e.test.ts (init+pull happy-path adds --file-id to satisfy quad)"

key-decisions:
  - "D1 honoured: single input prompt + flag accepting bare id OR Figma URL (parseFigmaUrl extracts from both /file/<id> and /design/<id> forms)"
  - "D2 honoured: id baked as single-quoted literal into designspec.config.ts; process.env.FIGMA_FILE_ID! placeholder fully removed (0 occurrences in emitted template body)"
  - "D3 honoured: --file-id <id|url> joins the existing non-TTY triple as a required 4th flag; partial-set raises ConfigValidationError naming all four"
  - "D4 honoured: light validation — trim + non-empty + URL-shape parse; no regex shape check on the bare id (wrong ids surface as Figma API 404 at pull time per CONTEXT.md §Validation)"
  - "Claude's Discretion: URL parser colocated in validate/figmaUrl.ts (sibling of buildFigmaUrl) — keeps URL-shape logic in one place. The CLI-local file is still NOT in @designspec/figma; D7-18 rationale survives this quick task"
  - "Pre-commit hook constraint: project's TDD pattern conflicts with the workspace typecheck hook for symbol-introducing tests. Followed the established b395902 convention — RED commits keep the workspace compiling via a throwing stub (Task 1) or an optional field (Tasks 2/3), with the GREEN commit removing the stub / tightening the optional to required"

patterns-established:
  - "Throwing-stub RED pattern: when a RED test needs to reference a not-yet-implemented export, ship a one-liner stub in the RED commit that throws with a marker error; the GREEN commit replaces the stub with the real implementation. Lets the workspace typecheck pre-commit hook stay clean during atomic RED commits"
  - "Mutating validator pattern: `validateFlagEnumValues(opts)` mutates `opts.fileId` in-place to the parsed canonical bare id. Documented as acceptable because gatherAnswers is the sole caller and consumes the value immediately"
  - "Quad-flag enumeration: every error message that previously named three flags now names four (partial-set error, non-TTY error). Future flag additions should follow the same enumerate-all-required-flags pattern"

requirements-completed:
  - quick-260513-l2q-D1
  - quick-260513-l2q-D2
  - quick-260513-l2q-D3
  - quick-260513-l2q-D4

# Metrics
duration: ~33min
completed: 2026-05-13
---

# Quick Task 260513-l2q: cli init asks for the Figma file id Summary

**`designspec init` now prompts for the Figma file id (bare or Figma URL) and bakes the resolved literal into the scaffolded `designspec.config.ts`, replacing the `process.env.FIGMA_FILE_ID!` placeholder; non-TTY invocations require a new `--file-id <id|url>` flag joining the existing triple.**

## Performance

- **Duration:** ~33 min
- **Started:** 2026-05-13T16:35:00Z (approx — worktree-base verification)
- **Completed:** 2026-05-13T17:00:00Z (approx — final verification grep)
- **Tasks:** 3 (each TDD: RED + GREEN)
- **Files modified:** 8

## Accomplishments

- **`parseFigmaUrl` extractor** in `validate/figmaUrl.ts` — accepts bare ids verbatim, parses both `/file/<id>/...` and `/design/<id>/...` Figma URLs (with or without scheme), and surfaces empty / unextractable input as `ConfigValidationError('--file-id', ...)`. Sibling of `buildFigmaUrl` per CONTEXT.md §Claude's Discretion.
- **Scaffolded config baked literal** — `buildDesignspecConfigTemplate({ fileId, sourceForFile, sourceForVariables })` interpolates `fileId: '<id>'` as a single-quoted TS literal. The `process.env.FIGMA_FILE_ID!` placeholder is GONE for newly-scaffolded configs. Existing user configs that already have the env-var line still work — they remain valid TypeScript.
- **`--file-id <id|url>` non-TTY flag** — joins `--source-for-file`, `--source-for-variables`, `--commit-artifacts` to form a required quad. Partial supply raises `ConfigValidationError` matching `/all four must be provided/` (exit 5).
- **Interactive prompt** runs BEFORE the source-preference prompt — natural mental model is "identify the file, then decide how to fetch it" (CONTEXT.md §Order of prompts). The `validate` callback uses `parseFigmaUrl` so empty / unparseable input loops the prompt inline instead of throwing on first submit.
- **Plugin guidance block updated** — replaces the pre-l2q `Set FIGMA_FILE_ID` reminder with two lines: (1) confirmation that the id is in `designspec.config.ts` and (2) the `FIGMA_TOKEN` env-var reminder (the only remaining env-var concern at pull time).

## Task Commits

1. **Task 1 RED — parseFigmaUrl extractor tests** — `25376b9` (test)
2. **Task 1 GREEN — parseFigmaUrl implementation** — `16de620` (feat)
3. **Task 2 RED — __testAnswers seam + literal-fileId assertions** — `afcf1b8` (test)
4. **Task 2 GREEN — bake fileId literal into template** — `871f3b9` (feat)
5. **Task 3 RED — require --file-id flag + FIGMA_TOKEN guidance assertions** — `9cd3705` (test)
6. **Task 3 GREEN — wire --file-id flag, prompt, guidance block** — `ba71b78` (feat)

**Plan metadata commit** (docs sweep) will be added by the orchestrator alongside this SUMMARY.

_TDD discipline: each task ships RED first (test fails) then GREEN (impl passes). Verified with `vitest run` between every commit; typecheck (`tsc --noEmit`) verified before every commit because the pre-commit hook enforces it._

## Files Created/Modified

| File | What changed |
|------|--------------|
| `packages/cli/src/validate/figmaUrl.ts` | Added `parseFigmaUrl(input): string` (sibling of `buildFigmaUrl`); file-level docblock extended with the builder + extractor colocation rationale |
| `packages/cli/src/validate/figmaUrl.test.ts` | New `describe('parseFigmaUrl (quick-260513-l2q)')` block — 7 tests covering URL forms, bare-id passthrough, trimming, scheme-less URLs, rejections |
| `packages/cli/src/templates/designspec.config.template.ts` | `BuildDesignspecConfigTemplateArgs.fileId` (required); template body emits `fileId: '${args.fileId}',`; `process.env.FIGMA_FILE_ID!` line removed; docblock + threat note (T-l2q-01) added |
| `packages/cli/src/commands/init.ts` | `InitOptions.fileId?`; `__testAnswers.fileId: string` (required); `ResolvedAnswers.fileId`; new pre-source `input` prompt; `gatherAnswers` quad ladder; `validateFlagEnumValues` runs `parseFigmaUrl`; `--file-id` commander option; guidance block flips FIGMA_FILE_ID → FIGMA_TOKEN (two lines) |
| `packages/cli/src/commands/init.test.ts` | DEFAULT_TEST_ANSWERS + SCAFFOLDED_CONFIG_DEFAULT carry `fileId`; 3 inline `__testAnswers` literals updated; 2 new happy-path assertions (literal-fileId, URL-round-trip); 5 `parseAsync(...)` callsites extended with `--file-id`; 3 plugin-guidance-block assertions flipped FIGMA_FILE_ID → FIGMA_TOKEN; new `describe('registerInitCommand (--file-id flag)')` with 3 tests (bare id, URL, partial-quad) |
| `packages/cli/tests/commands/init.test.ts` | 13 `__testAnswers` literals extended with `fileId`; tests 3-5 in the non-TTY flag path updated for the quad contract (test 3 adds `--file-id`, tests 4-5 assert the new error-message wording) |
| `packages/cli/src/runCli.test.ts` | test 13 (init exit-1 path) adds `--file-id` to the parseAsync argv |
| `packages/cli/tests/e2e.test.ts` | init+pull happy-path runCli invocation adds `--file-id TEST_FILE_ID_PLACEHOLDER` (the fixture template overwrites the config afterwards, so the placeholder never reaches the pull step) |

## Decisions Made

- **URL parser colocation** — extended `validate/figmaUrl.ts` with the extractor rather than creating a sibling file. Keeps URL-shape logic in one module; future changes to Figma's canonical URL form touch one module instead of two. Matches CONTEXT.md §Claude's Discretion guidance.
- **`validateFlagEnumValues` mutation** — chose the in-place mutation variant (parsed bare id replaces the raw `--file-id` value on `opts`) over threading a return value through. Smallest diff; `gatherAnswers` is the sole caller and consumes the value on the next line. Documented in the function's docblock + inline comment.
- **Throwing-stub RED pattern** — addressed an inherent conflict between TDD-RED commits and the workspace's typecheck pre-commit hook. The hook runs `pnpm -r typecheck` for every commit; a RED commit that introduces a test against a not-yet-existing export would fail typecheck and be blocked. Followed the project's b395902 precedent: Task 1 RED ships a throwing stub of `parseFigmaUrl` so typecheck passes while tests fail at runtime. Tasks 2-3 use the optional-field variant of the same idea (interface field added as optional in RED, tightened to required in GREEN).
- **Transitional placeholder in Task 2 GREEN** — Task 2 GREEN tightens the template signature but Task 3 GREEN is what wires the prompt+flag. To keep tests green between the two commits, Task 2 GREEN introduces `TRANSITIONAL_FILE_ID_PLACEHOLDER` in `gatherAnswers` for production paths (not user-visible — tests use the seam). Task 3 GREEN removes the placeholder branches and replaces them with the resolution ladder. This is plan-internal scaffolding, not a deviation.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Worktree node_modules and dist/ missing — vitest could not resolve `@designspec/*` packages**
- **Found during:** Pre-Task 1 baseline verification
- **Issue:** The worktree's `packages/*/node_modules` directories had no `@designspec/*` symlinks; the worktree's `packages/*/dist/` artifacts didn't exist either (gitignored). `vitest run` failed with `Failed to resolve entry for package "@designspec/style-dictionary"` for every test that imported workspace packages. The pre-commit hook's `pnpm exec lint-staged` also failed because `pnpm`'s auto-install triggered the `prepare` script (`lefthook install`), which fails on a shared `core.hooksPath` config.
- **Fix:**
  1. Ran `pnpm install --ignore-scripts` once in the worktree to populate `node_modules` (skips the failing `prepare` script).
  2. After `pnpm` overwrote the symlinks to point at the worktree's own (dist-less) packages, manually re-pointed `packages/cli/node_modules/@designspec/{core,figma,mdx,style-dictionary}` at the MAIN repo's package directories (which have `dist/`) — this is the only known way to satisfy both vitest's package resolution AND the e2e tests' tmp-project symlink chain without rebuilding every workspace package in the worktree.
  3. Built `packages/cli/dist` and `packages/figma/dist` in the worktree (the e2e tests' `tmpProject` helper symlinks the worktree's cli + figma packages into the tmp project's `node_modules`, so the worktree NEEDS its own dist for those two packages).
- **Files modified:** None tracked in git (worktree node_modules + dist are runtime-only artifacts).
- **Verification:** Baseline `vitest run` reports 249/249 tests passing before any source changes.
- **Committed in:** N/A (runtime-only fix; not part of any task commit).

**2. [Rule 3 — Blocking] tests/commands/init.test.ts had 13 unrelated `__testAnswers` callsites that broke after the seam tightening in Task 3 GREEN**
- **Found during:** Task 3 GREEN typecheck (8 TS2741 "Property 'fileId' is missing" errors).
- **Issue:** The plan enumerated `init.test.ts` (in `src/commands/`) as the file to update for `__testAnswers` callsites, but a SECOND test file `tests/commands/init.test.ts` (Phase 8.1 D-23..D-28 unit tests) has its own 13 `__testAnswers` literals that the plan did not list. Once Task 3 GREEN tightened `__testAnswers.fileId` to required, every one of those literals failed to compile.
- **Fix:** Added `fileId: 'TEST_FILE_ID_PLACEHOLDER'` to all 13 literals via `replace_all` Edit; also updated tests 3-5 in the non-TTY-flag-path describe block to honour the new quad contract (test 3 adds `--file-id`, test 4 assertion regex `--source-for-file` → `all four must be provided`, test 5 regex grows `--file-id` alternative).
- **Files modified:** `packages/cli/tests/commands/init.test.ts`
- **Verification:** Full CLI test suite passes 261/261; workspace typecheck clean.
- **Committed in:** `ba71b78` (Task 3 GREEN)

**3. [Rule 3 — Blocking] src/runCli.test.ts test 13 (`init` exit-1 path) failed after the quad tightening**
- **Found during:** Task 3 GREEN full-suite test run.
- **Issue:** test 13 in `runCli.test.ts` invokes `runCli(['init', '--source-for-file', 'plugin', '--source-for-variables', 'plugin', '--commit-artifacts', 'no'])` expecting an exit 1 (refuse-to-overwrite). After my changes, the triple-without-`--file-id` raises a partial-quad `ConfigValidationError` → exit 5, masking the intended exit-1 assertion.
- **Fix:** Appended `'--file-id', 'TEST_FILE_ID_PLACEHOLDER'` to the argv and updated the inline comment to reference quick-260513-l2q.
- **Files modified:** `packages/cli/src/runCli.test.ts`
- **Verification:** test 13 returns exit 1 as expected.
- **Committed in:** `ba71b78` (Task 3 GREEN)

**4. [Rule 3 — Blocking] tests/e2e.test.ts init+pull happy-path runCli invocation broke for the same reason**
- **Found during:** Task 3 RED suite verification.
- **Issue:** e2e test at `tests/e2e.test.ts:74` invokes `runCli(['init', '--source-for-file', ..., '--commit-artifacts', 'no'])` without `--file-id`; after the quad tightening this surfaces as exit 5.
- **Fix:** Appended `'--file-id', 'TEST_FILE_ID_PLACEHOLDER'` to the argv; the e2e config gets overwritten with the fixture template immediately after init, so the placeholder never reaches the pull step (documented inline).
- **Files modified:** `packages/cli/tests/e2e.test.ts`
- **Verification:** e2e suite passes 11/11.
- **Committed in:** `9cd3705` (Task 3 RED — landed there because the assertion was already going to break with the new commander option being unknown until Task 3 GREEN; bundling the e2e edit with the RED commit kept the test failure surface localised to "missing --file-id flag" rather than "commander rejects unknown option").

---

**Total deviations:** 4 auto-fixed (all Rule 3 — blocking issues).

**Impact on plan:** All four were callsites the plan did not enumerate but that the plan's behaviour changes directly caused to break. Two of them (`tests/commands/init.test.ts`, `tests/e2e.test.ts`) are noted in the plan's verification step #3 — full CLI suite green — so the work was implicitly in scope. No scope creep; no architectural changes.

## Issues Encountered

- **Pre-commit hook + TDD-RED tension** — the workspace's `pre-commit` lefthook job runs `pnpm -r typecheck`, which conventionally blocks RED commits that introduce tests against not-yet-existing exports. Resolved by following the project's b395902 precedent (throwing-stub for Task 1; optional-field-then-required for Tasks 2-3). The user's instruction set explicitly forbids `--no-verify` / `LEFTHOOK=0` skips, so this workaround was the only path that preserved both the 6-commit RED+GREEN structure AND the project's commit-time invariants.
- **Worktree environmental noise** — the worktree was fresh from `main` with no `dist/` and no populated `node_modules`. Spent ~5 minutes setting up the dev environment (one-time `pnpm install --ignore-scripts`, manual re-pointing of `@designspec/*` symlinks to the main-repo packages, building `packages/cli/dist` + `packages/figma/dist` so the e2e tests' tmpProject symlinks resolve). This is unrelated to the task itself and is a known shape of the user's "Test build orchestration papercut" blocker in STATE.md.

## User Setup Required

None — no external service configuration required. Existing user configs with `process.env.FIGMA_FILE_ID!` keep working (the change only affects newly-scaffolded configs).

## Next Phase Readiness

- **Quick task is shippable as-is.** All success criteria met:
  - `pnpm designspec init` in a TTY asks for the file id BEFORE source preference; a Figma URL pasted into the prompt yields a scaffolded config with the literal bare id.
  - `pnpm designspec init` non-TTY MUST pass `--file-id <id|url>` together with the existing three flags; partial sets exit 5 with a message enumerating all four flags.
  - Scaffolded `designspec.config.ts` contains `fileId: '<id>'` and zero occurrences of `process.env.FIGMA_FILE_ID` (verified via grep #4).
  - Plugin-guidance stdout block prints `FIGMA_TOKEN` instead of `FIGMA_FILE_ID`.
  - `pnpm --filter designspec test`: 261/261 green.
  - Exit codes unchanged: success → 0, file-skipped → 1, ConfigValidationError → 5.
- **Potential follow-up (out of scope for this task):**
  - Docs sweep — README / sandbox docs / pull-command messages still reference `FIGMA_FILE_ID` as an env var the user must set. These are out-of-scope per CONTEXT.md §Backward-compat (existing configs work; this is a UX nicety, not correctness).
  - Phase-4 figma-source adapter's `RestEntitlementGapError` messaging still mentions environment-variable setup; could be revised to acknowledge that the id is now in the config.

## Self-Check: PASSED

- SUMMARY.md exists at the expected path.
- All 6 task commits exist in `git log --oneline --all` (25376b9, 16de620, afcf1b8, 871f3b9, 9cd3705, ba71b78).
- All 8 modified source files exist on disk.

---
*Phase: quick-260513-l2q*
*Completed: 2026-05-13*
