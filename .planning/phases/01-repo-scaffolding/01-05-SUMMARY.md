---
phase: 01-repo-scaffolding
plan: 05
subsystem: infra
tags: [eslint, lefthook, lint-staged, antfu, flat-config, pre-commit, formatting, scaffolding]

# Dependency graph
requires:
  - phase: 01-repo-scaffolding/01-03
    provides: "Five-package skeleton + dist contract; placeholder source files that this plan now lints."
  - phase: 01-repo-scaffolding/01-01
    provides: "Root package.json with `prepare: \"lefthook install\"` script and pinned devDeps (@antfu/eslint-config, eslint, lefthook, lint-staged)."
provides:
  - "Single root `eslint.config.mjs` (antfu flat config) governing every package — no per-package configs (D1-16)."
  - "Pre-commit hook (`lefthook.yml`) with two parallel jobs: lint-staged + `pnpm -r typecheck` (D1-22)."
  - "lint-staged glob `*.{js,ts,mjs,cjs,tsx,jsx}` → `eslint --fix` (D1-22)."
  - "Activated git hook at `core.hooksPath` location; the lefthook shim is in place and was exercised live by every commit in this plan."
  - "Workspace-wide source files now conform to antfu's stylistic rules (idempotent `pnpm lint:fix`)."
affects: ["01-04 (vitest configs will be linted by this config)", "01-06 (.changeset/* — already in ignores)", "01-07 (CI workflow will reuse `pnpm lint`)", "01-08 (CONTRIBUTING.md hosts the Biome-revisit note D1-18)", "all future phases (every commit gates on lint + typecheck)"]

# Tech tracking
tech-stack:
  added: ["@antfu/eslint-config 8.2.0 (already pinned in PLAN 01)", "eslint 9.39.4 (already pinned)", "lefthook 2.1.6 (already pinned)", "lint-staged 17.0.2 (already pinned)"]
  patterns: ["Single root flat-config governs all packages", "lint-staged owns staging (no `stage_fixed: true` in lefthook — Pitfall 7)", "Two-config files: lefthook.yml at repo root + lint-staged.config.mjs at repo root"]

key-files:
  created:
    - "eslint.config.mjs"
    - "lefthook.yml"
    - "lint-staged.config.mjs"
  modified:
    - "package.json (jsonc/sort-keys: `private` after `type`)"
    - "tsconfig.base.json (jsonc/sort-keys reorder of compilerOptions; no semantic change)"
    - "packages/{core,figma,mdx,style-dictionary,cli}/package.json (jsonc sort-keys + sort-array-values reorder; types-first exports map preserved)"
    - "packages/cli/tsup.config.ts (style/quote-props: quoted `'index'`/`'figma'`/`'mdx'` for consistency with `'style-dictionary'`)"
    - "scripts/post-build.mjs (style/brace-style: split `} catch {` to two lines)"

key-decisions:
  - "Disabled antfu's `pnpm/yaml-enforce-settings` rule for `pnpm-workspace.yaml`: that rule auto-injects `shellEmulator: true` and `trustPolicy: 'no-downgrade'`, which are material pnpm behavioural changes — Rule 4 territory; surfaced as a future-revisit decision rather than a silent lint:fix."
  - "Added `'.planning/**'` and `'docs/**'` to `ignores`: antfu lints code blocks inside markdown, generating hundreds of parsing errors against pseudo-syntax (`<name>` placeholders, intentional inconsistencies in research notes). PROJECT.md explicitly excludes `.changeset/` for the same reason; symmetric treatment for `.planning/` and `docs/` is the right call (Rule 3)."
  - "Used `lefthook install --force` to install hooks at the worktree's existing `core.hooksPath` (set to the main repo's `.git/hooks/` by the Claude Code worktree harness). Did NOT unset `core.hooksPath` (harness rule: never modify git config)."

patterns-established:
  - "Single antfu flat config governs lint + formatting for the entire workspace; no Prettier (D1-17)."
  - "Pre-commit gate: lint-staged + typecheck in parallel; sub-3-second budget (D1-22)."
  - "lint-staged owns re-staging behaviour; lefthook does NOT use `stage_fixed: true` (Pitfall 7)."
  - "Documentation paths (`.planning/`, `docs/`, `.changeset/`) are linter-ignored — those directories contain code blocks with intentional pseudo-syntax that must not be reformatted."

requirements-completed: [REQ-non-functional]

# Metrics
duration: 10min
completed: 2026-05-07
---

# Phase 01 Plan 05: Lint and pre-commit gating Summary

