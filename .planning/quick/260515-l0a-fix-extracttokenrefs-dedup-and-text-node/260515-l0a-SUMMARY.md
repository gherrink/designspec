---
phase: quick-260515-l0a
plan: 01
subsystem: figma-normalizer
tags: [figma, tokenRefs, normalizer, dedup, TEXT-node, ir, bugfix]

# Dependency graph
requires:
  - phase: quick-260515-h0l
    provides: "Per-cell tokensUsed copy at merge time — faithfully reproduces both latent bugs in IR"
provides:
  - "extractTokenRefs dedupes by (property, tokenName) tuple per Component (first-seen order preserved)"
  - "TEXT-node fills[0] bindings emit property: 'color' (semantically correct); non-TEXT fills[0] still emit 'background'"
  - "TSDoc property-string convention updated to document the TEXT branch + dedup contract"
affects: [mdx-emitter, smoketest-button, future-figma-source-changes]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Set-keyed dedup by tuple using `\\x00` separator (consistent with groupVariants merge-time dedup)"
    - "TEXT-aware property labeling at i===0 only; fills[i>0] stays index-keyed regardless of node type"

key-files:
  created:
    - .changeset/fix-extracttokenrefs-dedup-and-text-node-fills.md
  modified:
    - packages/figma/src/normalizer/tokenRefs.ts
    - packages/figma/tests/normalizer/tokenRefs.test.ts

key-decisions:
  - "Use same `\\x00` separator as core/src/transforms/groupVariants.ts dedup — single dedup contract across the codebase"
  - "Branch only at fills[0] by node.type === 'TEXT'; fills[i>0] property string unchanged across both branches for consistency"
  - "Strokes and effects untouched — stroke-on-TEXT remains 'border', effects remain 'effects[i].color' (color-only by name already)"

patterns-established:
  - "In-extractor dedup: post-walk pass via Set<string> keyed by `${property}\\x00${tokenName}` preserves first-seen order"
  - "Node-type-aware property labeling: branch only where semantics differ (fills[0]) and leave shared paths untouched"

requirements-completed:
  - quick-260515-l0a-BUG-1-extractTokenRefs-no-dedup
  - quick-260515-l0a-BUG-2-text-node-fill-mislabeled-background

# Metrics
duration: 3min
completed: 2026-05-15
---

# Phase quick-260515-l0a: Fix extractTokenRefs dedup + TEXT-node fill labeling Summary

**Two latent normalizer bugs closed: per-Component (property, tokenName) dedup applied at end of `extractTokenRefs`, and TEXT-node `fills[0]` bindings now correctly emit `property: 'color'` instead of `'background'`.**

## Performance

- **Duration:** 3 min
- **Started:** 2026-05-15T13:11:38Z
- **Completed:** 2026-05-15T13:15:01Z
- **Tasks:** 2 (RED → GREEN)
- **Files modified:** 3 (1 source, 1 test, 1 changeset)

## Accomplishments

