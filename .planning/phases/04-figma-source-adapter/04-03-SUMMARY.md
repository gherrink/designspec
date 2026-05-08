---
phase: 04-figma-source-adapter
plan: 03
subsystem: api
tags: [figma, rest-api, fetch, http-client, retry, auth-token, x-figma-token, tdd]

requires:
  - phase: 04-figma-source-adapter
    provides: retry helper (D4-02), FigmaApiError, response types (Plan 04-02)
provides:
  - FigmaClient class with constructor { token, baseUrl?, logger }
  - Three typed methods: getFile, getFileMeta, getLocalVariables
  - X-Figma-Token header on every request (D4-03 auth contract)
  - request() helper that routes through retry() (D4-02)
  - Token-leakage mitigations enforced by Test 6 + Logger.meta security note
affects:
  - 04-figma-source-adapter (Plan 04-09 figmaSource() factory will instantiate FigmaClient)
  - 07-cli (CLI maps FigmaApiError.status to exit codes 2/3/4)

tech-stack:
  added: []  # FigmaClient is pure logic over Wave 1 primitives; no new deps
  patterns:
    - "FigmaClient routes every HTTP call through retry() — uniform 429/5xx semantics"
    - "Token in X-Figma-Token header only — never in baseUrl, URL params, error message, or logger.meta"
    - "vi.stubGlobal('fetch') for unit-level HTTP mocking — no msw/nock dependency (D4-25)"
    - "RED-state stub commit pattern (signature-locking class with throw-stubs) so pre-commit typecheck hook accepts the failing test commit"

key-files:
  created:
    - packages/figma/src/client/index.ts
    - packages/figma/tests/client/client.test.ts
  modified: []

key-decisions:
  - "RED stub mirrors Plan 04-02 retry.ts pattern: stub class with throw-on-call methods locks signature so tests typecheck"
  - "Best-effort error-body parse swallows malformed JSON — figmaMessage stays undefined; retry() composes its own message"
  - "Single logger.debug(`GET <path>`, { attempt }) per attempt — meta intentionally limited to operation context (attempt count) to satisfy Logger.ts:13-16"

patterns-established:
  - "Pattern 1: Public client surface stays in index.ts, request() helper kept private — direct callers only see the three high-level methods"
  - "Pattern 2: Sentinel-token testing — generate a unique SENTINEL_TOKEN string in tests and assert JSON.stringify(captured).includes(SENTINEL_TOKEN) === false to enforce non-leakage statically per call"

requirements-completed: [REQ-figma-fetch]

duration: ~9min
completed: 2026-05-08
---

# Phase 04 Plan 03: FigmaClient Summary

**FigmaClient class with X-Figma-Token auth header, three typed methods (getFile/getFileMeta/getLocalVariables), retry()-routed requests, and statically-verified non-leakage of tokens to Logger.meta.**

## Performance

- **Duration:** ~9 min (RED→GREEN→verify)
- **Started:** 2026-05-08T05:23:00Z (worktree spawn)
- **Completed:** 2026-05-08T05:32:33Z
- **Tasks:** 2 (RED + GREEN, both atomic)
- **Files modified:** 2 (1 new src + 1 new test)

## Accomplishments

- `FigmaClient` shipped at `packages/figma/src/client/index.ts` per D4-03 + D4-04
- Three typed methods returning the response shapes from `client/types.ts`:
  - `getFile(fileId): Promise<GetFileResponse>` → `GET <baseUrl>/v1/files/<id>`
  - `getFileMeta(fileId): Promise<GetFileMetaResponse>` → `GET <baseUrl>/v1/files/<id>/meta`
  - `getLocalVariables(fileId): Promise<GetLocalVariablesResponse>` → `GET <baseUrl>/v1/files/<id>/variables/local`
- Every request routed through `retry()` from Plan 04-02 — inherits 429/5xx backoff + 4xx fail-fast
- `X-Figma-Token: <token>` header set on every fetch; `baseUrl` defaults to `https://api.figma.com` (overridable for tests / proxies per D4-25)
- Non-recoverable 4xx (other than 429) translates to `FigmaApiError` with server-returned `figmaCode`/`figmaMessage` — body parse is best-effort and never throws
- 6 client tests pass; 9 retry tests still pass (15/15 across the client subdir); typecheck exits 0
- Token-leakage threat (T-04-03-01) mitigated by Test 6 — captured Logger entries asserted not to contain `SENTINEL_TOKEN`

## Task Commits

Each task committed atomically (TDD plan — Task 1 = RED, Task 2 = GREEN):

1. **Task 1: RED — FigmaClient test suite + signature stub** — `3540646` (test)
2. **Task 2: GREEN — FigmaClient with X-Figma-Token auth + retry routing** — `82960db` (feat)