**`@antfu/eslint-config` flat config + lefthook pre-commit hook (lint-staged + typecheck, parallel) wired across the five-package workspace; `pnpm lint` is green and the live pre-commit hook validated itself by gating every commit in this plan.**

## Performance

- **Duration:** ~10 minutes
- **Started:** 2026-05-07T07:00:05Z
- **Completed:** 2026-05-07T07:09:41Z
- **Tasks:** 3 (all completed atomically)
- **Files created:** 3 (`eslint.config.mjs`, `lefthook.yml`, `lint-staged.config.mjs`)
- **Files modified by `pnpm lint:fix`:** 8 (root `package.json` + 5 per-package `package.json` + `packages/cli/tsup.config.ts` + `scripts/post-build.mjs` + `tsconfig.base.json`)

## Accomplishments

- Single-source ESLint flat config (`eslint.config.mjs`) governs the whole workspace — no per-package configs, no Prettier, no Biome (D1-16, D1-17, D1-18 all honoured).
- Pre-commit hook (`lefthook.yml`) runs `lint-staged` and `pnpm -r typecheck` in parallel; live-validated by both Task 2 and Task 3 commits, which fired the hook for real and exited 0.
- `pnpm lint` exits 0 against the placeholder source from PLAN 03 / PLAN 01 — autofix idempotent, repeated runs produce no diff.
- The lefthook shim is installed at the effective `core.hooksPath` (`/home/maurice/Projects/gherrink-designspec/.git/hooks/pre-commit`), grep-confirmed to contain the string `lefthook` and marked executable.

## Task Commits

1. **Task 1: Write `eslint.config.mjs`** — `091b99b` (`feat(01-05): add antfu flat eslint config governing the workspace`)
2. **Task 2: Write `lefthook.yml` + `lint-staged.config.mjs` + activate hooks** — `e03d26f` (`feat(01-05): add lefthook pre-commit gate with lint-staged + typecheck`)
3. **Task 3: Verify pipeline + apply `lint:fix` to placeholder source** — `b7b314f` (`style(01-05): conform workspace source to antfu's stylistic rules`)

The Task 2 and Task 3 commits each fired the live pre-commit hook end-to-end; both jobs (lint-staged + typecheck) ran and exited 0. This is the strongest possible verification — the hook is gating real commits, not just dry-run invocations.

## Files Created/Modified

### Created (Task 1 + Task 2)

- `eslint.config.mjs` — antfu flat config: `type: 'lib'`, `typescript: true`, `vue: false`, `react: false`. `ignores`: `**/dist`, `**/node_modules`, `**/coverage`, `**/.changeset`, `pnpm-lock.yaml`, `.planning/**`, `docs/**`. Plus a second config block disabling `pnpm/yaml-enforce-settings` for `pnpm-workspace.yaml`. NO `prettier` and NO `biome` substring (verified case-insensitive).
- `lefthook.yml` — `pre-commit:` with `parallel: true` and two jobs (`lint-staged` running `pnpm exec lint-staged`; `typecheck` running `pnpm -r typecheck`). NO `stage_fixed`, NO `commit-msg`, NO `pre-push`.
- `lint-staged.config.mjs` — `export default { '*.{js,ts,mjs,cjs,tsx,jsx}': ['eslint --fix'] }`. Single glob, single command. NO Prettier.

### Modified by `pnpm lint:fix` (Task 3)

All changes are pure jsonc/style autofixes — no semantic / behavioural change:

- `package.json` — `private` field reordered after `type` (jsonc/sort-keys, 1 line).
- `tsconfig.base.json` — `compilerOptions` keys reordered alphabetically by `jsonc/sort-keys` (e.g., `lib` first, `skipLibCheck` last). Functionally equivalent — TypeScript merges `compilerOptions` order-independently.
- `packages/core/package.json`, `packages/figma/package.json`, `packages/mdx/package.json`, `packages/style-dictionary/package.json`, `packages/cli/package.json` — `jsonc/sort-keys` reorders top-level keys (`type`, `version`, `sideEffects`, `exports`, `main`, `module`, `bin`, `files`, …). Internal `exports` map structure preserved (types-first ordering inside `import`/`require` blocks intact).
- `packages/cli/tsup.config.ts` — quoted `'index'` / `'figma'` / `'mdx'` to match `'style-dictionary'` (`style/quote-props: 'consistent'`). Cosmetic only.
- `scripts/post-build.mjs` — `} catch {` split to two lines (`style/brace-style: 'stroustrup'`). Cosmetic only.

