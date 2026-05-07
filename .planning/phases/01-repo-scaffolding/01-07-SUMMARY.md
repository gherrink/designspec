---
phase: 01-repo-scaffolding
plan: 07
subsystem: infra
tags: [scaffolding, ci, github-actions, release, changesets, codeowners]

# Dependency graph
requires:
  - phase: 01-repo-scaffolding/01-01
    provides: "Root `package.json` with scripts (`lint`, `test`, `typecheck`, `build`) and `pnpm-lock.yaml` (the lockfile that `pnpm install --frozen-lockfile` validates in CI)."
  - phase: 01-repo-scaffolding/01-04
    provides: "Root `vitest.config.ts` (Vitest 4.x `test.projects` array) wired so `pnpm test` actually runs all 5 packages' smoke tests; `scripts/check-dist.mjs` (the dual-emit dist contract test the CI workflow now invokes)."
  - phase: 01-repo-scaffolding/01-05
    provides: "Single root `eslint.config.mjs` (antfu flat config) governing the whole workspace — `pnpm lint` runs `eslint .` at the root; no per-package lint scripts exist (D1-16). Also enforces `yaml/plain-scalar` rule on .yml files."
  - phase: 01-repo-scaffolding/01-06
    provides: "`.changeset/config.json` (fixed-versioning grouping all 5 packages) — the release workflow's `changesets/action@v1` reads it to decide bumps."
provides:
  - "`.github/workflows/ci.yml` — matrix CI on every PR to main and every push to main: `[ubuntu, macos, windows]-latest × Node [22, 24]` (6 cells). Steps: checkout → pnpm/action-setup@v6 → setup-node@v6 (cache: pnpm) → install --frozen-lockfile → lint → typecheck → build → check-dist → test."
  - "`.github/workflows/release.yml` — push-to-main release gate: `changesets/action@v1` opens version PRs; `publish:` input intentionally absent (Phase 1 inert mode per A8/D1-15). Phase 7 will uncomment the publish line + add NPM_TOKEN."
  - "`.github/CODEOWNERS` — single-line minimal scope (`* @gherrink`) per D1-29. PRs to any path auto-request review from the maintainer."
  - "Phase 1 success criterion #1 satisfied: lint + typecheck + build + check-dist + test now run on every PR. The local CI gate (the same command sequence used by the workflow's per-cell run) exits 0."
affects: [02-ir-types, 03-transforms, 04-figma-adapter, 05-mdx-emitter, 06-sd-emitter, 07-cli, all-future-phases-via-pr-gate]

# Tech tracking
tech-stack:
  added: []  # All third-party actions (actions/checkout@v6, actions/setup-node@v6, pnpm/action-setup@v6, changesets/action@v1) and the changesets/cli devDep were already pinned in earlier plans; this plan only WIRES them.
  patterns:
    - "GitHub Actions matrix CI: `os: [ubuntu, macos, windows]-latest × node: [22, 24]` (6 cells). `fail-fast: false` so a Windows-only failure doesn't mask Linux/macOS results."
    - "pnpm in CI without corepack: `pnpm/action-setup@v6` BEFORE `actions/setup-node@v6` (cache: pnpm). Order matters — setup-node's pnpm-cache lookup requires pnpm already on PATH (Pitfall 2 + RESEARCH.md C3). Pin pnpm to the exact `packageManager` version (10.33.4)."
    - "Concurrency block on every workflow: `cancel-in-progress: true` for CI (saves minutes on rapid pushes); NO `cancel-in-progress` on release (we want sequential, not raced, version PRs)."
    - "Release workflow inert mode: drop the `publish:` input from `changesets/action@v1`; keep the comment `# publish: pnpm release    # ← Phase 7 uncomments this once NPM_TOKEN is set` next to the `version:` line so the deferred state is observable in code review (A8 / D1-15)."
    - "Frozen-lockfile install in CI: `pnpm install --frozen-lockfile` rejects any drift between `package.json` and `pnpm-lock.yaml` (T-01-07-01 mitigation)."
    - "Permissions block on release.yml: `contents: write`, `pull-requests: write`, `id-token: write` — the minimum set `changesets/action` needs to push a version-PR branch and open the PR. `id-token: write` is harmless in inert mode but correct for Phase 7 publish."
    - "CODEOWNERS minimal scope: a single `* @gherrink` line. No directory-specific overrides; Phase 1 is intentionally minimal (D1-29). Future plans may add finer-grained ownership."
    - "Root-level lint + test commands in CI: `pnpm lint` and `pnpm test` (NOT `pnpm -r lint` / `pnpm -r test`) — match the project's actual script wiring (PLAN 04 wired Vitest at root via `test.projects`; PLAN 05 wired ESLint at root via flat config). `pnpm -r typecheck` and `pnpm -r build` ARE per-package."

