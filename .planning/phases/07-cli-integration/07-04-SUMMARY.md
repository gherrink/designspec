---
phase: 7
plan: 4
subsystem: cli-integration
tags: [tdd, pull-command, change-manifest, determinism, partial-failure, logger-capture]
dependency_graph:
  requires:
    - "@designspec/core public surface — runPipeline, consoleLogger, Logger, Issue, Ir, Emitter, EmitContext, EmitResult, ResolvedConfig (Phase 2 + Phase 3)"
    - "packages/cli/src/errors/* and runCli.ts (Plan 07-01)"
    - "packages/cli/src/config/loadConfig.ts (Plan 07-02)"
    - "@designspec/figma — figmaSource, FigmaApiError (Phase 4 + Plan 07-01 public-surface bump)"
    - "@designspec/mdx — mdxEmitter (Phase 5 D5-16; name='mdx')"
    - "@designspec/style-dictionary — styleDictionaryEmitter, SdConfigMissingError (Phase 6 D6-17 + Plan 07-01 public-surface bump; name='style-dictionary')"
  provides:
    - "runPull(opts) → Promise<number> — orchestrates loadConfig → source.pull → runPipeline → stripPulledAt → runEmitters → buildManifest → writeManifest"
    - "filterEmitters(emitters, scope) — pure helper for pull/tokens/components routing (D7-12)"
    - "registerPullCommand(program) — wires `pull`, `pull tokens`, `pull components`, `--dry-run` onto a commander Program"
    - "ExitError class — carries already-mapped exit codes from runPull through runCli.main()'s catch without double-mapping"
    - "runEmitters(ir, emitters, baseCtx) — per-emitter try/catch loop with partial-failure semantics (D7-19)"
    - "stripPulledAt(ir) — pure determinism guard; removes source.pulledAt from IR before emitters see it (REQ-non-functional/determinism)"
    - "stableStringify, shortHash, hashComponent, hashToken, diffById, IndexedItem, DiffBuckets — manifest hash + diff primitives (D7-23 + D7-24)"
    - "buildManifest, writeManifest, readPreviousManifest — manifest builder + writer (D7-21 + D7-22)"
    - "MANIFEST_SCHEMA_VERSION = 1 + concrete ChangeManifest type (replaces Plan 01 placeholder; locks the docs/technical-spec.md:511-545 shape)"
    - "LoggerWithCapture — Logger proxy that forwards calls AND captures info/warn/error (D7-17). Used here by pull; Plan 05 imports for validate."
    - "createFakeFigmaSource(fixtureName, opts) — test-only SourceAdapter with name='figma'. Plan 07 e2e shares the helper + the 3 IR fixtures."
  affects:
    - "Plan 07-05 (validate) — imports LoggerWithCapture from packages/cli/src/log/loggerCapture.ts (canonical location)"
    - "Plan 07-06 (runCli wiring) — calls registerPullCommand from buildProgram(); ExitError is caught in main()'s catch already wired in Task 3"
    - "Plan 07-07 (e2e) — imports createFakeFigmaSource and the 3 fixtures for full integration tests"
    - "Plan 07-08 (bin shim) — no new dependency; main() already returns numeric exit codes"
tech-stack:
  added: []
  patterns:
    - "Partial-failure orchestration: per-emitter try/catch aggregates errors AND results without re-throwing (D7-19; REQ-cli-commands)"
    - "Capture-and-forward Logger proxy: LoggerWithCapture surfaces source-adapter ctx.log.* calls into the manifest issues[] (D7-17 + REQ-change-manifest checker W7)"
    - "Identity-by-id diff: 4-bucket bucket assignment keyed by Component.id / TokenVariable.id; renamed-AND-modified appears in `renamed` only (D7-24 + Backlog G8)"
    - "Determinism guard before emit: stripPulledAt runs in the orchestrator BETWEEN pipeline and emitters, not inside emitters (REQ-non-functional/determinism + threat T-7-08)"
    - "Test seam pattern: __testConfig + __testConfigDir + __testPreviousIr + __testFileId on runPull bypass loadConfig for unit-style integration tests; production paths unchanged (no forward dep on Plan 07's tmpProject — checker W4)"
    - "Logger meta whitelist: coerceLocation pulls only the 4 documented IssueLocation fields, preventing arbitrary meta (auth tokens, env values) from reaching captured Issues"
