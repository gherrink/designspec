---
phase: 7
plan: 3
subsystem: cli-init
tags: [tdd, init-command, cjs-serializer, commander, scaffold-templates]
requires:
  - "@designspec/cli error classes + main(argv) (Plan 07-01)"
  - "@designspec/style-dictionary defaultSdConfig (Phase 6 D6-16, Array<Config>)"
provides:
  - "serializeCjs(value, indent?): string — Array<Config>-aware recursive value-tree → CJS source serializer (handles function values via fn.toString())"
  - "emitSdConfigCjs(value): string — wraps serializeCjs with module.exports = ... + trailing newline"
  - "runInit({ cwd, force? }): Promise<{ written, skipped }> — scaffolds 3 files with per-file overwrite refusal"
  - "registerInitCommand(program): void — wires `designspec init [--force]` onto a commander Program (downstream wires to runCli.ts in Plan 06)"
  - "DESIGNSPEC_CONFIG_TEMPLATE — TS string constant matching docs/examples/designspec.config.ts import shape"
  - "AGENT_MD_TEMPLATE — ~50-line agent prompt authored fresh (D7-14)"
affects:
  - "Plan 07-06 — runCli.ts integration (calls registerInitCommand from buildProgram())"
  - "Plan 07-08 — bin shim wraps main(argv) with process.exit(returnedCode)"
  - "Phase 6 resolveConfig.ts — round-trip test in Task 1 PROVES that the init-scaffolded style-dictionary.config.cjs is loadable via createRequire"
tech-stack:
  added: []
  patterns:
    - "Array.isArray FIRST in recursive serializer (Pitfall 6: typeof [] === 'object' would otherwise route arrays through Object branch with stringified-numeric keys)"
    - "Function values round-trip via fn.toString() (D7-14: Phase 6 D6-16 may add filter callbacks)"
    - "Per-file fileExists check via try/catch around fs.access (RESEARCH Pitfall 11: never use resolved value as boolean)"
    - "Action throws plain Error → main() routes via mapErrorToExitCode → priority 1 (generic) → exit 1 (D7-15: skip refusal is NOT exit 5)"
    - "Templates as TS string constants compiled into bundle (no runtime fs reads of template files; threat T-7-05 mitigated)"
key-files:
  created:
    - "packages/cli/src/serialize/serializeCjs.ts (52 LOC, 2 exports)"
    - "packages/cli/src/serialize/serializeCjs.test.ts (13 unit tests, GREEN)"
    - "packages/cli/src/commands/init.ts (runInit + registerInitCommand)"
    - "packages/cli/src/commands/init.test.ts (10 integration tests, GREEN)"
    - "packages/cli/src/templates/designspec.config.template.ts (DESIGNSPEC_CONFIG_TEMPLATE)"
    - "packages/cli/src/templates/AGENT.md.template.ts (AGENT_MD_TEMPLATE)"
  modified: []
key-decisions:
  - "Combined RED+GREEN per task into a single commit (Plan 01 precedent: workspace pre-commit hook runs typecheck and would fail on a pure-RED commit since the test imports modules-not-yet-shipped)"
  - "Skip-without-force exit code routed via plain Error throw rather than introducing a new InitRefusedError class — D7-15 explicitly says exit 1 (generic), not exit 5 (config); priority 1 is the existing generic fallback in mapErrorToExitCode"
  - "Test 11 uses Function constructor for round-trip eval (with eslint-disable per-line comments) — chosen over the heavier vm.runInThisContext or a synchronous file write+createRequire dance for primitive cases. The defaultSdConfig test DOES use the createRequire path for full fidelity"
patterns-established:
  - "Plan 03 pattern: TDD task = single commit (RED+GREEN+REFACTOR if needed). Future Phase 7 plans can adopt this rhythm without fighting the pre-commit hook"
  - "Init pattern: each file has FileSpec { name, content }; loop applies the per-file refusal independently — adding a fourth file (e.g. .gitignore in a future plan) is a one-line append"
requirements-completed:
  - REQ-cli-commands
metrics:
  duration: ~7min
  completed: 2026-05-10
---

# Phase 7 Plan 3: TDD-first `init` command + `serializeCjs` helper Summary

**`designspec init` writes 3 files atomically (designspec.config.ts, style-dictionary.config.cjs, AGENT.md) with per-file overwrite refusal, --force override, and a round-trip-proven Array<Config>-aware CJS serializer that produces a `.cjs` file Phase 6's `resolveConfig.ts` can `createRequire` and feed Style Dictionary.**