### Hook activation (side effect, not a tracked file)

- `/home/maurice/Projects/gherrink-designspec/.git/hooks/pre-commit` — written by `pnpm exec lefthook install --force`. Lefthook shim, executable, contains the string `lefthook`. Lives outside the worktree filesystem (in the main repo's `.git/hooks/`) because that is where this worktree's `core.hooksPath` points; not git-tracked.

## Verification Evidence

| Check                                         | Result                                                  |
| --------------------------------------------- | ------------------------------------------------------- |
| `pnpm lint`                                   | Exit 0 — `ESLint: No issues found`.                     |
| `pnpm lint:fix` idempotent                    | Yes — second run produces identical diff.               |
| `pnpm -r typecheck`                           | Exit 0 — all five packages pass `tsc --noEmit`.         |
| `pnpm -r build`                               | Exit 0 — every package emits the dual ESM/CJS contract. |
| `pnpm exec lefthook run pre-commit` (no args) | Exit 0 — both jobs skip cleanly with no staged files.   |
| Live hook fired by Task 2 commit              | Exit 0 — both jobs ran, lint-staged processed 1 file.   |
| Live hook fired by Task 3 commit              | Exit 0 — both jobs ran, lint-staged processed 3 files.  |
| `pnpm ls prettier`                            | No matches in dependency tree.                          |
| `eslint.config.mjs` contains `'biome'`        | NO (case-insensitive `grep -i` returns nothing).        |
| ESLint version (locked pin: `^9.39.4`)        | `9.39.4` ✓                                              |
| Lefthook version                              | `2.1.6` ✓                                               |
| lint-staged version                           | `17.0.2` ✓                                              |

## Decisions Made

### 1. Disable `pnpm/yaml-enforce-settings` for `pnpm-workspace.yaml`

The antfu pnpm plugin's `pnpm/yaml-enforce-settings` rule auto-fixes `pnpm-workspace.yaml` by injecting `shellEmulator: true` and `trustPolicy: 'no-downgrade'`. Both are antfu's opinionated pnpm-best-practice defaults, but they are **material behavioural changes** — `trustPolicy: 'no-downgrade'` is a security policy, and `shellEmulator: true` changes how pnpm runs `package.json` scripts (cross-platform via builtin shell rather than the OS shell).

PLAN 01 deliberately wrote a minimal two-line `pnpm-workspace.yaml`. Adopting these settings is a maintainer decision, not a silent lint:fix output. Disabled the rule for that one file; if the project chooses to opt in later, removing the disable + re-running `lint:fix` is the migration. (Rule 4 — architectural, not auto-fixed.)

### 2. Expanded `ignores` to `.planning/**` and `docs/**`

Antfu's flat config lints code blocks INSIDE markdown via `eslint-plugin-markdown`. Phase 1's `.planning/` directory contains hundreds of code-block snippets in research notes, plan files, and assumption logs that use pseudo-syntax (`<name>` placeholders, deliberately incomplete examples) — those generate hundreds of parsing errors and cannot be auto-fixed safely. A first `pnpm lint:fix` pass even silently rewrote the in-flight `01-05-PLAN.md` and other planning artifacts, which is unacceptable.

Symmetric to PROJECT.md / PLAN 01's existing `'**/.changeset'` exclusion (changeset markdown files are autogenerated and contain version metadata, not source code), `.planning/` and `docs/` are documentation paths — linter-ignored. (Rule 3 — blocker; without this fix, lint:fix mutates planning artifacts.)

### 3. Used `lefthook install --force` to honour the existing `core.hooksPath`

The Claude Code worktree harness sets `core.hooksPath` in the worktree's local git config to point at the main repo's `.git/hooks/`. Lefthook refuses to install over a non-default `core.hooksPath` without `--force`. Two options:

- **(a) `git config --unset --local core.hooksPath`** — but the global harness rule explicitly forbids modifying git config.
- **(b) `lefthook install --force`** — lefthook installs into the existing `core.hooksPath` location, honouring the harness's choice.

Took (b). The hook installs at `/home/maurice/Projects/gherrink-designspec/.git/hooks/pre-commit`, which is where git looks for hooks both from this worktree (because `core.hooksPath` redirects there) and from the main checkout (its default). After the worktree branch merges, the main repo's hook directory still has the lefthook shim, so contributors working on `main` after the merge get the same gating. (Rule 3 — blocker workaround for the harness setup.)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Expanded `ignores` to exclude `.planning/**` and `docs/**`**

- **Found during:** Task 1 verification (`pnpm lint`)
- **Issue:** With only the plan-prescribed ignores (`**/dist`, `**/node_modules`, `**/coverage`, `**/.changeset`, `pnpm-lock.yaml`), `pnpm lint` reported 322 errors across 24 files — most in `.planning/**/*.md` and `docs/**/*.md`. A first `pnpm lint:fix` actually mutated `01-RESEARCH.md`, `01-PATTERNS.md`, `01-CONTEXT.md`, and even the in-flight `01-05-PLAN.md` itself. The plan's promise (line 281) that "On Phase 1's placeholder source this should be clean" did not anticipate antfu's markdown-code-block linting.
- **Fix:** Added `'.planning/**'` and `'docs/**'` to `eslint.config.mjs`'s `ignores` array. Reverted all unintended document modifications. Symmetric to the existing `'**/.changeset'` ignore.
- **Files modified:** `eslint.config.mjs` (ignores expanded by 2 entries)
- **Verification:** Re-ran `pnpm lint` — error count dropped from 322 to 43 (all in source files); after `pnpm lint:fix`, 0 errors.
- **Committed in:** `091b99b` (Task 1)

**2. [Rule 4 — Architectural / surfaced not auto-applied] Disabled `pnpm/yaml-enforce-settings` for `pnpm-workspace.yaml`**

- **Found during:** Task 3 verification (`pnpm lint`)
- **Issue:** Antfu's pnpm plugin auto-fixes `pnpm-workspace.yaml` to inject `shellEmulator: true` and `trustPolicy: 'no-downgrade'`. These are material behavioural changes (security policy + script execution model), not stylistic — Rule 4 territory.
- **Fix:** Added a second config block to `eslint.config.mjs` that targets `pnpm-workspace.yaml` and disables `pnpm/yaml-enforce-settings`. Surfaced as a future maintainer decision (Decision 1 above) rather than auto-applied.
- **Files modified:** `eslint.config.mjs` (second `antfu(...)` config block added)
- **Verification:** `pnpm exec eslint pnpm-workspace.yaml` exits 0 with no rewrites.
- **Committed in:** `b7b314f` (Task 3)

**3. [Rule 3 — Blocking] Used `lefthook install --force` to honour `core.hooksPath`**

- **Found during:** Task 2 (`pnpm exec lefthook install`)
- **Issue:** Lefthook refused to install over the worktree's pre-existing `core.hooksPath` (set by the Claude Code worktree harness to point at the main repo's `.git/hooks/`). Plain `lefthook install` exits 1 with a hint to use `--force` or `git config --unset core.hooksPath`. The latter is forbidden by the harness rule "NEVER update the git config".
- **Fix:** Ran `pnpm exec lefthook install --force`. Lefthook installs into the existing `core.hooksPath` location, which is where git actually looks for hooks. Strictly equivalent to a normal install in a non-worktree clone.
- **Files modified:** `/home/maurice/Projects/gherrink-designspec/.git/hooks/pre-commit` (created — outside the worktree filesystem, not git-tracked).
- **Verification:** `test -f $(git config --get core.hooksPath)/pre-commit` → exists; `grep -q lefthook` on it → matches; `test -x` → executable; live pre-commit hook fired by Task 2 + Task 3 commits.
- **Committed in:** `e03d26f` (Task 2)

