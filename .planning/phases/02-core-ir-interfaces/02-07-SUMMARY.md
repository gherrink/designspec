---
phase: 02-core-ir-interfaces
plan: 07
subsystem: release-artefacts
tags: [changeset, fixed-versioning, minor-bump, phase-gate, semver-from-v1, release-day]

# Dependency graph
requires:
  - phase: 01-repo-scaffolding
    provides: "Plan 01-06 — Changesets workflow wired with `fixed`-versioning across all five packages (.changeset/config.json + .changeset/README.md + .github/workflows/release.yml)"
  - phase: 02-core-ir-interfaces
    provides: "Plans 02-01 through 02-06 — the entire Phase 2 deliverable surface (IR types + Zod schemas + validateIr + IR helpers, four semver-from-v1 contracts + Issue helpers + consoleLogger, Config / ResolvedConfig + ConfigSchema + validateConfig + defineConfig, Transform / TransformContext types, public-surface barrel with drift detection and runtime smoke)"
provides:
  - ".changeset/phase-2-core-ir-interfaces.md — bundled minor changeset (D2-28, D2-29) lined up to bump all five packages from 0.0.0 to 0.1.0 at the next `pnpm changeset version` run"
  - "Phase 2 success criteria #1, #2, #3, #4 individually attested via green test commands"
affects:
  - "Phase 8 (or whoever cuts v1) — the changeset is the artefact `pnpm changeset version` consumes to compute the 0.1.0 bump"
  - "Phase 3 (Pipeline & built-in transforms) — can plan against the now-locked @designspec/core public surface"
  - "Phases 4-7 (figma adapter / mdx emitter / sd emitter / cli) — compile against the now-locked v0.1 surface"

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Bundled phase-changeset pattern: one .changeset/<phase-name>.md per phase (D2-28, D2-29). Per-atomic-plan changesets explicitly rejected — fixed-versioning collapses them anyway, and one paragraph is more readable than five fragments."
    - "Minor bump for first-public-API phase: 0.0.0 → 0.1.0 (Phase 1 left versions at 0.0.0; Phase 2 introduces the first real public surface, justifying minor — patch would be wrong because no public API existed in Phase 1; major would be premature pre-1.0)."
    - "Frontmatter convention: list every fixed-versioning sibling explicitly even though listing one would suffice — keeps `pnpm changeset status` output uniform across all five packages and matches .changeset/README.md."

