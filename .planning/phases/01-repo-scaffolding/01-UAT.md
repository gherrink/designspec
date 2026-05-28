---
status: complete
phase: 01-repo-scaffolding
source:
  - .planning/phases/01-repo-scaffolding/01-VERIFICATION.md
started: 2026-05-16T12:14:00Z
updated: 2026-05-28T08:05:00Z
ci_runs:
  - run_id: 26558037901
    name: CI
    head_sha: d468f66
    conclusion: failure
    failure_stage: Typecheck (all 6 cells, TS2307)
    url: "https://github.com/gherrink/designspec/actions/runs/26558037901"
    date: 2026-05-28
  - run_id: 26558037913
    name: Release
    head_sha: d468f66
    conclusion: failure
    failure_stage: changesets/action@v1 commit (lefthook pre-commit + TS2307)
    url: "https://github.com/gherrink/designspec/actions/runs/26558037913"
    date: 2026-05-28
  - run_id: 26560213376
    name: CI
    head_sha: b5caf8c
    conclusion: failure
    failure_stage: "Test (2 of 6 cells — windows-latest only; @designspec/style-dictionary runner tests, Phase-6 attribution)"
    cells_passed: 4
    cells_failed: 2
    url: "https://github.com/gherrink/designspec/actions/runs/26560213376"
    date: 2026-05-28
  - run_id: 26560213314
    name: Release
    head_sha: b5caf8c
    conclusion: failure
    failure_stage: "Create Release Pull Request (repo setting can_approve_pull_request_reviews=false blocks PR creation)"
    workflow_code_verified_through: "git push HEAD:changeset-release/main (succeeded)"
    url: "https://github.com/gherrink/designspec/actions/runs/26560213314"
    date: 2026-05-28
---

## Current Test

[testing complete — 2 issues found, awaiting fix/diagnosis]

## Tests

### 1. GitHub Actions matrix green on first PR
expected: All 6 cells (ubuntu-latest, macos-latest, windows-latest × Node 22, 24) pass lint → build → typecheck → check-dist → test on GitHub Actions. (Note: step order in ci.yml was corrected from `lint→typecheck→build` to `lint→build→typecheck` so cross-package types resolve.)
result: issue
reported: |
  Run #26560213376 (commit b5caf8c, 2026-05-28 — re-verify after fixes): 4 of 6 cells PASS, 2 Windows cells FAIL at Test step.
  - All 6 cells now complete lint, build, typecheck, check-dist successfully (the typecheck-before-build defect IS resolved).
  - Windows cells (Node 22 + Node 24) fail in @designspec/style-dictionary at tests/runner/invoke.test.ts:107 and :116:
      `expect(fs.existsSync(path.join(buildDir, 'tokens.default.css'))).toBe(true)` → false
      `expect(fs.existsSync(path.join(buildDir, 'tokens.light.css'))).toBe(true)` → false
  - Same tests pass on ubuntu-latest and macos-latest. The Phase-01 CI matrix is functioning correctly; it is surfacing a Windows-specific defect in Phase 6's invokeStyleDictionary runner (paths or file-write semantics on Windows).
  Conclusion: Phase-01 deliverable (working CI scaffold) verified. Residual failure belongs to Phase 6 (style-dictionary emitter), tracked separately.
severity: major
attribution: phase-6
prior_result_history:
  - 2026-05-16: issue (blocker) — pnpm version mismatch (ERR_PNPM_BAD_PM_VERSION) blocked pnpm install. Fix ba37a96 dropped pinned pnpm version. Confirmed fixed by 2026-05-28 first CI run.
  - 2026-05-28 (run 1, d468f66): issue (blocker) — all 6 cells failed Typecheck (TS2307) because Build ran after Typecheck. Fix b5caf8c reordered ci.yml steps. Confirmed fixed by 2026-05-28 second CI run.

### 2. Lefthook pre-commit hook activates on a fresh clone (Windows + Unix)
expected: After `git clone` + `pnpm install` on a fresh machine, `.git/hooks/pre-commit` becomes a lefthook shim (`grep lefthook .git/hooks/pre-commit` succeeds); editing a `.ts` source file and `git commit` runs both jobs (lint-staged + typecheck) without errors.
result: pass

### 3. `pnpm changeset` interactive prompt
expected: Running `pnpm changeset` opens an editor, lets the maintainer answer the prompts, and writes a `.changeset/<random-slug>.md` file once finished.
result: pass