- **BUG 1 closed:** `extractTokenRefs` now deduplicates by `(property, tokenName)` tuple using `Set<string>` keyed by `${property}\x00${tokenName}` (same separator as `core/src/transforms/groupVariants.ts:127-138`'s top-level merge dedup). First-seen order preserved. Two descendant nodes binding the same property+token within one Component produce exactly ONE `TokenReference`. Evidence from smoketest `last-pull.ir.json` (`variants.entries."variant=secondary,size=l,state=default".tokensUsed`): pre-fix had `{ property: 'border', tokenName: 'action.secondary.text' }` appearing twice; post-fix will collapse to one.
- **BUG 2 closed:** `walkNodeForRefs` fills loop now branches at `i === 0` by `node.type === 'TEXT'`: TEXT → `'color'`, non-TEXT → `'background'`. `fills[i>0]` property string unchanged (`fills[${i}].color`) regardless of node type. Strokes and effects untouched (stroke-on-TEXT remains `'border'`; effects already color-only by name). Evidence from same IR file: pre-fix emitted `{ property: 'background', tokenName: 'action.secondary.text' }` on a TEXT node; post-fix will emit `{ property: 'color', tokenName: 'action.secondary.text' }`.
- **TSDoc updated** at the top of `tokenRefs.ts` to document the TEXT branch (replaced the two `fills` lines with three: TEXT branch + non-TEXT branch + i>0 unified) and add a dedup-contract paragraph pointing at the `groupVariants` precedent.
- **4 new regression tests appended** to `tokenRefs.test.ts` (test 9 dedup, test 10 TEXT fills[0] → 'color', test 11 non-TEXT fills[0] regression-guard → 'background', test 12 TEXT fills[i>0] consistency). All 8 pre-existing tests untouched and still passing.
- **Test count delta:** 11 tests in `tokenRefs.test.ts` before → 15 tests after (+4 regression tests). Repo-wide: 908 tests across 89 files before → 912 tests across 89 files after (figma test file is the only one with new tests).
- **Public-surface drift:** zero. `TokenReference` shape unchanged (`{ property, tokenName }`).
- **Bundled patch-level changeset** added at `.changeset/fix-extracttokenrefs-dedup-and-text-node-fills.md` — per `.changeset/config.json` fixed array (ADR-0007), this bumps all 6 packages at patch on next release.

## Task Commits

Each task was committed atomically (TDD RED → GREEN):

1. **Task 1: RED — Add 4 failing regression tests** — `8fa20d8` (test)
2. **Task 2: GREEN — Fix dedup + TEXT-fill labeling + changeset** — `459f139` (fix)

**Plan metadata** (orchestrator handles): SUMMARY.md + STATE.md commit.

## Files Created/Modified

- `packages/figma/src/normalizer/tokenRefs.ts` — Set-based dedup at end of `extractTokenRefs`; TEXT-aware `fills[0]` property branch in `walkNodeForRefs`; TSDoc updated.
- `packages/figma/tests/normalizer/tokenRefs.test.ts` — 4 new tests appended (test 9, 10, 11, 12).
- `.changeset/fix-extracttokenrefs-dedup-and-text-node-fills.md` — Patch-level changeset (`@designspec/figma: patch` → bundled across 6 fixed-versioned packages).

## Decisions Made

- **Same `\x00` separator as `groupVariants` dedup** — keeps a single dedup contract across the codebase (in-extractor + merge-time agree on key shape).
- **Branch only at `i === 0` by node type** — `fills[i>0]` stays `fills[${i}].color` regardless of node type because that path is index-keyed metadata, not a semantic role. Only `fills[0]` has the "primary fill" semantic role that differs between TEXT (text color) and non-TEXT (background fill).
- **Strokes/effects/typography untouched** — strokes on a TEXT node still legitimately mean "border around the text bounding box" if Figma exposes them; effects are color-only by name already; typography fields are TEXT-only by construction.
- **In-extractor dedup applied unconditionally** — the post-walk Set pass is O(n) and idempotent for already-unique inputs; the cost is trivial relative to the walk itself.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

- **`pnpm install` prepare hook fired and failed** in the worktree because `core.hooksPath` is set to the main repo's `.git/hooks` and `lefthook install` refuses to overwrite. Resolved by running `pnpm install --ignore-scripts` and exporting `npm_config_ignore_scripts=true` for subsequent `pnpm test` invocations. This is a worktree-specific papercut already filed against the codebase (STATE.md blocker: "Test build orchestration papercut") — not part of this plan's scope.
- **`pnpm install` dropped a `sandbox/smoketest` importer entry from `pnpm-lock.yaml`** (the smoketest workspace directory does not exist in this worktree; it is created on demand by the smoketest flow). The lockfile change was collateral from the install step, not part of the source/test edits — I restored the lockfile via `git checkout -- pnpm-lock.yaml` so only the test edit was staged in the RED commit. No further lockfile drift in the GREEN commit.

## Manual Reverify

Manual reverify pending — re-run `designspec pull` from `sandbox/smoketest/` (with live `FIGMA_TOKEN`) to confirm the IR no longer has duplicate token refs and TEXT-node tokens are labeled `color`. Specifically, `sandbox/smoketest/.designspec/last-pull.ir.json` `variants.entries."variant=secondary,size=l,state=default".tokensUsed` should:
1. Drop the duplicate `{ property: 'border', tokenName: 'action.secondary.text' }` (BUG 1 closed).
2. Emit `{ property: 'color', tokenName: 'action.secondary.text' }` instead of `{ property: 'background', tokenName: 'action.secondary.text' }` (BUG 2 closed).

## User Setup Required

None - no external service configuration required.

## Verification

**Automated (in plan scope):**
1. `pnpm --filter @designspec/figma test tokenRefs` → 15 tests pass (11 existing + 4 new regression tests, all GREEN).
2. `pnpm test` (root) → 912 tests across 89 files green, no fixture regressions, no public-surface drift.
3. Public-surface drift test (`packages/figma/tests/public-surface.test.ts`) green — `TokenReference` shape unchanged.

## Next Phase Readiness

- Cleanup committed; next live `designspec pull` from smoketest will produce a dedup'd and semantically-correct IR.
- Changeset bundled across 6 fixed-versioned packages — patch-level bump on next release.
- No follow-on blockers introduced.

---
*Phase: quick-260515-l0a-fix-extracttokenrefs-dedup-and-text-node*
*Completed: 2026-05-15*

## Self-Check: PASSED

Verified post-creation:
- `packages/figma/src/normalizer/tokenRefs.ts` — modified (Set dedup + TEXT branch + TSDoc): FOUND
- `packages/figma/tests/normalizer/tokenRefs.test.ts` — modified (4 new tests): FOUND
- `.changeset/fix-extracttokenrefs-dedup-and-text-node-fills.md` — created: FOUND
- Commit `8fa20d8` (RED): FOUND in `git log --all`
- Commit `459f139` (GREEN): FOUND in `git log --all`
