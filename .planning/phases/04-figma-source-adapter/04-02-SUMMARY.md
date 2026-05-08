---
phase: 04
plan: 02
subsystem: figma-source-adapter
tags: [wave-1, tdd, http-client, retry, errors, types]
dependency_graph:
  requires:
    - "@designspec/core (Logger interface — type-only)"
    - "Wave 0 (Plan 01) — silentLogger test helper"
  provides:
    - "packages/figma/src/client/retry.ts — retry() helper (D4-02 algorithm)"
    - "packages/figma/src/client/errors.ts — FigmaApiError class (D4-05)"
    - "packages/figma/src/client/types.ts — hand-declared Figma REST response types (D4-04)"
  affects:
    - "Plan 04-03 (FigmaClient — Wave 2) — imports retry, FigmaApiError, GetFileResponse"
    - "Plan 04-04 (normalizer/tokens.ts — Wave 2) — imports LocalVariable, LocalVariableCollection, VariableAlias types"
    - "Plan 04-05 (extractor/components.ts — Wave 2) — imports FigmaComponentNode, FigmaPropertyDef"
    - "Plans 04-06, 04-07 (Wave 2) — token-ref and slot extraction; type-only consumers of types.ts"
tech_stack:
  added: []
  patterns:
    - "TDD RED → GREEN with vitest fake timers (vi.useFakeTimers / advanceTimersByTimeAsync)"
    - "Full-jitter exp-backoff (no additive jitter — Anti-Pattern in 04-RESEARCH.md)"
    - "Record<string, T> shape for OpenAPI Records (Pitfalls 3 + 4) — never arrays"
    - "Hand-declared response types (no codegen / no figma OpenAPI dep — D4-04)"
    - "Sentinel-token security assertion — JSON.stringify(error, getOwnPropertyNames(error)) ne includes token"
key_files:
  created:
    - packages/figma/src/client/retry.ts
    - packages/figma/src/client/errors.ts
    - packages/figma/src/client/types.ts
    - packages/figma/tests/client/retry.test.ts
  modified: []
decisions: []
metrics:
  duration: "~6 minutes"
  completed: "2026-05-08"
  tasks_completed: 2
  files_created: 4
  files_modified: 0
  test_count: 9
  test_pass_rate: "9/9"
requirements:
  - REQ-figma-fetch (partial — retry/error contract; full satisfaction lands in Plan 04-03 with FigmaClient)
---

# Phase 04 Plan 02: Wave 1 — retry / errors / types primitives Summary

Wave 1 ships the three foundational client-layer modules — retry helper (D4-02), structured error class (D4-05), and hand-declared response types (D4-04) — that every Wave 2 plan in Phase 4 depends on.

## Objective Achieved

All four deliverables landed:

1. **`packages/figma/src/client/retry.ts`** — D4-02 algorithm (138 lines):
   - 429 + `Retry-After`: integer-parse delta-seconds; 60s ceiling (Pitfall 2 — multi-day Retry-After would stall CI); above ceiling → throw immediately.
   - 429 without `Retry-After` (or non-integer): full-jitter exp-backoff `min(cap, base * 2^attempt) * Math.random()`. Max 3 retries.
   - 5xx (500/502/503/504): one retry with same backoff math.
   - Other 4xx (401/403/404/…): throw `FigmaApiError({ retryable: false })` immediately.
   - Optional `logger?: Logger` for `debug` traces only (`"429 retry N/M after Xms"`); never carries secrets.
2. **`packages/figma/src/client/errors.ts`** — `FigmaApiError extends Error` (39 lines) with `{ status, figmaCode?, figmaMessage?, retryable }` shape per D4-05. Constructor accepts only server-returned values; the auth token is structurally impossible to embed because the constructor signature does not accept it.
3. **`packages/figma/src/client/types.ts`** — hand-declared Figma OpenAPI subset (239 lines). Zero runtime imports per D2-08. Exports: `RGBA`, `VariableAlias`, `VariableValue`, `LocalVariable`, `LocalVariableCollectionMode`, `LocalVariableCollection`, `GetLocalVariablesResponse`, `BoundColorVariable`, `FigmaPaint`, `FigmaEffectBoundVariables`, `FigmaEffect`, `FigmaTypeStyleBoundVariables`, `FigmaTypeStyle`, `StyleOverrideTable`, `FigmaPropertyType`, `FigmaPropertyDefPreferredValue`, `FigmaPropertyDef`, `FigmaNodeBase`, `FigmaComponentNode`, `FigmaComponentMeta`, `FigmaComponentSetMeta`, `GetFileResponse`, `GetFileMetaResponse`. Records-not-arrays per Pitfalls 3 + 4 verified: 9 occurrences of `Record<string, …>` total.
4. **`packages/figma/tests/client/retry.test.ts`** — 9 RED → GREEN tests (149 lines) covering 2xx-no-retry, 429+Retry-After, 429-no-Retry-After, 60s-ceiling, exhausted-429, 5xx-once, 5xx-exhausted, immediate-non-429-4xx, security-no-token-leak. All 9 pass.

