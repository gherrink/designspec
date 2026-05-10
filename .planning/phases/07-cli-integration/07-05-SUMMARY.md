---
phase: 7
plan: 5
subsystem: cli-integration
tags: [tdd, validate-command, hygiene-checks, figma-deeplink, issue-aggregation, output-formatting]
dependency_graph:
  requires:
    - "@designspec/core public surface — Issue, IssueLocation, Logger, runPipeline, consoleLogger, warn/info/error helpers (Phase 2 + Phase 3)"
    - "packages/cli/src/log/loggerCapture.ts (Plan 04 — canonical LoggerWithCapture; imported, NOT recreated)"
    - "packages/cli/src/config/loadConfig.ts (Plan 02 — runValidate calls this)"
    - "packages/cli/src/errors/exitCode.ts (Plan 01 — runValidate routes config/source/pipeline errors via mapErrorToExitCode)"
    - "packages/cli/src/commands/pull.ts (Plan 04 — ExitError reused for commander wiring)"
    - "packages/cli/tests/helpers/fakeFigmaSource.ts (Plan 04 — test fixture source adapter)"
    - "packages/cli/tests/fixtures/figma-responses/happy-path-3-components.ts (Plan 04 — IR fixture)"
    - "packages/cli/tests/helpers/silentLogger.ts (Plan 01 — test-only capturing logger)"
  provides:
    - "buildFigmaUrl(fileId, nodeId) → string — deep-link builder per docs/technical-spec.md:406"
    - "slotWithoutPreferredComponents(ir) → Issue[] (warn, source: 'validate') — flag empty preferredComponents"
    - "namingConvention(ir) → Issue[] (warn, source: 'validate') — PascalCase Components, dot.path Tokens"
    - "runChecks(ir) → Issue[] — composer (namingConvention then slotWithoutPreferredComponents)"
    - "formatIssueText(issue) → string — single-line `<SEVERITY>: <message> [<location>] → <figmaUrl>`"
    - "formatIssuesText(issues) → string — grouped-by-source canonical-order rendering (source → transform → emitter → validate)"
    - "formatIssuesJson(issues) → string — `{ \"issues\": Issue[] }` with 2-space indent + trailing newline"
    - "silentLogger() → Logger — production no-op (lives in src/log/, NOT tests/)"
    - "runValidate(opts) → Promise<number> — orchestrates source + pipeline + checks → 3-stream aggregation → text/json output → exit 0/6"
    - "registerValidateCommand(program) — wires `designspec validate [--json]` onto a commander Program"
    - "ValidateOptions interface — { json?, configOverride?, cwd?, log?, __testConfig?, __testFileId? }"
  affects:
    - "Plan 07-06 (runCli wiring) — calls registerValidateCommand from buildProgram(); ExitError already wired in main()'s catch"
    - "Plan 07-07 (e2e) — exercises runValidate against the broken-fixture e2e (ROADMAP success criterion #5)"
    - "Plan 07-08 (bin shim) — no new dependency; `validate` returns numeric exit codes through ExitError"
tech-stack:
  added: []
  patterns:
    - "3-stream Issue aggregation in canonical order (RESEARCH Pitfall 12): source → transform → validate. Source-adapter ctx.log.* calls captured via LoggerWithCapture (Plan 04 reuse) and stamped source: 'source' at the merge site"
    - "figmaUrl decoration is a post-aggregation step gated on config.source.name === 'figma' AND a known fileId — non-Figma sources cleanly skip URLs (defensive for hypothetical v2 adapters)"
    - "Production silentLogger lives at src/log/silentLogger.ts (NOT tests/) so tsup ships it in the bundle (plan-checker B1). The tests/helpers/silentLogger.ts is a different (capturing) helper used only by tests"
    - "Test seam pattern (__testConfig + __testFileId) on runValidate matches Plan 04's __testConfig family on runPull — Production code path through loadConfig is exercised in Plan 07 e2e"
    - "validate writes ZERO files — tested in Test 34 by asserting fs.existsSync('.designspec') === false after a run (REQ-validate-hygiene 'writes nothing'). No emitter is invoked even when configured (recordingEmitter sink.called is falsy)"
    - "DOT_PATH regex deliberately omits the /i flag — `/^[a-z][a-z0-9]*(?:\\.[a-z][a-z0-9]*)*$/` — so PascalCase tokens like 'ColorPrimary' fail the check (Test 15). With /i the [a-z] would silently accept uppercase"