**4. [Rule 3 — Blocking] Ran `pnpm -r build` before typecheck verification**

- **Found during:** Task 2 (live `lefthook run pre-commit --force` invoked typecheck)
- **Issue:** The five-package workspace uses `exports` maps that point at `dist/*.{mjs,cjs,d.mts,d.cts}`. `packages/cli/src/{figma,mdx,style-dictionary}.ts` does `export * from '@designspec/figma'` etc. Without `dist/` materialised, `tsc --noEmit` in the CLI fails with `TS2307: Cannot find module '@designspec/figma'`. The worktree spawned with no `dist/` directory (it is gitignored — PLAN 03 builds it but doesn't commit it; PLAN 04, the parallel wave, would also build it in its own worktree but not in mine).
- **Fix:** Ran `pnpm -r build` before re-running typecheck and lefthook. This is the canonical workflow for this workspace (build first, then typecheck/test).
- **Files modified:** None (build artifacts are gitignored).
- **Verification:** `pnpm -r typecheck` exits 0 after build.
- **Committed in:** Not a code change — workflow step.

**5. [Rule 1 — Bug-fix-of-prior-plan formatting] Conformed PLAN 01 / PLAN 03 source to antfu stylistic rules**

- **Found during:** Task 3 (`pnpm lint`)
- **Issue:** Files authored by PLAN 01 and PLAN 03 (root `package.json`, per-package `package.json`, `tsconfig.base.json`, `packages/cli/tsup.config.ts`, `scripts/post-build.mjs`) were not yet conformant with antfu's stylistic rules. 43 auto-fixable errors total — pure jsonc-sort + brace-style + quote-props. The plan's Task 3 explicitly endorses `pnpm lint:fix` for exactly this case ("Reformat the placeholder constant to match antfu's preferences. Run `pnpm lint:fix` to apply auto-fixes (eslint --fix), then commit the result").
- **Fix:** `pnpm lint:fix` → 0 errors → idempotent verification → committed.
- **Files modified:** `package.json`, `packages/cli/package.json`, `packages/cli/tsup.config.ts`, `packages/core/package.json`, `packages/figma/package.json`, `packages/mdx/package.json`, `packages/style-dictionary/package.json`, `scripts/post-build.mjs`, `tsconfig.base.json`
- **Verification:** `pnpm lint` exits 0; re-running `pnpm lint:fix` produces no diff (idempotent); `pnpm -r typecheck` and `pnpm -r build` still pass.
- **Committed in:** `b7b314f` (Task 3)

---

**Total deviations:** 5 (3 Rule-3 blockers, 1 Rule-4 surfaced-not-auto-applied, 1 Rule-1 expected-by-plan formatting cleanup)
**Impact on plan:** All deviations were necessary to deliver a green `pnpm lint` and a working pre-commit hook in the Claude Code worktree environment. No scope creep; no new dependencies; no behavioural change to runtime code (only style + formatting + ignores configuration). Material decisions (pnpm-workspace.yaml settings) deferred to maintainer per Rule 4.

## Issues Encountered

### Auth gates / external blockers

None. This plan is fully autonomous — no auth, no network, no external services.

### Wave-4 parallel coordination notes

- **`pnpm test` is not green** — the orchestrator's success criteria don't include it. Vitest configs are owned by the parallel Wave-4 plan 01-04; without those configs, `pnpm test` exits 1 ("No test files found"). This is expected and out of scope for this plan.
- **`packages/*/package.json` reordered by jsonc/sort-keys** — these files might also be touched by Wave-4 plan 01-04 (vitest scripts) or 01-06 (changesets). Per the plan files, neither parallel plan modifies `package.json`, so no merge conflict expected. If a conflict arises at merge time, the resolution is straightforward: keep the antfu-conformant ordering (this plan's diff) and add any new fields from the parallel plan in their alphabetical position.

## Next Phase Readiness

- **Phase 1 success criterion #4** ("antfu eslint-config governs both lint and formatting; no separate Prettier") — **lint half delivered**. The Biome-future-revisit note belongs in `CONTRIBUTING.md` (PLAN 01-08).
- **All future commits in this repo will gate on lint + typecheck.** Lefthook is wired and live; bypass requires `--no-verify` (which the harness rules + this plan's commit policy forbid).
- **No blockers for Wave 4 sibling plans** (01-04, 01-06): no shared file races, no dependency on this plan's outputs except that 01-04's vitest configs and 01-06's changeset config will be linted by the antfu config when they merge.
- **No blockers for downstream plans** (01-07 CI, 01-08 docs): CI workflow can reuse `pnpm lint` directly; CONTRIBUTING.md has a clear hook to mention "Pre-commit hook runs lint-staged + typecheck (parallel)".

## Self-Check: PASSED

Verified before SUMMARY commit:

- `eslint.config.mjs` exists ✓
- `lefthook.yml` exists ✓
- `lint-staged.config.mjs` exists ✓
- Commit `091b99b` (Task 1) present in `git log` ✓
- Commit `e03d26f` (Task 2) present in `git log` ✓
- Commit `b7b314f` (Task 3) present in `git log` ✓
- `pnpm lint` exits 0 ✓
- `eslint.config.mjs` contains no `biome` substring ✓
- `pnpm exec lefthook run pre-commit` exits 0 ✓
- `.git/hooks/pre-commit` (at effective `core.hooksPath`) exists, executable, contains `lefthook` ✓
- No modifications to `STATE.md` or `ROADMAP.md` ✓
- Live pre-commit hook fired and passed for both Task 2 and Task 3 commits ✓

---
*Phase: 01-repo-scaffolding*
*Completed: 2026-05-07*
