---
phase: 04-figma-source-adapter
plan: 10
subsystem: figma-source-adapter
tags: [figma, public-api, barrel, drift-test, changeset, semver, fixed-versioning]

# Dependency graph
requires:
  - phase: 04-figma-source-adapter (Plans 01–09)
    provides: figmaSource factory (Plan 09), inferTokens transform (Plan 07), all internal modules
  - phase: 02-core-ir-interfaces
    provides: split-form-barrel pattern (D2-08), public-surface-drift-test pattern (D2-21)
  - phase: 03-pipeline-built-in-transforms
    provides: bundled-minor-changeset precedent (.changeset/phase-3-pipeline-transforms.md)
provides:
  - Public API of @designspec/figma — flat barrel exporting figmaSource + inferTokens (runtime), FigmaSourceOptions + InferTokensOpts (types)
  - Drift test asserting the 4-name public surface, mirroring Phase 2/3
  - Real smoke test asserting figmaSource() returns SourceAdapter shape (replaces Wave 0 placeholder)
  - Bundled minor changeset: all 5 packages bumped to 0.3.0 under fixed-versioning (ADR-0007)
  - ROADMAP Phase 4 entry marked complete (10/10 plans)
affects: [phase-05-mdx-emitter, phase-06-style-dictionary-emitter, phase-07-cli-integration]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - split-form-barrel under verbatimModuleSyntax (D2-08): export type + export runtime as separate lines
    - flat top-level exports (D2-21 / D4-07): no namespacing — figmaSource/inferTokens at the root
    - per-package public-surface drift test (D4-22): _AssertTypeExports tuple + expectedRuntimeNames inventory + placeholder-gone assertion
    - bundled-minor-changeset per phase (D4-31 / D2-28 precedent): one .md per phase, all 5 packages, fixed-versioning

key-files:
  created:
    - packages/figma/tests/public-surface.test.ts
    - .changeset/phase-4-figma-source-adapter.md
    - .planning/phases/04-figma-source-adapter/04-10-SUMMARY.md
  modified:
    - packages/figma/src/index.ts
    - packages/figma/tests/smoke.test.ts
    - .planning/ROADMAP.md

key-decisions:
  - "D4-07 honored verbatim — figmaSource + inferTokens flat at the root; no `transforms` namespace re-exported from @designspec/figma (transforms.X is reserved for @designspec/core)"
  - "Smoke test replaced (not deleted) — keeps a friendly entry-point test that asserts SourceAdapter shape; richer coverage lives in tests/source.test.ts and tests/public-surface.test.ts"
  - "Bundled changeset narrative kept to ONE paragraph (D4-31 precedent from phase-3) — covers all D4 mandates and Pitfall mitigations without releasing-notes bloat"

patterns-established:
  - "Phase-4 closing-plan template: barrel rewrite (Task 1 sub-step 1) → drift test (Task 1 sub-step 2) → smoke replacement (Task 1 sub-step 3) → bundled changeset (Task 2 sub-step 1) → ROADMAP update (Task 2 sub-step 2). Same shape Phases 5/6/7 should follow."
  - "Drift-test naming: expectedRuntimeNames `as const` tuple + _AssertTypeExports compile-time tuple — together they catch 100% of barrel-drift bugs at typecheck OR test time."

requirements-completed:
  - REQ-figma-fetch
  - REQ-token-extract
  - REQ-component-extract
  - REQ-token-reference-detection

# Metrics
duration: 3min
completed: 2026-05-08
---

# Phase 4 Plan 10: Public surface barrel + drift test + bundled changeset Summary

**Closed Phase 4: shipped the 4-symbol public API of `@designspec/figma` (figmaSource + inferTokens runtime; FigmaSourceOptions + InferTokensOpts types), wired the per-package drift test mirroring Phase 2/3, replaced the Wave 0 smoke placeholder with a real SourceAdapter shape assertion, and committed the bundled minor changeset bumping all 5 packages to 0.3.0 under fixed-versioning.**

## Performance