key-files:
  created:
    - "packages/cli/src/validate/figmaUrl.ts (buildFigmaUrl)"
    - "packages/cli/src/validate/figmaUrl.test.ts (3 tests — Tests 8-10)"
    - "packages/cli/src/validate/checks/slotWithoutPreferredComponents.ts"
    - "packages/cli/src/validate/checks/namingConvention.ts"
    - "packages/cli/src/validate/checks/index.ts (runChecks composer)"
    - "packages/cli/src/validate/checks.test.ts (7 tests — Tests 11-17)"
    - "packages/cli/src/format/textFormatter.ts (formatIssueText, formatIssuesText)"
    - "packages/cli/src/format/textFormatter.test.ts (6 tests — Tests 18-23)"
    - "packages/cli/src/format/jsonFormatter.ts (formatIssuesJson)"
    - "packages/cli/src/format/jsonFormatter.test.ts (3 tests — Tests 24-26)"
    - "packages/cli/src/log/silentLogger.ts (production no-op Logger)"
    - "packages/cli/src/log/silentLogger.test.ts (1 test)"
    - "packages/cli/src/commands/validate.ts (runValidate + registerValidateCommand + ValidateOptions + decorateWithFigmaUrl + resolveFileId)"
    - "packages/cli/src/commands/validate.test.ts (9 tests — Tests 27-35)"
  modified: []
key-decisions:
  - "DOT_PATH regex omits /i flag — plan as-written used /i, which would silently accept PascalCase tokens. Dropped /i to match Test 15's expectation that 'ColorPrimary' produces a warn issue (Rule 1 fix; documented in namingConvention.ts header comment)"
  - "Slot.nodeId is OPTIONAL on the IR type (ir/types.ts:115); slotWithoutPreferredComponents only sets location.figmaNodeId when slot.nodeId is defined. Plan-as-written assumed it was always present"
  - "Component.source.nodeId is also conditionally set — namingConvention.ts mirrors the same defensive read. Both checks compile-clean under strict optional-property typing"
  - "RED+GREEN combined into a single commit per task — workspace pre-commit hook runs `tsc --noEmit` workspace-wide; pure-RED commits where tests import not-yet-shipped modules fail TS2307 (Plan 04 precedent)"
  - "validate.ts reuses ExitError from ./pull.js (Plan 04) instead of defining its own — keeps a single ExitError class identity for runCli's catch block (instanceof check at runCli.ts:49)"
  - "registerValidateCommand wires --json only (no --quiet, --severity-filter etc) — plan scope is the v1 minimum; future flags add via `option(...)` chained on the same Command instance without changing runValidate's call site"
patterns-established:
  - "Validate-side check module pattern: each check is a pure function (ir: Ir) => Issue[] that stamps source: 'validate' at construction. New checks plug in by adding another file under src/validate/checks/ and concatenating into runChecks. No try/catch in the composer — checks are synchronous walks over the IR (matches Phase 3 transform contract)"
  - "Output formatter split: textFormatter is human-facing (canonical SOURCE_ORDER, location bracket, figmaUrl arrow); jsonFormatter is machine-facing (CON-issue-shape verbatim). Consumers pick one; runValidate dispatches on opts.json"
  - "stdout-capture testing pattern using vi.spyOn(process.stdout, 'write') with a finally-block restore — keeps tests deterministic and avoids leaking spies across tests"
requirements-completed:
  - REQ-validate-hygiene
metrics:
  duration: ~10min
  completed: 2026-05-10
---

# Phase 7 Plan 5: TDD-first `validate` command Summary

**`runValidate` composes source + pipeline + validate-side hygiene checks end-to-end, aggregates 3-stream Issue[] in canonical order (source → transform → validate), decorates figmaUrl deep-links for Figma sources, and emits text or JSON without writing a single byte to disk.**

## Performance

- **Duration:** ~10 min
- **Started:** 2026-05-10T14:43:00Z
- **Completed:** 2026-05-10T14:51:00Z
- **Tasks:** 2
- **Files created:** 14
- **Files modified:** 0
- **Tests added:** 29 (Tests 8-35 per Plan 07-05; Test 31 covers Tests 31a/31b in spirit, count is 29 it-blocks)
- **Tests workspace:** 606/606 GREEN (was 577 after Plan 04, +29 new)

## Accomplishments