### 4. Release workflow remains inert (no publish) when `NPM_TOKEN` is absent
expected: On the first push to `main` after merge, the `Release` workflow runs but only opens a "Version Packages" PR; the `publish:` step does NOT execute because the input is commented out at line 43 of `.github/workflows/release.yml`.
result: issue
reported: |
  Release run #26560213314 (commit b5caf8c, 2026-05-28 — re-verify after lefthook bypass): workflow now completes through `git push origin HEAD:changeset-release/main`. Failure moved one stage forward.
  - ✓ pnpm install (LEFTHOOK=0 bypass works)
  - ✓ changeset version (6 packages bumped from 17 changesets, CHANGELOG files generated)
  - ✓ git commit "Version Packages" (lefthook neutralized as intended)
  - ✓ git push --force HEAD:changeset-release/main (new branch created on origin)
  - ✗ "creating pull request" step:
      `##[error]HttpError: GitHub Actions is not permitted to create or approve pull requests.`
  - publish: step still did NOT execute (line stays commented out).
  Root cause: repo setting `Allow GitHub Actions to create and approve pull requests` is OFF. Confirmed via API: `gh api repos/gherrink/designspec/actions/permissions/workflow` returns `can_approve_pull_request_reviews: false`.
  Conclusion: workflow CODE is verified end-to-end; final blocker is a repo settings toggle outside workflow source.
severity: major
attribution: repo-settings
prior_result_history:
  - 2026-05-16: blocked (prior-phase) — Test 1's pnpm install bug halted the pipeline before reaching this step.
  - 2026-05-28 (run 1, d468f66): issue (blocker) — lefthook pre-commit hook fired when changesets/action committed the version PR; same TS2307 cascade as Test 1. Fix b5caf8c added LEFTHOOK=0 to release.yml env. Confirmed fixed by 2026-05-28 second Release run.

## Summary

total: 4
passed: 2
issues: 2
pending: 0
skipped: 0
blocked: 0

## Gaps

# --- Resolved earlier: pnpm-version mismatch (Test 1, original) ---
- truth: "GitHub Actions matrix green on first PR — pnpm install must succeed on all 6 cells (precondition for the full lint → typecheck → build → check-dist → test chain)."
  status: resolved
  reason: "User reported: fail on pnpm install — Error: Multiple versions of pnpm specified: version 10.33.4 in the GitHub Action config with the key \"version\" and version pnpm@11.0.9 in the package.json with the key \"packageManager\". Remove one of these versions to avoid version mismatch errors like ERR_PNPM_BAD_PM_VERSION"
  severity: blocker
  test: 1
  artifacts:
    - "package.json:5 — \"packageManager\": \"pnpm@11.0.9\""
    - ".github/workflows/ci.yml:27 — pnpm/action-setup@v6 (no version pin)"
    - ".github/workflows/release.yml:23 — pnpm/action-setup@v6 (no version pin)"
  missing: []
  resolution: "Removed the `with: { version: 10.33.4 }` block from both workflows; pnpm/action-setup@v6 now reads the version from package.json#packageManager (single source of truth)."
  resolution_commit: ba37a96
  reverify_state: "CI run #26558037901 (commit d468f66) on 2026-05-28 confirms: pnpm install succeeded on all 6 matrix cells. Original blocker is fixed."