- **Duration:** ~3 min
- **Started:** 2026-05-08T06:15:39Z
- **Completed:** 2026-05-08T06:19:04Z
- **Tasks:** 2
- **Files modified:** 5 (+ 1 SUMMARY)

## Accomplishments

- `packages/figma/src/index.ts` rewritten per D4-07 / D2-21 / D2-08 — placeholder `export {}` from Plan 01 replaced with the real flat split-form barrel (4 export lines: 2 runtime, 2 types).
- `packages/figma/tests/public-surface.test.ts` created mirroring `packages/core/tests/public-surface.test.ts` (D4-22) — `_AssertTypeExports` covers both type-only exports; `expectedRuntimeNames as const` tuple asserts exactly 2 runtime names; placeholder-gone assertion guards Phase 1 cleanup.
- `packages/figma/tests/smoke.test.ts` replaced — now asserts `figmaSource({fileId, token}).name === 'figma'` and `typeof pull === 'function'` (replaces `expect(true).toBe(true)`).
- `.changeset/phase-4-figma-source-adapter.md` created — one bundled minor changeset listing all 5 packages (`@designspec/core`, `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary`, `designspec`) at minor; ONE-paragraph narrative covering D4-02/D4-03/D4-05/D4-08/D4-10/D4-12/D4-15/D4-17/D4-18/D4-19/D4-20/D4-21/D4-30/D4-31.
- `.planning/ROADMAP.md` updated — Phase 4 checkbox -> [x]; plans block -> 10/10 plans complete with all 10 entries listed; Progress table row -> "10/10 | Complete | 2026-05-08".

## Task Commits

Each task was committed atomically:

1. **Task 1: Public-surface barrel + drift test + smoke replacement** — `7102d8d` (feat)
2. **Task 2: Bundled minor changeset + ROADMAP update** — `5d62420` (chore)

**Plan metadata:** [pending — final docs commit follows]

## Files Created/Modified

- `packages/figma/src/index.ts` — modified — flat split-form barrel exporting figmaSource + inferTokens (runtime), FigmaSourceOptions + InferTokensOpts (types) per D4-07
- `packages/figma/tests/public-surface.test.ts` — created — D4-22 drift test (7 dynamic + 5 explicit it() assertions + 1 compile-time `_AssertTypeExports` tuple)
- `packages/figma/tests/smoke.test.ts` — modified — real `figmaSource()` SourceAdapter-shape assertion (replaces Wave 0 `expect(true).toBe(true)`)
- `.changeset/phase-4-figma-source-adapter.md` — created — bundled minor changeset (5 packages → 0.3.0)
- `.planning/ROADMAP.md` — modified — Phase 4 checkbox flipped, plans block expanded to 10/10, Progress table row updated

## Public Exports Inventory

The 4 public symbols of `@designspec/figma` after Plan 10:

| Symbol | Kind | Source File | Source Plan |
| --- | --- | --- | --- |
| `figmaSource` | runtime function | `src/source.ts` | 04-09 |
| `inferTokens` | runtime function | `src/transforms/inferTokens.ts` | 04-07 |
| `FigmaSourceOptions` | TypeScript interface | `src/source.ts` | 04-09 |
| `InferTokensOpts` | TypeScript interface | `src/transforms/inferTokens.ts` | 04-07 |

## Build Outputs Verified

```
packages/figma/dist/index.cjs          26.07 KB  (CJS bundle)
packages/figma/dist/index.cjs.map      71.86 KB
packages/figma/dist/index.d.cts         2.96 KB  (CJS types)
packages/figma/dist/index.d.mts         2.96 KB  (ESM types — renamed from .d.ts post-build)
packages/figma/dist/index.mjs          24.25 KB  (ESM bundle)
packages/figma/dist/index.mjs.map      70.59 KB
```

CJS + ESM round-trip both load `figmaSource`:
- `node -e "require('./packages/figma/dist/index.cjs').figmaSource({fileId:'x',token:'y'})"` → `figma function`
- `node --input-type=module -e "import { figmaSource } from './packages/figma/dist/index.mjs'"` → `function`

## Changeset Contents