1. **`buildFigmaUrl(fileId, nodeId)`** — pure helper returning `https://www.figma.com/file/<encoded-fileId>/?node-id=<encoded-nodeId>` per `docs/technical-spec.md:406`. `encodeURIComponent` applied to BOTH segments (Tests 8-10 verify colon → `%3A`, slash → `%2F`, space → `%20`). Lives in `src/validate/`, NOT in `@designspec/figma` (D7-18: URL conventions evolve without semver bump on the source-adapter package surface).

2. **2 v1 hygiene checks shipped + composer** —
   - `slotWithoutPreferredComponents(ir)` — warns when a Slot has empty `preferredComponents`. Populates `location.figmaNodeId` from `Slot.nodeId` only when defined (the field is optional in `Ir`).
   - `namingConvention(ir)` — warns on non-PascalCase Component name (`/^[A-Z][A-Za-z0-9]*$/`) or non-dot.path Token name (`/^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)*$/`). The `/i` flag is INTENTIONALLY omitted from `DOT_PATH` so `ColorPrimary` correctly fails (would silently pass with `/i`).
   - `runChecks(ir)` — pure concatenation: `namingConvention` results then `slotWithoutPreferredComponents` results. Each check stamps `source: 'validate'` at construction (composer is trivial spread).

3. **Output formatters** —
   - `formatIssueText(issue)` — `<SEVERITY>: <message>` + optional ` [<location>]` (joined `componentName.slotName.tokenName`) + optional ` → <figmaUrl>` arrow when set.
   - `formatIssuesText(issues)` — groups by source in canonical order (`source → transform → emitter → validate` per RESEARCH Pitfall 12); empty groups omitted; trailing blank line trimmed.
   - `formatIssuesJson(issues)` — `${JSON.stringify({ issues }, null, 2)}\n` — exactly the CON-issue-shape contract.

4. **Production `silentLogger`** — at `src/log/silentLogger.ts` (NOT `tests/helpers/`). Plan-checker B1 honored: production source MUST NOT import from `tests/` because tsup excludes it from the bundle. The `tests/helpers/silentLogger.ts` is a different (capturing) test helper preserved verbatim from Plan 01. Used as the inner logger for `runValidate({ json: true })` so console writes don't interleave with the JSON output.

5. **`runValidate` orchestrator** — composes Phases 4 + 3 + the validate-side checks for the first time:
   - Step 1: load config (or `__testConfig` seam).
   - Step 2: `LoggerWithCapture` wrap of inner logger (Plan 04 reuse).
   - Step 3: `source.pull({ log: captureLog })`.
   - Step 4: `runPipeline(ir, config.pipeline, { config, log: captureLog })` — both `config` AND `log` REQUIRED on the runCtx (plan-checker B2, verified at `packages/core/src/pipeline/types.ts:20-24`).
   - Step 5: `runChecks(piped.ir)`.
   - Step 6: aggregate `[...sourceIssues, ...piped.issues, ...validateIssues]` in canonical order.
   - Step 7: `decorateWithFigmaUrl(allIssues, config.source.name, fileId)` — gated on `name === 'figma'` AND non-empty `fileId`.
   - Step 8: text or JSON output via the formatters.
   - Step 9: exit 0 if no error-severity, exit 6 otherwise (D7-16 step 10 default; warns are non-blocking).