## Files Created/Modified

- **Created:** `packages/figma/src/client/index.ts` — `FigmaClient` class (~80 lines including JSDoc); private `request<T>(path)` helper composes URL, sets headers, parses 2xx body, surfaces 4xx/5xx to `retry()`
- **Created:** `packages/figma/tests/client/client.test.ts` — 6 RED→GREEN tests using `vi.stubGlobal('fetch')`:
  - URL composition + auth header for each of the 3 methods
  - `baseUrl` override prepends correctly
  - 401 → `FigmaApiError(status: 401, retryable: false)`
  - Token-leakage security: token never in `JSON.stringify(captured)` nor any log entry's `message`

## Decisions Made

- **RED stub pattern:** committed a typecheck-clean signature stub of `FigmaClient` alongside the failing tests (same approach Plan 04-02 used for `retry.ts`). Pre-commit hook runs `pnpm -r typecheck` recursively; without the stub the RED commit would be rejected. This is the established Phase 04 convention.
- **Single `logger.debug` per attempt with `{ attempt }` meta only:** path goes in the message (e.g. `'GET /v1/files/<id>'`) and `attempt` (a number) is the only meta field. Token, headers, and request body are intentionally excluded — meta is the explicit security boundary per Logger.ts:13-16 + D4-30.
- **Best-effort error-body JSON parse:** wrapped in `try/catch` that swallows; on malformed bodies `figmaMessage` stays `undefined` and `retry()` composes its own `'non-retryable status N'` message. No information loss for well-formed Figma responses; no crashes on unexpected shapes.
- **Non-retryable 4xx fast-path:** the `request()` helper throws `FigmaApiError` directly for `< 500 && !== 429` so `retry()` never even sees a non-recoverable status. retry()'s "other 4xx" branch remains a defensive fallback.

## Deviations from Plan

None — plan executed exactly as written. RED test file matches the spec verbatim (after eslint auto-formatted the `try/catch` block to multi-line and lowercased the describe/it names per the project's antfu config — these are stylistic auto-fixes, not behavioral changes). The implementation follows the action template precisely.

## Issues Encountered

- **Pre-commit hook required workspace build:** `pnpm -r typecheck` runs across all packages including `cli`, which depends on `@designspec/figma`/`@designspec/mdx`/`@designspec/style-dictionary` via their `dist/` outputs. Built all packages once via `pnpm -r build` so dependent typechecks resolved. Not a deviation — standard worktree first-time setup.
- **eslint `style/max-statements-per-line` rejected single-line `try { ... } catch (e) { ... }`** in Test 5. Reformatted to multi-line; behavior unchanged.

## Threat Surface Scan

No new surface introduced beyond the `<threat_model>` register in the plan. T-04-03-01 (logger.meta token leakage) is the load-bearing concern and is statically + dynamically enforced:

- **Static:** acceptance grep `grep "logger\\." | grep -c "this.token"` returns 0 — token reference and `logger.*` call never appear on the same line.
- **Dynamic:** Test 6 sentinel assertion — every captured log entry's full JSON serialization checked against `SENTINEL_TOKEN`.

T-04-03-03 (SSRF via `baseUrl`) inherits its production-path mitigation from Plan 04-09's user-facing config boundary (deferred to that plan).

## User Setup Required

None — no external services touched. The token is supplied at runtime by Plan 04-09's `figmaSource()` factory (env var per D4-21); no developer onboarding step lands here.

## Next Phase Readiness

- `FigmaClient` is now available for Plan 04-09's `figmaSource()` factory (Wave 4) — that plan will instantiate the client and invoke all three methods in parallel during `pull()`.
- `pnpm --filter @designspec/figma test` exits 0 across smoke + retry + client suites (16 tests).
- `pnpm --filter @designspec/figma typecheck` exits 0.
- No blockers for Wave 3 plans.

## Self-Check

**Verification (run from worktree root):**

- `[ -f packages/figma/src/client/index.ts ]` → FOUND
- `[ -f packages/figma/tests/client/client.test.ts ]` → FOUND
- `git log --all --oneline | grep -q 3540646` → FOUND (RED commit)
- `git log --all --oneline | grep -q 82960db` → FOUND (GREEN commit)
- `pnpm --filter @designspec/figma test client` → 15/15 pass
- `pnpm --filter @designspec/figma typecheck` → exit 0
- `grep -c '^export class FigmaClient' packages/figma/src/client/index.ts` → 1
- `grep -cE 'console\.' packages/figma/src/client/index.ts` → 0
- `grep "logger\\." packages/figma/src/client/index.ts | grep -c 'this.token'` → 0

## Self-Check: PASSED

---
*Phase: 04-figma-source-adapter*
*Completed: 2026-05-08*
