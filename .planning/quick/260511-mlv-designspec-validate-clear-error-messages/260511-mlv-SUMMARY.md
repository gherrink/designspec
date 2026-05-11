---
quick_id: 260511-mlv
plan: 01
status: complete
completed_date: 2026-05-11
commits:
  - 0ebc189 — feat(quick-260511-mlv): add filterLogger + printErrorAndMap helpers + global --verbose flag
  - 52c07cc — feat(quick-260511-mlv): wire --verbose, curated info lines, and printErrorAndMap into validate + pull
files_created:
  - packages/cli/src/log/filterLogger.ts
  - packages/cli/src/log/filterLogger.test.ts
  - packages/cli/src/errors/printError.ts
  - packages/cli/src/errors/printError.test.ts
  - packages/cli/src/errors/match.ts
files_modified:
  - packages/cli/src/errors/exitCode.ts
  - packages/cli/src/runCli.ts
  - packages/cli/src/commands/validate.ts
  - packages/cli/src/commands/pull.ts
  - packages/cli/tests/e2e.test.ts
tests_added: 22
tests_total_after: 227
---

# Quick Task 260511-mlv: designspec validate / pull — clear error messages + verbose mode — Summary

**One-liner:** Silenced the `GET /v1/files/... { attempt: 0 }` debug chatter at the CLI's default verbosity level (restored under `-v / --verbose`), and routed every non-zero exit from `validate` / `pull` through a single `printErrorAndMap` helper that prints a 1-line `error: <what>. <hint>` on stderr for every `mapErrorToExitCode` category.

## What changed

### New helpers (Task 1)

- **`packages/cli/src/log/filterLogger.ts`** — `filterLogger(inner: Logger, { verbose })` wraps an inner Logger. `verbose: true` forwards `.debug` verbatim; otherwise `.debug` is a no-op. `.info`, `.warn`, `.error` ALWAYS forward. Returns a fresh object on every call (mirrors `silentLogger.ts`).
- **`packages/cli/src/errors/printError.ts`** — `printErrorAndMap(err, opts)` builds a category-specific 1-line stderr message via the exported `buildErrorLine(err, opts)` helper, then routes through `mapErrorToExitCode` so the printed message and the returned exit code cannot drift. Public exports: `printErrorAndMap`, `buildErrorLine`, `PrintErrorOptions`.
- **`packages/cli/src/errors/match.ts`** — Cross-realm structural matchers (`isFigmaApiErrorShape`, `isSdConfigMissingErrorShape`, `isConfigErrorShape`) lifted out of `exitCode.ts` so `printError.ts` and `exitCode.ts` share one source of truth. No drift possible between the printed message and the returned exit code.
- **`packages/cli/src/runCli.ts`** — Registered `-v, --verbose` as a global option on the root commander program (sibling of `-c, --config`). Visible in `designspec --help`.

### Wiring (Task 2)

- **`runValidate` / `runPull`** accept `verbose?: boolean`. Three-branch logger derivation on the production path:
  1. `opts.log` set → use verbatim (TEST SEAM; bypasses filter — keeps existing `validate.test.ts` / `pull.test.ts` green).
  2. `opts.json === true` → `silentLogger()` (existing behavior; `--json` wins over `--verbose`).
  3. Otherwise → `filterLogger(consoleLogger, { verbose })`.
- **Curated `log.info(...)` status lines** at the default verbosity level (≤ 4 in validate, ≤ 5 in pull):
  - validate: `Loading config…` → `Fetching from source '<name>' (file <fileId>)…` → `Running pipeline (<N> transforms)…` (skipped when pipeline length is 0) → `Running validate checks…`.
  - pull: `Loading config…` → `Fetching from source '<name>' (file <fileId>)…` → `Running pipeline (<N> transforms)…` (skipped when length is 0) → `Running <N> emitter(s) (scope: <scope>)…` → `Writing manifest to <outDir>/last-pull.json` (only when `!dryRun`).
  - **Routing decision:** These status lines go through the FILTERED inner `log` (NOT through `captureLog`). Routing through `captureLog` would write them into `manifest.issues` (W7 channel), breaking the canonical `source → transform → validate` 3-stream contract for `validate` and the `REQ-change-manifest` contract for `pull`. Existing tests assert on those streams; the status lines belong to the user-visible stderr only.
- **Every substantive catch** in `validate.ts` and `pull.ts` routes through `printErrorAndMap`:
  - loadConfig catch (both commands).
  - source.pull catch (both commands).
  - runPipeline catch — `{ kind: 'pipeline' }` (both commands).
  - The `__testConfigDir` guard in pull.ts is preserved as a plain `mapErrorToExitCode` call (test-misuse path; no user-facing message — documented inline).
