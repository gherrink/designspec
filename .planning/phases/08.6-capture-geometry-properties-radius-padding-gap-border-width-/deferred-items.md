# Phase 08.6 — Deferred Items

Pre-existing issues discovered during plan execution that are OUT OF SCOPE
of this phase's plans. Logged per the SCOPE BOUNDARY policy.

## Plan 03 — Discovered 2026-05-18

### designspec CLI e2e test failures (9 tests)

**File:** `packages/cli/tests/e2e.test.ts`
**Pre-existing:** Verified at base commit `5c6a5c9` — 9 tests fail identically.

Failures:

- `e2e: init && pull happy path (criterion #1) > init writes 3 files...`
- `e2e: determinism (criterion #2) > two consecutive pulls...`
- `e2e: localized diff (criterion #3) > changing one component...`
- `e2e: removal flow (criterion #4) > removing one component...`
- `e2e: validate broken (criterion #6) > runCli([validate, --json])...`
- `e2e: partial failure > sD config missing → exit 7...`
- `e2e: verbose + clear error messages (260511-mlv) > test A — designspec pull...`
- `e2e: verbose + clear error messages (260511-mlv) > test B — designspec validate...`
- `e2e: verbose + clear error messages (260511-mlv) > test D — pull against auth-throwing source → exit 2`

Symptom (test D): `expect(res.exitCode).toBe(2)` → received `5`. Likely related
to CLI exit-code refactor + figma adapter wiring; predates Phase 08.6.

**Action:** Not fixed in Plan 03 (out of scope — Plan 03 only touches the
figma extractor + core groupVariants transform). Recommend a follow-up
phase or quick-fix to audit CLI exit-code behaviour and the e2e fixture
expectations.
