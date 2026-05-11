---
quick_id: 260511-mlv
description: "designspec validate: clear error messages + verbose mode"
date: 2026-05-11
status: ready-for-planning
---

# Quick Task 260511-mlv: designspec validate — clear error messages + verbose mode — Context

**Gathered:** 2026-05-11
**Status:** Ready for planning

<domain>
## Task Boundary

`designspec validate` (and `designspec pull` — same bug) currently surfaces only raw debug output from the Figma client (`GET /v1/files/<id> { attempt: 0 }`, `GET /v1/files/<id>/variables/local { attempt: 0 }`) on stderr and then exits with a status code (e.g. `2` = auth) with **no human-readable error message**. The user has no way to tell what went wrong.

Two fixes, in one quick task:

1. **Clear error messages.** When `source.pull`, `loadConfig`, `runPipeline`, or any caught error path returns a non-zero exit code via `mapErrorToExitCode`, the CLI MUST also print a one-line stderr message describing what failed and what to do about it, BEFORE returning the exit code to commander.
2. **Verbose mode.** Add a global `-v`/`--verbose` flag on the root `commander` Program. At the default level, drop `logger.debug` chatter (the GET-attempt lines). With `--verbose`, surface debug. Independently, add a small set of high-signal `logger.info` status lines so the user sees "what is happening" even at the default level.

Out of scope: the `init` command (its failure surface is small and reported correctly already), structured/JSON error output (we will emit plain text on stderr), full structured logger reform (no leveled-logger framework), color/spinner output.

</domain>

<decisions>
## Implementation Decisions

### Default log level (no flags)
- **Drop `debug` entirely at the default level** — the `GET /v1/files/... { attempt: 0 }` noise comes from `packages/figma/src/client/index.ts:88` calling `logger.debug('GET path', { attempt })`. With debug filtered out, that whole class of noise disappears.
- **Keep `warn` and `error`** as-is on stderr.
- **Emit a curated set of short `info` status lines** at the CLI layer (validate.ts / pull.ts) so the user sees what is currently happening even without `--verbose`. Examples (one line each, short and concrete):
  - `Loading config…`
  - `Fetching Figma file <fileId>…`
  - `Running pipeline (<N> transforms)…`
  - `Running validate checks…`
  - `Writing manifest to <path>` (pull only)
  - `Done in <Xs>` (final timing — keep it cheap)
- Existing scattered `ctx.log.warn(...)` calls (rate-limit-type=low, variables 402/403) stay — they are already warn-level.

### Verbose tier
- **`-v` / `--verbose` is a single boolean flag** (not multi-level `-v`/`-vv`). When set, `logger.debug` is forwarded too. The verbose level surfaces the existing Figma client debug stream (`GET path { attempt }`, `429 retry K/N after Mms`) verbatim — these are valuable when actually debugging API behavior.
- No `--quiet` / `--silent` flag in this task (out of scope; `--json` already implies silent inner logger).

### Error message format
- **1-line stderr message + 1-line hint** when a caught error maps to a non-zero exit code. Format: `error: <what>. <Actionable hint with the relevant identifier (file id, env var, config path, etc.).>`
- Distinct, mapped messages per error category (matches `mapErrorToExitCode` categories):
  - `FigmaApiError` status 401/403 (exit 2) — token rejected; mention `FIGMA_TOKEN` and `file_read` scope.
  - `FigmaApiError` status 429 retryable=false (exit 4) — rate limit exhausted; suggest retry later.
  - `FigmaApiError` other (exit 3) — generic Figma API failure; print `status` + `figmaMessage` if present.
  - `ConfigNotFoundError` / `ConfigLoadError` / `ConfigValidationError` (exit 5) — print which file, which validation issue.
  - Pipeline error (exit 6) — transform threw; print transform name + the error message.
  - `SdConfigMissingError` (exit 7) — print which path the emitter looked at.
  - Generic / unknown (exit 1) — print the raw error message as last resort.
