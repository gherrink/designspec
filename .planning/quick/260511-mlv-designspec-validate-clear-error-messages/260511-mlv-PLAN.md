---
quick_id: 260511-mlv
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - packages/cli/src/log/filterLogger.ts
  - packages/cli/src/log/filterLogger.test.ts
  - packages/cli/src/errors/printError.ts
  - packages/cli/src/errors/printError.test.ts
  - packages/cli/src/runCli.ts
  - packages/cli/src/commands/validate.ts
  - packages/cli/src/commands/pull.ts
  - packages/cli/tests/e2e.test.ts
autonomous: true
requirements: [quick-260511-mlv]
must_haves:
  truths:
    - "Running designspec validate (or pull) at the default level no longer prints 'GET /v1/files/... { attempt: 0 }' debug lines to stderr."
    - "When designspec validate (or pull) exits non-zero, stderr contains a 1-line 'error: ...' summary plus a 1-line actionable hint BEFORE the process returns the exit code."
    - "Running designspec --verbose validate restores the GET-attempt debug stream verbatim."
    - "Running designspec validate --json keeps stdout as parseable JSON; any error message is additive on stderr."
    - "A small set of curated 'info(...)' status lines (≤ 5) is emitted on the happy path of both validate and pull at the default level."
  artifacts:
    - path: packages/cli/src/log/filterLogger.ts
      provides: "filterLogger(inner, { verbose }) helper — wraps a Logger and drops debug calls unless verbose is true"
      exports: ["filterLogger"]
    - path: packages/cli/src/errors/printError.ts
      provides: "printErrorAndMap(err, opts) — single site that prints a 1-line stderr error + hint, then returns the mapErrorToExitCode result for the matching category"
      exports: ["printErrorAndMap"]
    - path: packages/cli/src/runCli.ts
      provides: "Global -v / --verbose option on the root commander program (next to --config)"
      contains: "option('-v, --verbose'"
    - path: packages/cli/src/commands/validate.ts
      provides: "runValidate reads parent --verbose, wraps inner logger via filterLogger, emits curated info() status lines, and routes every catch through printErrorAndMap"
    - path: packages/cli/src/commands/pull.ts
      provides: "runPull mirrors validate: parent --verbose, filterLogger wrap, curated info() status lines (including writing-manifest line), all catches via printErrorAndMap; emitter-error / aggregated-Issue exit-code paths print a final summary line"
  key_links:
    - from: packages/cli/src/runCli.ts
      to: packages/cli/src/commands/validate.ts
      via: "cmd.parent?.opts().verbose pattern (mirrors existing --config plumbing)"
      pattern: "verbose.*parent\\?\\.opts"
    - from: packages/cli/src/runCli.ts
      to: packages/cli/src/commands/pull.ts
      via: "cmd.parent?.opts().verbose pattern (and cmd.parent?.parent?.opts() for pull subcommands tokens/components)"
      pattern: "verbose.*parent"
    - from: packages/cli/src/commands/validate.ts
      to: packages/cli/src/log/filterLogger.ts
      via: "innerLog wrapping BEFORE LoggerWithCapture when opts.log is unset (production path)"
      pattern: "filterLogger\\("
    - from: packages/cli/src/commands/pull.ts
      to: packages/cli/src/log/filterLogger.ts
      via: "innerLog wrapping BEFORE LoggerWithCapture when opts.log is unset (production path)"
      pattern: "filterLogger\\("
    - from: packages/cli/src/commands/validate.ts
      to: packages/cli/src/errors/printError.ts
      via: "every catch block returns printErrorAndMap(err, { kind?, allIssues? })"
      pattern: "printErrorAndMap"
    - from: packages/cli/src/commands/pull.ts
      to: packages/cli/src/errors/printError.ts
      via: "every catch block + the final emitter-errors+allIssues path routes through printErrorAndMap"
      pattern: "printErrorAndMap"
---

<objective>
Fix the verbatim user-reported failure: `designspec validate` (and `designspec pull`) currently prints only raw `GET /v1/files/... { attempt: 0 }` debug noise on stderr and exits 2 with no human-readable explanation. After this plan ships:

1. The debug noise is gone at the default level (filtered at the CLI logger layer) and restored under `-v / --verbose`.
2. Every non-zero exit from `validate` / `pull` is preceded on stderr by a 1-line `error: <what>. <hint>` message covering every category in `mapErrorToExitCode` (auth=2, figma-api=3, rate-limit=4, config=5, pipeline=6, emitter/SD-config-missing=7, aggregated-Issue exits 3/6/7, generic=1).
3. A small curated set of `info(...)` status lines (≤ 5 per command) tells the user which stage is running even at the default level.

Purpose: Failures stop being invisible. Users get an actionable hint (the env var to set, the config path to fix, the rate-limit window to wait out) right next to the exit code; agents driving the CLI get a parseable error line on stderr that complements (but does not replace) the exit code.

