---
status: partial
phase: 01-repo-scaffolding
source:
  - .planning/phases/01-repo-scaffolding/01-VERIFICATION.md
started: 2026-05-16T12:14:00Z
updated: 2026-05-16T12:22:00Z
---

## Current Test

[testing complete]

## Tests

### 1. GitHub Actions matrix green on first PR
expected: All 6 cells (ubuntu-latest, macos-latest, windows-latest × Node 22, 24) pass lint → typecheck → build → check-dist → test on GitHub Actions.
result: issue
reported: "fail on pnpm install — Error: Multiple versions of pnpm specified: version 10.33.4 in the GitHub Action config with the key \"version\" and version pnpm@11.0.9 in the package.json with the key \"packageManager\". Remove one of these versions to avoid version mismatch errors like ERR_PNPM_BAD_PM_VERSION"
severity: blocker

### 2. Lefthook pre-commit hook activates on a fresh clone (Windows + Unix)
expected: After `git clone` + `pnpm install` on a fresh machine, `.git/hooks/pre-commit` becomes a lefthook shim (`grep lefthook .git/hooks/pre-commit` succeeds); editing a `.ts` source file and `git commit` runs both jobs (lint-staged + typecheck) without errors.
result: pass

### 3. `pnpm changeset` interactive prompt
expected: Running `pnpm changeset` opens an editor, lets the maintainer answer the prompts, and writes a `.changeset/<random-slug>.md` file once finished.
result: pass

### 4. Release workflow remains inert (no publish) when `NPM_TOKEN` is absent
expected: On the first push to `main` after merge, the `Release` workflow runs but only opens a "Version Packages" PR; the `publish:` step does NOT execute because the input is commented out at line 44 of `.github/workflows/release.yml`.
result: blocked
blocked_by: prior-phase
reason: "can't be verified pipeline will not run to that point (the pnpm install step in Test 1 fails before the release workflow is exercised)"

## Summary

total: 4
passed: 2
issues: 1
pending: 0
skipped: 0
blocked: 1

## Gaps

- truth: "GitHub Actions matrix green on first PR — All 6 cells (ubuntu-latest, macos-latest, windows-latest × Node 22, 24) pass lint → typecheck → build → check-dist → test on GitHub Actions."
  status: fix_applied
  reason: "User reported: fail on pnpm install — Error: Multiple versions of pnpm specified: version 10.33.4 in the GitHub Action config with the key \"version\" and version pnpm@11.0.9 in the package.json with the key \"packageManager\". Remove one of these versions to avoid version mismatch errors like ERR_PNPM_BAD_PM_VERSION"
  severity: blocker
  test: 1
  artifacts:
    - "package.json:5 — \"packageManager\": \"pnpm@11.0.9\""
    - ".github/workflows/ci.yml:29 — pnpm/action-setup@v6 version: 10.33.4"
    - ".github/workflows/release.yml:25 — pnpm/action-setup@v6 version: 10.33.4"
  missing: []
  resolution: "Removed the `with: { version: 10.33.4 }` block from both workflows; pnpm/action-setup@v6 now reads the version from package.json#packageManager (single source of truth). Awaiting re-verification on next PR."
  resolution_commit: pending