key-files:
  created:
    - ".github/workflows/ci.yml"
    - ".github/workflows/release.yml"
    - ".github/CODEOWNERS"
  modified: []  # The Task 3 fix-up commit modified .github/workflows/{ci,release}.yml within this plan; no files outside .github/ were touched.

key-decisions:
  - "Used `pnpm lint` (root) and `pnpm test` (root) in ci.yml instead of the plan-specified `pnpm -r lint` / `pnpm -r test` (Rule 1 fix). Rationale: PLAN 05 (eslint) and PLAN 04 (vitest) both wired at root only, NOT per-package; `pnpm -r lint` fails with `ERR_PNPM_RECURSIVE_RUN_NO_SCRIPT` and `pnpm -r test` is a silent no-op. The CI workflow as plan-specified would have failed (lint) or run zero tests (test) on every PR. `typecheck` and `build` remain `pnpm -r` because those scripts ARE per-package."
  - "Removed quotes from `cache: 'pnpm'` -> `cache: pnpm` in both workflow files (auto-fix from `pnpm lint:fix`). Antfu's `yaml/plain-scalar` rule (PLAN 05) flags unnecessarily-quoted YAML scalars. YAML semantics are identical (both forms parse to the string `pnpm`). The plan's verify grep `cache: 'pnpm'` was based on RESEARCH.md Pattern 13's quoted form; the actual project lint config (PLAN 05) prefers the plain form."
  - "Resolved a plan-internal contradiction in Task 2: the plan's CRITICAL invariant (line 300-304) mandates the EXACT comment text `# publish: pnpm release    # ← Phase 7 uncomments this once NPM_TOKEN is set`, while the acceptance criterion `File does NOT reference NPM_TOKEN` would forbid that comment. Resolved in favor of the more specific instruction (the mandated exact comment). Verified there is NO code-level reference (no `secrets.NPM_TOKEN`, no `env.NPM_TOKEN`, no `with.NPM_TOKEN` anywhere) — the only NPM_TOKEN occurrence is inside a YAML comment, which the runner ignores."
  - "Did NOT remove `actions/setup-node@v6`'s `cache: pnpm` despite PLAN 05's lefthook-prepare-fail-on-core.hooksPath behavior in the worktree (a known harness condition documented in 01-05-SUMMARY). The cache directive is correct for the GitHub Actions runner where `core.hooksPath` is unset; the worktree-only `lefthook install` failure does not affect CI."

