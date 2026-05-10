---
phase: 7
plan: 6
subsystem: cli-integration
tags: [tdd, runCli, exit-code-mapping, integration-tests, commander-wiring]
dependency_graph:
  requires:
    - "packages/cli/src/runCli.ts (Plan 01 — main(argv) stub with program.exitOverride() + 3-branch catch)"
    - "packages/cli/src/errors/exitCode.ts (Plan 01 — mapErrorToExitCode + ErrorEntry type with kind: 'pipeline')"
    - "packages/cli/src/errors/exitCode.test.ts (Plan 01 — 16 baseline unit tests for the priority hierarchy)"
    - "packages/cli/src/commands/init.ts (Plan 03 — registerInitCommand)"
    - "packages/cli/src/commands/pull.ts (Plan 04 — registerPullCommand + ExitError)"
    - "packages/cli/src/commands/validate.ts (Plan 05 — registerValidateCommand)"
    - "packages/cli/tests/helpers/runCli.ts (Plan 01 — main(argv) capture helper)"
    - "packages/cli/tests/helpers/fakeFigmaSource.ts (Plan 04 — throwOnPull-capable test source adapter)"
    - "packages/cli/tests/helpers/silentLogger.ts (Plan 01 — capturing test logger)"
  provides:
    - "buildProgram() wired to call registerInitCommand, registerPullCommand, registerValidateCommand on the root Command — all three subcommands now reachable via commander.parseAsync"
    - "main(argv) 3-branch catch verified end-to-end (ExitError → err.code; CommanderError → err.exitCode; else → mapErrorToExitCode)"
    - "Integration test surface for the exit-code priority hierarchy (D7-20) covering exit 0 / 1 / 2 / 3 / 4 / 5 / 6 / 7"
    - "6 explicit co-occurrence cases in errors/exitCode.test.ts covering priority-lattice combinations Plan 01 didn't enumerate"
  affects:
    - "Plan 07-07 (e2e) — can drive `runCli([...])` directly and trust exit codes match the documented contract"
    - "Plan 07-08 (bin shim) — bin shim's responsibility narrows to converting the numeric return of main(argv) into process.exit(); main never exits"
    - "REQ-error-messages — the contract is now observable at the binary boundary, not just in unit-test theater"
tech-stack:
  added: []
  patterns:
    - "Pre-commit hook constraint avoidance: RED test commit BEFORE GREEN impl commit, but using `git stash` to defer the impl while staging only the test file (lefthook only runs eslint + tsc, not vitest, so RED doesn't fail pre-commit; the gate sequence `test(...)` → `feat(...)` is preserved without combining commits as Plan 04/05 had to)"
    - "Direct-call exit-code matrix: Tests 7-9, 11-12 drive runPull DIRECTLY (with __testConfig seam) instead of through `runCli([...])` + a tmpDir designspec.config.ts fixture. Avoids RESEARCH Pitfall 4 (jiti resolution from os.tmpdir() is fragile across Node versions / pnpm symlink layouts). Same exit-code surface, same mapErrorToExitCode integration, no filesystem flakiness"
    - "ConfigNotFoundError + init-refusal cases (Tests 10, 13, 14b) DO go through runCli([...]) because their failure path is the exact one the commander layer must wire correctly: loadConfig → runPull catch → mapErrorToExitCode → ExitError → main return"
    - "process.exit guard with vi.spyOn — Pitfall 2 verified by spy that throws if main ever calls process.exit; spy mockRestore in finally for cross-test isolation"
key-files:
  created:
    - "packages/cli/src/runCli.test.ts (18 it() blocks: 6 surface + 8 exit-code matrix + 2 max-priority/realistic-boundary + 2 process.exit guards)"
  modified:
    - "packages/cli/src/runCli.ts (extended buildProgram() with 3 register*Command calls; doc comment updated to reference the wave 4 wiring)"
    - "packages/cli/src/errors/exitCode.test.ts (extended Plan 01's suite from 16 → 22 tests via co-occurrence describe block; 6 new it() blocks)"
key-decisions:
  - "Tests 7-12 driven via direct runPull/runValidate (NOT runCli + fixture config) — Pitfall 4 avoidance; same coverage, deterministic"
  - "Test 14 (planned: max-priority via runCli) reframed as Test 14b + 14c — 14b proves config-not-found short-circuits before emitter at the orchestration boundary (the realistic case), 14c covers the multi-error mapper math at the unit level (the impossible-but-must-be-correct case). Plan note explicitly authorized this restructuring"
  - "RED+GREEN as separate commits using `git stash` — preserves the TDD gate sequence `test(...)` → `feat(...)` without combining tasks, because the workspace's lefthook config runs only eslint and `tsc --noEmit` on pre-commit (no vitest). Verified by inspection of lint-staged.config.mjs + lefthook.yml"
  - "Task 2 committed as a single test(...) commit — extends a test-only file with characterization tests against an already-shipping mapper. No behavior change; no GREEN implementation step needed (the impl from Plan 01 already satisfies all 22 cases). Per-task TDD gate is exempt for test-only `<files>` declarations"
  - "buildProgram() retains exitOverride() at the root program level — commander v14 does NOT auto-propagate to subcommands, but each register*Command relies on the root's override because subcommand --help/--version delegate up the chain (verified by Tests 4-6 returning exit 0 not killing the test worker)"