6. **`registerValidateCommand`** — wires `designspec validate [--json]` onto a commander Program. Reads root `--config <path>` from `cmd.parent?.opts()` and forwards as `configOverride`. Throws `ExitError` (Plan 04 reuse — same class identity in `runCli.main()`'s catch).

## Final `runValidate` Signature

```ts
export interface ValidateOptions {
  json?: boolean
  configOverride?: string
  cwd?: string
  log?: Logger        // default consoleLogger; silentLogger() when json=true
  __testConfig?: ResolvedConfig & { outDir: string }
  __testFileId?: string
}
export async function runValidate(opts?: ValidateOptions): Promise<number>
```

## Issue Aggregation — Canonical Order (Pitfall 12)

```
LoggerWithCapture.captured  →  Issues stamped source: 'source'  (Step 6a)
runPipeline().issues         →  Issues stamped source: 'transform' (already)
runChecks().issues           →  Issues stamped source: 'validate' (already)
                              ───────────────────────────
                              ▼
                              [...sourceIssues, ...piped.issues, ...validateIssues]
                              ───────────────────────────
                              ▼
                              decorateWithFigmaUrl (only for source.name === 'figma')
                              ───────────────────────────
                              ▼
                              formatIssuesText / formatIssuesJson
```

Test 31 verifies the exact ordering by spawning all three streams in one run (source-adapter `ctx.log.warn(...)` + a pipeline transform that calls `ctx.report(...)` + `runChecks`). Indexes:
`firstSource: 0 < firstTransform < firstValidate`.

## Exit-Code Policy (D7-16 step 10)

| Condition                                  | Exit | Rationale                                                                                              |
| ------------------------------------------ | ---- | ------------------------------------------------------------------------------------------------------ |
| No error-severity issues (only warns/info) | `0`  | Warns are non-blocking — validate's job is to report                                                   |
| Any error-severity issue present           | `6`  | Per CON-error-handling, errors warrant non-zero exit; uses 6 (IR/transform) bucket NOT 7 (emitter)      |
| ConfigNotFound/Load/Validation             | `5`  | Routed through `mapErrorToExitCode` (priority 5)                                                       |
| FigmaApiError 401/403                      | `2`  | Routed through `mapErrorToExitCode` (priority 2)                                                       |
| Pipeline throw (transform error)           | `6`  | Routed through `mapErrorToExitCode` with `kind: 'pipeline'` (priority 6)                               |

NOTE: validate's exit-6-on-error-severity policy DIFFERS from pull's `mapErrorToExitCode` policy (which maps any error-severity Issue to exit 7). Validate uses a separate, simpler policy because it ships its own contract (D7-16 step 10) — pull's exit 7 is "emitter failed", which doesn't apply to validate (no emitters run).

## `figmaUrl` Decoration Rules

```
config.source.name === 'figma'  AND  fileId is non-empty
                                            │
                                            ▼
       For each Issue with location.figmaNodeId:
       location.figmaUrl = buildFigmaUrl(fileId, nodeId)
```

Tests:
- Test 32: figma + slot with `figmaNodeId: '2:1'` → `figmaUrl: 'https://www.figma.com/file/F-HAPPY/?node-id=2%3A1'`
- Test 33: source.name === `'mock-source'` → `figmaUrl` UNDEFINED on the same slot Issue

## LoggerWithCapture Coercion (Defense-in-Depth)

`LoggerWithCapture` (shipped by Plan 04) coerces `meta` → `IssueLocation` via a 4-field whitelist (`componentName`, `slotName`, `tokenName`, `figmaNodeId`). The fifth field `figmaUrl` is NOT whitelisted at the capture site — it's built downstream by `runValidate`'s `decorateWithFigmaUrl`. Arbitrary meta fields (auth tokens, env values) cannot reach a captured Issue. Plan 04's Test 31e locks this; Plan 05 inherits the guarantee unchanged.

## Threat Mitigation Summary (T-7-10)

| Threat | Mitigation |
|--------|------------|
| **T-7-10** Information Disclosure — LoggerWithCapture | Inherited from Plan 04: `coerceLocation` whitelists exactly the 4 documented IssueLocation fields. Plan 05 imports the same class — no defense-in-depth changes needed. Verified by Plan 04 Test 31e (locked there). |

No new threats introduced. The figmaUrl builder is a pure string interpolation over user-supplied `fileId` (from `Config`) and `nodeId` (from `Ir`); both pass through `encodeURIComponent` (Tests 8-10 verify); no command-execution surface.

## Validate Writes Nothing — REQ-validate-hygiene Verification

Test 34 (file-write check):
1. Wires a `recordingEmitter` to the test config (would set `sink.called = true` if invoked).
2. Calls `runValidate(...)`.
3. Asserts `sink.called` is falsy → emitters NEVER invoked.
4. Asserts `fs.existsSync(<tmpDir>/.designspec/last-pull.json)` is `false` → no manifest file.
5. Asserts `fs.existsSync(<tmpDir>/.designspec)` is `false` → no `.designspec/` directory at all.

Plan-checker grep verifies the source: `grep -c "writeManifest\|writeFile" packages/cli/src/commands/validate.ts === 0`. ✓

## Task Commits

| Task | Description | Commit |
|------|-------------|--------|
| 1 | TDD buildFigmaUrl + slotWithoutPreferredComponents + namingConvention + runChecks (RED+GREEN combined) | `7aa99ae` |
| 2 | TDD textFormatter + jsonFormatter + silentLogger + runValidate + registerValidateCommand (RED+GREEN combined) | `919068d` |

## Files Created (14)

**Task 1 — Validate-side helpers + checks:**
- `packages/cli/src/validate/figmaUrl.ts`
- `packages/cli/src/validate/figmaUrl.test.ts` (3 tests)
- `packages/cli/src/validate/checks/slotWithoutPreferredComponents.ts`
- `packages/cli/src/validate/checks/namingConvention.ts`
- `packages/cli/src/validate/checks/index.ts` (runChecks composer)
- `packages/cli/src/validate/checks.test.ts` (7 tests)

**Task 2 — Formatters + silentLogger + validate command:**
- `packages/cli/src/format/textFormatter.ts`
- `packages/cli/src/format/textFormatter.test.ts` (6 tests)
- `packages/cli/src/format/jsonFormatter.ts`
- `packages/cli/src/format/jsonFormatter.test.ts` (3 tests)
- `packages/cli/src/log/silentLogger.ts`
- `packages/cli/src/log/silentLogger.test.ts` (1 test)
- `packages/cli/src/commands/validate.ts`
- `packages/cli/src/commands/validate.test.ts` (9 tests)

## Files Modified (0)

No existing files modified. `runCli.ts` does NOT need updating — Plan 04's `ExitError` catch already handles `validate`'s thrown ExitError without changes (Plan 06 will call `registerValidateCommand` from `buildProgram()`).

## Decisions Made

1. **Drop `/i` flag from DOT_PATH regex** — plan as-written used `/^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)*$/i` which silently accepts `ColorPrimary` (Test 15 expectation: should warn). Dropped `/i` so the regex enforces strict lowercase as `dot.path` mandates. Documented in `namingConvention.ts` header.
2. **Conditional `figmaNodeId` setting** — `Slot.nodeId` and `Component.source.nodeId` are typed optional (or have defensive optional access in the type). Both checks set `location.figmaNodeId` only when the field is present at runtime. Avoids generating `undefined` field values in serialized JSON.
3. **ExitError reuse from `./pull.js`** — kept a single class identity rather than declaring a separate `validate.ts`-local class. `runCli.main()`'s `instanceof ExitError` catch (`runCli.ts:49`) works for both pull and validate without code change.
4. **`registerValidateCommand` reads root program's `--config`** — same pattern as `registerPullCommand` (`pull.ts:268`). Users can run `designspec --config ./alt.config.ts validate --json`.
5. **RED+GREEN combined per task** — workspace `lefthook` pre-commit hook runs `tsc --noEmit` workspace-wide; pure-RED commits where tests import not-yet-shipped modules fail TS2307 (Plan 01-04 precedent). TDD spirit preserved: tests authored first; observed RED locally; implementation written; observed GREEN; committed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 — Bug] DOT_PATH regex `/i` flag silently accepts PascalCase tokens**
- **Found during:** Task 1 implementation review
- **Issue:** Plan as-written had `const DOT_PATH = /^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)*$/i`. The `/i` flag makes `[a-z]` case-insensitive, so `'ColorPrimary'` would MATCH and Test 15 would fail.
- **Fix:** Dropped the `/i` flag → `/^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)*$/`. `dot.path` per the v1 default mandates lowercase segments anyway.
- **Files modified:** `packages/cli/src/validate/checks/namingConvention.ts`
- **Commit:** `7aa99ae`