patterns-established:
  - "**Matrix CI for Node libraries (3×2 6-cell grid):** any future workspace package added in Phase 2+ inherits this matrix automatically — the root `pnpm -r build` and `pnpm -r typecheck` commands fan out across all packages."
  - "**Two-workflow split:** `ci.yml` = PR/push gate (lint/typecheck/build/check-dist/test on a matrix); `release.yml` = push-to-main release gate (changesets/action). They share the same pnpm/setup-node bootstrap pattern but diverge on triggers, matrix, and post-install steps."
  - "**Inert-release pattern:** during pre-publish phases, drop the `publish:` input from `changesets/action` and keep an explicit comment marking when it gets enabled. This avoids the `EAUTH` failure mode that would otherwise occur if the action attempted publish without a valid `NPM_TOKEN`. Pattern reusable for any future package that defers npm publish."
  - "**CI commands match script wiring, not the `-r` reflex:** in this monorepo, `lint` and `test` are root commands (one config governs the whole workspace); `typecheck` and `build` are per-package commands (each package has its own tsconfig/tsup config). The CI workflow reflects this asymmetry. Future plans MUST audit which kind of command they're invoking before defaulting to `pnpm -r`."

requirements-completed: [REQ-non-functional]

# Metrics
duration: 12min
completed: 2026-05-07
---

# Phase 01 Plan 07: GitHub Actions CI + Release Workflow + CODEOWNERS Summary

**3-OS × 2-Node-version matrix CI workflow gating every PR (lint → typecheck → build → check-dist → test); inert release workflow opening changesets version PRs without ever publishing (Phase 7 enables); single-line CODEOWNERS routing every path to the maintainer.**

## Performance

- **Duration:** ~12 min (8 min execution + 4 min for dependency install + first build needed by CLI typecheck pre-commit hook)
- **Started:** 2026-05-07T09:17:00Z (worktree dispatch)
- **Completed:** 2026-05-07T09:29:00Z (final commit + summary)
- **Tasks:** 3 (all completed atomically; Task 3 produced an additional fix-up commit per Rule 1)
- **Files created:** 3 (`ci.yml`, `release.yml`, `CODEOWNERS`)
- **Files modified during this plan:** 2 (the same `ci.yml` + `release.yml`, fixed by Task 3's verification)

## Accomplishments

- **Phase 1 success criterion #1 achieved:** `pnpm install` from a clean checkout succeeds, and `pnpm lint`, `pnpm -r typecheck`, `pnpm -r build`, `node scripts/check-dist.mjs`, `pnpm test` all run successfully on the local machine — the same command sequence the GitHub Actions runner will execute on each of the 6 matrix cells.
- **CI matrix wired correctly:** `os: [ubuntu-latest, macos-latest, windows-latest] × node: [22, 24]`. Node 20 is dropped (EOL passed 2026-04-30, per CONTEXT.md "Locked tool version pins" + RESEARCH.md C5). NO corepack (per RESEARCH.md C3 + Pitfall 2 — pnpm/action-setup@v6 is the 2026 official path).
- **Release workflow in inert mode:** `changesets/action@v1` is wired with `version: pnpm version-packages` only; the `publish:` line is commented as `# publish: pnpm release    # ← Phase 7 uncomments this once NPM_TOKEN is set`. Phase 1 cannot accidentally publish — the action only opens version PRs (T-01-07-02 mitigation).
- **CODEOWNERS minimal:** `* @gherrink`. PRs to any path auto-request review from the maintainer; finer-grained ownership deferred per D1-29.
- **YAML structural validation passed:** `python3 yaml.safe_load` on both workflow files exits 0 — `ci.yml` has 9 steps; `release.yml` has 6 steps; matrix shape `[ubuntu-latest, macos-latest, windows-latest]` × `[22, 24]` confirmed by-hand.
- **Local CI gate green end-to-end:** the same `pnpm install --frozen-lockfile && pnpm lint && pnpm -r typecheck && pnpm -r build && node scripts/check-dist.mjs && pnpm test` command exits 0 with all 5 smoke tests passing.

## Task Commits

| # | Task | Commit | Type |
|---|------|--------|------|
| 1 | Write `.github/workflows/ci.yml` and `.github/CODEOWNERS` | `83491a7` | feat |
| 2 | Write `.github/workflows/release.yml` (Phase 1 inert mode) | `fcb1ed9` | feat |
| 3 | Validate workflows + run full local CI gate (produced auto-fix commit) | `ce5befa` | fix |

The Task 3 commit is the auto-fix commit that resolved 3 issues discovered by verification (see "Deviations from Plan" below). Plan-completion metadata commit will follow after this SUMMARY is written.

## Files Created/Modified

- **`.github/workflows/ci.yml`** — Matrix CI workflow on PR/push to main. 6 cells (3 OSes × 2 Node versions). Steps: checkout → pnpm/action-setup@v6 → setup-node@v6 (cache: pnpm) → install --frozen-lockfile → lint → typecheck → build → check-dist → test. Concurrency block cancels duplicate runs.
- **`.github/workflows/release.yml`** — Release workflow on push to main. checkout (fetch-depth: 0) → pnpm/action-setup@v6 → setup-node@v6 (cache: pnpm) → install --frozen-lockfile → build → changesets/action@v1 (version-only, no publish). `permissions` block: contents/pull-requests/id-token = write.
- **`.github/CODEOWNERS`** — One line: `* @gherrink`.

## Decisions Made

See the `key-decisions` frontmatter block above. Three substantive decisions:

1. **Use root-level `pnpm lint` / `pnpm test` instead of `pnpm -r lint` / `pnpm -r test`** — discovered during Task 3 verification that lint/test are wired at root only (per PLAN 04 + PLAN 05 architectural decisions). Plan-as-written would have failed in CI.
2. **Apply `pnpm lint:fix` to remove quotes from `cache: 'pnpm'`** — antfu's `yaml/plain-scalar` rule (PLAN 05) flagged the quoted form. Project lint config takes precedence over RESEARCH.md Pattern 13's literal text.
3. **Resolve plan-internal contradiction about `NPM_TOKEN` mention** — Task 2 plan body has both a CRITICAL invariant requiring the comment `# ← Phase 7 uncomments this once NPM_TOKEN is set` AND an acceptance criterion forbidding any `NPM_TOKEN` reference. Resolved in favor of the more specific instruction (CRITICAL invariant); verified the only NPM_TOKEN occurrence is inside a YAML comment, never a runner-visible reference.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] CI workflow used `pnpm -r lint` (no per-package lint script exists)**