# --- RESOLVED (Phase-01 CI scaffolding fix) ---
- truth: "Workspace typecheck must succeed in CI on all 6 matrix cells, including cross-package type imports from @designspec/core."
  status: resolved
  reason: |
    First-ever CI run (run #26558037901, commit d468f66) failed Typecheck on all 6 cells with TS2307 'Cannot find module @designspec/core or its corresponding type declarations'. ci.yml ran `pnpm -r typecheck` before `pnpm -r build`, but @designspec/core's package.json#exports.types resolves to ./dist/index.d.mts produced by Build. Cross-package type resolution therefore failed on fresh checkouts.
  severity: blocker
  test: 1
  resolution: "Reordered ci.yml so Build runs before Typecheck."
  resolution_commit: b5caf8c
  reverify_state: "CI run #26560213376 (b5caf8c, 2026-05-28) — all 6 cells now complete lint, build, typecheck, check-dist; TS2307 cascade is gone."

- truth: "Release workflow's changesets/action@v1 can commit the Version Packages bump and push the changeset-release/main branch."
  status: resolved
  reason: |
    First-ever Release run (run #26558037913, commit d468f66) failed inside `changesets/action@v1`. `changeset version` succeeded (6 packages bumped from 17 changesets), but `git commit -m "Version Packages"` triggered the lefthook pre-commit hook installed by `pnpm install`'s `prepare` script. The hook's typecheck job hit the same TS2307 cascade and the commit failed, so no Version Packages branch was pushed.
  severity: blocker
  test: 4
  resolution: "Added `LEFTHOOK: '0'` to release.yml job env so lefthook's pre-commit hook is a no-op during the action's auto-commit (the hook is a developer ergonomics gate, not a release safety gate)."
  resolution_commit: b5caf8c
  reverify_state: "Release run #26560213314 (b5caf8c, 2026-05-28) — `changeset version`, `git commit`, and `git push HEAD:changeset-release/main` all succeeded. Failure moved one stage forward (PR creation, different root cause — tracked below)."

# --- OPEN (residual, attribution outside Phase 01) ---
- truth: "CI matrix is fully green on all 6 cells (lint → build → typecheck → check-dist → test)."
  status: failed
  reason: |
    @designspec/style-dictionary's runner tests fail on windows-latest for both Node 22 and Node 24, at tests/runner/invoke.test.ts:107 and :116 — `fs.existsSync(path.join(buildDir, '<file>.css'))` returns false where it should be true. The same tests pass on ubuntu-latest and macos-latest. Likely Windows-specific path-normalization or file-write semantics inside `invokeStyleDictionary`. The Phase-01 CI matrix is functioning correctly and surfacing a real cross-platform defect; the defect itself lives in Phase 6 source.
  severity: major
  attribution: phase-6
  test: 1
  artifacts:
    - "packages/style-dictionary/tests/runner/invoke.test.ts:107 — expect(fs.existsSync(path.join(buildDir, 'tokens.default.css'))).toBe(true)"
    - "packages/style-dictionary/tests/runner/invoke.test.ts:116 — expect(fs.existsSync(path.join(buildDir, 'tokens.light.css'))).toBe(true)"
    - "packages/style-dictionary/src/runner/invoke.ts — likely producing files at unexpected paths on Windows"
  missing:
    - "Reproduce on a Windows machine or debug job; check path normalization and file-write semantics in invokeStyleDictionary"
    - "Decide v1.0-rc1 ship gate: defer to v1.1 (mark windows-latest continue-on-error) OR fix now under a Phase-6 follow-up"
  ci_evidence:
    run_id: 26560213376
    run_url: "https://github.com/gherrink/designspec/actions/runs/26560213376"
    head_sha: b5caf8c
    cells_passed: 4
    cells_failed: 2
    failing_jobs:
      - "Node 22 on windows-latest (id 78241127574)"
      - "Node 24 on windows-latest (id 78241127541)"

- truth: "Release workflow opens a 'Version Packages' PR when changesets are pending."
  status: failed
  reason: |
    Release workflow code is now verified end-to-end through `git push HEAD:changeset-release/main`. The final PR-creation API call fails with `HttpError: GitHub Actions is not permitted to create or approve pull requests` — a repo settings issue, not a workflow defect. The publish: step is still commented out and does not execute (narrow assertion of Test 4 still holds).
  severity: major
  attribution: repo-settings
  test: 4
  artifacts:
    - "Repo setting (Settings → Actions → General → 'Allow GitHub Actions to create and approve pull requests') is OFF"
    - "API: `gh api repos/gherrink/designspec/actions/permissions/workflow` returns `can_approve_pull_request_reviews: false`"
  missing:
    - "Repo owner toggles setting on in GitHub UI, OR: `gh api -X PUT repos/gherrink/designspec/actions/permissions/workflow -F default_workflow_permissions=read -F can_approve_pull_request_reviews=true`"
    - "Re-run Release workflow after toggle to confirm Version Packages PR opens (and publish: still skipped)"
  ci_evidence:
    run_id: 26560213314
    run_url: "https://github.com/gherrink/designspec/actions/runs/26560213314"
    head_sha: b5caf8c
    failure_step: "creating pull request (HTTP from GitHub Actions API — outside workflow code)"