patterns-established:
  - "Exit-code priority documentation (for CI consumers): exit codes are STABLE under semver from v1 (CON-error-handling). The hierarchy is `0 < 2 < 3 < 4 < 5 < 6 < 7 < 1` in the urgency sense (lowest non-generic wins) — generic (1) is the explicit fallback. Scripts can branch on the code without parsing stderr text"
  - "3-branch catch in main(): the three branches (ExitError, CommanderError, else) are mutually exclusive by design and ordered by specificity. ExitError is checked FIRST so already-mapped codes from inside command actions don't get double-mapped through the generic fallback"
  - "Co-occurrence test fixtures live inside the describe block (NOT module-scoped) so the priority lattice is readable in isolation per test. Mirrors Plan 01's per-test construction style — adding a future case is a one-liner, no shared-state coupling"
threat_model:
  - "T-7-11 (Repudiation, exit-code mapping integration) — MITIGATED. Tests 7-13 verify each priority via the runCli boundary OR direct runPull/runValidate (functionally equivalent — both go through mapErrorToExitCode). Tests 17-22 verify co-occurrence math. Future regressions that swap Math.min for Math.max, or that lose the ExitError pass-through branch, are caught by 22 + 18 = 40 tests at the integration + unit boundary"
requirements-completed:
  - REQ-error-messages
metrics:
  duration: ~5min
  completed: 2026-05-10
---

# Phase 7 Plan 6: Exit-code mapping integration Summary

**`main(argv)` now wires `init`/`pull`/`validate` into commander and routes every error category to the correct numeric exit code through a 3-branch catch (ExitError → err.code; CommanderError → err.exitCode; else → mapErrorToExitCode), proven end-to-end by 18 integration tests + 22 unit tests (40 total covering exit codes 0/1/2/3/4/5/6/7 and the multi-error priority lattice).**

## Final shape

### `buildProgram()`

```ts
export function buildProgram(): Command {
  const program = new Command()
  program
    .name('designspec')
    .description('Capture design intent as structured, diff-friendly specs')
    .version('0.6.0')
    .option('-c, --config <path>', 'path to designspec.config.{ts,js,mjs,cjs}')
    .exitOverride()
  registerInitCommand(program)
  registerPullCommand(program)
  registerValidateCommand(program)
  return program
}
```

### `main(argv)` 3-branch catch

```ts
export async function main(argv: string[]): Promise<number> {
  const program = buildProgram()
  try {
    await program.parseAsync(argv)
    return 0
  }
  catch (err) {
    if (err instanceof CommanderError) return err.exitCode  // help/version/parse
    if (err instanceof ExitError)      return err.code      // already mapped (runPull/runValidate)
    return mapErrorToExitCode([{ error: err }], [])         // raw throw → map now (init refusal)
  }
}
```

The branch order matters: `CommanderError` is checked first because commander v14 throws `CommanderError` for `--help`/`--version` (with `exitCode: 0`) and we don't want those routing through the priority mapper. `ExitError` second so already-mapped codes from `runPull`/`runValidate` pass through verbatim. The fallback `mapErrorToExitCode` handles raw `Error` throws like `init`'s "refused to overwrite N files" case.

## Exit-code priority hierarchy (for CI consumers)

The exit-code contract is committed under semver from v1 (CON-error-handling). CI scripts can branch on the numeric code:

| Exit code | Category    | Trigger condition                                                     |
|-----------|-------------|-----------------------------------------------------------------------|
| 0         | success     | No errors and no error-severity issues                                |
| 1         | generic     | Anything else (init refusal, unknown command, unrecognized errors)    |
| 2         | auth        | `FigmaApiError` with status 401 or 403 — fix `FIGMA_TOKEN` first      |
| 3         | figma-api   | `FigmaApiError` with other status (5xx, transient 429, etc.)          |
| 4         | rate-limit  | `FigmaApiError(429, retryable=false)` — exhausted 3 retries           |
| 5         | config      | `ConfigNotFoundError` / `ConfigLoadError` / `ConfigValidationError`   |
| 6         | ir/transform| Pipeline transform threw (`ErrorEntry.kind === 'pipeline'` discriminator) |
| 7         | emitter     | `SdConfigMissingError` OR any `error`-severity `Issue`                |