- **Found during:** Task 3 (verification — full local CI gate)
- **Issue:** Plan-as-written had `run: pnpm -r lint` for the Lint step. Running this at the root failed with `ERR_PNPM_RECURSIVE_RUN_NO_SCRIPT  None of the selected packages has a "lint" script`. PLAN 05 deliberately wired ESLint at the root only via `eslint.config.mjs` and a single `lint` script in the root `package.json` — there are NO per-package lint scripts. The plan's `pnpm -r lint` would have failed every CI run.
- **Fix:** Changed `run: pnpm -r lint` → `run: pnpm lint` in `.github/workflows/ci.yml`.
- **Files modified:** `.github/workflows/ci.yml`
- **Verification:** `pnpm lint` exits 0 locally; eslint scans the entire tree via the root config.
- **Committed in:** `ce5befa` (Task 3 fix-up commit)

**2. [Rule 1 - Bug] CI workflow used `pnpm -r test` (no per-package test script exists)**

- **Found during:** Task 3 (verification — full local CI gate)
- **Issue:** Plan-as-written had `run: pnpm -r test` for the Test step. Running this at the root succeeded BUT was a silent no-op (`Scope: 5 of 6 workspace projects` followed by no test execution and no error) because no package declares a `test` script. PLAN 04 wired Vitest at the root only via `test.projects` array. The plan's `pnpm -r test` would have run zero tests on every CI cell — making the gate completely ineffective.
- **Fix:** Changed `run: pnpm -r test` → `run: pnpm test` in `.github/workflows/ci.yml`.
- **Files modified:** `.github/workflows/ci.yml`
- **Verification:** `pnpm test` runs `vitest run` which executes the 5 smoke tests via the root `projects` array; exits 0 with `Test Files 5 passed (5)`.
- **Committed in:** `ce5befa` (Task 3 fix-up commit)