## Performance

- **Duration:** ~7 min
- **Started:** 2026-05-10T12:07:52Z
- **Completed:** 2026-05-10T12:14:28Z
- **Tasks:** 2
- **Files created:** 6
- **Files modified:** 0
- **Tests added:** 23 (13 + 10) — all GREEN
- **Tests workspace:** 502/502 (479 baseline + 23 new)

## Accomplishments

1. **`serializeCjs` proven for Array<Config> + function values** — 13 unit tests cover primitives, arrays, nested objects, function values, and a `createRequire` round-trip of the actual `defaultSdConfig`. The Array.isArray-FIRST branch is now locked by Test 10 (Pitfall 6: a regression that swaps the Array and Object branches would emit `{ '0': {...}, '1': {...} }` and fail the round-trip).
2. **`runInit` ships D7-15 / Backlog G4 contract** — refuses each file independently, warns to stderr, continues with the rest of init, exits non-zero (1, generic) if any was skipped. `--force` overrides for power users. 10 integration tests cover happy path, partial overwrite, full overwrite, and the `--force` override.
3. **Commander wiring is testable** — `registerInitCommand(program)` adds the `init` subcommand. `--help` safely throws `CommanderError(0)` under `program.exitOverride()` (Pitfall 2) — does NOT kill the test worker.
4. **Templates locked** — `DESIGNSPEC_CONFIG_TEMPLATE` matches `docs/examples/designspec.config.ts` import shape verbatim (`'designspec'`, `'designspec/figma'`, `'designspec/mdx'`, `'designspec/style-dictionary'`). `AGENT_MD_TEMPLATE` is ~50 lines of agent prompt authored fresh per D7-14.

## Final API

### `serializeCjs.ts`

```ts
export function serializeCjs(value: unknown, indent?: number): string
export function emitSdConfigCjs(defaultSdConfig: unknown): string
```

- `serializeCjs` walks the value tree depth-first. Order of branches: `null/undefined → number/boolean → string → function → Array → Object → fallback`. Array.isArray MUST come before the generic object check (Pitfall 6).
- `emitSdConfigCjs` returns `module.exports = ${serializeCjs(value)}\n`. The trailing newline matches the existing `packages/style-dictionary` `.cjs` convention so a future ESLint pass on user-edited files doesn't no-op-trailing-newline-fix the file on first save.
- **Function-value handler is exercised by Test 9** (`{ filter: (t) => t.filePath.endsWith('Light.json') }`) even though `defaultSdConfig` does not currently carry one — guards against future Phase 6 changes per D6-16.

### `init.ts`

```ts
export interface InitOptions { cwd: string; force?: boolean }
export interface InitResult  { written: string[]; skipped: string[] }
export async function runInit(opts: InitOptions): Promise<InitResult>
export function registerInitCommand(program: Command): void
```

- `runInit` returns `{ written, skipped }` — basenames only (`'designspec.config.ts'`, etc., never absolute paths). The commander handler computes the summary string from these arrays.
- `registerInitCommand` adds the `init` subcommand with `--force`. The action callback bridges `runInit` into the commander exit-code surface:
  - `skipped.length === 0` → print summary on stdout, return normally (main() returns 0).
  - `skipped.length > 0` → print summary on stdout, then throw a plain `Error` so main()'s catch routes through `mapErrorToExitCode` → priority 1 (generic) → exit 1.

### Round-trip proof (Task 1 Test 12)

```ts
fs.writeFileSync(path.join(tmpDir, 'sd.cjs'), emitSdConfigCjs(defaultSdConfig), 'utf8')
const loaded = createRequire(fileURLToPath(import.meta.url))(path.join(tmpDir, 'sd.cjs'))
expect(loaded).toEqual(defaultSdConfig) // ✅ deep-equal
```

This is the proof that Phase 6's `resolveConfig.ts` (which uses the same `createRequire` pattern) will load the init-scaffolded `.cjs` without modification.

## Exit-Code Behavior

| Scenario | written | skipped | Action throws? | main() exit |
|----------|---------|---------|----------------|-------------|
| First-time `init` (cwd empty) | 3 | 0 | No | 0 |
| `init` with one pre-existing file (no `--force`) | 2 | 1 | Yes (`Error`) | 1 |
| `init` with all 3 pre-existing (no `--force`) | 0 | 3 | Yes (`Error`) | 1 |
| `init --force` over existing files | 3 | 0 | No | 0 |