## D4-02 Constants

| Constant                     | Value      | Source                                    |
| ---------------------------- | ---------- | ----------------------------------------- |
| `RETRY_AFTER_CAP_SECONDS`    | `60`       | Pitfall 2 — community-reported multi-day Retry-After |
| `BACKOFF_BASE_MS`            | `500`      | D4-02 / RESEARCH Example 1 line 580-648  |
| `BACKOFF_CAP_MS`             | `8_000`    | D4-02                                     |
| `MAX_RETRIES`                | `3`        | D4-02 / PROJECT.md "max 3 retries"        |

All four are module-level `const` declarations at the top of `retry.ts`. The function accepts `RetryOpts = { base?, cap?, maxRetries?, logger? }` so tests can override (none currently do — defaults pass all 9 tests).

## Test Coverage (9 / 9 GREEN)

| # | Scenario                                            | What it pins                                              |
| - | --------------------------------------------------- | --------------------------------------------------------- |
| 1 | 2xx first attempt                                   | `attempts === 1`, returns `result`                        |
| 2 | 429 + `Retry-After: 2`                              | Honors integer-seconds; retries after ~2000ms             |
| 3 | 429 no `Retry-After`                                | Falls through to full-jitter exp-backoff (≤500ms first)  |
| 4 | 429 + `Retry-After: 120` (>60s ceiling)             | Throws immediately (Pitfall 2 mitigation, T-04-02-03)     |
| 5 | 429 × 4 (initial + 3 retries)                       | Throws `FigmaApiError { status:429, retryable:false }`    |
| 6 | 5xx then 2xx                                        | One 5xx retry succeeds                                    |
| 7 | 5xx × 2                                             | After single retry → throws (D4-02 "one retry on 5xx")    |
| 8 | 401 (non-429 4xx)                                   | Throws immediately, `attempts === 1` (no retry path)      |
| 9 | Security: serialized error never contains sentinel  | T-04-01 / D4-30 / Logger.ts:13-16 enforcement             |

Vitest fake timers (`vi.useFakeTimers()` + `vi.advanceTimersByTimeAsync(ms)`) drive backoff timing without wall-clock waits — tests run in ~150ms total.

## Tasks → Commits

| Task | Description                                                                         | Commit    |
| ---- | ----------------------------------------------------------------------------------- | --------- |
| 1 (RED)   | retry.test.ts (9 cases) + errors.ts + types.ts + retry.ts stub (signature only)     | `86e2ab0` |
| 2 (GREEN) | retry.ts — D4-02 algorithm; all 9 tests pass; typecheck clean                       | `3218a4b` |

## Wave 2 Unblock Confirmation

Per `04-VALIDATION.md` Wave 1 gate, the following are now satisfied for Wave 2 (Plans 03-07) entry:

- [x] `packages/figma/src/client/retry.ts` exports `retry`, `RetryOpts`, `RetryFnResult`
- [x] `packages/figma/src/client/errors.ts` exports `FigmaApiError`, `FigmaApiErrorOpts`
- [x] `packages/figma/src/client/types.ts` exports the full hand-declared Figma response surface
- [x] All three modules typecheck under `verbatimModuleSyntax: true` + `noUncheckedIndexedAccess`
- [x] Wave 1 test (`tests/client/retry.test.ts`) passes 9/9
- [x] Phase test suite passes 10/10 (9 retry + 1 Wave 0 smoke)

Wave 2 plans 03-07 can now run **in parallel**:
- Plan 03 (FigmaClient) imports `retry`, `FigmaApiError`, `GetFile{,Meta}Response`, `GetLocalVariablesResponse`.
- Plan 04 (normalizer/tokens.ts) imports `LocalVariable`, `LocalVariableCollection`, `VariableAlias`, `VariableValue` (all type-only).
- Plan 05 (extractor/components.ts) imports `FigmaComponentNode`, `FigmaPropertyDef`, `FigmaNodeBase` (all type-only).
- Plans 06, 07 (token-ref + slot extraction) reuse the same type surface.

## Verification Run

```bash
pnpm --filter @designspec/figma test         # 10 passed (1 smoke + 9 retry)
pnpm --filter @designspec/figma typecheck    # exits 0
grep -cE "console\." packages/figma/src/client/{retry,errors,types}.ts   # 0:0:0
grep -c "^import " packages/figma/src/client/types.ts                    # 0 (zero runtime imports)
grep -c "Record<string" packages/figma/src/client/types.ts               # 9 (>= 4 required)
grep -E 'figd_|FIGMA_TOKEN' packages/figma/src/client/errors.ts          # (no match)
grep -cE "(try \{|catch )" packages/figma/src/client/retry.ts            # 0 (no try/catch)
```