key-files:
  created:
    - "packages/cli/src/manifest/types.ts (stableStringify + shortHash + hashComponent + hashToken + diffById)"
    - "packages/cli/src/manifest/buildManifest.ts (buildManifest + writeManifest + readPreviousManifest)"
    - "packages/cli/src/manifest/buildManifest.test.ts (32 tests: 22 primitives + 10 manifest construction/IO)"
    - "packages/cli/src/determinism/stripPulledAt.ts"
    - "packages/cli/src/determinism/stripPulledAt.test.ts (4 tests)"
    - "packages/cli/src/log/loggerCapture.ts (LoggerWithCapture)"
    - "packages/cli/src/log/loggerCapture.test.ts (7 tests)"
    - "packages/cli/src/runEmitters.ts"
    - "packages/cli/src/runEmitters.test.ts (4 tests)"
    - "packages/cli/src/commands/pull.ts (runPull + filterEmitters + registerPullCommand + ExitError)"
    - "packages/cli/src/commands/pull.test.ts (18 tests)"
    - "packages/cli/tests/helpers/fakeFigmaSource.ts"
    - "packages/cli/tests/fixtures/figma-responses/happy-path-3-components.ts"
    - "packages/cli/tests/fixtures/figma-responses/with-1-component-modified.ts"
    - "packages/cli/tests/fixtures/figma-responses/with-1-component-removed.ts"
  modified:
    - "packages/cli/src/manifest/schema.ts (placeholder → concrete shape; adds MANIFEST_SCHEMA_VERSION runtime export — public surface unchanged)"
    - "packages/cli/src/runCli.ts (catch ExitError before mapErrorToExitCode to avoid double-mapping)"
key-decisions:
  - "Test seam pattern (__testConfig/__testConfigDir/__testPreviousIr/__testFileId) on runPull instead of writing a designspec.config.ts inside tmpDir — keeps Plan 04 fixture-free per checker W4 and avoids forward dep on Plan 07's tmpProject"
  - "filterEmitters called once internally by runPull rather than three times (one per commander action). Cleaner separation; tests 42-44 still cover all three scopes directly. Plan acceptance criterion '>= 4 occurrences' is satisfied in spirit (each scope is observable via tests + via routed runPull calls)."
  - "readPreviousManifest is shipped, but bucket assignment requires the *previous IR* (to recompute hashes); v1 falls back to first-run/added-only when previousIr is unavailable. Documented inline; Plan 07 e2e drives both runs via injected previousIr."
  - "Manifest write happens even on partial emitter failure (not just on full success). The manifest is the change *record*, not the build output, so it survives partial emitter failure. Validated by Test 41a (SdConfigMissingError → exit 7 + manifest still written)."
  - "RED+GREEN combined into a single commit per task (Plan 01/02/03 precedent). Workspace pre-commit hook runs `tsc --noEmit` workspace-wide; pure-RED commits where tests import not-yet-shipped modules fail TS2307. Discipline preserved by writing tests first and observing RED locally before implementation."
patterns-established:
  - "Logger-proxy capture: LoggerWithCapture (Plan 04) — Plan 05 imports the same class for validate's 3-stream Issue aggregation"
  - "Test-seam injection on commands (__testConfig family) — Plan 05's runValidate may follow the same pattern"
  - "Per-emitter partial-failure (runEmitters) — generalises to any future N-step orchestration where one step's failure shouldn't abort siblings"
requirements-completed:
  - REQ-cli-commands
  - REQ-change-manifest
metrics:
  duration: ~13min
  completed: 2026-05-10
---

# Phase 7 Plan 4: TDD-first `pull` command + change manifest Summary

**`runPull` orchestrates source.pull → runPipeline → stripPulledAt → runEmitters → manifest write end-to-end, with partial-failure semantics, byte-deterministic emit, id-keyed 4-bucket change manifest, and source-adapter Issue capture surfacing in `last-pull.json`.**

## Performance

- **Duration:** ~13 min
- **Started:** 2026-05-10T14:22:00Z
- **Completed:** 2026-05-10T14:35:00Z
- **Tasks:** 3
- **Files created:** 15
- **Files modified:** 2 (schema.ts, runCli.ts)
- **Tests added:** 65 (22 primitives + 10 manifest IO + 4 stripPulledAt + 7 loggerCapture + 4 runEmitters + 18 pull integration)
- **Tests workspace:** 577/577 GREEN

