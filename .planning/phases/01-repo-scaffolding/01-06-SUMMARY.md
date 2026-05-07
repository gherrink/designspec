---
phase: 01-repo-scaffolding
plan: 06
subsystem: infra
tags: [changesets, release, fixed-versioning, monorepo]

# Dependency graph
requires:
  - phase: 01-repo-scaffolding
    provides: ".gitignore negation rules (PLAN 01-01) keeping .changeset/config.json + README.md tracked"
  - phase: 01-repo-scaffolding
    provides: "Five workspace packages with stable names (PLAN 01-03): @designspec/{core,figma,mdx,style-dictionary} + designspec"
provides:
  - ".changeset/config.json with fixed-versioning grouping all five packages in one release group"
  - ".changeset/README.md explaining the changeset workflow and synchronized-release model"
  - "@changesets/cli reachable via `pnpm exec changeset` (binary linked from devDeps)"
affects: [01-07-release-workflow, future-publish-phases]

# Tech tracking
tech-stack:
  added: ["@changesets/cli@2.31.0 (was already in devDependencies; this plan invokes it for the first time)"]
  patterns: ["Synchronized fixed-versioning across multi-package monorepo (ADR-0007)"]

key-files:
  created:
    - .changeset/config.json
    - .changeset/README.md
  modified: []

key-decisions:
  - "Hand-wrote .changeset/config.json verbatim from Pattern 12 / D1-14 instead of running `pnpm dlx @changesets/cli init` — init scaffolds defaults (no `fixed`, no `bumpVersionsWithWorkspaceProtocolOnly`) that we'd have to overwrite immediately."
  - "fixed grouping uses array-of-arrays (one outer array, one inner array of five strings) to match changesets schema — single fixed group containing all five packages."
  - "bumpVersionsWithWorkspaceProtocolOnly: true is defensive — currently a no-op since all internal deps already use workspace:* (from PLAN 01-03), but guarantees publish-time rewrites only touch workspace-protocol deps."

patterns-established:
  - "Fixed-versioning group declaration: `\"fixed\": [[<all-package-names>]]` — array-of-arrays groups every workspace package into a single release group."
  - "`.changeset/` directory with two committed files (`config.json`, `README.md`) and ad-hoc `*.md` changesets gitignored — preserves Pattern 12 contract."

requirements-completed: [REQ-non-functional]

# Metrics
duration: 3min
completed: 2026-05-07
---

# Phase 01 Plan 06: Changesets Initialization Summary

**Changesets initialized in fixed-versioning mode with all five workspace packages grouped into a single release group, satisfying ADR-0007 synchronized-releases requirement.**

## Performance

- **Duration:** ~3 min
- **Started:** 2026-05-07T06:59:00Z
- **Completed:** 2026-05-07T07:01:57Z
- **Tasks:** 2 (1 implementation + 1 verification)
- **Files created:** 2 (`.changeset/config.json`, `.changeset/README.md`)
- **Changesets CLI version verified:** `2.31.0`

## Accomplishments

- `.changeset/config.json` declares `fixed: [["@designspec/core", "@designspec/figma", "@designspec/mdx", "@designspec/style-dictionary", "designspec"]]` — every release bumps all five packages in lockstep.
- `commit: false`, `access: "public"`, `baseBranch: "main"`, `bumpVersionsWithWorkspaceProtocolOnly: true` — exact field set from D1-14 / Pattern 12.
- `.changeset/README.md` published with stock changesets-init content + a project-specific paragraph explaining fixed versioning and pointing maintainers at the config.
- `pnpm exec changeset --help` and `pnpm exec changeset status` both exit 0 (CLI wired through workspace install).
- `.gitignore` negation rules from PLAN 01-01 confirmed working: ad-hoc `*.md` changesets are ignored, `config.json` and `README.md` are tracked.

## Task Commits

1. **Task 1: Write `.changeset/config.json` and `.changeset/README.md`** — `757a898` (feat)
2. **Task 2: Verify changesets integrates with the workspace** — pure verification, no commit (no new files; verification ran in-process and confirmed Task 1 outputs)

## Files Created/Modified

- `.changeset/config.json` — Changesets configuration: fixed-versioning group of all five packages, public npm access, main baseBranch, defensive `bumpVersionsWithWorkspaceProtocolOnly`.
- `.changeset/README.md` — Stock changesets-init README with an added paragraph explaining the fixed-versioning model used in this repo.

## Verification Results

| Check | Status |
|-------|--------|
| `test -f .changeset/config.json` | OK |
| `test -f .changeset/README.md` | OK |
| `jq -e '.commit == false ...'` (full predicate from PLAN automated verify) | OK (returned `true`) |
| `jq -e '.fixed \| length == 1'` | OK |
| `jq -e '.fixed[0] \| length == 5'` | OK |
| All five package names present in `.fixed[0]` (individual `index(...)` checks) | OK |
| `jq -e '.linked \| length == 0'` | OK |
| `pnpm exec changeset --help` | OK (exit 0) |
| `pnpm exec changeset status` | OK (exit 0; reports "no packages to be bumped" — expected, no changesets yet) |
| `pnpm exec changeset --version` | `2.31.0` |
| Ad-hoc `.changeset/__test__.md` ignored by git | OK |
| `.changeset/config.json` and `.changeset/README.md` tracked by git (`git ls-files` shows both) | OK |
| `pnpm -r build` after install | OK (all five packages built, dual ESM/CJS dist contract intact) |
| `pnpm -r typecheck` | OK (all five packages green) |

## Decisions Made