D7-15 explicitly excludes exit 5 (config) — refusal-to-overwrite is NOT a "malformed config" condition; it is a separate concern. Priority 1 (generic) is the existing fallback in `mapErrorToExitCode` and is the correct destination.

## Task Commits

| Task | Description | Commit |
|------|-------------|--------|
| 1 | TDD `serializeCjs` — Array<Config>-aware + function values (RED+GREEN combined) | `12cb625` |
| 2 | TDD `runInit` — per-file overwrite check + --force + 3 templates + commander wiring (RED+GREEN combined) | `82cd995` |

Final metadata commit (this SUMMARY): handled by orchestrator post-wave.

## Files Created

- `packages/cli/src/serialize/serializeCjs.ts` — recursive Array<Config>-aware CJS serializer + emitSdConfigCjs wrapper
- `packages/cli/src/serialize/serializeCjs.test.ts` — 13 unit tests (primitives, arrays, nested objects, function values, defaultSdConfig round-trip)
- `packages/cli/src/commands/init.ts` — runInit + registerInitCommand
- `packages/cli/src/commands/init.test.ts` — 10 integration tests (happy path, partial overwrite, full overwrite, --force, commander --help, action throw)
- `packages/cli/src/templates/designspec.config.template.ts` — DESIGNSPEC_CONFIG_TEMPLATE TS string constant
- `packages/cli/src/templates/AGENT.md.template.ts` — AGENT_MD_TEMPLATE TS string constant

## Decisions Made

1. **RED+GREEN combined per TDD task (Plan 01 precedent)** — pre-commit hook runs typecheck across the workspace; a pure-RED commit (test file referencing module-not-yet-shipped) fails with TS2307. The protocol "Never skip hooks unless explicit user request" prevents `--no-verify`. TDD spirit preserved: tests written FIRST, run locally to confirm RED status before the impl was written. Plan 01's TDD Gate Compliance section established this pattern.
2. **Skip-without-force routed through plain `Error` (no new InitRefusedError class)** — D7-15 explicitly says exit 1 (generic), not 5 (config). Priority 1 is the existing fallback in `mapErrorToExitCode`. Adding a new error class would invite future "should this be priority X?" debates and grow the public surface needlessly.
3. **`Function` constructor for round-trip eval in tests (with per-line eslint-disable)** — chosen over `vm.runInThisContext` (heavier, requires another import) and over a sync file-write+createRequire dance (overkill for primitives like `[1,2,3]`). The defaultSdConfig test DOES use the createRequire path for full fidelity. ESLint flagged `no-new-func`; per-line disables document intent ("intentional in-test eval of trusted serializer output").

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Fix blocking issue] ESLint `no-new-func` errors in test file**

- **Found during:** Task 1 commit (lint-staged pre-commit hook)
- **Issue:** ESLint flagged the three `new Function(\`return (\${out})\`)` test eval call sites with `no-new-func: The Function constructor is eval`.
- **Fix:** Added per-line `// eslint-disable-next-line no-new-func -- intentional in-test eval of trusted serializer output` comments. The `Function` constructor is the canonical lightweight pattern for round-tripping a generated expression in tests; alternatives (`vm.runInThisContext`, write+createRequire) were heavier than warranted for primitive-array tests. Test 12 still uses the `createRequire` path for full fidelity on the actual `defaultSdConfig`.
- **Files modified:** `packages/cli/src/serialize/serializeCjs.test.ts`
- **Commit:** `12cb625` (Task 1 commit, fix applied before retry)

**2. [Rule 3 — Fix blocking issue] ESLint `node/prefer-global/process` in init.ts and init.test.ts**

- **Found during:** Task 2 commit (lint-staged pre-commit hook)
- **Issue:** ESLint flagged 4 uses of the global `process` variable in `init.ts` and 3 in `init.test.ts` per `node/prefer-global/process` rule (Plan 01 hit the same rule and applied the same fix).
- **Fix:** Added `import process from 'node:process'` to both files. Behavior unchanged.
- **Files modified:** `packages/cli/src/commands/init.ts`, `packages/cli/src/commands/init.test.ts`
- **Commit:** `82cd995` (Task 2 commit, fix applied before retry)

### Linter-driven Adjustments (auto-applied by lint-staged hook)

- ESLint auto-converted `import { Command } from 'commander'` to `import type { Command } from 'commander'` in `init.ts` because `Command` is only used in a type position (`program: Command` parameter annotation; the value lives in the test file). This is the `verbatimModuleSyntax: true` enforcement matching Phase 1 D1-05 / Phase 2 D2-08. Behavior unchanged.

---