- **Final-exit summary line.** When the computed exit code is non-zero AND no thrown error was already routed through `printErrorAndMap`, write ONE summary line on stderr BEFORE returning the exit code:
  - **validate:** `error: validate found <N> error-severity issue(s) (sources: <unique-source-list>). See output above.`
  - **pull (errors[].length > 0):** the same `buildErrorLine(errors[0].error, …)` message used by `printErrorAndMap` (so SD-config-missing → "Style Dictionary config not found at …", auth-401 → "Figma rejected the API token …"). When `errors.length > 1`, suffix `(+ N more — re-run with --verbose for details)`.
  - **pull (issues-only):** `error: pull surfaced <N> error-severity issue(s) (sources: <unique-source-list>). See output above.`

### Tests added (22)

- `filterLogger.test.ts` — 5 cases: verbose:false drops debug, verbose:true forwards debug, default mode, fresh-object guarantee, meta forwarding verbatim.
- `printError.test.ts` — 12 cases: one per exit-code category (auth/rate-limit/figma-api/config×3/pipeline/emitter/generic) + structural-shape FigmaApiError cross-realm parity + `printErrorAndMap(undefined, {})` no-op success path.
- `tests/e2e.test.ts` regression block (5): default-level pull + validate produce no `GET /v1/files` chatter, wrapper-level `--verbose` restores debug, auth-401 source via a throwing config → exit 2 + `error: Figma rejected the API token (401)`, bare project (no config) → exit 5 + `error: No designspec.config`.

## Stderr line shape — quick reference for future maintainers

| Category                 | Exit | Stderr `error: ...` line shape                                                                                            |
| ------------------------ | ---- | ------------------------------------------------------------------------------------------------------------------------- |
| auth (FigmaApiError 401/403)        | 2 | `error: Figma rejected the API token (<status> <figmaMessage?>). Check that FIGMA_TOKEN is set and has the 'file_read' scope.` |
| figma-api (FigmaApiError other)     | 3 | `error: Figma API request failed (<status> <figmaMessage?>). Re-run with --verbose for the request trace.`                |
| rate-limit (FigmaApiError 429 or "rate limit exhausted") | 4 | `error: Figma rate limit exhausted. Retry after the limit window resets; see https://www.figma.com/developers/api#rate-limits for current quotas.` |
| config-not-found         | 5    | `error: No designspec.config.{ts,js,mjs,cjs} found searching from <searchedFrom>. Run \`designspec init\` to create one.` |
| config-load-failed       | 5    | `error: Failed to load <configPath>: <cause.message>. Fix the config file syntax and retry.`                              |
| config-invalid           | 5    | `error: Invalid config at <configPath>: <cause.message>. Update the config to match the schema and retry.`                |
| pipeline (kind:'pipeline')          | 6 | `error: Pipeline transform failed: <err.message>. Re-run with --verbose for the transform call stack.`                    |
| emitter (SdConfigMissingError)      | 7 | `error: Style Dictionary config not found at <configPath>. Run \`designspec init\` to scaffold style-dictionary.config.cjs, or set \`emitters[].opts.configPath\` in designspec.config.ts.` |
| generic                  | 1    | `error: <err.message>. Re-run with --verbose for the full trace.`                                                         |
| aggregated-issue summary (validate) | non-zero | `error: validate found <N> error-severity issue(s) (sources: <unique-list>). See output above.`                |
| aggregated-issue summary (pull)     | non-zero | `error: pull surfaced <N> error-severity issue(s) (sources: <unique-list>). See output above.`                 |

## Design decisions captured

1. **filterLogger wraps INNER logger BEFORE LoggerWithCapture.** `LoggerWithCapture` forwards `debug` to its inner but does NOT capture it (`loggerCapture.ts:41-42`). Wrapping `filterLogger(consoleLogger, …)` BEFORE handing to `LoggerWithCapture` means the captured Issue stream is unaffected by the debug filter — only the user-visible stderr stream is. Test-seam callers passing their own `opts.log` skip the wrap entirely.

2. **Curated info() lines go through `log`, NOT `captureLog`.** Status messages are not Issues. Routing them through `captureLog` would pollute `manifest.issues` (`pull` W7 channel) and validate's source-stream output — breaking existing tests AND the canonical `source → transform → validate` invariant. The pre-dispatch plan suggested `captureLog.info(...)`; we deviated to `log.info(...)` after running existing tests showed the regression. Documented inline in both `validate.ts` and `pull.ts`.

3. **`--json` does NOT mute stderr error lines.** Locked CONTEXT.md decision: errors always go to stderr regardless of `--json`. `--json` keeps stdout clean (only the structured JSON), but the human-readable error summary remains additive on stderr — agents driving the CLI can ignore it; humans get an actionable message. `printErrorAndMap`'s `opts.json` is accepted for future-proofing but does NOT change current behavior.