`.changeset/phase-4-figma-source-adapter.md` frontmatter (5 packages bumped to minor):

```yaml
---
"@designspec/core": minor
"@designspec/figma": minor
"@designspec/mdx": minor
"@designspec/style-dictionary": minor
"designspec": minor
---
```

Narrative paragraph mentions every D4 anchor (D4-02/03/05/08/10/12/15/17/18/19/20/21/24/30/31), every Pitfall mitigation (Pitfall 2 multi-day Retry-After, Pitfall 4 verbatim description, Pitfall 5 parent-set tracking, Pitfall 6 #0:N suffix dedup, Pitfall 8 empty-key fallback), and the threat-model commitments (token never written to disk, never logged in `meta`).

## ROADMAP State After This Plan

```
- [x] **Phase 4: Figma source adapter** — ... (completed 2026-05-08)

**Plans:** 10/10 plans complete

| 4. Figma source adapter | 10/10 | Complete   | 2026-05-08 |
```

## Decisions Made

None — plan executed exactly as written. The closing plan was deterministic: 4 file artifacts produced verbatim per the action blocks.

## Deviations from Plan

None — plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None — no external services or env vars introduced by this plan.

## Verification Summary

| Gate | Status |
| --- | --- |
| `pnpm --filter @designspec/figma typecheck` | passed (0) |
| `pnpm --filter @designspec/figma test` | passed (73 tests, 13 files) |
| `pnpm --filter @designspec/figma build` | passed (4 dist outputs produced) |
| `pnpm test` (workspace) | passed (216 tests, 30 files) |
| `pnpm typecheck` (workspace) | passed (4 packages) |
| `pnpm build` (workspace) | passed (5 packages) |
| `pnpm test:live` (without env) | skipped cleanly (1 file, 1 test) |
| Drift test grep gates (D4-07 / D4-22) | 4×1 export lines, 0:0 placeholder, `_AssertTypeExports` × 2, `expectedRuntimeNames` × 3, `as const` × 1 |
| Changeset frontmatter gates | 5×1 minor entries, narrative covers REST client / retry / Variables→Token IR / alias / traversal / variant grouping / SLOT / token-ref / inferTokens |
| ROADMAP gates | "10/10 plans complete" × 1, "04-01-PLAN.md" + "04-10-PLAN.md" × 1 each, Progress row "10/10 \| Complete \| 2026-05-08" × 1, Phase 4 checkbox `[x]` |

## Next Phase Readiness

- **Phase 4 is shippable.** `pnpm changeset version` + `pnpm changeset publish` (Phase 7 G7 finalises the publish flow) will push all 5 packages to npm at 0.3.0 once Phase 7 is complete.
- **Phase 5/6 unblocked** — both consume the IR shape from `@designspec/core` (already at 0.2.0 / Phase 3); they do NOT depend on `@designspec/figma`'s public surface and can develop in parallel against fixtures.
- **Phase 7 (CLI) blocked on Phases 5 + 6.** After Phase 5/6 ship, Phase 7 wires `figmaSource()` (this plan's public symbol) per `designspec.config.ts`, calls `pull(ctx)`, runs `runPipeline`, and iterates emitters end-to-end.
- **Recommended next step:** run `/gsd-verify-work 04-figma-source-adapter` to launch the verifier on Phase 4 before moving on to Phase 5.

## Self-Check: PASSED

- packages/figma/src/index.ts — FOUND (4-line flat barrel)
- packages/figma/tests/public-surface.test.ts — FOUND (drift test)
- packages/figma/tests/smoke.test.ts — FOUND (real figmaSource shape assertion)
- .changeset/phase-4-figma-source-adapter.md — FOUND (5-package minor bump)
- .planning/ROADMAP.md — updated (Phase 4 row 10/10 Complete)
- Commit 7102d8d — FOUND in `git log` (Task 1: feat 04-10 public surface barrel + drift test + smoke)
- Commit 5d62420 — FOUND in `git log` (Task 2: chore 04-10 bundled changeset + ROADMAP)

---
*Phase: 04-figma-source-adapter*
*Completed: 2026-05-08*