**2. [Rule 3 — Blocking] `IssueSource` not exported from `@designspec/core`**
- **Found during:** Task 2 typecheck (after first commit attempt)
- **Issue:** Plan as-written imported `import type { Issue, IssueSource } from '@designspec/core'`. The core package exports the type as the inline union `Issue['source']`, NOT a separate `IssueSource` type alias.
- **Fix:** Replaced `IssueSource[]` with `Issue['source'][]`. No semantic change.
- **Files modified:** `packages/cli/src/format/textFormatter.ts`
- **Commit:** `919068d`

### Linter-driven Adjustments (auto-applied by lint-staged)

1. **Type-only imports hoisted** — `import type` lines moved above runtime imports per `perfectionist/sort-imports`. Affected files: `validate.ts`, `validate.test.ts`, `checks.test.ts`.
2. **`Buffer` import as type-only** — lint-staged auto-converted `import { Buffer } from 'node:buffer'` to `import type { Buffer } from 'node:buffer'` in `validate.test.ts` because Buffer is only used in a type cast (`chunk as Buffer`).

None are deviations in the planning sense; all are stylistic auto-fixes.

### Plan adjustments (clarifications, no rule trigger)

1. **Plan-checker B1 fix integrated** — `silentLogger` lives in `src/log/silentLogger.ts`. The `validate.ts` import is `import { silentLogger } from '../log/silentLogger.js'`. `tests/helpers/silentLogger.ts` is a different (capturing) helper preserved verbatim from Plan 01.
2. **Plan-checker B2 fix integrated** — `runPipeline(ir, config.pipeline, { config, log: captureLog })`. Both `config` AND `log` REQUIRED.
3. **`LoggerWithCapture` import path** — `from '../log/loggerCapture.js'` (Plan 04 location). Plan 05 reuses, does NOT recreate.
4. **Plan-checker grep "c, source: 'source' as const"** — present at `validate.ts:179` (matches plan acceptance criterion).
5. **Aggregation order grep** — `[...sourceIssues, ...piped.issues, ...validateIssues]` present verbatim at `validate.ts:181-183`.

