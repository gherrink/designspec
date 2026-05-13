---
phase: quick
plan: 260513-jh0
quick_id: 260513-jh0
subsystem: cli
tags: [init, designspec-init, plugin-source, figma-plugin, stdout-guidance, default-artifacts-dir]

# Dependency graph
requires:
  - phase: 08.1-figma-plugin-and-source-artifacts
    provides: per-artifact source resolution (`sourceForFile` / `sourceForVariables`), `DEFAULT_ARTIFACTS_DIR` constant, three on-disk artifact files (file.json, variables.json, source.meta.json)
provides:
  - InitResult.sourcedFromPlugin boolean (derived from resolved `gatherAnswers` triple, NOT the raw CLI flags)
  - Plugin guidance stdout block emitted from `designspec init` when at least one source resolves to `'plugin'`
  - `@designspec/figma` public re-export of `DEFAULT_ARTIFACTS_DIR` so the CLI can construct paths from the canonical constant
affects: [docs Phase 9 worked example, plugin onboarding UX, CI scripted init runs]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "stdout-block-conditional-on-resolved-answers: gate user-facing guidance on the RESOLVED `gatherAnswers` triple rather than the raw `options.sourceFor*` flags so the interactive TTY path is covered too"
    - "user-facing display constant near runtime constant: `DEFAULT_ARTIFACTS_DISPLAY = \`./${DEFAULT_ARTIFACTS_DIR}/\`` co-located with the import — keeps the user-facing rendering (leading ./ + trailing /) one hop from the bare runtime constant"
    - "block-before-throw on skip-path: emit guidance BEFORE `throw new Error(...)` so exit-1 re-runs don't lose the pointer (mirrors the WR-07 warning-before-success pattern)"

key-files:
  created: []
  modified:
    - packages/cli/src/commands/init.ts
    - packages/cli/src/commands/init.test.ts
    - packages/figma/src/index.ts

key-decisions:
  - "Gate the block on `answers.sourceForFile === 'plugin' || answers.sourceForVariables === 'plugin'` (resolved triple) — NOT `options.sourceFor*` (raw flags, undefined on TTY path)"
  - "Re-export `DEFAULT_ARTIFACTS_DIR` through `@designspec/figma` rather than re-typing `'designspec/figma'` in the CLI — single source of truth for the default path"
  - "Hold per-element `toContain()` assertions in tests (not snapshots) so wording can evolve without test churn (CONTEXT.md §Test coverage is explicit)"
  - "Emit the block in BOTH the all-written branch AND the any-skipped branch (before the throw) so re-runs without --force don't strip the guidance"
  - "Use directive tone, no exclamation — consistent with `RestEntitlementGapError.message` ('To fix: ...')"

patterns-established:
  - "InitResult is the single source of truth for 'what did the user pick' — action handlers branch on the returned shape, not on recomputed flags"
  - "User-facing path display = `./${BARE_CONSTANT}/` — leading dot-slash for unambiguous cwd-relative, trailing slash for directory shape clarity"

requirements-completed:
  - quick-260513-jh0

# Metrics
duration: ~25min
started: 2026-05-13T12:23:00Z
completed: 2026-05-13T12:31:00Z
---

# Quick Task 260513-jh0: Init Plugin Guidance Summary

**Surfaces a four-element stdout guidance block after `designspec init` whenever at least one Figma source resolves to `'plugin'` — covers artifact-dir path (`./designspec/figma/`), three filenames (`file.json`, `variables.json`, `source.meta.json`), `FIGMA_FILE_ID` env var, and the `packages/figma-plugin/README.md` pointer.**

## Performance

- **Duration:** ~25 min (one continuous run; no checkpoints)
- **Started:** 2026-05-13T12:23:00Z
- **Completed:** 2026-05-13T12:31:00Z
- **Tasks:** 2 (Task 1 implementation, Task 2 tests — see TDD note below)
- **Files modified:** 3

## Accomplishments

- Closed the discoverability gap between the scaffolded `designspec.config.ts` (which reads `process.env.FIGMA_FILE_ID!` and expects on-disk artifacts under `designspec/figma/`) and the user's mental model immediately after `init` completes.
- `InitResult` now exposes `sourcedFromPlugin: boolean`, populated from the resolved `gatherAnswers` triple (covers the test-seam / non-TTY-flag / interactive-prompt paths uniformly).
- `@designspec/figma` re-exports `DEFAULT_ARTIFACTS_DIR` so the CLI imports the canonical constant rather than re-typing the literal — a future rename of the default directory propagates without source drift.
- The block is emitted on both happy-path AND skip-path branches; re-running `init` without `--force` still surfaces the guidance before the exit-1 throw.
- Six new tests added (three for the runInit flag, three for the action-handler stdout block); 249 CLI tests pass (243 baseline + 6 new) and 168 figma tests pass.