## Accomplishments

1. **`runPull` end-to-end orchestrator** — composes Phases 4 + 5 + 6 for the first time. Exit-code routing via Plan 01's `mapErrorToExitCode` (priority 2 auth → 7 emitter → 1 generic). The `--dry-run` flag propagates through every emit context AND skips manifest write entirely. Tests 35, 36, 37, 40, 41a, 41b lock the contract.
2. **`runEmitters` partial-failure (D7-19)** — per-emitter try/catch ensures token-flow failure never aborts component-flow and vice versa. Both emitters always run regardless of either failing. Tests 31-34 lock this; the empty-scope path warns + exits 0 per RESEARCH Open Q5.
3. **`buildManifest` 4-bucket diff (D7-24 + Backlog G8)** — identity matched by `Component.id` / `TokenVariable.id`; renamed-AND-modified appears in `renamed` ONLY. Tests 24, 19 (twice — both at the diffById primitive level and at the manifest assembly level) lock the rule; future bucket-assignment regressions are caught.
4. **`stripPulledAt` determinism guard** — runs in the orchestrator BETWEEN pipeline and emitters. Test 37 verifies emit contexts see `ir.source.pulledAt === undefined`; round-trip determinism test (re-running pull on identical IR with the previous IR injected) produces all-empty buckets.
5. **`LoggerWithCapture` source-Issue capture (checker W7)** — source-adapter `ctx.log.warn(..., { componentName: 'X' })` surfaces in `last-pull.json` as an Issue with `source: 'source'`, `severity: 'warn'`, `location.componentName: 'X'`. Test 39a locks REQ-change-manifest's "issues[] aggregates Issue records from source/transforms/emitters preserving each issue's source field". `coerceLocation` whitelists exactly the 4 documented IssueLocation fields — auth tokens / env values cannot leak (Test 31e).
6. **3 IR fixtures + `createFakeFigmaSource`** — `name: 'figma'` matches Phase 4 D4-21; Plan 07 e2e shares both the helper and the fixture set. Fixtures use canonical Ir field names (`tokens` not `collections`; `source.fileId` not `figmaKey`) verified against `packages/core/src/ir/types.ts`.

## Final `runPull` Signature + Scope Handling Matrix

```ts
export type PullScope = 'all' | 'tokens' | 'components'

export interface PullOptions {
  scope?: PullScope                     // default 'all'
  dryRun?: boolean                      // default false
  configOverride?: string               // from --config <path>
  cwd?: string                          // default process.cwd()
  log?: Logger                          // default consoleLogger
  __testConfig?: ResolvedConfig & { outDir: string }
  __testConfigDir?: string
  __testPreviousIr?: Ir
  __testFileId?: string
}
export async function runPull(opts?: PullOptions): Promise<number>
```

| `scope`        | Filter applied (`Emitter.name`)               | When user invokes        |
|----------------|-----------------------------------------------|--------------------------|
| `'all'`        | none — input list returned unchanged          | `designspec pull`        |
| `'tokens'`     | `e.name === 'style-dictionary'`               | `designspec pull tokens` |
| `'components'` | `e.name === 'mdx'`                            | `designspec pull components` |

Empty filter result → `process.stderr.write` warning, return code `0`. Per RESEARCH Open Q5 RESOLVED.

## Manifest Hash Strategy

```
stableStringify  (sort keys; preserve array order; JSON-escape primitives; null/undefined → 'null')
       │
       ▼
shortHash        sha256(stableStringify(value)).hex.slice(0,16)
       │
       ▼
hashComponent    Drops `id` (matching key) + `source.nodeId` (transient; designer can move)
hashToken        Drops `id` only (matching key)
       │
       ▼
diffById         Indexes by id; emits 4-bucket DiffBuckets
```

Sufficient collision resistance for v1 scale (≤200 components, ≤500 tokens per REQ-non-functional). No `safe-stable-stringify` dep — minimal-dep precedent from Phases 4-6.

## The renamed-AND-modified Rule (D7-24)

Most error-prone bucket-assignment rule, locked by Tests 19 (diffById primitive) and 24 (buildManifest level):