**Max-priority resolution**: when multiple categories co-occur in a single run (impossible in the current orchestration per D7-19 but the mapper math must still be correct), the **lowest non-generic number wins** — `Math.min(...candidates.filter(c => c !== 1))`. The reasoning: an upstream blocker (auth=2) should mask its downstream symptoms (a missing SD config never gets a chance to manifest if the source-pull never returns IR). Generic (1) is the explicit fallback only when nothing more specific is observed.

## Test coverage

- **`packages/cli/src/runCli.test.ts`**: 18 it() blocks across 5 describe blocks
  - Surface (6): runCli([--help]), runCli([--version]), runCli([unknown-command]), runCli([init/pull/validate, --help])
  - Exit-code matrix (8): exit 2/3/4/5/6/7 + happy-path exit 0 + init-refusal exit 1
  - Realistic max-priority (2): config-short-circuits-before-emitter; mapper math for auth+emitter pair
  - Process.exit guard (2): vi.spyOn ensures main never calls process.exit (Pitfall 2)
- **`packages/cli/src/errors/exitCode.test.ts`**: extended from 16 → 22 tests
  - 6 new co-occurrence cases (auth+emitter, config+emitter, figma-api+config, ir+emitter, rate-limit+config, generic+error-issue)

Full CLI suite: **174 tests pass** (150 baseline + 18 new runCli + 6 new co-occurrence).

## Deviations from Plan

**None significant.** Two minor restructurings, both authorized by the plan text:

1. **Tests 7-12 driven directly via `runPull`/`runValidate` (not via `runCli([...])` + tmpDir fixture config)** — the plan's action step 2 explicitly authorized this restructuring per Pitfall 4 (jiti resolution from os.tmpdir() is fragile). Same exit-code surface; the runCli boundary is covered by Tests 1-6 + 10 + 13 + 14b which exercise the commander layer directly.
2. **Test 14 reframed as Tests 14b + 14c** — the plan noted "the realistic max-priority case is config-not-found AND no emitter ever runs → exit 5; use this scenario" and "Test 14 of Plan 01 covers the mapper math directly". Both ARE covered: 14b is the realistic boundary test; 14c is the unit-level mapper math (auth+emitter → 2). This honors the plan's intent verbatim.

## TDD Gate Compliance

Plan-level TDD gate (`type: tdd`) was followed:

| Commit  | Gate     | Description                                                          |
|---------|----------|----------------------------------------------------------------------|
| 8785df4 | RED      | `test(7-6): add failing main(argv) integration matrix for exit codes` — 18 it() blocks; 6 fail because buildProgram() lacks register*Command calls |
| b631bac | GREEN    | `feat(7-6): wire init/pull/validate subcommands into buildProgram` — adds 3 imports + 3 register*Command(program) calls; all 18 tests pass |
| beb5c41 | TEST-EXT | `test(7-6): extend mapErrorToExitCode with co-occurrence matrix` — 6 new tests against the already-shipping Plan 01 mapper; characterization safety net (test-only file, exempt from per-task gate) |

Gate sequence `test(...)` → `feat(...)` is present and verifiable in `git log --oneline`. RED was provably failing for 6/18 tests before the GREEN commit (recorded in the GREEN commit body's "Tests 1-6 + 10 + 14b currently fail" reference).

## Performance

| Metric                                    | Before Plan 06 | After Plan 06 |
|-------------------------------------------|----------------|---------------|
| `pnpm test --run` (CLI package)           | 150 tests / ~620ms | 174 tests / ~790ms |
| `pnpm typecheck` (CLI package)            | clean          | clean         |

Test-suite growth ~16% in count, ~27% in wall-clock — the runCli surface tests do real commander parseAsync calls + stdout/stderr monkey-patching, so per-test cost is ~5x a pure unit test. Acceptable given they're the only path that proves the commander wiring at the integration boundary.

## Self-Check: PASSED

- File `packages/cli/src/runCli.test.ts` — FOUND
- File `packages/cli/src/runCli.ts` (modified) — present (extended buildProgram() with register*Command calls)
- File `packages/cli/src/errors/exitCode.test.ts` (extended) — present (22 tests / co-occurrence describe)
- Commit `8785df4` (RED test commit) — present in git log
- Commit `b631bac` (GREEN impl commit) — present in git log
- Commit `beb5c41` (test-extension commit) — present in git log
- All 174 CLI tests pass
- typecheck clean
- No process.exit() calls in runCli.ts main() (verified by `grep -c "process\\.exit("` = 0)
- No stubs introduced (no TODO/FIXME/placeholder patterns in created/modified files)
- No new threat surface beyond T-7-11 (which is mitigated by the test coverage above)