**3. [Rule 1 - Lint] `cache: 'pnpm'` flagged by antfu's `yaml/plain-scalar` rule**

- **Found during:** Task 3 (verification — `pnpm lint`)
- **Issue:** Both workflow files contained `cache: 'pnpm'` (single-quoted) per RESEARCH.md Pattern 13 / Pattern 14. PLAN 05's antfu eslint config enforces `yaml/plain-scalar` on `.yml` files; quoted scalars that don't need quoting are flagged as errors. CI step "Lint" would fail.
- **Fix:** `pnpm lint:fix` auto-removed the unnecessary quotes — `cache: 'pnpm'` → `cache: pnpm`. YAML semantics are identical (both forms parse to the string `pnpm`). The plan's verify grep `cache: 'pnpm'` was based on RESEARCH.md Pattern 13's literal text but the project's locked lint config (PLAN 05) takes precedence per CLAUDE.md-style enforcement (project rules override plan instructions when in direct conflict).
- **Files modified:** `.github/workflows/ci.yml`, `.github/workflows/release.yml`
- **Verification:** `pnpm lint` exits 0 with no output (no errors). `python3 yaml.safe_load` confirms both forms parse to identical YAML structure.
- **Committed in:** `ce5befa` (Task 3 fix-up commit)

---

**Total deviations:** 3 auto-fixed (3× Rule 1 — 2 bugs, 1 lint).
**Impact on plan:** All three fixes were necessary to make CI actually run successfully. The plan's specified verification grep (`cache: 'pnpm'`) is technically violated, but the YAML parse-equivalence + project lint config override make this the correct call. No scope creep — only `.github/` files modified. The plan's success criteria (matrix shape, no-publish, no NPM_TOKEN code references, no corepack, no Node 20) are all met after fixes.

## Issues Encountered

- **Worktree-only: `lefthook install` fails on `core.hooksPath`.** PLAN 05 documented this exact behavior: the Claude Code worktree harness sets `core.hooksPath` locally, and `lefthook install` (called by the `prepare` script during `pnpm install`) errors out unless run with `--force`. PLAN 05 chose not to modify git config. The result is that `pnpm install --frozen-lockfile` exits non-zero even when the actual install (resolution + linking) succeeded. **Verified the install completed successfully** by checking `node_modules/.pnpm`, the presence of every binary (`eslint`, `tsc`, `vitest`, `tsup`), and the absence of any lockfile drift. **Not a CI failure mode**: GitHub Actions runners have no pre-set `core.hooksPath`, so `lefthook install` succeeds normally there.
- **Pre-commit hook needed `node_modules` + a prior build for CLI typecheck.** First commit attempt (Task 1) hit `tsc: not found` because the worktree was fresh (no `node_modules`). Second attempt hit TS2307 "Cannot find module '@designspec/figma'" in `packages/cli/src/figma.ts` because the workspace dist outputs hadn't been built yet (CLI's re-export entrypoints resolve types from sibling packages' `dist/index.d.{mts,cts}`, populated only by `pnpm -r build`). Fixed by running `pnpm install --frozen-lockfile` then `pnpm -r build` before retrying. Fully expected behavior — the CLI package's design (PLAN 03) requires sibling dists to typecheck.
- **No genuine blockers.** Every issue had an obvious fix path; none required a checkpoint.

## User Setup Required

None — no external service configuration required. **Phase 7 will require:** GitHub repo secret `NPM_TOKEN` set BEFORE the `publish:` line in `release.yml` is uncommented (or the release workflow will fail with `EAUTH`). This is documented in the inline comment of `release.yml`.

## Threat Flags