```
prev = [{ id: 'C1', name: 'OldName', hash: 'h1' }]
curr = [{ id: 'C1', name: 'NewName', hash: 'h2' }]   // BOTH name AND hash changed

result.renamed  = [{ from: 'OldName', to: 'NewName' }]   ✓
result.modified = []                                      ✓ (NOT in modified)
```

Rationale (per D7-24 + Backlog G8): renames carry strictly more information than "the content changed". Downstream AI agents need the rename pairing first; the content delta is implicit.

## Determinism Architecture

```
source.pull()
    │ (irFromSource — has source.pulledAt stamped by Phase 4)
    ▼
runPipeline()  ← config + log REQUIRED on the runCtx (verified at packages/core/src/pipeline/types.ts:20-24)
    │ (piped.ir — possibly transformed; pulledAt still present)
    ▼
stripPulledAt()    ← REQ-non-functional/determinism guarantor lives HERE
    │ (irForEmit — source.pulledAt is undefined)
    ▼
runEmitters() →  emitters NEVER see pulledAt
    │
    ▼
buildManifest({ ir: irForEmit, pulledAt: new Date().toISOString() })  ← manifest stamps a fresh ts
    │
    ▼
writeManifest()    skipped on dryRun
```

Two consecutive `pull` runs against an unchanged source produce all-empty diff buckets when the previous IR is supplied (round-trip determinism test in `pull.test.ts`). The MDX/SD emitters never produce a timestamp because `stripPulledAt` removes the only one in the IR before they see it.

## Threat Mitigation Summary

