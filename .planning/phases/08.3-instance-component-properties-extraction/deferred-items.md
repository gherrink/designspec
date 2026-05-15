# Phase 08.3 — Deferred Items

Items discovered during execution that are out of scope for the current plan
(not caused by the task's changes). Logged here per the executor's scope-
boundary rule.

## Pre-existing e2e failures in packages/cli/tests/e2e.test.ts (logged during 08.3-01)

9 e2e tests fail on the base commit `565579d` (before any phase 08.3-01
changes). Confirmed by stashing local edits and running the file in isolation
on the base — same 9 failures. They are NOT caused by visibleBoundProp.

Failing cases (all live in `packages/cli/tests/e2e.test.ts`):
- `e2e: init && pull happy path (criterion #1) > init writes 3 files, then pull (against fixture-source) produces ≥3 component MDX + non-empty SD source`
- `e2e: determinism (criterion #2) > two consecutive pulls produce byte-identical files (and manifest excluding pulledAt)`
- `e2e: localized diff (criterion #3) > changing one component → only that component appears in components.modified; other MDX byte-identical`
- `e2e: removal flow (criterion #4) > removing one component → MDX file deleted AND component listed in components.removed`
- `e2e: validate broken (criterion #6) > runCli([validate, --json]) on a broken fixture → parseable { issues: Issue[] } with hygiene warns`
- `e2e: partial failure > SD config missing → exit 7, MDX still produced, manifest still written with issues`
- `e2e: verbose + clear error messages (260511-mlv) > test A — designspec pull at default level produces no GET /v1/files chatter on stderr`
- `e2e: verbose + clear error messages (260511-mlv) > test B — designspec validate at default level produces no GET /v1/files chatter on stderr`
- `e2e: verbose + clear error messages (260511-mlv) > test D — pull against auth-throwing source → exit 2 + clear stderr error`

Suspected cause: the worktree-spawn process doesn't materialize `sandbox/` (the
fixture e2e tests likely consume) or the CLI dist artifacts get out of sync
between sibling packages. Needs a dedicated investigation outside the additive
IR-field plan.

## pnpm-lock.yaml drift (logged during 08.3-01)

`pnpm install` in this worktree removes the `sandbox/smoketest` entry from
`pnpm-lock.yaml` because `pnpm-workspace.yaml` lists `sandbox/*` but the
directory is not on disk in worktree-spawn (excluded from the merge-base).
Any pre-commit hook that triggers `pnpm install` therefore drifts the
lockfile. Workaround used here: `git checkout -- pnpm-lock.yaml` before
committing. Long-term fix is out of scope for this plan.

## lefthook `prepare` script fails inside worktree (logged during 08.3-01)

The pre-commit hook chain `pnpm exec lint-staged` → `pnpm install` → `prepare`
→ `lefthook install` fails because `core.hooksPath` is set locally to
`.git/hooks` (worktree-inherited from main). Workaround used here: ensure all
sibling package `dist/` directories are pre-built and the lockfile is current
BEFORE the commit so that `pnpm install` doesn't run during the hook. Sustain
fix candidates: `lefthook install --reset-hooks-path` (touches git config —
not run here per the executor's "never update git config" rule).