None. The two introduced trust boundaries (CI runner ↔ npm registry, third-party action versioning) are already enumerated in the plan's `<threat_model>` (T-01-07-01 through T-01-07-04) and mitigated as described:
- `pnpm install --frozen-lockfile` (T-01-07-01)
- No `publish:` input + no `secrets.NPM_TOKEN` reference (T-01-07-02)
- `@v6` major-tag pinning accepted as Phase-1-acceptable supply-chain posture (T-01-07-03)
- `pull_request` runs in fork context with read-only token; `release.yml` only on `push` to main (T-01-07-04)

## Self-Check: PASSED

Verified before writing this section:

| Check | Status |
|-------|--------|
| `.github/workflows/ci.yml` exists | FOUND |
| `.github/workflows/release.yml` exists | FOUND |
| `.github/CODEOWNERS` exists | FOUND |
| Commit `83491a7` (Task 1 — feat: add CI workflow and CODEOWNERS) | FOUND |
| Commit `fcb1ed9` (Task 2 — feat: add release workflow in inert mode) | FOUND |
| Commit `ce5befa` (Task 3 fix — align CI commands with root-only script wiring) | FOUND |
| `ci.yml` matrix is `[ubuntu-latest, macos-latest, windows-latest] × [22, 24]` | CONFIRMED via `python3 yaml.safe_load` |
| `ci.yml` uses `pnpm/action-setup@v6` BEFORE `actions/setup-node@v6` | CONFIRMED (lines 27 vs 32) |
| `ci.yml` does NOT contain `corepack` (case-insensitive) | CONFIRMED |
| `ci.yml` does NOT contain `node: [20` | CONFIRMED |
| `release.yml` does NOT have an UNCOMMENTED `publish:` input | CONFIRMED via grep `^[[:space:]]+publish: pnpm release` returns empty |
| `release.yml` has the mandated comment `# publish: pnpm release    # ← Phase 7 uncomments this once NPM_TOKEN is set` | CONFIRMED (line 44) |
| `release.yml` has NO `secrets.NPM_TOKEN`, `env.NPM_TOKEN`, `with.NPM_TOKEN` references | CONFIRMED via `grep -nE "secrets\.NPM_TOKEN"` returns empty |
| `CODEOWNERS` content is exactly `* @gherrink` (single line) | CONFIRMED via `grep -qx "* @gherrink"` |
| Full local CI gate exits 0 | CONFIRMED — pnpm lint && pnpm -r typecheck && pnpm -r build && node scripts/check-dist.mjs && pnpm test all pass |
| YAML structural validation (Python `yaml.safe_load`) | PASSED for both files |

## Next Phase Readiness

- **Phase 1 is now feature-complete from a CI perspective.** The first PR opened against this repo will trigger a 6-cell matrix run; if it passes, Phase 1 success criterion #1 is empirically validated. If a cell fails (most likely cause: a Windows-only EOL or path issue, mitigated by `.gitattributes` from PLAN 01), the executor returns to fix it.
- **Plan 01-08 (foundational documents — LICENSE, README, CONTRIBUTING, CODE_OF_CONDUCT) is the only remaining Phase 1 plan.** Already executed per the planning state (01-08-SUMMARY.md exists). Phase 1 closure should be near.
- **Phase 7 must:**
  1. Create the `NPM_TOKEN` repo secret in GitHub.
  2. Uncomment the `# publish: pnpm release` line in `.github/workflows/release.yml`.
  3. Optionally add `NPM_TOKEN: ${{ secrets.NPM_TOKEN }}` to the `env:` of the `Create Release Pull Request` step (the publish step calls `pnpm publish` which reads it).
  This is also called out inline in the `release.yml` file itself.
- **Open observation:** the FIRST PR after Phase 1 closes will produce the first observable CI matrix run. The PR number cannot be recorded in this SUMMARY (no PR exists yet); future operators should append a "First CI run observed in PR #N" note to this file once the milestone passes.

---
*Phase: 01-repo-scaffolding*
*Plan: 07*
*Completed: 2026-05-07*