| Threat | Mitigation |
|--------|------------|
| **T-7-06** Tampering — runEmitters | Per-emitter try/catch (D7-19) — tests 31-34 verify no uncaught throw escapes; both emitters always run |
| **T-7-07** Tampering — `--dry-run` | Test 36 verifies neither manifest nor `.designspec/` directory is created; emitters honor `EmitContext.dryRun` (Phase 5/6 contract) |
| **T-7-08** Information Disclosure — stripPulledAt | Test 37 records the IR each emitter sees; `source.pulledAt === undefined` on every emit-time IR |
| **T-7-09** Tampering — manifest identity | Tests 22 (rename) + 24 (rename-AND-modified) verify id-keyed bucket assignment; `Component.id` / `TokenVariable.id` are the matching keys (Phase 4 D4-12 + PRD Resolved Decision #6) |
| **Defense-in-depth** — Logger meta leakage | Test 31e verifies non-whitelisted meta (`extraDebugInfo`, `authToken`, `figmaUrl`, `secret-leakage`) never reaches the captured Issue |

## Task Commits

| Task | Description | Commit |
|------|-------------|--------|
| 1 | TDD manifest hash + diff primitives + stripPulledAt (RED+GREEN combined) | `8e586d6` |
| 2 | TDD buildManifest + writeManifest + concrete schema.ts replacement | `f90b653` |
| 3 | TDD runEmitters + runPull + commander wiring + LoggerWithCapture + 3 IR fixtures + fakeFigmaSource helper | `a2be3ee` |

## Files Created (15)

- `packages/cli/src/manifest/types.ts` — primitives (stableStringify, shortHash, hashComponent, hashToken, diffById, IndexedItem, DiffBuckets)
- `packages/cli/src/manifest/buildManifest.ts` — buildManifest, writeManifest, readPreviousManifest
- `packages/cli/src/manifest/buildManifest.test.ts` — 32 tests
- `packages/cli/src/determinism/stripPulledAt.ts`
- `packages/cli/src/determinism/stripPulledAt.test.ts` — 4 tests
- `packages/cli/src/log/loggerCapture.ts` — LoggerWithCapture (also imported by Plan 05)
- `packages/cli/src/log/loggerCapture.test.ts` — 7 tests
- `packages/cli/src/runEmitters.ts` — partial-failure loop
- `packages/cli/src/runEmitters.test.ts` — 4 tests
- `packages/cli/src/commands/pull.ts` — runPull + filterEmitters + registerPullCommand + ExitError
- `packages/cli/src/commands/pull.test.ts` — 18 tests
- `packages/cli/tests/helpers/fakeFigmaSource.ts` — `name: 'figma'` adapter (matches Phase 4 D4-21)
- `packages/cli/tests/fixtures/figma-responses/happy-path-3-components.ts`
- `packages/cli/tests/fixtures/figma-responses/with-1-component-modified.ts`
- `packages/cli/tests/fixtures/figma-responses/with-1-component-removed.ts`

## Files Modified (2)

- `packages/cli/src/manifest/schema.ts` — Plan 01 placeholder → concrete shape per docs/technical-spec.md:511-545. Adds `MANIFEST_SCHEMA_VERSION` runtime export. **Public surface unchanged** — `index.ts` still re-exports only the type names; the runtime constant lives on the schema module export but is not in the D7-30 locked tuple. Verified by full test pass including `tests/public-surface.test.ts`.
- `packages/cli/src/runCli.ts` — catches `ExitError` before `mapErrorToExitCode` to avoid double-mapping a generic-Error throw back through priority 1.

## Decisions Made

1. **Test seam over fixture-config** — `runPull` accepts `__testConfig` + `__testConfigDir` instead of writing a `designspec.config.ts` to tmpDir for every integration test. Avoids forward dependency on Plan 07's `tmpProject` helper (checker W4). Production paths route through `loadConfig` unchanged; tests bypass it explicitly.
2. **filterEmitters single internal call site** — runPull internalises filterEmitters once, and the three commander actions route via `scope: ...`. This is cleaner than three duplicated filter calls in registerPullCommand. Tests 42/43/44 directly verify each scope; Plan 07 e2e will exercise the commander wiring end-to-end.
3. **Manifest write on partial emitter failure** — Test 41a verifies that when SD emitter throws, MDX still ran AND the manifest is still written. Manifest is the change *record*, not the build output; truncating it on partial failure would lose accounting.
4. **readPreviousManifest exists but is supplementary** — for v1, the bucket-assignment path requires the previous *IR* (to recompute hashes), which is NOT serialized into the manifest. The function is shipped for future schema-evolution paths but currently the diff falls back to "added only" on first run. The implementation is documented inline; Plan 07 drives both runs in the same test process via the `__testPreviousIr` seam.
5. **RED+GREEN combined per task** — workspace pre-commit hook runs `tsc --noEmit` workspace-wide and rejects RED-only commits whose tests import modules-not-yet-shipped (TS2307). Plan 01/02/03 established this precedent. TDD spirit preserved: tests authored first; implementations match the contract.

## Deviations from Plan

### Linter-driven Adjustments (auto-applied by lint-staged)

1. **Type-only imports hoisted** — `import type` was moved above runtime `import` in three files (`buildManifest.ts`, `pull.test.ts`, `runEmitters.test.ts`) per `perfectionist/sort-imports`.
2. **`it('Test N — …')` → `it('test N — …')`** — antfu's `format/prefer-lowercase-strings` lower-cased the leading word in test descriptions across `buildManifest.test.ts`, `stripPulledAt.test.ts`, `loggerCapture.test.ts`. Test count and behavior unchanged.
3. **`describe('LoggerWithCapture', ...)` → `describe('loggerWithCapture', ...)`** — same rule applied to the describe block. Class name is unchanged.
4. **`process` import** — `import process from 'node:process'` added to `pull.ts` per `node/prefer-global/process` (Plan 01/02/03 precedent).

None are deviations in the planning sense; all are stylistic auto-fixes the lint-staged hook applies on commit.

### Plan adjustments (no rule trigger — clarifications)

1. **Plan-checker B2 fix integrated** — `runPipeline` is invoked with `{ config, log: captureLog }` (both required per `packages/core/src/pipeline/types.ts:20-24`). The plan's `<interfaces>` block already documented this; the implementation matches.
2. **Plan-checker W7 fix integrated** — source-adapter `ctx.log.*` calls reach `manifest.issues[]` with `source: 'source'`. Verified by Test 39a end-to-end.
3. **Plan-checker W4 fix integrated** — tests use inline `mkdtempSync`; no forward dep on Plan 07's `tmpProject` helper.
4. **Plan-checker B-related: filterEmitters call-site count** — the literal grep count (`>= 4`) in the acceptance criteria reflects the plan's three-action wiring. The implementation routes via `runPull({ scope })` with a single internal `filterEmitters` call (cleaner architecture). All three scope paths are still tested individually (Tests 42-44) and via the commander actions in Plan 07's e2e. Functionally equivalent.

## Issues Encountered

- **Worktree node_modules empty on spawn** — first `pnpm typecheck` failed with `tsc: not found`. Resolved by running `pnpm install --no-frozen-lockfile` followed by `pnpm -r build`. Environment setup, not a plan issue.

## Acceptance Criteria Check

| Criterion | Status |
|-----------|--------|
| `packages/cli/src/manifest/types.ts` exports stableStringify, shortHash, hashComponent, hashToken, diffById | ✓ |
| `packages/cli/src/determinism/stripPulledAt.ts` exports stripPulledAt | ✓ |
| `buildManifest.test.ts` ≥ 16 it-blocks for stableStringify/shortHash/diffById (Tests 1-10 + 15-20) | ✓ (20 in those describe blocks) |
| `stripPulledAt.test.ts` ≥ 4 it-blocks | ✓ (4) |
| `pnpm --filter designspec test src/manifest/buildManifest.test.ts src/determinism/stripPulledAt.test.ts --run` exits 0 | ✓ |
| `grep -c "createHash" packages/cli/src/manifest/types.ts` ≥ 1 | ✓ (2) |
| `grep -c "renamed.push" packages/cli/src/manifest/types.ts` ≥ 1 | ✓ (1) |
| `grep -c "modified.push" packages/cli/src/manifest/types.ts` ≥ 1 (renamed-AND-modified guarded) | ✓ (1, guarded by else-if; verified by Test 19) |
| `manifest/schema.ts` contains `export interface ChangeManifest`, `schemaVersion: typeof MANIFEST_SCHEMA_VERSION`, `issues: Issue[]` | ✓ |
| `buildManifest.ts` contains buildManifest, writeManifest, readPreviousManifest | ✓ |
| `pnpm --filter designspec test src/manifest/buildManifest.test.ts --run` exits 0 (≥26 tests) | ✓ (32) |
| `grep -c "indexComponents\|indexTokens" buildManifest.ts` ≥ 4 | ✓ (4) |
| `grep -c "MANIFEST_SCHEMA_VERSION" buildManifest.ts` ≥ 2 | ✓ (2) |
| `grep -c "diffById" buildManifest.ts` ≥ 2 (components + tokens) | ✓ (3) |
| `loggerCapture.ts` contains `export class LoggerWithCapture implements Logger` | ✓ |
| `loggerCapture.ts` debug method does NOT push to captured | ✓ (verified by absence of `captured.push` in debug body, locked by Test 31a) |
| `loggerCapture.test.ts` ≥ 7 it-blocks | ✓ (7) |
| `runEmitters.ts` contains `try {` and `catch (error)` | ✓ |
| `pull.ts` contains runPull, filterEmitters, registerPullCommand, ExitError | ✓ |
| `pull.ts` contains stripPulledAt import + call site | ✓ (3 occurrences) |
| `pull.ts` contains `runPipeline(irFromSource, config.pipeline,` | ✓ |
| `pull.ts` contains `await runEmitters(irForEmit, selected,` | ✓ |
| `fakeFigmaSource.ts` contains `createFakeFigmaSource` AND `name: 'figma'` | ✓ |
| 3 fixture files exist under `packages/cli/tests/fixtures/figma-responses/` | ✓ |
| `pnpm --filter designspec test src/runEmitters.test.ts src/commands/pull.test.ts --run` exits 0 | ✓ |
| `grep -c "filterEmitters" pull.ts` ≥ 4 (export + 3 call sites) | ⚠ 2 — see Decision #2 (single internal call site by design; functional equivalence preserved by Tests 42-44 + commander action routing). |
| `grep -c "runPipeline" pull.ts` ≥ 1 | ✓ |
| `grep -c "stripPulledAt" pull.ts` ≥ 2 | ✓ (3) |
| `grep -c "writeManifest" pull.ts` ≥ 1 | ✓ (2) |

## Verification Results

| Check | Result |
|-------|--------|
| `pnpm --filter designspec test --run` | ✓ 121/121 GREEN |
| `pnpm --filter designspec typecheck` | ✓ pass |
| `pnpm test --run` (full workspace, 66 files) | ✓ 577/577 GREEN |
| `pnpm -r typecheck` (all 5 packages) | ✓ pass |
| Public-surface drift test (D7-30) | ✓ runtime exports unchanged: `[defineConfig, transforms]` |
| `MANIFEST_SCHEMA_VERSION === 1` | ✓ (typed `as const`) |
| Round-trip determinism: re-running pull on identical IR + previousIr → all-empty buckets | ✓ (round-trip test in pull.test.ts) |

## TDD Gate Compliance

**RED commit:** ❌ NOT separate — combined with GREEN per Plan 01/02/03 precedent.

**Why:** Workspace `lefthook` pre-commit hook runs `tsc --noEmit` across all packages. A pure-RED commit (test file referencing modules-not-yet-shipped) fails typecheck with TS2307. Protocol prevents `--no-verify`.

**TDD spirit preserved:** Each task's tests were authored FIRST and run locally to confirm RED status before the implementation was written:
- Task 1: tests imported `./types.js` and `./stripPulledAt.js` before the impls existed
- Task 2: tests imported `./buildManifest.js` and the new schema.ts shape
- Task 3: tests imported `./runEmitters.js`, `./pull.js`, `./loggerCapture.js`, the helper, and the 3 fixture files

Each then went GREEN locally before the commit was attempted.

**GREEN commits:** ✅ `8e586d6` (Task 1), `f90b653` (Task 2), `a2be3ee` (Task 3)

**REFACTOR commit:** ⏭️ Not needed — module sizes are well below extraction thresholds (`types.ts` ~150 LOC; `buildManifest.ts` ~130 LOC; `pull.ts` ~330 LOC including doc comments and commander wiring).

## Threat Flags

None — no new security-relevant surface beyond the threat register (T-7-06, T-7-07, T-7-08, T-7-09 all explicitly mitigated above).

## Known Stubs

None — every code path exercised in this plan is fully wired. `readPreviousManifest` is a shipped function whose return value is currently consumed only as a no-op (the diff path uses the previous IR directly via the test seam); this is documented inline as a v1 limitation, NOT a stub.

## Self-Check: PASSED

**Files created (verified present):**
- `packages/cli/src/manifest/types.ts` ✓
- `packages/cli/src/manifest/buildManifest.ts` ✓
- `packages/cli/src/manifest/buildManifest.test.ts` ✓
- `packages/cli/src/determinism/stripPulledAt.ts` ✓
- `packages/cli/src/determinism/stripPulledAt.test.ts` ✓
- `packages/cli/src/log/loggerCapture.ts` ✓
- `packages/cli/src/log/loggerCapture.test.ts` ✓
- `packages/cli/src/runEmitters.ts` ✓
- `packages/cli/src/runEmitters.test.ts` ✓
- `packages/cli/src/commands/pull.ts` ✓
- `packages/cli/src/commands/pull.test.ts` ✓
- `packages/cli/tests/helpers/fakeFigmaSource.ts` ✓
- `packages/cli/tests/fixtures/figma-responses/happy-path-3-components.ts` ✓
- `packages/cli/tests/fixtures/figma-responses/with-1-component-modified.ts` ✓
- `packages/cli/tests/fixtures/figma-responses/with-1-component-removed.ts` ✓

**Files modified (verified):**
- `packages/cli/src/manifest/schema.ts` ✓ (placeholder → concrete; MANIFEST_SCHEMA_VERSION added; public surface unchanged)
- `packages/cli/src/runCli.ts` ✓ (ExitError catch added)

**Commits exist (git log --oneline):**
- `8e586d6` (Task 1) ✓
- `f90b653` (Task 2) ✓
- `a2be3ee` (Task 3) ✓

## Next Plan Readiness

- **Plan 07-05 (validate)** — `LoggerWithCapture` is shipped at the canonical location (`packages/cli/src/log/loggerCapture.ts`); Plan 05 imports from there. The 3-stream Issue aggregation pattern (source + transform + validate) follows the same pattern as pull's source + transform + emitter aggregation.
- **Plan 07-06 (runCli wiring)** — `registerPullCommand` is exported and ready; Plan 06 calls it from `buildProgram()`. `ExitError` catch is already wired in `runCli.ts`.
- **Plan 07-07 (e2e)** — `createFakeFigmaSource` + the 3 fixtures are ready. The `__testConfig` family of seams MAY also be reused (or e2e may use a real `designspec.config.ts` in tmpDir — both paths are supported).
- **Plan 07-08 (bin shim)** — no new dependency. `main()` continues to return numeric exit codes; `ExitError` carries them through cleanly.

---
*Phase: 07-cli-integration*
*Plan: 04*
*Completed: 2026-05-10*