## Task Commits

Each task was committed atomically following the TDD RED → GREEN gate sequence:

1. **Task 2 (RED): failing tests for plugin guidance block** — `b395902` (test)
   - Added the `registerInitCommand (plugin guidance block)` describe block with three cases (block emitted on plugin-source, NOT emitted on rest/rest, still emitted on skip-path before the throw). RED state: 2 of 3 cases fail because the action handler does not yet write the block (the negative case passes vacuously).
   - Deferred the `runInit (sourcedFromPlugin flag)` describe block to the GREEN commit because referencing a not-yet-added `InitResult` field would have failed the pre-commit `typecheck` hook.

2. **Task 1 (GREEN): implement the flag, re-export, helper, and action-handler block** — `a749238` (feat)
   - Added `InitResult.sourcedFromPlugin` populated by `runInit` from the resolved answers.
   - Re-exported `DEFAULT_ARTIFACTS_DIR` from `@designspec/figma`.
   - Added module-scoped `DEFAULT_ARTIFACTS_DISPLAY` and `writePluginGuidanceBlock()` helper.
   - Wired the helper into both action-handler branches (all-written + any-skipped before throw).
   - Added the deferred `runInit (sourcedFromPlugin flag)` describe block with three triple → bool cases (now typecheck-clean).

**Plan metadata commit:** orchestrator-managed (this SUMMARY.md + STATE.md update — quick tasks do NOT touch ROADMAP.md per the constraint).

## Files Created/Modified

- `packages/cli/src/commands/init.ts` — Added `InitResult.sourcedFromPlugin` JSDoc + field, populated from resolved answers in `runInit`. Added module-scoped `DEFAULT_ARTIFACTS_DISPLAY` constant adjacent to the import. Added `writePluginGuidanceBlock()` helper that writes the 4-element block (leading blank line, header, three bullets). Wired the helper into `registerInitCommand`'s action callback after the `init complete (...)` write in the all-written branch and after the skipped-summary write in the any-skipped branch (before the `throw new Error(...)`).
- `packages/cli/src/commands/init.test.ts` — Two new describe blocks: `runInit (sourcedFromPlugin flag — quick-260513-jh0)` (3 cases asserting the triple → bool mapping) and `registerInitCommand (plugin guidance block — quick-260513-jh0)` (3 cases asserting stdout block presence, absence, and skip-path emission). Shared `captureStdout()` helper mirrors the existing WR-07 `process.stderr.write` capture pattern with try/finally restore.
- `packages/figma/src/index.ts` — One new line: `export { DEFAULT_ARTIFACTS_DIR } from './artifactIO.js'`. Placed in the artifact-errors neighbourhood per D4-07 flat no-namespacing convention; commented with quick-260513-jh0 rationale.

## Decisions Made

- **Gate on resolved answers, not raw flags.** `runInit` computes `sourcedFromPlugin` from `answers.sourceForFile === 'plugin' || answers.sourceForVariables === 'plugin'` so the interactive TTY path (where `options.sourceFor*` are `undefined`) is covered identically to the non-TTY-flag and test-seam paths. The action handler simply branches on the returned `InitResult.sourcedFromPlugin` — single source of truth.
- **Display constant co-located with the import.** `const DEFAULT_ARTIFACTS_DISPLAY = \`./${DEFAULT_ARTIFACTS_DIR}/\`` lives at module scope next to the `@designspec/figma` import. Bare `DEFAULT_ARTIFACTS_DIR` stays the canonical runtime path; the display form keeps the user-facing rendering one hop away.
- **Block runs before the skip-path throw.** Mirrors the spirit of WR-07 (warn-before-success): users re-running `init` without `--force` keep the `FIGMA_FILE_ID` / README pointers even though the exit code is 1. The throw still routes through `mapErrorToExitCode` unchanged.
- **No snapshot tests.** Per CONTEXT.md §Test coverage, assertions use `toContain` per discrete content element. Wording can evolve (e.g., "Drop plugin exports under ..." → "Place artifacts at ...") without breaking tests.
- **Block content order matches CONTEXT.md §Content depth.** (1) artifact dir, (2) three filenames, (3) `FIGMA_FILE_ID`, (4) README pointer.

## Deviations from Plan

### TDD Sequencing Deviation (Rule 3 - Blocking, hook-driven)

**1. [Rule 3 - Blocking] Split the test file into two commits to satisfy the pre-commit typecheck hook**