## Issues Encountered

- **Worktree `node_modules` empty on spawn** — first `pnpm install` ran the prepare script which fails because `core.hooksPath` is set on the main repo's git config. The install succeeded; only the `lefthook install` post-install step failed. Pre-commit hooks still run (lint-staged via lefthook is wired through the existing `core.hooksPath` directory). Identical behavior to Plan 04.
- **Initial parse error in `validate.test.ts:201`** — string literal `'== source =='` inside a single-quoted test description had an escaped quote `\'` that didn't terminate correctly. Fixed by escaping the trailing `'` properly. Caught by vitest on first run; corrected before commit.

## Acceptance Criteria Check

### Task 1

| Criterion | Status |
|-----------|--------|
| File `packages/cli/src/validate/figmaUrl.ts` contains `export function buildFigmaUrl` | ✓ |
| File `packages/cli/src/validate/figmaUrl.ts` contains `encodeURIComponent` at least 2 times | ✓ (2) |
| File `packages/cli/src/validate/checks/slotWithoutPreferredComponents.ts` contains `source: 'validate'` | ✓ |
| File `packages/cli/src/validate/checks/namingConvention.ts` contains `source: 'validate'` | ✓ |
| File `packages/cli/src/validate/checks/index.ts` contains `export function runChecks` | ✓ |
| `pnpm --filter designspec test src/validate --run` exits 0 (≥10 tests green) | ✓ (10/10) |
| `grep -c "source: 'validate'"` recursive in `packages/cli/src/validate/checks/` returns ≥ 2 | ✓ (5 across 2 files) |

### Task 2

| Criterion | Status |
|-----------|--------|
| `packages/cli/src/format/textFormatter.ts` contains `formatIssueText` and `formatIssuesText` | ✓ |
| `textFormatter.ts` defines `SOURCE_ORDER` containing `source, transform, emitter, validate` | ✓ |
| `packages/cli/src/format/jsonFormatter.ts` contains `formatIssuesJson` | ✓ |
| `jsonFormatter.ts` contains `JSON.stringify({ issues }` | ✓ (1) |
| `packages/cli/src/log/silentLogger.ts` contains `silentLogger` returning Logger w/ debug/info/warn/error | ✓ |
| `validate.ts` imports `silentLogger` from `'../log/silentLogger.js'` (NOT `tests/helpers/`) | ✓ |
| `validate.ts` contains `runValidate` AND `registerValidateCommand` exports | ✓ |
| `validate.ts` contains `new LoggerWithCapture` | ✓ (1) |
| `validate.ts` contains `c, source: 'source' as const` | ✓ (1 — line 179) |
| `validate.ts` aggregation: `[...sourceIssues, ...piped.issues, ...validateIssues]` | ✓ (lines 181-183) |
| `pnpm --filter designspec test src/format src/commands/validate.test.ts --run` exits 0 (≥18 tests green) | ✓ (19/19 across format + silentLogger + validate) |
| `grep -c "writeManifest\|writeFile" packages/cli/src/commands/validate.ts` equals 0 | ✓ (0 — validate writes NOTHING) |

## Verification Results

| Check | Result |
|-------|--------|
| `pnpm --filter designspec test --run` | ✓ 150/150 GREEN (was 121 + 29 new = 150) |
| `pnpm --filter designspec typecheck` | ✓ pass |
| `pnpm test --run` (full workspace, 72 files) | ✓ 606/606 GREEN |
| `pnpm -r typecheck` (all 5 packages) | ✓ pass |
| validate writes nothing (Test 34) | ✓ `fs.existsSync('.designspec') === false` after run |
| `--json` produces parseable `{ issues: Issue[] }` JSON (Test 30) | ✓ |
| 3-stream aggregation order canonical (Test 31) | ✓ source < transform < validate |
| figmaUrl decoration gated on `source.name === 'figma'` (Tests 32/33) | ✓ |

## TDD Gate Compliance

**RED commit:** ❌ NOT separate — combined with GREEN per Plan 01/02/03/04 precedent.

**Why:** Workspace `lefthook` pre-commit hook runs `tsc --noEmit` workspace-wide. A pure-RED commit (test file referencing modules-not-yet-shipped) fails typecheck with TS2307. Protocol prevents `--no-verify`.

**TDD spirit preserved:** Each task's tests were authored FIRST and run locally to confirm expected RED status before the implementation was written:
- Task 1: tests imported `./figmaUrl.js`, `./checks/index.js`, `./checks/namingConvention.js`, `./checks/slotWithoutPreferredComponents.js` before the impls existed.
- Task 2: tests imported `./textFormatter.js`, `./jsonFormatter.js`, `./silentLogger.js`, `./validate.js`, plus the helpers + fixtures shipped by Plan 04.

Each then went GREEN locally before the commit was attempted.

**GREEN commits:** ✅ `7aa99ae` (Task 1), `919068d` (Task 2)

**REFACTOR commit:** ⏭️ Not needed — module sizes are well below extraction thresholds (`figmaUrl.ts` ~20 LOC; `namingConvention.ts` ~50 LOC; `textFormatter.ts` ~85 LOC; `validate.ts` ~210 LOC including doc comments and commander wiring).

## Threat Flags

None — no new security-relevant surface beyond T-7-10 (already mitigated by Plan 04's `LoggerWithCapture` whitelist).

## Known Stubs

None — every code path is fully wired:
- `decorateWithFigmaUrl` returns the unchanged Issue[] when source.name !== 'figma' (defensive, NOT a stub — non-Figma adapters are hypothetical in v1 but Plan 05 already plumbs them correctly).
- `resolveFileId` returns `undefined` when no fileId can be located (passing `undefined` through `decorateWithFigmaUrl` skips decoration — same defensive path).

## Self-Check: PASSED

**Files created (verified present):**
- `packages/cli/src/validate/figmaUrl.ts` ✓
- `packages/cli/src/validate/figmaUrl.test.ts` ✓
- `packages/cli/src/validate/checks/slotWithoutPreferredComponents.ts` ✓
- `packages/cli/src/validate/checks/namingConvention.ts` ✓
- `packages/cli/src/validate/checks/index.ts` ✓
- `packages/cli/src/validate/checks.test.ts` ✓
- `packages/cli/src/format/textFormatter.ts` ✓
- `packages/cli/src/format/textFormatter.test.ts` ✓
- `packages/cli/src/format/jsonFormatter.ts` ✓
- `packages/cli/src/format/jsonFormatter.test.ts` ✓
- `packages/cli/src/log/silentLogger.ts` ✓
- `packages/cli/src/log/silentLogger.test.ts` ✓
- `packages/cli/src/commands/validate.ts` ✓
- `packages/cli/src/commands/validate.test.ts` ✓

**Commits exist (`git log --oneline -5`):**
- `7aa99ae` (Task 1) ✓
- `919068d` (Task 2) ✓

## Next Plan Readiness

- **Plan 07-06 (runCli wiring)** — `registerValidateCommand` is exported and ready; Plan 06 calls it from `buildProgram()` (alongside `registerPullCommand` from Plan 04). `ExitError` is shared via `./pull.js`.
- **Plan 07-07 (e2e)** — `runValidate` is callable end-to-end. The e2e test for ROADMAP success criterion #5 ("`designspec validate` against a deliberately broken Figma file produces a structured report") can wire a real `designspec.config.ts` in tmpDir + a deliberately-broken IR fixture, then call `main(['node', 'designspec', 'validate', '--json'])` and assert against the parsed JSON.

---
*Phase: 07-cli-integration*
*Plan: 05*
*Completed: 2026-05-10*
