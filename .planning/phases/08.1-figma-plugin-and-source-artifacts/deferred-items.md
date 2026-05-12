# Phase 8.1 — Deferred Items

Out-of-scope discoveries from plan execution. Not fixed here; recorded so
the next responsible party (or a dedicated follow-up plan) can pick them up.

## From Plan 08.1-02 execution (2026-05-12)

### 9 CLI e2e failures unrelated to Plan 02 scope

`packages/cli/tests/e2e.test.ts` reports 9 failures across 9 of its 11 tests
when invoked via `pnpm test` (repo-wide) or directly with `pnpm -F designspec
test`. Symptoms:

- `init && pull happy path` — pull exits 5 (config error) instead of 0
- `determinism`, `localized diff`, `removal flow`, `validate broken`,
  `partial failure`, `verbose + clear error messages (tests A/B/D)` — all
  cascading from the same root cause

The 9 failures reproduce **on the base commit `82d0358` before this plan**
(verified by inspecting `git diff --stat 82d0358..HEAD` which shows ONLY
`packages/figma/{src,tests}/artifactSchemas.ts*` modifications — zero CLI
or e2e files touched). This is the long-standing **test build
orchestration papercut** documented in `.planning/STATE.md` under
"Blockers/Concerns" (filed 2026-05-11 from quick-260511-mlv):

> `pnpm --filter designspec test` and `pnpm test` (root) do NOT rebuild
> workspace dep packages' `dist/` before vitest runs. The CLI e2e tests
> load `@designspec/{mdx,style-dictionary,...}` through symlinked
> `node_modules/dist`, so any stale `dist/` produces false-regression
> failures (5 e2e tests failed silently after quick-260511-lr3 until
> `pnpm -r build` ran).

Triage + fix options in
`.planning/quick/260511-mlv-designspec-validate-clear-error-messages/260511-mlv-FOLLOWUP-test-build-orchestration.md`.

**Scope boundary applied (executor deviation rules §SCOPE BOUNDARY):**
Pre-existing failures in unrelated files are out of scope for Plan 02.
Plan 02's surface (the three zod/mini schemas, their tests, and the
sub-export build) is fully green:

- `pnpm -F @designspec/figma test` → 135/135 tests pass (16 files)
- `pnpm -F @designspec/figma typecheck` → exits 0
- `pnpm -F @designspec/figma build` → exits 0; sub-export files shipped
- `import('@designspec/figma/artifact-schemas')` → resolves with the three
  `.parse` functions live

**Suggested follow-up slug:** `test-rebuild-workspace-deps` (already in
the carried-forward blocker note in STATE.md). Not blocking Phase 8.1's
remaining plans because they consume `@designspec/figma/artifact-schemas`
directly (not via the CLI), so the papercut won't propagate.