Output: New `filterLogger` helper + `printErrorAndMap` helper + global `--verbose` flag on the root program + curated status lines in `runPull` / `runValidate` + every catch / exit-mapping site wired through `printErrorAndMap`. Tests prove (a) GET-attempt noise is gone by default for both commands, (b) human-readable error appears on stderr for the auth (401) and config-not-found cases, (c) `--verbose` restores debug.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@.planning/quick/260511-mlv-designspec-validate-clear-error-messages/260511-mlv-CONTEXT.md
@packages/cli/src/commands/validate.ts
@packages/cli/src/commands/pull.ts
@packages/cli/src/errors/exitCode.ts
@packages/cli/src/errors/index.ts
@packages/cli/src/runCli.ts
@packages/cli/src/log/loggerCapture.ts
@packages/cli/src/log/silentLogger.ts
@packages/core/src/interfaces/logger.ts
@packages/figma/src/client/index.ts
@packages/cli/tests/helpers/runCli.ts
@packages/cli/tests/e2e.test.ts

<interfaces>
Key contracts the executor will use directly — do NOT re-derive by exploring the codebase.

From packages/core/src/interfaces/logger.ts (synchronous Logger, four levels):
- `Logger` shape: `{ debug, info, warn, error }` — each `(message: string, meta?: Record<string, unknown>) => void`.
- `consoleLogger`: minimal reference implementation, already imported by validate.ts and pull.ts.

From packages/cli/src/errors/exitCode.ts:
- `mapErrorToExitCode(errors: readonly ErrorEntry[], allIssues: readonly Issue[]): number`
- `ErrorEntry`: `{ error: unknown, emitter?: string, kind?: 'pipeline' }`
- Category discrimination uses two tiers: `instanceof` (FigmaApiError, ConfigNotFoundError, ConfigLoadError, ConfigValidationError, SdConfigMissingError) PLUS structural matchers (`isFigmaApiErrorShape`, `isConfigErrorShape`, `isSdConfigMissingErrorShape`). The new `printErrorAndMap` MUST reuse these same matchers — re-implementing classification would drift.
- Exit-code table:
  - 2 — FigmaApiError 401/403 (auth)
  - 3 — FigmaApiError other (figma-api) / Issue.source === 'source' (severity error)
  - 4 — FigmaApiError 429 retryable=false OR figmaMessage includes 'rate limit exhausted'
  - 5 — ConfigNotFoundError / ConfigLoadError / ConfigValidationError / `Invalid Config:` prefix
  - 6 — entry.kind === 'pipeline' / Issue.source ∈ {'transform','validate'} (severity error)
  - 7 — SdConfigMissingError / Issue.source === 'emitter' (severity error)
  - 1 — generic
  - 0 — success

From packages/cli/src/errors/index.ts (config errors):
- `ConfigNotFoundError`: `code === 'CONFIG_NOT_FOUND'`, has `searchedFrom: string`
- `ConfigLoadError`:    `code === 'CONFIG_LOAD_FAILED'`, has `configPath: string`, `cause: unknown`
- `ConfigValidationError`: `code === 'CONFIG_INVALID'`, has `configPath: string`, `cause: Error`

From packages/figma/src/client/errors.ts (FigmaApiError public fields — see exitCode.ts comment, line 38-40, for the field-stability contract):
- `name === 'FigmaApiError'`, `status: number`, `retryable: boolean`, optional `figmaMessage?: string`, `figmaCode?: string`.
- 401/403 means token rejected; the actionable hint is `FIGMA_TOKEN` + `file_read` scope.

From packages/style-dictionary/src/runner/errors.ts (`SdConfigMissingError`):
- `name === 'SdConfigMissingError'`, `code === 'SD_CONFIG_NOT_FOUND'`. Has a `searchedFrom: string` (path the emitter looked at) — use it in the hint.

From packages/figma/src/client/index.ts:88 — the source of the GET noise:
- `this.logger.debug(\`GET ${path}\`, { attempt })` — filtered out at the CLI layer by `filterLogger` (no change to figma client).

From packages/cli/src/log/loggerCapture.ts:
- `class LoggerWithCapture implements Logger` — forwards every level to `inner`, captures `info`/`warn`/`error` into `captured: Array<Omit<Issue,'source'>>`. The new `filterLogger` MUST wrap the **inner** logger BEFORE it is handed to `new LoggerWithCapture(...)` so the captured stream is unaffected by the debug filter.

From packages/cli/src/log/silentLogger.ts:
- `silentLogger(): Logger` — returns a fresh no-op Logger. Pattern to model `filterLogger` on (fresh-object return; no shared mutable state).

From packages/cli/src/runCli.ts:
- `buildProgram()` creates the root `Command`, attaches `--config <path>` and `.exitOverride()`. Add `-v, --verbose` here as a sibling option.
- Subcommand actions read `cmd.parent?.opts()` for `--config`; `--verbose` follows the same pattern. `pull tokens` and `pull components` already use `cmd.parent?.parent?.opts()` for the root option — wire `--verbose` the same way for those two subcommands.

