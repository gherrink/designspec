---
phase: 05-mdx-emitter
plan: "06"
subsystem: testing
tags: [vitest, typescript, barrel, public-surface, changesets]

# Dependency graph
requires:
  - phase: 05-mdx-emitter
    provides: mdxEmitter factory + MdxEmitterOptions exported from packages/mdx/src/emitter.ts
provides:
  - "packages/mdx/src/index.ts — real public-surface barrel (mdxEmitter runtime + MdxEmitterOptions type-only; placeholder GONE)"
  - "packages/mdx/tests/public-surface.test.ts — drift test asserting exactly ['mdxEmitter'] + type-tuple"
  - ".changeset/phase-5-mdx-emitter.md — bundled minor changeset bumping all five packages 0.3.0 → 0.4.0"
affects: [Phase 6, Phase 7, CI]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Split-form barrel: export { runtime } from './x.js' + export type { Type } from './x.ts'"
    - "Per-package public-surface drift test: compile-time type-tuple + runtime Object.keys count assertion"
    - "One bundled minor changeset per phase under fixed-versioning (ADR-0007)"

key-files:
  created:
    - packages/mdx/tests/public-surface.test.ts
    - .changeset/phase-5-mdx-emitter.md
  modified:
    - packages/mdx/src/index.ts (already correct from Plan 05 — no change required)

key-decisions:
  - "index.ts barrel was already correctly written by Plan 05 (commit 364e83a); Task 1 was a no-op verify"
  - "Public-surface drift test mirrors packages/figma/tests/public-surface.test.ts exactly per D5-23"
  - "Changeset uses bundled minor for all 5 packages under fixed-versioning (D5-28 / ADR-0007)"

patterns-established:
  - "Per-package drift test: 5 it() blocks — per-symbol defined check, total count, callable check, shape check, placeholder-gone check"

requirements-completed:
  - REQ-mdx-emit

# Metrics
duration: 8min
completed: 2026-05-08
---

# Phase 05 Plan 06: Public-Surface Barrel + Drift Test + Phase-5 Changeset Summary

**Split-form barrel verified (placeholder GONE), public-surface drift test ships 5 assertions against exactly ['mdxEmitter'], and bundled minor changeset bumps all five packages 0.3.0 → 0.4.0.**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-05-08T11:55:00Z
- **Completed:** 2026-05-08T12:00:28Z
- **Tasks:** 3 (Task 1: verify barrel, Task 2: drift test, Task 3: changeset)
- **Files modified:** 2 created, 0 modified

## Accomplishments

- Confirmed `packages/mdx/src/index.ts` is already the correct split-form barrel (shipped by Plan 05 commit `364e83a`): exports `mdxEmitter` (runtime) + `MdxEmitterOptions` (type-only), placeholder `__designspec_mdx_placeholder` is GONE — `grep -c` returns 0
- Created `packages/mdx/tests/public-surface.test.ts` with 5 `it()` blocks: per-symbol defined check, exact runtime count (1), callable factory check, Emitter-shape check (`name: 'mdx'`), placeholder-gone check — all pass (121 tests total across 16 test files)
- Created `.changeset/phase-5-mdx-emitter.md` with all 5 packages at `minor` bump; `pnpm changeset status` confirms 5 packages queued for minor bump with no major/patch; synchronized 0.3.0 → 0.4.0 under fixed-versioning (D5-28 / ADR-0007)

## Task Commits

1. **Task 1: Rewrite packages/mdx/src/index.ts** — already done by Plan 05 (commit `364e83a`); no additional commit required (file already in correct state, pre-commit hook typecheck confirms 0 errors)
2. **Task 2: Add public-surface drift test** — `c7cd350` (feat)
3. **Task 3: Add bundled minor changeset** — `c6f6403` (chore)

## Files Created/Modified

- `packages/mdx/tests/public-surface.test.ts` — 60-line drift test; 5 assertions: mdxEmitter defined, Object.keys count=1, callable, Emitter-shaped, placeholder gone; compile-time type-tuple `[MdxEmitterOptions]` catches barrel regression at typecheck
- `.changeset/phase-5-mdx-emitter.md` — 9 lines; all 5 packages with `minor` bump; one-paragraph narrative summarizing Phase 5 deliverables

## Decisions Made

- Task 1 was a no-op: `packages/mdx/src/index.ts` was already correctly rewritten in Plan 05 (feat(05-05) commit `364e83a`). Verified via `node -e` inline check + `grep -cE "^export "` returning exactly 2. No re-commit needed.
- Drift test closely mirrors `packages/figma/tests/public-surface.test.ts` per D5-23 but adapted for mdx's 1-symbol surface (1 runtime export, 1 type export) vs figma's 2-symbol surface.

## Deviations from Plan

None — plan executed exactly as written. Task 1 was already complete (no deviation; prior plan did the work); Tasks 2 and 3 executed as specified.

## Issues Encountered

- `pnpm --filter @designspec/mdx typecheck` initially failed with `tsc: not found` because `node_modules` was missing in the worktree. Fixed by running `pnpm install --ignore-scripts` followed by `pnpm -r build` per the WORKTREE BOOTSTRAP instruction. All subsequent checks passed.

## Verification Results

- `grep -c '__designspec_mdx_placeholder' packages/mdx/src/index.ts` → **0** (placeholder GONE)
- `grep -cE "^export " packages/mdx/src/index.ts` → **2** (exactly one runtime + one type export)
- `pnpm --filter @designspec/mdx test` → **16 test files, 121 tests passed**
- `pnpm --filter @designspec/mdx typecheck` → **0 errors**
- `pnpm --filter @designspec/mdx build` → `dist/{index.mjs,index.cjs,index.d.mts,index.d.cts}` all present
- `pnpm changeset status` → 5 packages queued for minor bump, 0 for patch, 0 for major

## Phase 5 Closed

All six plans of Phase 5 (05-mdx-emitter) are now complete:
- 05-01: Frontmatter serializer (yaml v2 + keyOrder)
- 05-02: Body composer (delimiter round-trip + tables)
- 05-03: Body edge cases (delimiter edge cases)
- 05-04: Render + kebab-case + snapshot fixtures
- 05-05: Writer + cleanup + mdxEmitter factory + integration tests
- 05-06: Public-surface barrel + drift test + changeset (this plan)

Phase 5 roadmap entry can be marked `[x]`.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

- Phase 6 (`@designspec/style-dictionary`) can proceed independently; no blocking dependencies on Phase 5's public surface
- Phase 7 (CLI) wires `mdxEmitter()` into the `pull` flow; Phase 5's `mdxEmitter(opts) => Emitter` contract is now complete and semver-committed
- `pnpm changeset version` will bump all five packages to 0.4.0 when Phase 5 changeset is consumed

---
*Phase: 05-mdx-emitter*
*Completed: 2026-05-08*
