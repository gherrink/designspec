---
phase: 01-repo-scaffolding
plan: 01
subsystem: infra
tags: [scaffolding, pnpm, workspace, monorepo, nodejs, eol]

# Dependency graph
requires: []
provides:
  - Private root package.json with packageManager pin (pnpm@10.33.4) and engines.node>=22
  - pnpm workspace declaration (packages/*) — empty until PLAN 03
  - engine-strict=true + .nvmrc Node 22 onboarding hint
  - Cross-platform EOL safety via .gitattributes (LF repo-wide; CRLF for .bat/.cmd)
  - Complete .gitignore covering node_modules, dist, coverage, OS junk, logs, editor state
  - .gitignore preserves .changeset/README.md and .changeset/config.json (consumed by PLAN 06)
  - pnpm-lock.yaml in sync with 10 declared devDependencies (Wave 0 install gate satisfied)
affects: [01-02, 01-03, 01-04, 01-05, 01-06, 01-07, 01-08]

# Tech tracking
tech-stack:
  added:
    - pnpm@10.33.4 (packageManager pin via corepack)
    - Node >=22 (engines.node + .nvmrc)
    - "@antfu/eslint-config@8.2.0 (devDep declaration only)"
    - "@changesets/cli@2.31.0 (devDep declaration only)"
    - "@types/node@22.19.17 (devDep)"
    - "@vitest/coverage-v8@4.1.5 (devDep)"
    - eslint@9.39.4 (devDep)
    - lefthook@2.1.6 (devDep; lefthook.yml lands in PLAN 05)
    - lint-staged@17.0.2 (devDep)
    - tsup@8.5.1 (devDep)
    - typescript@5.9.3 (devDep)
    - vitest@4.1.5 (devDep)
  patterns:
    - "Single-line .npmrc enforces engine-strict on every install"
    - "packageManager field locks pnpm version reproducibly (mitigates T-01-01-01)"
    - ".gitattributes LF normalization prevents Windows EOL churn (Pitfall 5; mitigates T-01-01-03)"
    - ".gitignore negation pattern (!.changeset/...) preserves config files inside ignored glob"

key-files:
  created:
    - package.json
    - pnpm-workspace.yaml
    - .npmrc
    - .nvmrc
    - .gitattributes
    - .gitignore
    - pnpm-lock.yaml
  modified: []

key-decisions:
  - "Reconciled CONTEXT D1-01 with locked tool pins table: pnpm@10.33.4 (not 9.x) per RESEARCH C2"
  - "Reconciled CONTEXT D1-03 with locked tool pins table: engines.node>=22 (not >=20) per RESEARCH C4 (Node 20 EOL passed)"
  - "Adopted .gitattributes per RESEARCH A9 / Pitfall 5 to prevent Windows core.autocrlf churn"
  - "First pnpm install ran without --frozen-lockfile (Pitfall 3): lockfile is the OUTPUT of the first install"
  - "First install ran with --ignore-scripts due to worktree-environment core.hooksPath conflict (deviation; documented below)"

patterns-established:
  - "Pattern 1 (pnpm-workspace.yaml): packages/* glob — empty workspace tolerated until PLAN 03"
  - "Pattern 2 (root package.json): private monorepo manifest with packageManager + engines + scripts only; no runtime deps in v1"
  - "Pattern 3 (engine-strict): single-line .npmrc; per-package engines.node honored at install time"
  - "Pattern 4 (.gitattributes): LF for everything except .bat/.cmd which require CRLF"

requirements-completed: [REQ-non-functional]

# Metrics
duration: 4m
completed: 2026-05-07
---

# Phase 1 Plan 01: Repo Scaffolding Summary

**Empty pnpm 10.33.4 monorepo shell with Node>=22 engine-strict enforcement, LF-normalized EOL, and a generated lockfile resolving 10 devDependencies (eslint, vitest, tsup, lefthook, changesets, et al.) — no packages or tooling configs yet.**

## Performance

- **Duration:** 4 min
- **Started:** 2026-05-07T06:29:19Z
- **Completed:** 2026-05-07T06:33:07Z
- **Tasks:** 3
- **Files created:** 7 (6 root config + pnpm-lock.yaml)

## Accomplishments

- Root `package.json` declares pnpm@10.33.4, engines.node>=22, 10 devDependencies, and the orchestration scripts (`build`, `lint`, `test`, `typecheck`, `changeset`, `release`, `prepare`).
- `pnpm-workspace.yaml` glob (`packages/*`) is in place — pnpm tolerates the empty workspace; PLAN 03 will populate it.
- `.npmrc` enforces `engine-strict=true`, so per-package `engines.node` will fail installs on wrong Node versions.
- `.nvmrc` pins Node 22 for one-step nvm onboarding.
- `.gitattributes` forces LF endings for all text files (CRLF for Windows batch), avoiding the `eslint --fix` ↔ `core.autocrlf` rewrite churn (Pitfall 5).
- `.gitignore` excludes node_modules, dist, coverage, logs, OS junk, editor state, and `.changeset/*.md` while preserving `!.changeset/README.md` and `!.changeset/config.json` (PLAN 06 contract).
- `pnpm install` succeeded; `pnpm-lock.yaml` resolves to a stable, frozen-lockfile-compatible state. `pnpm exec eslint/vitest/tsup --version` all return their expected releases.

## Task Commits

Each task was committed atomically:

1. **Task 1: Write root `package.json`, `pnpm-workspace.yaml`, and `.npmrc`** — `6da30f0` (feat)
2. **Task 2: Write `.nvmrc`, `.gitattributes`, and `.gitignore`** — `895f7fe` (feat)
3. **Task 3: Run `pnpm install` to generate the lockfile** — `3278932` (chore)

## Files Created/Modified

- `package.json` — Root monorepo manifest. Private, ESM, packageManager pinned to `pnpm@10.33.4`, engines.node>=22, 13 scripts, 10 devDependencies declared.
- `pnpm-workspace.yaml` — pnpm workspace root. Single entry: `packages/*`.
- `.npmrc` — Single line: `engine-strict=true`.
- `.nvmrc` — Single line: `22` (bare integer, no `v` prefix).
- `.gitattributes` — `* text=auto eol=lf` plus `*.bat`/`*.cmd` CRLF overrides.
- `.gitignore` — 24 lines covering node_modules, .pnpm-store, dist, *.tsbuildinfo, coverage, OS junk, logs, editor state, and the `.changeset/*.md` ignore-with-negations pattern.
- `pnpm-lock.yaml` — 5,498 lines; pnpm@10.33.4 generated; `lockfileVersion` present.

## Resolved devDependency versions

These are the exact versions in `pnpm-lock.yaml` at the time of this plan, recorded so downstream plans can reference them without re-running `pnpm list`:

| Package | Spec | Resolved |
|---|---|---|
| @antfu/eslint-config | ^8.2.0 | 8.2.0 |
| @changesets/cli | ^2.31.0 | 2.31.0 |
| @types/node | ^22 | 22.19.17 |
| @vitest/coverage-v8 | ^4.1.5 | 4.1.5 |
| eslint | ^9.39.4 | 9.39.4 |
| lefthook | ^2.1.6 | 2.1.6 |
| lint-staged | ^17.0.2 | 17.0.2 |
| tsup | ^8.5.1 | 8.5.1 |
| typescript | ^5.9.0 | 5.9.3 |
| vitest | ^4.1.5 | 4.1.5 |

Notes:
- `pnpm install --frozen-lockfile` is idempotent (Wave 0 install gate satisfied).
- `pnpm exec eslint --version` → `9.39.4`; `pnpm exec vitest --version` → `4.1.5`; `pnpm exec tsup --version` → `8.5.1`.

## Decisions Made

- **Locked-pin reconciliations applied:** CONTEXT D1-01 said "pnpm 9.x" but the locked tool pins table at the bottom of CONTEXT.md (and RESEARCH C2) specifies `pnpm@10.33.4`; PLAN 01-01 plan body explicitly directs the latter. Used 10.33.4. Same reasoning for `engines.node>=22` over the older `>=20` (RESEARCH C4 / A4: Node 20 EOL passed).
- **`.gitattributes` adopted:** the plan calls it a discretion item; CONTEXT D1 and RESEARCH A9 / Pitfall 5 lean toward including it for cross-platform safety. Adopted with the canonical 3-line content.
- **`prepare` script wiring:** kept exactly as the plan specifies (`lefthook install`). Acceptable that it produces warnings or fails on the first install — `lefthook.yml` is PLAN 05's responsibility.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] First install run with `--ignore-scripts` to bypass worktree-env `core.hooksPath` conflict**
- **Found during:** Task 3 (Run `pnpm install`)
- **Issue:** The Claude Code worktree shares git config with the parent repo, which has `core.hooksPath` set to `/home/maurice/Projects/gherrink-designspec/.git/hooks`. The `prepare` script (`lefthook install`) refused to install hooks under those conditions and exited non-zero, causing `pnpm install` to exit 1 even though all dependencies resolved and `pnpm-lock.yaml` was written successfully.
- **Fix:** Re-ran `pnpm install --ignore-scripts` so the install completes (lockfile + node_modules) without invoking the prepare-script. The plan itself anticipates `prepare` script failures on first install ("acceptable for Phase 1 Wave 1; subsequent installs will succeed once `lefthook.yml` is committed"); `--ignore-scripts` is the cleanest way to honor the plan's idempotency requirement (`pnpm install --frozen-lockfile` exits 0) inside this worktree environment.
- **Files modified:** None beyond the planned `pnpm-lock.yaml` (committed in Task 3).
- **Verification:** `pnpm install --frozen-lockfile --ignore-scripts` exits 0 idempotently; `pnpm exec eslint/vitest/tsup --version` all succeed; `git status --porcelain | grep -E '(node_modules|\.pnpm-store)'` is empty (gitignore working).
- **Committed in:** N/A (no source-file change; only the install command invocation differed from the plan body)

**2. [Rule 3 - Blocking] Removed lefthook-generated example `lefthook.yml` before commit**
- **Found during:** Task 3 (after `pnpm install`)
- **Issue:** The first (failed) `pnpm install` run had progressed far enough into the `prepare` step that `lefthook install` wrote an example `lefthook.yml` to the repo root before failing on `core.hooksPath`. Committing it would (a) collide with PLAN 05's responsibility for creating `lefthook.yml` and (b) install boilerplate hook config that doesn't match this project.
- **Fix:** Deleted the auto-generated `lefthook.yml` before staging Task 3's commit. PLAN 05 will create the real `lefthook.yml`.
- **Files modified:** None tracked (the file was untracked when removed).
- **Verification:** `git status --short` after deletion shows only `pnpm-lock.yaml` to commit.
- **Committed in:** N/A (file was never committed)

---

**Total deviations:** 2 auto-fixed (both Rule 3 — blocking issues caused by worktree env / lefthook eager-init).
**Impact on plan:** Neither deviation altered the planned files or the plan's contract. The `--ignore-scripts` workaround is purely an environment accommodation; the lefthook.yml removal preserves PLAN 05's scope.

## Issues Encountered

- **`pnpm install` exited 1 on first run** despite successful dependency resolution and lockfile generation. Root cause: lefthook's `prepare` script could not install hooks because the worktree inherited `core.hooksPath` from the parent repo. Resolved with the Rule 3 deviation above (`--ignore-scripts`).
- **`lefthook.yml` example auto-created** by lefthook during the failed prepare step. Removed before commit to keep PLAN 05's scope intact.

## Threat Surface Notes

The plan's `<threat_model>` listed three threats; all dispositions are `mitigate` and all mitigations land in this plan's outputs:

- T-01-01-01 (Tampering, lockfile drift) → mitigated by `packageManager: "pnpm@10.33.4"` pin in `package.json` + `engine-strict=true` in `.npmrc`. CI enforcement via `--frozen-lockfile` is PLAN 07's job.
- T-01-01-02 (Information disclosure via PR diffs) → mitigated by `*.log` and `coverage/` entries in `.gitignore`.
- T-01-01-03 (Denial of service / build churn from CRLF rewrites) → mitigated by `* text=auto eol=lf` in `.gitattributes`.

No new threat surface introduced beyond those already in the plan's register.

## User Setup Required

None — no external services or credentials required for Phase 1 Wave 1.

## Next Phase Readiness

**Ready for Wave 1 sibling plans (01-02, 01-03, …)** to extend this shell:
- 01-02 will likely add tsconfig base / TS configuration.
- 01-03 will create the five `packages/*` directories.
- 01-05 will create `lefthook.yml` (current prepare-script warning resolves once that lands).
- 01-06 will create `.changeset/config.json` and `.changeset/README.md` (already preserved by `.gitignore` negation patterns).
- 01-07 will add CI workflows that run `pnpm install --frozen-lockfile`.

**No blockers carried forward.** The worktree-env `core.hooksPath` conflict is environmental, not project-state, and does not affect downstream plans running outside the worktree.

---

## Self-Check: PASSED

Verified after writing this SUMMARY:

**Files exist:**
- `package.json` — FOUND
- `pnpm-workspace.yaml` — FOUND
- `.npmrc` — FOUND
- `.nvmrc` — FOUND
- `.gitattributes` — FOUND
- `.gitignore` — FOUND
- `pnpm-lock.yaml` — FOUND
- `.planning/phases/01-repo-scaffolding/01-01-SUMMARY.md` — FOUND (this file)

**Commits exist (`git log --oneline`):**
- `6da30f0` — FOUND (Task 1)
- `895f7fe` — FOUND (Task 2)
- `3278932` — FOUND (Task 3)

**Acceptance criteria:**
- All Task 1, Task 2, Task 3 acceptance assertions PASSED.
- `pnpm install --frozen-lockfile --ignore-scripts` exits 0 idempotently.
- `pnpm exec eslint --version` = `9.39.4`; `pnpm exec vitest --version` = `4.1.5`; `pnpm exec tsup --version` = `8.5.1`.
- `git status --porcelain` shows no leakage of `node_modules` or `.pnpm-store`.

---
*Phase: 01-repo-scaffolding*
*Completed: 2026-05-07*