From packages/cli/tests/helpers/runCli.ts:
- `runCli(args: string[]) => Promise<{ exitCode: number, stdout: string, stderr: string }>` — in-process commander invocation; already captures stderr. Use this in the new e2e assertions.

From packages/cli/tests/__fixtures__/figma-broken.json + tests/helpers/fakeFigmaSource.ts:
- The existing e2e suite already exercises the broken-snapshot path. The new tests do NOT need to invent a fake Figma client — the existing `createFakeFigmaSource` + the auth-error path via a config that omits `FIGMA_TOKEN` is sufficient.
</interfaces>
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: Add filterLogger helper, printErrorAndMap helper, and global --verbose flag</name>
  <files>
    packages/cli/src/log/filterLogger.ts (new),
    packages/cli/src/log/filterLogger.test.ts (new),
    packages/cli/src/errors/printError.ts (new),
    packages/cli/src/errors/printError.test.ts (new),
    packages/cli/src/runCli.ts (edit — add global --verbose option only)
  </files>
  <behavior>
    filterLogger(inner, { verbose }): Logger
      - When `verbose === true`: returns an object that forwards EVERY level (debug, info, warn, error) verbatim to `inner` — observationally indistinguishable from `inner`.
      - When `verbose === false` (or omitted): returns an object whose `.debug(...)` is a no-op; `.info`, `.warn`, `.error` forward verbatim to `inner`.
      - Returns a FRESH object on each call (mirrors silentLogger.ts; defensive against shared-singleton mutation).
      - Preserves the `Logger` shape from `@designspec/core` exactly — same method signatures, same return type `void`.
      - Does NOT mutate `inner`.
      - filterLogger.test.ts cases:
        * Test 1: `verbose: false` — `.debug('x')` does NOT call inner.debug; `.info`/`.warn`/`.error` DO call inner with identical args (including meta).
        * Test 2: `verbose: true` — `.debug('x', { attempt: 0 })` DOES call inner.debug with the same args.
        * Test 3: Default (no `verbose` key) — same behavior as `verbose: false`.
        * Test 4: Returns a fresh object — `filterLogger(inner, {}) !== filterLogger(inner, {})`.
        * Test 5: Meta is forwarded verbatim for the non-debug levels in both modes.

    printErrorAndMap(err, opts): number
      - Signature: `printErrorAndMap(err: unknown, opts: { kind?: 'pipeline', emitter?: string, json?: boolean }): number`
      - Always returns a number — the same value `mapErrorToExitCode([{ error: err, ...kind, ...emitter }], [])` returns. NO behavior change to the exit code itself.
      - Before returning, writes ONE line to `process.stderr` of the shape `error: <what>. <hint>\n`. Category-specific messages (re-use the SAME discriminators as exitCode.ts — both `instanceof` AND structural matchers, so cross-realm errors are classified consistently):
        * FigmaApiError 401/403 → `error: Figma rejected the API token (<status> <statusText>). Check that FIGMA_TOKEN is set and has the 'file_read' scope.` Hint includes the literal env-var name and the scope name.
        * FigmaApiError 429 retryable=false OR figmaMessage includes 'rate limit exhausted' → `error: Figma rate limit exhausted. Retry after the limit window resets; see https://www.figma.com/developers/api#rate-limits for current quotas.`
        * FigmaApiError other → `error: Figma API request failed (<status><figmaMessage>). Re-run with --verbose for the request trace.` Include `figmaMessage` when present.
        * ConfigNotFoundError → `error: No designspec.config.{ts,js,mjs,cjs} found searching from <searchedFrom>. Run \`designspec init\` to create one.`
        * ConfigLoadError → `error: Failed to load <configPath>: <cause.message>. Fix the config file syntax and retry.`
        * ConfigValidationError → `error: Invalid config at <configPath>: <cause.message>. Update the config to match the schema and retry.`
        * `kind === 'pipeline'` → `error: Pipeline transform failed: <err.message>. Re-run with --verbose for the transform call stack.`
        * SdConfigMissingError → `error: Style Dictionary config not found at <searchedFrom>. Run \`designspec init\` to scaffold style-dictionary.config.cjs, or set \`emitters[].opts.configPath\` in designspec.config.ts.`
        * Generic / unknown → `error: <err.message || String(err)>. Re-run with --verbose for the full trace.`
      - The stderr line is written regardless of `opts.json` — locked decision: errors always go to stderr; `--json` only keeps stdout clean (it does NOT mute the stderr error). `opts.json` is accepted on the helper signature for future-proofing but does NOT change current behavior; the helper writes to stderr unconditionally.
      - When called with `err === undefined`, returns 0 without writing to stderr (defensive — callers should not invoke it on a success path, but a no-op fallback prevents test-time foot-guns).
      - printError.test.ts cases (one per category — all assert on the captured stderr string + the returned exit code):
        * Test 1: FigmaApiError({status:401,retryable:false}) → returns 2, stderr matches /Figma rejected the API token \(401/ AND /FIGMA_TOKEN/ AND /file_read/.
        * Test 2: FigmaApiError({status:403,retryable:false}) → returns 2, same auth message.
        * Test 3: FigmaApiError({status:429,retryable:false}) → returns 4, stderr matches /rate limit exhausted/i.
        * Test 4: FigmaApiError({status:500,retryable:true,figmaMessage:'boom'}) → returns 3, stderr matches /Figma API request failed/ AND /boom/.
        * Test 5: new ConfigNotFoundError('/tmp/x') → returns 5, stderr matches /No designspec\.config/ AND /\/tmp\/x/ AND /designspec init/.
        * Test 6: new ConfigLoadError('/tmp/c.ts', new Error('parse fail')) → returns 5, stderr matches /Failed to load \/tmp\/c\.ts/ AND /parse fail/.
        * Test 7: new ConfigValidationError('/tmp/c.ts', new Error('Invalid Config: missing source')) → returns 5, stderr matches /Invalid config at \/tmp\/c\.ts/ AND /missing source/.
        * Test 8: { kind: 'pipeline', error: new Error('transform threw') } → returns 6, stderr matches /Pipeline transform failed/ AND /transform threw/.
        * Test 9: new SdConfigMissingError({ searchedFrom: '/tmp/x' }) (or whatever the existing constructor signature is — read it) → returns 7, stderr matches /Style Dictionary config not found/ AND /\/tmp\/x/.
        * Test 10: new Error('something else') → returns 1, stderr matches /error: something else/.
        * Test 11: Structural-shape FigmaApiError (plain object with name + status + retryable, NOT an instanceof) → returns the same code and message as Test 1 (cross-realm parity — mirror exitCode.ts's two-tier strategy).
        * Test 12: `printErrorAndMap(undefined, {})` → returns 0, stderr is empty.

    runCli.ts edit (THIS TASK ONLY adds the flag — wiring into commands happens in Task 2):
      - In `buildProgram()`, add `.option('-v, --verbose', 'Verbose output (surfaces debug-level logs from the Figma client and pipeline)')` immediately after the existing `.option('-c, --config <path>', ...)` line and BEFORE `.exitOverride()`.
      - No other change in this task.
  </behavior>
  <action>
    Create `packages/cli/src/log/filterLogger.ts` exporting a single `filterLogger(inner: Logger, opts: { verbose?: boolean }): Logger` function. Follow the silentLogger.ts shape exactly: fresh object on every call, no closure-shared state beyond `inner` and `opts.verbose`. Forward `.info`, `.warn`, `.error` to `inner` verbatim. When `opts.verbose !== true`, `.debug` is a no-op; otherwise it forwards to `inner.debug`. Add the file-top JSDoc explaining (a) why this exists (drops `GET path { attempt }` chatter from packages/figma/src/client/index.ts:88 at the default level), (b) the test-seam contract (callers passing their own `opts.log` to runValidate / runPull SKIP this helper — production path only), and (c) why wrap inner BEFORE LoggerWithCapture (so the captured stream is unaffected by the debug filter; LoggerWithCapture already does not capture debug per loggerCapture.ts:41-42).

    Create `packages/cli/src/log/filterLogger.test.ts` with the 5 cases above. Pattern: build a `captured: Array<['debug'|'info'|'warn'|'error', string, Record<string,unknown>|undefined]>` array, hand a custom Logger whose methods push into it as `inner`, exercise the wrapper, assert on the captured array. Use `describe`/`it`/`expect` from vitest (same imports as silentLogger.test.ts).

    Create `packages/cli/src/errors/printError.ts` exporting `printErrorAndMap(err: unknown, opts?: { kind?: 'pipeline', emitter?: string, json?: boolean }): number`. Implementation:
      - Import the same matchers and classes used by exitCode.ts (FigmaApiError, ConfigNotFoundError, ConfigLoadError, ConfigValidationError, SdConfigMissingError) plus the structural matchers (re-export them as helpers from exitCode.ts if they are currently private — preferred to copy-paste; if exitCode.ts keeps them private, lift them to a sibling `errors/match.ts` and import from BOTH exitCode.ts and printError.ts, so the two files cannot drift).
      - The dispatch order MUST mirror exitCode.ts (FigmaApiError → ConfigError → SdConfigMissingError → kind:'pipeline' → `Invalid Config:` prefix → generic).
      - Write the formatted line via `process.stderr.write('error: ...\n')`. NEVER include the token, raw `meta`, or full stack trace in the stderr line — per the field-stability contract in exitCode.ts:38-40, only public error fields (`message`, `code`, `status`, `retryable`, `figmaMessage`, `figmaCode`, `searchedFrom`, `configPath`) are safe to surface.
      - After printing, compute and return `mapErrorToExitCode([{ error: err, ...(kind ? { kind } : {}), ...(emitter ? { emitter } : {}) }], [])`. Do NOT re-implement the classification — call into exitCode.ts so the printed message and the exit code can never disagree.
      - For `err === undefined`, return 0 immediately (no stderr write).
      - JSDoc: list every category, point at the locked CONTEXT.md decision (1-line message + 1-line hint format), and note that stderr is written regardless of `opts.json` per the locked decision in CONTEXT.md ("Errors always go to stderr regardless of --json").

    Create `packages/cli/src/errors/printError.test.ts` with the 12 cases above. Pattern for stderr capture: spy on `process.stderr.write` via `vi.spyOn(process.stderr, 'write')`, restore in `afterEach`. Assert on (a) returned number === expected exit code AND (b) the captured stderr argument matches the documented regex. For the structural-shape FigmaApiError test, build a plain `Object.assign(new Error('boom'), { name: 'FigmaApiError', status: 401, retryable: false })` — the public error-shape contract guarantees these fields are stable (exitCode.ts:38-40).

    Edit `packages/cli/src/runCli.ts`: add `.option('-v, --verbose', 'Verbose output (surfaces debug-level logs)')` between the existing `.option('-c, --config <path>', ...)` and `.exitOverride()`. Do NOT yet wire it into validate.ts or pull.ts — Task 2 owns that. NO other changes in runCli.ts.

    Verification: run the new unit tests; both files should pass standalone. The existing CLI test suite MUST still pass (the new flag is non-breaking: commander accepts unknown options on subcommands only when configured to, and the root flag is purely additive).
  </action>
  <verify>
    <automated>pnpm --filter designspec test -- --run packages/cli/src/log/filterLogger.test.ts packages/cli/src/errors/printError.test.ts</automated>
  </verify>
  <done>
    - filterLogger.ts exports `filterLogger`; debug is dropped unless verbose=true; info/warn/error always forward.
    - filterLogger.test.ts: all 5 cases pass.
    - printError.ts exports `printErrorAndMap`; every mapErrorToExitCode category (2,3,4,5,6,7,1) has a distinct 1-line stderr message + hint and returns the matching exit code via mapErrorToExitCode (no re-implementation).
    - printError.test.ts: all 12 cases pass, including the cross-realm structural-shape test for FigmaApiError.
    - runCli.ts: `-v, --verbose` is registered on the root program, visible in `--help`, and does NOT yet change the behavior of any subcommand (Task 2 wires it).
    - `pnpm --filter designspec test` (full CLI suite) is green — no regression in validate.test.ts, pull.test.ts, e2e.test.ts.
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Wire --verbose + curated info() lines + printErrorAndMap into validate and pull; add regression e2e tests</name>
  <files>
    packages/cli/src/commands/validate.ts (edit),
    packages/cli/src/commands/pull.ts (edit),
    packages/cli/src/runCli.ts (edit — read --verbose in subcommand actions and pass to runValidate/runPull),
    packages/cli/tests/e2e.test.ts (edit — add 4 regression tests)
  </files>
  <behavior>
    Wiring (validate.ts):
      - Extend `ValidateOptions` with `verbose?: boolean`.
      - In `runValidate`, when `opts.log` is unset (production path), the inner logger becomes:
        * `opts.json === true` → `silentLogger()` (existing behavior; --json wins over --verbose per locked decision in CONTEXT.md).
        * else → `filterLogger(consoleLogger, { verbose: opts.verbose === true })`.
      - When `opts.log` IS set (test seam) → use it verbatim, do NOT wrap with filterLogger (test-seam contract from CONTEXT.md "Claude's Discretion").
      - Then wrap with `new LoggerWithCapture(innerLog)` exactly as today.
      - Curated info() status lines (≤ 5) emitted via `captureLog.info(...)` so they ALSO surface in the captured Issue stream (consistent with the existing `source: 'source'` channel):
        * Before loadConfig (skipped when __testConfig is set): `Loading config…`
        * Before source.pull: `Fetching from source '<config.source.name>'…` (when source.name === 'figma' AND fileId is resolvable, suffix with ` (file <fileId>)`)
        * Before runPipeline: `Running pipeline (${config.pipeline.length} transforms)…` — skip the line entirely when `config.pipeline.length === 0`.
        * Before runChecks: `Running validate checks…`
        * Final: do NOT emit a "Done" line in validate — the issue list is already the final output.
      - Replace EVERY `return mapErrorToExitCode([{ error: err, ... }], [])` catch path with `return printErrorAndMap(err, { ...(kind?: 'pipeline'), json: opts.json === true })`. Three catch blocks: loadConfig (catch), source.pull (catch), runPipeline (catch with kind:'pipeline').
      - For the final exit path `return mapErrorToExitCode([], decorated)`: if the computed code is non-zero (i.e. there is at least one error-severity Issue), write a SINGLE stderr summary line BEFORE returning: `error: validate found <N> error-severity issue(s) (sources: <comma-joined unique Issue.source values>). See output above.` Then return the code unchanged. This satisfies CONTEXT.md "Error-severity Issue[] from the aggregated stream … print a short summary line". Implement this inline (not via printErrorAndMap, which is per-thrown-error). When the code is 0, write nothing.

    Wiring (pull.ts):
      - Extend `PullOptions` with `verbose?: boolean`.
      - In `runPull`, when `opts.log` is unset (production path), the inner log becomes `filterLogger(consoleLogger, { verbose: opts.verbose === true })`. When `opts.log` IS set → use verbatim (test seam). Wrap with `new LoggerWithCapture(...)` as today.
      - Curated info() status lines (≤ 5) via `captureLog.info(...)`:
        * Before loadConfig (skipped when __testConfig is set): `Loading config…`
        * Before source.pull: `Fetching from source '<config.source.name>'…` (with file-id suffix when figma)
        * Before runPipeline: `Running pipeline (${config.pipeline.length} transforms)…` — skip when pipeline length is 0.
        * Before runEmitters: `Running ${selected.length} emitter(s) (scope: ${scope})…`
        * Before writeManifest (only when `!dryRun`): `Writing manifest to <config.outDir>/last-pull.json` — use the resolved path so the user sees exactly where it landed.
      - Replace every catch path that today does `return mapErrorToExitCode([{ error: err }], [])` with `return printErrorAndMap(err, { ...(kind?: 'pipeline') })`. Three catch sites: __testConfigDir guard, loadConfig catch, source.pull catch, runPipeline catch (kind:'pipeline'). The `__testConfigDir` guard is a test-misuse path and does NOT need a user-facing stderr line — keep it as-is (a plain `mapErrorToExitCode` call) and add a one-line code comment noting "test-misuse path, no user-facing message".
      - For the final `return mapErrorToExitCode(errors, allIssues)`: if the computed code is non-zero, write ONE stderr summary line first, then return the code unchanged. Format (mirrors validate):
        * If `errors.length > 0`: `error: pull failed (<errors[0].emitter ?? 'emitter'>: <errors[0].error.message ?? String>). <hint based on the highest-priority error category>.` — for SD-config-missing in particular, hint at `designspec init` or `emitters[].opts.configPath`. For multiple errors, mention `(+ N more — re-run with --verbose for details)`.
        * Else if `allIssues` contains error-severity items: same shape as validate's summary line — `error: pull surfaced <N> error-severity issue(s) (sources: ...). See output above.`
      - The existing `process.stderr.write` for "No emitters matching scope" stays as-is (informational; returns 0 — not an error).

    Wiring (runCli.ts):
      - In each subcommand action that currently reads `cmd.parent?.opts().config`, ALSO read `verbose` from the same parent.opts() call and pass it through to `runPull` / `runValidate`. For `pull tokens` and `pull components` the root is `cmd.parent?.parent` — mirror the existing `--config` pattern there.
      - No structural change beyond passing the flag.

    Regression tests (e2e.test.ts — append new `describe('e2e: verbose + clear error messages (260511-mlv)', ...)` block, do NOT touch existing describes):
      - Test A (default level — pull): with the existing fixture-source happy path, run `designspec pull`. Assert `stderr` does NOT match /GET \/v1\/files/ (the GET-attempt noise is suppressed). The fixture-source uses `createFakeFigmaSource`, which does not call the real Figma client, so this assertion relies on the curated info lines NOT containing `GET /v1/files` AND on `consoleLogger.debug` being filtered. To exercise the actual filtering path, ALSO call the wrapper directly: build a `filterLogger(consoleLogger, { verbose: false })`, capture `process.stderr.write` + `console.debug`, call `.debug('GET /v1/files/x', { attempt: 0 })`, and assert nothing was written to either stream. (This unit-style assertion lives next to the e2e to keep the regression in one place.)
      - Test B (default level — validate): same as Test A but for `designspec validate`.
      - Test C (verbose level): run with the same fixture-source but pass `--verbose` to `runCli(['--verbose', 'pull'])`. Build a `filterLogger(consoleLogger, { verbose: true })` and assert `.debug('GET /v1/files/x', { attempt: 0 })` DOES reach `console.debug` (spy on it). (Pure CLI-end e2e for the noise is hard without the real Figma client; the wrapper-level test is sufficient given Task 1 already proved the per-level branching.)
      - Test D (clear error — auth 401 via pull): configure the e2e harness with a fakeFigmaSource whose `.pull(...)` throws `new FigmaApiError({ status: 401, retryable: false })`. Run `designspec pull`. Assert `exitCode === 2` AND `stderr` matches /error: Figma rejected the API token \(401/ AND /FIGMA_TOKEN/ AND /file_read/. The fakeFigmaSource may need a small extension (e.g. an `onPull` hook that can throw) — extend the helper minimally OR build a one-off `throwingSource: SourceAdapter` inline in the test. Prefer inline (smaller blast radius).
      - Test E (clear error — config not found via validate): create a tmpProject WITHOUT a `designspec.config.ts`, run `designspec validate` from inside it. Assert `exitCode === 5` AND `stderr` matches /No designspec\.config/ AND /designspec init/.
      - All five new tests use the existing `runCli` helper (already captures stderr).
  </behavior>
  <action>
    Edit `packages/cli/src/commands/validate.ts`:
      - Add `verbose?: boolean` to `ValidateOptions` (top of file, next to `log?: Logger`).
      - Import `filterLogger` from `'../log/filterLogger.js'` and `printErrorAndMap` from `'../errors/printError.js'`.
      - In `runValidate`, replace the `innerLog` derivation with the three-branch logic from `<behavior>` (test seam → opts.log verbatim; --json → silentLogger; else → filterLogger(consoleLogger, { verbose })).
      - Insert the four curated `captureLog.info(...)` lines at the documented sites; gate the loadConfig one on `opts.__testConfig === undefined`; gate the pipeline one on `config.pipeline.length > 0`.
      - Replace each of the three existing `return mapErrorToExitCode([{ error: err, ... }], [])` lines with `return printErrorAndMap(err, { kind: 'pipeline' })` (for the pipeline branch) or `return printErrorAndMap(err)` (for the other two). Keep the catch-block structure identical otherwise.
      - At the final `return mapErrorToExitCode([], decorated)` site: split into `const finalCode = mapErrorToExitCode([], decorated); if (finalCode !== 0) { /* write summary line */ } return finalCode`. Compute the unique sources via `new Set(decorated.filter(i => i.severity === 'error').map(i => i.source))` joined by `, `.

    Edit `packages/cli/src/commands/pull.ts`:
      - Add `verbose?: boolean` to `PullOptions`.
      - Import `filterLogger` from `'../log/filterLogger.js'` and `printErrorAndMap` from `'../errors/printError.js'`.
      - In `runPull`, replace `const log = opts.log ?? consoleLogger` with: `const log: Logger = opts.log ?? filterLogger(consoleLogger, { verbose: opts.verbose === true })`. Test-seam preservation: when `opts.log` is set, the wrapper is bypassed.
      - Insert the five curated `captureLog.info(...)` lines at the documented sites with the same gates as validate.
      - Replace the three substantive catch blocks (loadConfig, source.pull, runPipeline) with `return printErrorAndMap(err)` / `return printErrorAndMap(err, { kind: 'pipeline' })`. Leave the `__testConfigDir` guard catch as-is with the code comment noted above.
      - At the final `return mapErrorToExitCode(errors, allIssues)`: split the same way as validate. Pick the summary message based on whether `errors.length > 0` (errors-first) or only `allIssues` has error-severity items (issues-only summary). For `errors.length > 0`, map the first error to its category-specific hint via the SAME logic as `printErrorAndMap` — DRY this by exporting a small `categoryHint(err): string` helper from `errors/printError.ts` and re-using it here. (If exporting feels too much, inline a switch on `errors[0].emitter` + the structural matchers — keep the surface small.)

    Edit `packages/cli/src/runCli.ts`:
      - In each `.action(...)` callback (init, pull root, pull tokens, pull components, validate), read `verbose` from the same `cmd.parent?.opts()` (or `cmd.parent?.parent?.opts()` for the two pull subcommands) call that already reads `config`. Pass `verbose` through to `runPull` / `runValidate`. For `init`, no change (init does not use a logger today).

    Edit `packages/cli/tests/e2e.test.ts`:
      - Append a new top-level describe `e2e: verbose + clear error messages (260511-mlv)` with the 5 tests from `<behavior>`. Re-use `createTmpProject`, `runCli`, `createFakeFigmaSource`, the fixture template. For Test D (auth-error), define a `throwingSource: SourceAdapter` inline that throws `new FigmaApiError({ status: 401, retryable: false })` from `.pull()`; wire it via a small variant of the fixture-template OR by writing a `designspec.config.ts` whose `source` is a throwing module — easiest is a `__testConfig` route via `runValidate` directly (NOT runCli), but the locked decision is to assert on the user-visible stderr, so prefer the runCli path with a config that imports a local `throwing-source.ts` written by the test. Pick whichever lands in fewer lines without weakening the assertion that stderr contains the error message.
      - For Test E (config-not-found), use `createTmpProject({ bare: true, scaffoldSdConfig: false })` and run `designspec validate` directly (do NOT call `init` first). Assert on exitCode + stderr.
      - For Tests A/B/C, the inline `filterLogger` wrapper assertions can live inside the describe alongside the e2e calls — they are quick and document the contract end-to-end.

    Run `pnpm --filter designspec build` after editing to confirm no TypeScript regressions. The new `verbose` field is purely additive on the existing options interfaces.
  </action>
  <verify>
    <automated>pnpm --filter designspec test -- --run packages/cli/tests/e2e.test.ts packages/cli/src/commands/validate.test.ts packages/cli/src/commands/pull.test.ts packages/cli/src/log/filterLogger.test.ts packages/cli/src/errors/printError.test.ts && pnpm --filter designspec typecheck</automated>
  </verify>
  <done>
    - `runValidate` and `runPull` accept `verbose?: boolean`; production path wraps `consoleLogger` with `filterLogger`; --json keeps `silentLogger()`; test seam (opts.log set) bypasses the wrapper.
    - Both commands emit ≤ 5 curated `info(...)` status lines on the happy path at the default level; lines respect the gates (skip when __testConfig set, skip pipeline line when length 0).
    - Every catch in validate.ts and pull.ts (except the `__testConfigDir` test-misuse guard) routes through `printErrorAndMap`.
    - The final-exit summary line is emitted on stderr for both commands when the computed exit code is non-zero (errors-from-throws covered by printErrorAndMap; errors-from-Issue-aggregation covered by the new summary).
    - Global `-v, --verbose` flag visible in `designspec --help`, plumbed through to both commands' actions in runCli.ts.
    - Five new e2e regression tests pass: default-level noise gone (pull + validate), verbose restores noise, auth-401 path produces /error: Figma rejected the API token/ on stderr + exit 2, config-not-found path produces /No designspec\.config/ on stderr + exit 5.
    - Full `pnpm --filter designspec test` suite green; `pnpm --filter designspec typecheck` green; no regression in existing validate.test.ts / pull.test.ts (their fixtures pass `opts.log`, which keeps the test-seam path).
  </done>
</task>

</tasks>

<verification>
End-to-end verification of the user-reported failure path:

1. From a tmp project with a `designspec.config.ts` that wires `figmaSource({ token: 'invalid' })`:
   - Run `designspec validate` — stderr MUST contain `error: Figma rejected the API token (401 ...). Check that FIGMA_TOKEN is set and has the 'file_read' scope.` followed by exit 2. Stderr MUST NOT contain `GET /v1/files/`.
   - Run `designspec --verbose validate` — stderr MUST contain BOTH the GET-attempt trace AND the `error: Figma rejected the API token ...` line.
   - Same two assertions for `designspec pull`.
2. From a tmp project WITHOUT a config: `designspec validate` → exit 5, stderr contains /No designspec\.config/ and a `designspec init` hint.
3. From an existing happy-path fixture project: `designspec pull` → stderr contains the curated info lines (`Fetching from source 'figma'`, `Running pipeline`, `Running 2 emitter(s)`, `Writing manifest to .designspec/last-pull.json`), exit 0.
4. `designspec --json validate` against a broken fixture → stdout is parseable JSON (no info-line leakage); stderr contains the human error summary line + exit 6.
5. No category in `mapErrorToExitCode` (auth 2, figma-api 3, rate-limit 4, config 5, pipeline 6, emitter 7, aggregated-Issue 3/6/7, generic 1) returns its exit code without ALSO writing a 1-line `error: ...` to stderr — assert by reading every `return ... printErrorAndMap` / final-summary call site in validate.ts and pull.ts and tracing back to a printError.test.ts case.
</verification>

<success_criteria>
- `pnpm --filter designspec test` (full suite) passes.
- `pnpm --filter designspec typecheck` passes.
- `pnpm --filter designspec build` succeeds.
- Grep gate (filter strips comments; bare `== 0` forbidden): `grep -rn --include='*.ts' -v '^\s*\(\*\|//\|/\*\)' packages/cli/src/commands/validate.ts packages/cli/src/commands/pull.ts | grep -E "return mapErrorToExitCode\(\[\{ error" | wc -l` — expected 0 (every original catch-site has been replaced).
- Curated info-line gate: `grep -cE "captureLog\.info\(" packages/cli/src/commands/validate.ts` ≤ 4 and `grep -cE "captureLog\.info\(" packages/cli/src/commands/pull.ts` ≤ 5 (locked decision: at most ~5 status lines per command).
- New helper files exist: `packages/cli/src/log/filterLogger.ts`, `packages/cli/src/errors/printError.ts`, and their `.test.ts` siblings.
- `designspec --help` lists `-v, --verbose`.
- Manual smoke test against the real Figma API with an invalid token (locally, not in CI) reproduces the exact stderr message format documented in CONTEXT.md `<specifics>`.
</success_criteria>

<output>
After completion, create `.planning/quick/260511-mlv-designspec-validate-clear-error-messages/260511-mlv-SUMMARY.md` capturing:
- What changed (filterLogger, printErrorAndMap, --verbose, info-lines, error-printing wiring).
- The exact stderr line shape for each `mapErrorToExitCode` category (so future maintainers can grep for the format).
- Why the filter wraps the INNER logger BEFORE LoggerWithCapture (so captured Issue stream stays unaffected by the debug filter).
- Why --json does NOT mute stderr error lines (locked decision: errors are additive on stderr regardless of --json).
- Test-seam contract (callers passing `opts.log` skip the filterLogger wrap — keeps validate.test.ts and pull.test.ts green without modification).
- The two-tier discriminator parity (printError.ts uses the same instanceof + structural matchers as exitCode.ts; lifted to a shared `errors/match.ts` if extraction was required).
</output>