- Error-severity `Issue[]` from the aggregated stream (the `validate` exit-6/-7 path, no thrown error): print a short summary line `error: validate found N error-severity issues (...). See output above.` so the user understands why the exit code is non-zero even after the formatted issue list scrolled by.
- Errors always go to **stderr** regardless of `--json`. Under `--json`, stdout still receives only the structured JSON payload; the stderr error line is additive and parseable separately.

### Verbose flag placement
- Add `-v`, `--verbose` as a **global option on the root commander program** in `packages/cli/src/runCli.ts` (`buildProgram()`), right next to the existing `--config <path>` option. Each subcommand reads it from the parent (`cmd.parent?.opts()`), the same pattern `validate` already uses for `--config`.
- The flag does not need to be re-declared per command; commander surfaces it as `program.opts().verbose` everywhere.

### Claude's Discretion
- **Where to implement the level filter.** Add a tiny `filterLogger(inner, { verbose })` helper in `packages/cli/src/log/` that wraps a `Logger` and drops `debug` calls unless `verbose` is true. `runPull` and `runValidate` build their inner logger via this helper before passing it into `LoggerWithCapture`. Keep it minimal — no level enums, no severity-to-number mapping.
- **`--json` interplay.** `--json` keeps using `silentLogger()` as the inner logger (existing behavior). When `--verbose --json` are combined, `--json` wins — keep stdout clean; user is asking for machine-readable output. Document this in the flag description.
- **Status-line cadence.** Emit at most ~5 info lines per command in the happy path. Do not log a status line per token / per node / per file — keep the default output to "what stage are we in".
- **Test seam.** Tests already inject a `Logger` via `opts.log`. The filter helper is wired only when `opts.log` is unset (i.e. production path). Test callers passing their own logger keep full control.
- **Error printing site.** Implement a single `printErrorAndMap(err, opts)` helper next to `mapErrorToExitCode` (or in a sibling `errors/printError.ts`) so the print + exit-code-mapping logic lives in one place and stays consistent across `validate.ts` and `pull.ts`. Each `catch` block becomes `return printErrorAndMap(err, { kind })` (or similar) — small surface, low risk.

</decisions>

<specifics>
## Specific Ideas

- Reported failure mode (verbatim):
  ```
  GET /v1/files/M1PCTMbRgNB4oKSki0ZS0b { attempt: 0 }
  GET /v1/files/M1PCTMbRgNB4oKSki0ZS0b/variables/local { attempt: 0 }
  ```
  …followed by exit code 2 and nothing else. After this task, the same situation should produce something like:
  ```
  Loading config…
  Fetching Figma file M1PCTMbRgNB4oKSki0ZS0b…
  error: Figma rejected the API token (401 Unauthorized). Check that FIGMA_TOKEN is set and has the `file_read` scope.
  ```
  and `designspec --verbose validate` should additionally surface the existing `GET path { attempt }` debug lines.

- Related call sites:
  - `packages/cli/src/commands/validate.ts:138` — `runValidate`, the default inner logger and the two catch blocks at L163-166 and L175-178.
  - `packages/cli/src/commands/pull.ts` — `runPull`, mirroring catch blocks.
  - `packages/cli/src/errors/exitCode.ts` — `mapErrorToExitCode` (no changes needed; the new printer reads the same categories).
  - `packages/cli/src/runCli.ts` — where the global `--verbose` flag is added.
  - `packages/figma/src/client/index.ts:88` — the source of the GET noise (no change needed; we filter it at the CLI layer).

</specifics>

<canonical_refs>
## Canonical References

- `docs/technical-spec.md:412-421` and `CON-error-handling` — exit-code table; the new printer maps human messages onto the same buckets, so the user-facing message and the exit code agree.
- `packages/cli/src/errors/exitCode.ts` — the authoritative category list (auth=2, figma-api=3, rate-limit=4, config=5, pipeline=6, emitter=7, generic=1, success=0). The new error printer MUST cover every category to avoid silent-exit regressions.
- `packages/core/src/interfaces/logger.ts:18-23` — `Logger` interface (synchronous, `debug`/`info`/`warn`/`error`). The verbose helper preserves this shape.

</canonical_refs>