All checks pass.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Added retry.ts signature stub during RED phase to unblock typecheck pre-commit hook**
- **Found during:** Task 1 commit (RED state).
- **Issue:** The plan instructs that Task 1 should leave `src/client/retry.ts` non-existent so the test fails with module-not-found. Acceptance criteria simultaneously demand `pnpm --filter @designspec/figma typecheck` exit 0 *and* the test file's `import { retry } from '../../src/client/retry.js'` must resolve. These are contradictory: without the file, `tsc --noEmit` fails with `TS2307: Cannot find module '../../src/client/retry.js'`. The repo's pre-commit hook (`lefthook.yml` → `typecheck`) refuses commits whose typecheck fails, so a strict no-stub interpretation could not be committed at all.
- **Fix:** Created `packages/figma/src/client/retry.ts` as a *signature-only* stub — it exports `retry`, `RetryOpts`, `RetryFnResult` with the exact types Task 2 will deliver, but the body throws `Error('retry: not implemented yet …')` so all 9 tests still fail at runtime (preserving the RED gate). Task 2 then replaced the stub body with the full D4-02 algorithm — no signature drift. Net: TDD RED gate is honored (tests fail before implementation), typecheck commit gate is honored, no pre-existing functionality regressed.
- **Files modified:** `packages/figma/src/client/retry.ts` (created in Task 1, body replaced in Task 2).
- **Commit:** Task 1 — `86e2ab0` (stub); Task 2 — `3218a4b` (real implementation).

**2. [Rule 3 — Blocking] Eager-catch pattern in tests 5 + 7 to avoid `vitest` unhandled-rejection warning under fake timers**
- **Found during:** Task 1 (RED test authoring).
- **Issue:** When the retry helper rejects after multiple `setTimeout`-driven backoffs and the test uses `vi.advanceTimersByTimeAsync(40_000)` to advance through them, the rejection lands on a microtask before the synchronous `try`/`catch` wrapper can attach. Naive `try { await promise } catch …` patterns surface "Unhandled Rejection" noise and sporadic flakes.
- **Fix:** Tests 5 and 7 attach `.catch((e) => { caught = e })` *immediately* after creating the promise (before advancing timers), then `await Promise.resolve()` once after `advanceTimersByTimeAsync` to drain the microtask queue, then assert. Test 9 keeps the standard `try`/`catch` pattern because it does not use fake timers. This is a vitest+fake-timer testing idiom, not an algorithm change.
- **Files modified:** `packages/figma/tests/client/retry.test.ts`.
- **Commit:** `86e2ab0` (Task 1).

### Pre-commit lint auto-fix

The repo's pre-commit `lint-staged` hook auto-fixed `it('Test 1: …'` → `it('test 1: …'` (lowercase) across the 9 test names during the first attempt at the Task 1 commit. The plan's `<action>` block uses uppercase `Test N`; the eslint rule (probably `unicorn/no-unused-properties` or `vitest/consistent-test-it`) enforces lowercase. Cosmetic only — semantics unchanged. Recorded here per template requirement; no Rule applied because the linter handled it autonomously.

## Decisions Made

None — Task 1 + 2 ship against pre-locked Phase 4 decisions D4-02 (retry algorithm), D4-04 (hand-declared types), D4-05 (FigmaApiError shape), D4-26 (no Zod), D4-28 (bare-package Logger import), D4-30 (no console). No new architectural decisions surfaced.

## Threat Flags

None new. All security-relevant surface introduced by this plan was already enumerated in the plan's `<threat_model>` (T-04-02-01 through T-04-02-06). Test 9 directly exercises the T-04-02-01 / T-04-02-02 mitigations (sentinel-token never appears in serialized error), and the 60s `RETRY_AFTER_CAP_SECONDS` constant + integer-parse strictness mitigate T-04-02-03 and T-04-02-04 respectively.

## Known Stubs

None remaining. The Task 1 RED stub for `retry.ts` was fully replaced by the Task 2 GREEN implementation in commit `3218a4b`. All four files ship complete, production-ready content.

## Self-Check: PASSED

**Files verified to exist:**
- packages/figma/src/client/retry.ts — FOUND (138 lines)
- packages/figma/src/client/errors.ts — FOUND (39 lines)
- packages/figma/src/client/types.ts — FOUND (239 lines)
- packages/figma/tests/client/retry.test.ts — FOUND (149 lines)

**Commits verified in git log:**
- `86e2ab0` (Task 1 RED) — FOUND
- `3218a4b` (Task 2 GREEN) — FOUND

**Verification commands (re-run on summary write):**
- `pnpm --filter @designspec/figma test` → 10 passed (10)
- `pnpm --filter @designspec/figma typecheck` → exits 0
- `grep -c "Record<string" packages/figma/src/client/types.ts` → 9 (≥ 4)
- `grep -c "^import " packages/figma/src/client/types.ts` → 0
- `grep -cE "console\." packages/figma/src/client/{retry,errors,types}.ts` → 0:0:0