- **Found during:** Task 2 (initial commit attempt of the RED test step)
- **Issue:** The plan's literal task ordering writes Task 1 (impl, includes `InitResult.sourcedFromPlugin`) first then Task 2 (tests, including three cases that read `result.sourcedFromPlugin`). To honour the TDD gate (`test(...)` commit must land BEFORE `feat(...)`), I tried to commit the full test file first — but the pre-commit `typecheck` hook rejected it because `result.sourcedFromPlugin` references a not-yet-added type field. Per CLAUDE Code git protocol, hook failure means the commit did not happen.
- **Fix:** Split the new test cases. The RED commit (`b395902`) adds only the three stdout-block cases (no references to the new type — typecheck passes, RED state preserved: 2 of 3 cases fail). The GREEN commit (`a749238`) adds the three `runInit` flag cases alongside the implementation that introduces the type. The gate sequence `test → feat` still holds in `git log`.
- **Files modified:** packages/cli/src/commands/init.test.ts (split across two commits)
- **Verification:** `git log --oneline` shows `b395902 test(...)` before `a749238 feat(...)`. All 249 CLI tests pass post-GREEN. No skipped or pending tests.
- **Committed in:** `b395902` (test), `a749238` (feat)

---

**Total deviations:** 1 auto-fixed (1 hook-driven sequencing adjustment)
**Impact on plan:** No scope or behaviour change — the deviation is purely commit topology. The plan's intent (RED-first TDD with the gate sequence enforced) is preserved; only the precise distribution of new test cases between the two commits differs.

## Issues Encountered

- **pnpm install lefthook hook setup error** in the fresh worktree (`core.hooksPath` set locally to the main repo's `.git/hooks`). Surfaces every time `pnpm install` runs the `prepare` script. Worked around by running `npm_config_ignore_scripts=true pnpm ...` for `install` and `build` invocations during execution. The pre-commit hooks themselves (lint-staged + typecheck) still run because `lefthook` was installed previously in the main repo. This is a worktree-environment papercut, NOT a project bug — not in scope for this quick task.
- **Lockfile drift** caused by `pnpm install --ignore-scripts` (a stray `sandbox/smoketest` workspace entry was removed). Reverted via `git checkout -- pnpm-lock.yaml` before the first commit so the lockfile change does not leak into the feature commits. The sandbox is gitignored per the recent `chore(dev): add local CLI smoketest sandbox workflow` commit.

## TDD Gate Compliance

- **RED gate:** `b395902` (test) — adds three failing stdout-block test cases, 2 of 3 fail at RED, 1 passes vacuously (negative-presence on rest/rest path is satisfied by the current behaviour but locks future regressions).
- **GREEN gate:** `a749238` (feat) — implementation, plus the three `runInit` flag test cases that depend on the new type. All 249 CLI tests + 168 figma tests pass.
- **REFACTOR gate:** Not needed — the implementation is short and self-contained; no cleanup pass would change the behaviour or improve readability further.

## User Setup Required

None — no external service configuration or env vars introduced by this change.

## Verification (per PLAN.md `<verification>`)

- `pnpm --filter @designspec/figma build` succeeded — the new `DEFAULT_ARTIFACTS_DIR` re-export propagates through the CLI's symlinked `node_modules/@designspec/figma/dist`.
- `pnpm --filter designspec test -- run init.test`: **249/249 passed** (243 baseline + 6 new). Existing test file required no edits beyond the additive new describe blocks.
- `pnpm --filter @designspec/figma test -- run`: 168/168 passed.
- `pnpm -r typecheck`: clean across all six workspace packages (core, figma, mdx, style-dictionary, cli, figma-plugin).
- **Manual smoke (plugin/plugin):** `node packages/cli/bin/designspec.mjs init --source-for-file plugin --source-for-variables plugin --commit-artifacts no` in a tempdir prints `init complete (3 files written)` followed by the four-element guidance block (artifact dir, three filenames, `FIGMA_FILE_ID`, README pointer). Exit 0.
- **Manual smoke (rest/rest):** Same command with `--source-for-file rest --source-for-variables rest` prints ONLY `init complete (3 files written)`. No plugin block. Exit 0.
- **Manual smoke (skip-path):** Second run of plugin/plugin in the same dir emits three `⚠ already exists; skipping` warnings on stderr, then `init complete (0 files written, 3 skipped — use --force to overwrite)` on stdout, then the guidance block, then exits 1. The user keeps the pointer despite the throw.

## Self-Check: PASSED

- `packages/cli/src/commands/init.ts`: FOUND
- `packages/cli/src/commands/init.test.ts`: FOUND
- `packages/figma/src/index.ts`: FOUND
- Commit `b395902` (test): FOUND
- Commit `a749238` (feat): FOUND
- `grep -E 'export \{[^}]*DEFAULT_ARTIFACTS_DIR' packages/figma/src/index.ts`: matches the new export line
- `grep "import { DEFAULT_ARTIFACTS_DIR } from '@designspec/figma'" packages/cli/src/commands/init.ts`: matches

---

*Quick task: 260513-jh0*
*Completed: 2026-05-13*