- **No `pnpm dlx @changesets/cli init` round-trip.** D1-14 specifies the exact config.json contents; running init would scaffold defaults that must be overwritten. Hand-writing both files is faster, deterministic, and keeps the config in lockstep with PRD decisions.
- **Single fixed group for all five packages.** Per ADR-0007 synchronized-releases requirement, every release bumps all packages together. `fixed` (not `linked`) guarantees this regardless of which package's changeset is present.
- **`pnpm install --frozen-lockfile` was needed before changesets CLI could be exercised.** The worktree starts without `node_modules`. The install ran successfully; only the post-install `prepare` script (lefthook install) failed due to a pre-existing `core.hooksPath` config from the parent worktree shell — irrelevant to this plan; lefthook configuration lands in PLAN 01-05 (parallel wave).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Ran `pnpm install --frozen-lockfile` before exercising the changesets CLI**
- **Found during:** Task 1 (initial `pnpm exec changeset --version` returned `Command "changeset" not found`)
- **Issue:** The worktree was spawned without `node_modules` populated. The plan's `<verify><automated>` block invokes `pnpm exec changeset --help`, which requires the CLI binary to be linked under `node_modules/.bin/`.
- **Fix:** Ran `pnpm install --frozen-lockfile` to materialize the workspace devDependencies (including `@changesets/cli@2.31.0`).
- **Files modified:** None (lockfile unchanged because the install was frozen; `node_modules/` is gitignored).
- **Verification:** `pnpm exec changeset --version` then printed `2.31.0`; `pnpm exec changeset --help` exited 0.
- **Committed in:** No commit needed (no tracked-file changes from the install).

**2. [Rule 3 — Environmental, out of scope] Lefthook `prepare` script failed during install**
- **Found during:** Task 1 (`pnpm install` log)
- **Issue:** `lefthook install` errored with `core.hooksPath is set locally to '/home/maurice/Projects/gherrink-designspec/.git/hooks'` (a parent-repo config inherited by the worktree shell). Lefthook bootstrapping is not in this plan's scope — `lefthook.yml` is created and wired by PLAN 01-05 (parallel wave 4).
- **Fix:** None applied. Surfaced the issue but did NOT modify `core.hooksPath` (would be a destructive global git config change outside this plan's surface). The install itself completed and `@changesets/cli` was linked; only the unrelated `prepare` step's exit code propagated.
- **Files modified:** None.
- **Verification:** `pnpm exec changeset --help` exits 0 (proves the CLI is reachable despite the prepare-script failure).
- **Committed in:** No commit needed.

---

**Total deviations:** 2 auto-fixed (both Rule 3 — Blocking / Environmental). Neither modified tracked files; both are environmental accommodations to make the plan's verify command runnable in this worktree.

**Impact on plan:** Zero scope creep. The plan's success criteria (config.json content, README.md content, gitignore rules, CLI reachable) all pass exactly as specified.

## Issues Encountered

- **Lint and test gates not green standalone in this worktree** (out of scope per SCOPE BOUNDARY):
  - `pnpm lint` errors with `From ESLint v9.0.0, the default configuration file is now eslint.config.js.` — `eslint.config.mjs` lands in PLAN 01-05 (parallel wave 4). This is the expected pre-existing state from the wave 3 → wave 4 transition.
  - `pnpm test` exits 1 because Vitest exits non-zero with no test files found. The root `package.json` test script is `vitest run` (no `--passWithNoTests` flag); no test files exist in Phase 1 packages yet. This is a pre-existing repository state issue (no `vitest.config.ts` exists either), not regression from this plan.
  - These gates are NOT directly caused by Plan 01-06's changes (creating `.changeset/config.json` and `.changeset/README.md` cannot affect lint or test resolution). Per SCOPE BOUNDARY, they are deferred for the responsible plans (01-05 for ESLint config, future plan or test scaffolding for vitest).
- `pnpm -r typecheck` initially failed because `tsc --noEmit` in `packages/cli` resolves `@designspec/{figma,mdx,style-dictionary}` against their `dist/*.d.mts` files, which only exist after `pnpm -r build`. Resolved by running `pnpm -r build` first (the canonical order from the plan: `pnpm lint && pnpm -r typecheck && pnpm -r build && pnpm test`).

## User Setup Required

None — no external service configuration required. PLAN 01-06 only initializes local config; the `NPM_TOKEN` secret needed for actual publishes is gated by PLAN 01-07 (release workflow) and does not need to exist until Phase 7.

## Next Phase Readiness

- **PLAN 01-07 (`.github/workflows/release.yml`)** can now reference `.changeset/config.json` for its `pnpm changeset version` and `pnpm changeset publish` steps. The release workflow will be opened-PR-only in Phase 1 (no `NPM_TOKEN` wired yet).
- **`.gitignore` negation contract verified working** — future plans may add additional config files under `.changeset/` (e.g., `pre.json` for prereleases) provided the `.gitignore` is extended in lockstep.
- **No blockers** for downstream waves.

## Self-Check: PASSED

Verified before writing this section:

- `.changeset/config.json` — FOUND (jq predicates from `<acceptance_criteria>` all return true)
- `.changeset/README.md` — FOUND (mentions "fixed versioning")
- Commit `757a898` — FOUND in `git log` (Task 1 commit)
- `pnpm exec changeset --version` — outputs `2.31.0`
- `git ls-files .changeset/config.json .changeset/README.md` — both files tracked

---
*Phase: 01-repo-scaffolding*
*Plan: 06*
*Completed: 2026-05-07*