4. **`--verbose` is additive; `--json` wins on stdout.** When `--verbose --json` are combined, the inner logger is `silentLogger()` (stdout stays clean) but the stderr error line still fires. Documented in the `runCli.ts` help text.

5. **Test-seam contract.** Callers passing `opts.log: Logger` SKIP the `filterLogger` wrap entirely. This keeps `validate.test.ts` and `pull.test.ts` green without modification — every test already passes a captured logger via `opts.log`. The wrap fires ONLY on the production path (CLI invocation via `runCli`).

6. **Two-tier discriminator parity (`errors/match.ts`).** `exitCode.ts` and `printError.ts` import the SAME matchers (`isFigmaApiErrorShape`, `isSdConfigMissingErrorShape`, `isConfigErrorShape`) from `errors/match.ts`. The pre-existing exitCode.ts had these as file-private helpers; we lifted them to a sibling module so the classification cannot drift between the printed message and the returned exit code. `exitCode.ts` itself is otherwise unchanged.

## Verification commands

```bash
# Unit tests for the two new helpers
pnpm --filter designspec exec vitest run src/log/filterLogger.test.ts src/errors/printError.test.ts
# → 17 tests pass

# Full CLI suite (existing + new)
pnpm --filter designspec test
# → 227 tests pass

# Typecheck
pnpm --filter designspec typecheck
# → no errors

# --verbose visible in help
node packages/cli/bin/designspec.mjs --help | grep verbose
# →   -v, --verbose        Verbose output (surfaces debug-level logs from the Figma client and pipeline; --json keeps stdout clean regardless)

# Grep gate: no naive mapErrorToExitCode catch sites left
grep -nE "return mapErrorToExitCode\(\[\{ error" packages/cli/src/commands/validate.ts packages/cli/src/commands/pull.ts
# → no matches (the lone `mapErrorToExitCode` call in pull.ts is the __testConfigDir test-misuse guard)

# Info-line gate
grep -cE "innerLog\.info|log\.info" packages/cli/src/commands/validate.ts packages/cli/src/commands/pull.ts
# → validate.ts: 4, pull.ts: 5 (both within the ≤ 5 budget)
```

## Deviations from plan

### [Rule 1 — Bug] Curated info() lines routed through filtered logger, NOT captureLog

- **Found during:** Task 2, first test run.
- **Issue:** The pre-dispatch plan said "emit curated info() status lines via `captureLog.info(...)` so they ALSO surface in the captured Issue stream". Following that prescription verbatim broke 4 existing tests:
  - `validate.test.ts:test 27` — happy path expected no issue output, got status lines in source channel.
  - `validate.test.ts:test 31` — canonical 3-stream order test expected `source-side flag` as the first source Issue; got `Fetching from source 'figma'…` first.
  - `pull.test.ts:test 39a` — W7 contract expected only the source-adapter `ctx.log.warn` call in `manifest.issues`; got status lines first.
  - `e2e.test.ts:criterion #6` — `--json` validate broken-fixture expected only validate-hygiene warns in `issues[]`; got status lines too.
- **Fix:** Route status lines through the filtered inner `log` (i.e. `innerLog.info(...)` in validate, `log.info(...)` in pull) — NOT through `captureLog`. Status lines reach the user-visible stderr at the default level (because `filterLogger` does not filter `info`) but do NOT enter `manifest.issues` / validate output. This preserves the canonical 3-stream contract and the `REQ-change-manifest` W7 invariant.
- **Files modified:** `packages/cli/src/commands/validate.ts`, `packages/cli/src/commands/pull.ts`.
- **Commit:** `52c07cc` (Task 2).
- **Documentation:** Inline comment in both command bodies explains the routing decision and points at the regressing tests / contracts.

No other deviations. No auth gates. No architectural changes.

## Self-Check: PASSED

- `packages/cli/src/log/filterLogger.ts` — FOUND.
- `packages/cli/src/log/filterLogger.test.ts` — FOUND.
- `packages/cli/src/errors/printError.ts` — FOUND.
- `packages/cli/src/errors/printError.test.ts` — FOUND.
- `packages/cli/src/errors/match.ts` — FOUND.
- `packages/cli/src/errors/exitCode.ts` — MODIFIED (matchers lifted to `match.ts`).
- `packages/cli/src/runCli.ts` — MODIFIED (-v/--verbose option registered).
- `packages/cli/src/commands/validate.ts` — MODIFIED (verbose plumbing + info lines + printErrorAndMap).
- `packages/cli/src/commands/pull.ts` — MODIFIED (verbose plumbing + info lines + printErrorAndMap + final summary).
- `packages/cli/tests/e2e.test.ts` — MODIFIED (5 regression tests appended).
- Commit `0ebc189` — FOUND.
- Commit `52c07cc` — FOUND.
- Full CLI suite — 227 / 227 pass.
- Typecheck — clean.
- `designspec --help` lists `-v, --verbose` — verified.