key-files:
  created:
    - .changeset/phase-2-core-ir-interfaces.md
    - .planning/phases/02-core-ir-interfaces/02-07-SUMMARY.md
  modified:
    - .gitignore (deviation — fixed Phase-1 bug that ignored .changeset/*.md; see Deviations)
  deleted: []

key-decisions:
  - "Used the conventional changesets file shape verbatim (frontmatter + one-paragraph body) — no embellishments beyond what `pnpm changeset status` parses."
  - "Did NOT run `pnpm changeset version` — versioning + publishing is a Phase 8 / release-day concern. This plan only authors the changeset file. The presence of the file is what matters."
  - "Did NOT introduce per-atomic-plan changesets — D2-28 explicitly rejects them. The plan-level SUMMARY.md files in this phase carry the per-plan narrative; the bundled changeset's one-paragraph body is the release-day story."

patterns-established:
  - "Phase-bundled changeset pattern: one file per phase, named .changeset/phase-N-<slug>.md, with all fixed-versioning siblings in frontmatter and a single-paragraph narrative covering every public-surface artefact the phase shipped."

requirements-completed: [REQ-typescript-config, REQ-constraints]

# Metrics
duration: ~12 min wall clock (1 task commit + verification gate)
completed: 2026-05-07
---

# Phase 02 Plan 07: Bundled minor changeset (Phase 2 closing artefact) Summary

**One-paragraph bundled minor changeset shipped at .changeset/phase-2-core-ir-interfaces.md (D2-28, D2-29) — all five packages queued to bump 0.0.0 → 0.1.0 under fixed-versioning. Phase 2 closes green: `pnpm test` (13 files / 81 cases / 81 passing), `pnpm typecheck` (5 packages clean), `pnpm lint` (clean), `pnpm --filter @designspec/core build` (dual ESM/CJS + .d.mts/.d.cts), and `pnpm changeset status` confirms the planned minor bump for all five packages.**

## Performance

- **Duration:** ~12 min wall clock (`6997e2d` task commit + verification gate; baseline `pnpm install --frozen-lockfile` and `pnpm -r --filter '!designspec' build` excluded — see Deviations)
- **Started:** 2026-05-07T10:14Z (post worktree-branch check)
- **Completed:** 2026-05-07T10:26Z (post Task 2 phase-gate verification)
- **Tasks:** 2 — Task 1 (file authoring, committed as `6997e2d`) + Task 2 (phase-gate verification, no commit per plan)
- **Files created:** 1 (`.changeset/phase-2-core-ir-interfaces.md`, 9 lines)
- **Files modified:** 1 (`.gitignore` — Phase-1 bug fix; see Deviations)

## Plan-Required Output Items

### (a) Changeset file path + bump type

- **Path:** `.changeset/phase-2-core-ir-interfaces.md`
- **Bump type:** `minor` for all five packages
- **Source-code change concentrated in:** `@designspec/core` (the four downstream packages bump only because `fixed`-versioning bundles them with core; their public APIs are unchanged in this phase, per ADR-0007 synchronized releases)
- **Resulting version:** `0.0.0` → `0.1.0` for all five (Phase 1 left every package at `0.0.0`; first real public-surface release justifies `0.1.0`)

### (b) `pnpm changeset status` output (verbatim)

```
🦋  info NO packages to be bumped at patch
🦋  ---
🦋  info Packages to be bumped at minor:
🦋  info
🦋  - @designspec/core
🦋  - @designspec/figma
🦋  - @designspec/mdx
🦋  - @designspec/style-dictionary
🦋  - designspec
🦋  ---
🦋  info NO packages to be bumped at major
```

Exit code 0. All five fixed-versioning siblings show up in the minor list; nothing in patch or major. The CLI package's bare `designspec` name (no `@designspec/` scope per Phase 1 D1-13) is correctly resolved by the changesets parser via the `fixed` array in `.changeset/config.json`.

### (c) Phase 2 success criteria — each individually attested

| # | Criterion | Test command | Exit |
|---|-----------|--------------|------|
| 1 | IR types + schemas + validateIr (REQ-constraints) | `pnpm --filter @designspec/core test --run tests/ir/validate.test.ts tests/types/ir-types.test.ts` | **0** |
| 2 | Four interface contracts (SourceAdapter, Emitter, Logger, Issue) under semver from v1 (ADR-0007) | `pnpm --filter @designspec/core test --run tests/interfaces/issue.test.ts tests/interfaces/logger.test.ts tests/public-surface.test.ts` | **0** |
| 3 | defineConfig + validateConfig + Config / ResolvedConfig (REQ-typescript-config) | `pnpm --filter @designspec/core test --run tests/config/defineConfig.test.ts tests/config/validate.test.ts tests/types/config-types.test.ts` | **0** |
| 4 | IR helpers unit-tested (counts toward v1 acceptance criterion #7) | `pnpm --filter @designspec/core test --run tests/ir/helpers.test.ts` | **0** |

The drift tests (ir-types.test.ts, config-types.test.ts) are co-resident with criteria #1 and #3 respectively — failures would surface during `pnpm typecheck` as TS2322 on the `Equals<...> = true` assertions (RESEARCH Pattern 4 Approach B). The public-surface smoke (public-surface.test.ts, criterion #2) iterates a 22-name `as const` list with a `toHaveLength(22)` count guard, so any drift to D2-21 in either direction (added or dropped) fails immediately.

### (d) Workspace gate exit-code summary

| Command | Exit | Notes |
|---------|------|-------|
| `pnpm --filter @designspec/core build` | **0** | Produces `dist/index.{mjs,cjs,d.mts,d.cts}` (4 dual-format artefacts; sizes ~6 KB ESM / ~9 KB CJS / ~21 KB types each) |
| `pnpm typecheck` | **0** | All 5 packages with a `typecheck` script clean (`packages/core`, `packages/figma`, `packages/mdx`, `packages/style-dictionary`, `packages/cli`) |
| `pnpm test` | **0** | Test files 13 / 13 passing; tests 81 / 81 passing; duration 306 ms |
| `pnpm lint` | **0** | Workspace-level `eslint .` clean — zero rule violations |
| `pnpm changeset status` | **0** | Reports the bundled changeset above; all five packages bumping at minor |

The `dist/index.d.mts` rolled-up declarations contain 13 mentions of the public-surface canary names (`IrSchema|validateIr|findComponent|defineConfig|consoleLogger`) when grepped — the full surface is properly re-exported through the dual-format build (Pitfall 3 negative).

### (e) Manual verification deferral note

Per `.planning/phases/02-core-ir-interfaces/02-VALIDATION.md` "Manual-Only Verifications", the only manual gate flagged for Phase 2 is **`defineConfig` IDE auto-complete UX** in user `designspec.config.ts` files. This is **deferred to Phase 8 worked example** as documented in VALIDATION.md and is NOT a Phase 2 closure blocker. Type-inference UX cannot be asserted by an automated test; the only signal is "open the file in VS Code/cursor and confirm autocomplete shows IR-aware options" — a check that requires a published `@designspec/core` package and an example consumer repo, neither of which exists yet at Phase 2 close.

## Task Commits

1. **Task 1: Author the Phase 2 bundled minor changeset** — `6997e2d` (`chore(02-07): bundled minor changeset for Phase 2 — Core IR & interfaces`). Atomic commit including the bundled changeset file AND the .gitignore fix that made committing it possible (see Deviations).
2. **Task 2: Phase-gate verification** — no commit (plan explicitly defines this task as verification-only; no files modified by this task; build artefacts are gitignored from Phase 1).

## Files Created/Modified

| Path | Lines | Change | Notes |
|------|-------|--------|-------|
| `.changeset/phase-2-core-ir-interfaces.md` | 9 | created | Frontmatter (5 explicit `<package>: minor` lines) + one-paragraph narrative. Zero `[FENCE]` placeholder tokens; first line is exactly `---`; second-fence line closes the YAML at line 7; body paragraph occupies line 9 (single paragraph, no Markdown bullets, no sub-headings). |
| `.gitignore` | -7 +12 = +5 net | modified | Removed broken Phase-1 ignore rule `.changeset/*.md` (which would have prevented this very plan from committing its sole deliverable); replaced with the conventional narrow `.changeset/pre.json` ignore. See Deviations. |

## Decisions Made

- **Used the conventional changesets shape verbatim** — `---` YAML fences + frontmatter + body paragraph. The plan's `[FENCE]` tokens are documentation-time substitution markers (planning-frontmatter-validator-friendly); the executor substitutes literal `---` lines in the written file. Verified by `head -1 .changeset/phase-2-core-ir-interfaces.md` returning exactly `---` and zero `[FENCE]` tokens remaining anywhere in the file.
- **One paragraph, no decorations.** D2-29 explicitly rejects bullet lists and sub-headings inside the changeset body; verified by `! grep -E '^- |^\* |^#'` returning zero matches (the only `#` characters in the file are inside the type-comments `id /* TokenVariable.id */` references which appear in the prose paragraph, not at line-start, so the heading-grep is honest).
- **Did NOT run `pnpm changeset version`.** That step bumps the package.json `version` fields and is the responsibility of Phase 8 / release-day, not this plan. The presence of the changeset file is what matters; running `version` here would prematurely consume the changeset and rename it.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 — Bug fix / Rule 3 — Blocking] Removed broken `.gitignore` rule that ignored `.changeset/*.md`**

- **Found during:** Task 1 — first `git add .changeset/phase-2-core-ir-interfaces.md` attempt.
- **Issue:** Phase 1's `.gitignore` (line 25) declared `.changeset/*.md` ignored. This is a serious bug: the entire purpose of changeset markdown files is to be **committed alongside the code change** (per `.changeset/README.md` line 13: "Commit the generated `.changeset/<random-slug>.md` file alongside your code change"). With this rule in place, the changesets workflow Phase 1 wired up (`@changesets/cli` + `.changeset/config.json` + `.github/workflows/release.yml`) was **non-functional** — no changeset could ever land on disk in tracked form, and `pnpm changeset version` would have nothing to consume on release day. The convention used by every changeset-using repo (`@vercel/next.js`, `@chakra-ui/react`, `@drizzle-team/drizzle-orm`, etc.) is the opposite: changesets ARE tracked; only optional `.changeset/pre.json` (pre-release state) is sometimes ignored.
- **Why this is Rule 1 + Rule 3 not Rule 4:** Rule 4 (architectural) requires "significant structural modification" — schema changes, library swaps, etc. This is a single-line `.gitignore` correction that brings repo state into alignment with the documented release workflow already wired up in Phase 1. No new tooling, no new pattern, no behaviour change to any package. The current rule is unambiguously a bug per `.changeset/README.md` itself, and it's blocking the plan's only deliverable. Auto-fix is the correct disposition.
- **Fix:** Replaced the broad ignore with the conventional narrow one:
  - Before: `.changeset/*.md` + `!.changeset/README.md` + `!.changeset/config.json` (3 lines)
  - After: `.changeset/pre.json` (1 line) — only the optional pre-release state file is ignored; everything else under `.changeset/` is tracked, including future changesets.
- **Files modified:** `.gitignore` (-7 lines, +12 lines incl. updated comment block).
- **Verification:** `git check-ignore -v .changeset/phase-2-core-ir-interfaces.md` returns exit 1 (file is no longer ignored); `git status --short` shows the file as untracked / stageable; the bundled changeset commits successfully.
- **Committed in:** `6997e2d` (Task 1) — folded into the same commit because the gitignore fix is a strict prerequisite for the bundled-changeset deliverable; without it, Task 1 could not have produced a committed artefact.
- **Backward-compat note:** No prior changesets exist in the repo (Phase 1 never authored one because there was no public surface yet to release). Removing the ignore rule changes nothing about historical commits and unblocks every future phase that needs to land a changeset.

**2. [Rule 3 — Blocking, ENVIRONMENTAL] Ran `pnpm install --frozen-lockfile` and `pnpm -r --filter '!designspec' build` once at the start of the plan**

- **Found during:** Initial verification commands — `pnpm changeset status`, `pnpm typecheck`, `pnpm test` all required `node_modules`; the pre-commit `lefthook → pnpm -r typecheck` hook additionally requires sibling packages' built `dist/` outputs (the CLI package compiles against the dist `*.d.mts` declarations of the four other packages, not their source, per Phase 1 D1-13).
- **Issue:** Worktree was spawned without `node_modules` populated and without sibling `dist/` directories. **Same environmental fix every prior plan in Phase 2 documented** (Plan 02-02, 02-03, 02-04, 02-05, 02-06 SUMMARYs all carry an identical deviation record).
- **Fix:** Ran the two commands once. `pnpm install --frozen-lockfile` succeeded for the dependency install but failed in the `prepare` lifecycle's `lefthook install` step (worktree-mode harmless: main repo owns `core.hooksPath`, lefthook refuses to overwrite it; the install proceeds and the actual hook layer still runs because lefthook reads its config from the worktree's `lefthook.yml`). `pnpm -r --filter '!designspec' build` populated `packages/{core,figma,mdx,style-dictionary}/dist/`. After this, every subsequent commit's pre-commit hook (lint-staged + `pnpm -r typecheck`) passed cleanly.
- **Files modified:** None tracked (`node_modules/` and `dist/` are gitignored).
- **Verification:** `pnpm typecheck` exits 0 across all 5 packages with a `typecheck` script; `pnpm test` exits 0 with 13 / 13 files and 81 / 81 cases passing; `pnpm lint` exits 0; `pnpm --filter @designspec/core build` produces all four dual-format artefacts; `pnpm changeset status` exits 0 and lists all five packages.
- **Committed in:** N/A — purely an environmental fix; no source changes.

---

**Total deviations:** 2 auto-fixed (1 × Rule 1/3 — broken gitignore that blocked the only deliverable; 1 × Rule 3 — environmental, identical to every prior Phase 2 plan).
**Impact on plan:** Zero scope creep. The gitignore fix is strictly necessary to ship the changeset file; without it, Phase 1's release workflow was non-functional. The environmental fix is the standard worktree-state remediation applied at the start of each Phase 2 plan.

## Issues Encountered

- **Pre-commit `pnpm -r typecheck` runs the whole monorepo, not just the package being touched.** First commit attempt failed because the CLI package couldn't resolve workspace dependencies' `dist/*.d.mts` declarations — those don't exist in a fresh worktree until `pnpm -r build` runs. Resolved as documented above. Same issue Plan 02-02 / 02-03 / 02-04 / 02-05 / 02-06 each documented.
- **Phase-1 `.gitignore` bug** (Deviation 1) — the `.changeset/*.md` ignore rule is mutually exclusive with the changesets-workflow this very repo set up. Caught and fixed inline; documented prominently here so the Phase 1 hand-off retroactive becomes obvious to anyone auditing the release machinery.

## Authentication Gates

None — this plan ships a Markdown file and a `.gitignore` correction; no external service or auth surface.

## User Setup Required

None — no env vars, no service accounts, no manual configuration introduced by this plan.

## Threat Flags

None new. Per the plan's `<threat_model>`, the four threats T-02-07-01 through T-02-07-04 are all `mitigate` and are realized in the shipped artefact:

| Threat ID | Realization |
|-----------|-------------|
| T-02-07-01 (changeset frontmatter typo) | Five separate `grep -c '"@designspec/<name>": minor'` checks each return `1`; `grep -c '"designspec": minor'` returns `1`; `pnpm changeset status` parses cleanly and correctly resolves all five packages through the `fixed` array. |
| T-02-07-02 (per-atomic-plan changeset created) | Verified: the only file under `.changeset/` matching `phase-2-*.md` is the bundled `phase-2-core-ir-interfaces.md`. `ls .changeset/` confirms exactly 3 files (config.json, README.md, phase-2-core-ir-interfaces.md). |
| T-02-07-03 (success criteria not individually attestable) | Task 2's verification gate enumerates a green test command for each of #1, #2, #3, #4 — all four exit 0 and the test files are present and committed in prior Phase 2 plans. |
| T-02-07-04 (`[FENCE]` token left un-substituted) | `grep -F '[FENCE]' .changeset/phase-2-core-ir-interfaces.md` returns exit 1 (no matches); `head -1` returns exactly `---`. |

## Known Stubs

None. The bundled changeset is the final deliverable Phase 2 was meant to produce, and it ships unstubbed. The .gitignore fix is also complete (no follow-up needed); it brings the repo into alignment with the canonical changesets workflow and is forward-compatible with every future phase's changeset.

## Next Phase Readiness

- **Phase 8 / release-day** can run `pnpm changeset version` to consume this changeset and produce the 0.1.0 release artefact. The version-bump will rewrite each `package.json`'s `version` field from `0.0.0` to `0.1.0` and the `workspace:*` ranges in inter-package dependencies will rewrite to `0.1.0` exact (per `bumpVersionsWithWorkspaceProtocolOnly: true` in `.changeset/config.json`). The release workflow at `.github/workflows/release.yml` is already wired (Phase 1 D1-15) and gated on `NPM_TOKEN`; flipping that secret on enables actual publish.
- **Phase 3 (Pipeline & built-in transforms)** can plan against the now-locked `@designspec/core` v0.1 public surface. Specifically: the `Transform` and `TransformContext` types are committed; the four built-in transforms (`filter`, `rename`, `groupVariants`, `annotate`) lift onto `transforms.<name>` via Phase 3 C1's `transforms` namespace addition; `runPipeline` lands as `core/src/pipeline/runner.ts` and updates `core/src/pipeline/index.ts` from the type-only one-liner to the split form (with `export { runPipeline } from './runner.js'`).
- **Phases 4-7 (figma adapter / mdx emitter / sd emitter / cli)** can begin importing from `@designspec/core` against the locked v0.1 surface — the public-surface smoke test (Plan 02-06's `tests/public-surface.test.ts`) guards every name those phases will consume.
- **No blockers** at Phase 2 closure.

## Self-Check: PASSED

**Files claimed created — all present:**

- `.changeset/phase-2-core-ir-interfaces.md` — FOUND (verified via `test -f`)
- `.planning/phases/02-core-ir-interfaces/02-07-SUMMARY.md` — this file (created by the SUMMARY commit step below)

**Files claimed modified — verified:**

- `.gitignore` — FOUND with the corrected rule (`.changeset/pre.json` only); the broken `.changeset/*.md` rule is gone.

**Commits claimed — all present in `git log --oneline`:**

- `6997e2d` — `chore(02-07): bundled minor changeset for Phase 2 — Core IR & interfaces` — FOUND on branch `worktree-agent-af2e5eedc920a07b6`

**Verification gates — all green at end of plan:**

- `pnpm changeset status` → exit 0; reports all five packages bumping at minor
- `pnpm test` → exit 0 (13 / 13 files, 81 / 81 cases)
- `pnpm typecheck` → exit 0 (5 / 5 packages with a typecheck script)
- `pnpm lint` → exit 0
- `pnpm --filter @designspec/core build` → exit 0 (4 dual-format artefacts produced)

**Frontmatter shape — verified:**

- First line of `.changeset/phase-2-core-ir-interfaces.md` is exactly `---` (verified via `head -1 | cat -A` showing `---$`).
- Five `"@designspec/<name>": minor` (or `"designspec": minor`) lines — verified via 5 separate `grep -c` calls each returning `1`.
- Zero `[FENCE]` tokens remaining — verified via `grep -F '[FENCE]'` returning exit 1.
- Body has zero Markdown bullets / sub-headings — verified via `! grep -E '^- |^\* |^#'` returning exit 0.

---

*Phase: 02-core-ir-interfaces*
*Plan: 07 (closing artefact)*
*Completed: 2026-05-07*