**Total deviations:** 2 auto-fixed (both Rule 3 — lint-blocking), 1 linter auto-fix
**Impact on plan:** All adjustments mirror Plan 01's Linter-driven Adjustments precedent. No scope creep, no architectural decisions, no new dependencies.

## Issues Encountered

- **Worktree missing node_modules on spawn** — first `pnpm typecheck` failed with `tsc: not found`. Resolved by running `pnpm install --no-frozen-lockfile` (the lefthook prepare step's `core.hooksPath` warning was non-fatal for our purposes). Followed by `pnpm -r build` to populate the `dist/` directories that the workspace symlinks resolve through. This is environment setup, not a plan issue.

## Self-Check

**Files created (verified present):**
- `packages/cli/src/serialize/serializeCjs.ts` ✅
- `packages/cli/src/serialize/serializeCjs.test.ts` ✅
- `packages/cli/src/commands/init.ts` ✅
- `packages/cli/src/commands/init.test.ts` ✅
- `packages/cli/src/templates/designspec.config.template.ts` ✅
- `packages/cli/src/templates/AGENT.md.template.ts` ✅

**Commits exist (git log --oneline):**
- `12cb625` (Task 1) ✅
- `82cd995` (Task 2) ✅

**Acceptance criteria:**
- `serializeCjs.test.ts` has ≥ 12 `it(` blocks → 13 ✅
- `serializeCjs.ts` exports `serializeCjs` and `emitSdConfigCjs` ✅
- `serializeCjs.ts` contains `value as () => unknown).toString()` and `Array.isArray` ✅
- `serializeCjs.ts` contains zero `instanceof Object` (uses `typeof`) ✅
- `init.test.ts` has ≥ 10 `it(` blocks → 10 ✅
- `init.ts` exports `runInit` and `registerInitCommand` ✅
- `init.ts` imports `defaultSdConfig` and `emitSdConfigCjs` ✅
- `designspec.config.template.ts` contains the canonical 4 imports ✅
- `AGENT.md.template.ts` contains the substring `designspec` ✅
- `grep -c "fs.access" init.ts` ≥ 1 → 5 ✅ (Pitfall 11 mitigation)
- `grep -c "force" init.ts` ≥ 2 → 12 ✅
- `pnpm --filter designspec test --run` exits 0 → 46/46 GREEN ✅
- `pnpm --filter designspec typecheck` exits 0 ✅

## Self-Check: PASSED

## TDD Gate Compliance

**RED commit:** ❌ NOT a separate commit (combined with GREEN — Plan 01 precedent).

**Why:** Workspace `lefthook` pre-commit hook runs `tsc --noEmit` across all packages. A pure-RED commit (test file + nothing else) fails typecheck because the test imports `./serializeCjs.js` and `./init.js` modules that don't yet exist (TS2307). The protocol "Never skip hooks unless the user explicitly asks for it" prevents `--no-verify`.

**TDD spirit preserved:** Each test was written FIRST and run locally to confirm RED status before the implementation was written:

```
$ pnpm test src/serialize/serializeCjs.test.ts --run
 FAIL  serializeCjs.test.ts
Error: Cannot find module './serializeCjs.js' imported from ...

$ pnpm test src/commands/init.test.ts --run
 FAIL  init.test.ts
Error: Cannot find module './init.js' imported from ...
```

Then implementations were written and tests went GREEN:

```
 Test Files  1 passed (1)
      Tests  13 passed (13)   # Task 1 (serializeCjs)

 Test Files  1 passed (1)
      Tests  10 passed (10)   # Task 2 (init)
```

**GREEN commit:** ✅ `12cb625` (Task 1) + `82cd995` (Task 2)

**REFACTOR commit:** ⏭️ Not needed — `serializeCjs` is 52 LOC with one extracted regex constant (`BARE_IDENTIFIER_RE`); `runInit` is 30 LOC with one extracted helper (`fileExists`). Both well under any extraction threshold.

## Next Plan Readiness

- **Plan 07-04 (validate command)** — independent, can begin in Wave 1 once Plan 02 (config-loader) lands.
- **Plan 07-06 (runCli wiring)** — will call `registerInitCommand(program)` from `buildProgram()`. No additional public-surface changes needed; the function is already exported from `init.ts` for cross-module use within `@designspec/cli` (it stays internal — not added to `src/index.ts` per the D7-30 locked tuple).
- **Plan 07-08 (bin shim)** — no dependency on this plan.

---
*Phase: 07-cli-integration*
*Plan: 03*
*Completed: 2026-05-10*
