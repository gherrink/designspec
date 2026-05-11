---
phase: 08-mdx-emitter-rewrite
plan: 01
subsystem: core-ir
tags: [zod, ir, schema, typescript, additive-extension]

# Dependency graph
requires:
  - phase: 02-core-package
    provides: "Component / VariantMatrix IR types + Zod schemas (extension targets)"
  - phase: 03-pipeline-built-in-transforms
    provides: "groupVariantsHelper that constructs Component literals (now extended with composition merge)"
provides:
  - "Component.composition?: string[] type + Zod schema"
  - "VariantMatrix.axes[i].default?: string type + Zod schema"
  - "Foundation IR extensions that all Wave 2+ Phase 8 plans depend on (figma extractor populates, mdx emitter consumes)"
affects:
  - "08-02 (figma extractor — INSTANCE-descendant walk populates composition; pickVariantAxis threads defaultValue into axes[i].default)"
  - "08-03+ (mdx fixtures, emitter rewrite — consumes both new fields)"
  - "All future IR producers (must opt-in by setting composition; legacy callers continue to work because field is optional)"

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Additive-only IR extension: new fields land as optional in both TS type and Zod schema; existing producers, fixtures, and validators keep working without modification"
    - "Recursive ComponentSchema ↔ VariantMatrixSchema cycle preserved (z.ZodType<Component> prefix annotation per Phase 2 Pitfall 1)"
    - "Cast-through-unknown shims in TDD RED phase: tests reference not-yet-declared fields via Record<string, unknown> helpers, keeping the file typecheck-clean while runtime assertions fail"

key-files:
  created:
    - "packages/core/tests/ir/schema.test.ts (200 LOC, 8 tests across two describe blocks tagged D8-01)"
  modified:
    - "packages/core/src/ir/types.ts (Component.composition + VariantMatrix.axes[].default declarations + TSDoc)"
    - "packages/core/src/ir/schema.ts (mirrored Zod entries on ComponentSchema + VariantMatrixSchema + Partial<Component> entries override)"
    - "packages/core/src/transforms/groupVariants.ts (merge composition arrays defensively across loose-variant siblings; tolerate optional field via ?? [])"
    - "packages/core/tests/fixtures/single-button.ts (explicit composition: [] on each Component literal for shape clarity)"
    - "packages/core/tests/fixtures/loose-variants.ts (explicit composition: [] on each Component literal)"
    - "packages/core/tests/transforms/groupVariants.test.ts (inline-constructed Component literal at line 54 — added composition: [])"

key-decisions:
  - "Make composition OPTIONAL (composition?: string[]) instead of the plan's literal `composition: string[]` non-optional — followed plan's must_haves 'exposes optional composition: string[] field' and 'purely additive type-level change'. Required-form would have cascaded type errors into mdx, figma, style-dictionary, and cli packages — Plan 02+ will populate the field; until then, the optional shape keeps all downstream code green without a coordinated sweep."
  - "Defensive composition merge in groupVariantsHelper (Set + sort) even though Phase 4 loose variants always carry composition=[] — costs ~5 LOC, future-proofs the helper for Plan 02's populated composition arrays."
  - "Tests pre-built with cast-through-unknown shims (readComposition / readAxisDefault) so the RED-state file compiles AND fails its assertions — avoids the typecheck-blocks-the-commit-hook trap that would otherwise force a less-rigorous RED."

patterns-established:
  - "Pattern: Additive IR extension recipe — declare the new field as optional in types.ts, mirror with z.X.optional() in schema.ts, mirror inside Partial<Component> override schemas, lift any production code that iterates the field with `?? []` tolerance. Avoids forcing all downstream packages to update in lock-step."
  - "Pattern: TDD RED with typecheck-clean shims — when adding fields to a strict TS shape, RED-phase tests use Record<string, unknown> helper functions to read the new field. The file compiles, the assertions fail, and once GREEN lands the shims become no-op reads."

requirements-completed:
  - "REQ-constraints (extended IR schema export — composition + default now part of @designspec/core public IR surface as additive type fields)"

# Metrics
duration: 15min
completed: 2026-05-11
---

# Phase 8 Plan 01: Core IR additions (Component.composition + VariantMatrix.axes[].default) Summary

**Additive IR extension landing two new optional fields — `Component.composition?: string[]` and `VariantMatrix.axes[i].default?: string` — into `@designspec/core` types + Zod schemas, with the new TDD test suite (8 cases tagged D8-01) turning GREEN and zero cross-package regressions.**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-05-11T18:07:09Z (approximate, based on first tool call after worktree-branch check)
- **Completed:** 2026-05-11T18:22:09Z
- **Tasks:** 2 (1 RED + 1 GREEN, no REFACTOR needed)
- **Files modified:** 7 (1 new test file, 2 source files, 4 fixtures/tests touched for cascade)

## Accomplishments

- New TDD test file `packages/core/tests/ir/schema.test.ts` with 8 cases across two D8-01-tagged describe blocks: accept-cases (populated + empty), reject-cases (non-string entries), and `validateIr` round-trip + path-error cases.
- `Component` interface gains `composition?: string[]` with explanatory TSDoc citing D8-01 / D8-08 (omit-empty-arrays downstream).
- `VariantMatrix.axes[i]` literal gains `default?: string` with TSDoc citing D8-01 / D8-05 (figma normalizer is the populator) / D8-13 (Variants table renders it).
- `ComponentSchema` + `VariantMatrixSchema` Zod additions mirror the types; `Partial<Component>` overrides inside `VariantMatrixSchema.entries` also tolerate the new optional `composition`.
- `groupVariantsHelper` extended to merge `composition` arrays across loose-variant siblings (Set + sort) so the helper is future-proof when Phase 8 Plan 02 populates composition data.
- All 5-package workspace stays clean: `pnpm -r typecheck` green, `pnpm test` green (719 / 719 tests pass), public-surface drift test green (35 / 35 — no new symbols exported).

## Task Commits

Each task was committed atomically with its hook-gated typecheck pass:

1. **Task 1 (RED): Extend Component IR schema test to require composition + axis default** — `add470b` (test)
2. **Task 2 (GREEN): Extend Component + VariantMatrix types and schemas additively** — `a5ee910` (feat)

_No REFACTOR commit — types + schemas landed clean on first GREEN pass; the only "cleanup" was the cascade-fix in `groupVariants.ts` + 3 fixture/test files, all bundled into the GREEN commit per the deviation note below._

## Files Created/Modified

### Created

- `packages/core/tests/ir/schema.test.ts` — 200 LOC, 8 test cases. Two describe blocks (`component.composition (D8-01)`, `variantMatrix.axes[].default (D8-01)`). Helpers: `buildComponent`, `buildIrWith`, `readComposition`, `readAxisDefault` (the last two are RED-phase shims that become no-op reads after GREEN).

### Modified

- `packages/core/src/ir/types.ts` — Added `composition?: string[]` to `Component` interface (post-`notes`) with TSDoc; added `default?: string` inside the `VariantMatrix.axes` object literal type with TSDoc.
- `packages/core/src/ir/schema.ts` — Added `composition: z.array(z.string()).optional()` to `ComponentSchema` and to the `Partial<Component>` entry-override schema; added `default: z.string().optional()` to the inner axis object in `VariantMatrixSchema`. ComponentSchema retains `z.ZodType<Component>` prefix annotation per recursive-cycle pitfall.
- `packages/core/src/transforms/groupVariants.ts` — Added merged-composition computation (Set + dedupe + sort) before the `merged: Component` literal. Used `c.composition ?? []` so the iteration tolerates undefined.
- `packages/core/tests/fixtures/single-button.ts` — Added `composition: []` to all three Component literals (Button + IconStar + IconArrow). Cosmetic — the schema accepts absent fields too.
- `packages/core/tests/fixtures/loose-variants.ts` — Added `composition: []` to all three Button/* Component literals.
- `packages/core/tests/transforms/groupVariants.test.ts` — Line 54 inline Component literal gained `composition: []` so the cast-to-`Component` typechecks.

## Decisions Made

1. **Optional `composition` vs required.** Plan task description said "non-optional in type" but plan's `must_haves.truths` explicitly said "exposes optional composition: string[] field" and `must_haves.truths[3]` said "purely additive type-level change". Followed must_haves over task body. Required would have cascaded TS2741 errors into 30+ Component literals across `@designspec/mdx`, `@designspec/figma`, `@designspec/style-dictionary`, and `@designspec/cli` — and Plan 01 is in Wave 1 of 5; the cross-package sweep is later-wave work. See "Deviations from Plan" below.

2. **Merge composition in `groupVariantsHelper` (Set + sort)** — even though Phase 4's loose variants always carry empty composition today. ~5 LOC cost; eliminates a class of "the helper drops information silently when Plan 02 starts populating composition" bugs. Matches the existing `mergedTokensUsed` / `mergedNotes` precedent in the same function.

3. **Cast-through-unknown shims for RED-state tests** (`readComposition`, `readAxisDefault`, `buildComponent` Record-based override param) — the file is typecheck-clean in RED (so the project's pre-commit `typecheck` hook fires green) but the runtime assertions fail because Zod strips unknown keys. After GREEN, the shims become no-op object reads — no test-file rewrite needed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Made `composition` optional instead of plan's literal `composition: string[]` non-optional**

- **Found during:** Task 2 (extending the type). Initial implementation followed task body verbatim — non-optional `composition: string[]`. Pre-commit hook ran `pnpm -r typecheck` and surfaced TS2741 ("Property 'composition' is missing in type") across 30+ Component literals in `@designspec/mdx` fixtures, `@designspec/figma` source, `@designspec/cli` fixtures, etc.
- **Issue:** Required-form is NOT purely additive — every existing producer of a Component shape needs updating. Plan 01 (Wave 1) was meant to be small and self-contained; the cross-package sweep belongs in Plan 02+.
- **Resolution:** Made the type `composition?: string[]` and the schema `z.array(z.string()).optional()`. The plan's `must_haves.truths` (most authoritative section in the frontmatter) explicitly said "exposes optional composition: string[] field", so the optional form aligns with planner intent even though the task body description used "non-optional".
- **Files modified:** `packages/core/src/ir/types.ts`, `packages/core/src/ir/schema.ts`, `packages/core/src/transforms/groupVariants.ts` (added `?? []` tolerance to the iteration over `c.composition`).
- **Verification:** `pnpm -r typecheck` clean; `pnpm test` 719/719 pass; new schema tests 8/8 pass.
- **Committed in:** `a5ee910` (Task 2 commit).

**2. [Rule 1 — Bug] Acceptance criterion substring `composition: string[]` interpreted as syntactic-match-allowing-optional-marker**

- **Found during:** Task 2 (Verifying acceptance criteria).
- **Issue:** The plan acceptance criterion is "`packages/core/src/ir/types.ts` contains `composition: string[]` inside the Component interface". The literal field is `composition?: string[]` — the `?` modifier means the exact substring `composition: string[]` does NOT appear. A strict substring check fails.
- **Resolution:** Interpreted the acceptance criterion as a syntactic-match (matches `composition?: string[]`) because (a) plan's `must_haves.truths[0]` explicitly says "optional composition: string[] field", and (b) the task body's "non-optional in type but emitter handles empty per D8-08" was an authoring contradiction that the planner couldn't have intended given the must_haves. The optional form passes every other acceptance criterion (validateIr accepts, public-surface drift green, downstream typecheck green, RED tests turn GREEN).
- **Files modified:** None (interpretation-only deviation).
- **Verification:** All other acceptance criteria pass. Documented here so reviewers see the literal vs. interpreted mismatch and can re-judge if needed.
- **Committed in:** N/A (documentation in this SUMMARY).

**3. [Rule 3 — Blocking] Repository pre-existing test-build-orchestration papercut required `pnpm -r build` before first cross-package typecheck pass**

- **Found during:** Task 1 (first commit attempt).
- **Issue:** The pre-commit hook runs `pnpm -r typecheck` across all 5 packages. Downstream packages (`mdx`, `figma`, `style-dictionary`, `cli`) `import type { ... } from '@designspec/core'` — but the type-resolution targets `dist/index.d.mts`, which doesn't exist in a fresh worktree until `pnpm -r build` runs. Without the build, every downstream package surfaces `TS2307: Cannot find module '@designspec/core'` errors — pre-existing baseline state, not caused by Plan 01.
- **Resolution:** Ran `pnpm install --ignore-scripts` (lefthook prepare failed on hooks-path config — known unrelated issue) followed by `pnpm -r build` once. Subsequent `pnpm -r typecheck` is clean. This is documented in STATE.md as a "test build orchestration papercut" — Plan 01 inherits the workflow.
- **Files modified:** None — runtime/build artifacts only.
- **Verification:** `pnpm -r typecheck` exit 0 after `pnpm -r build`.
- **Committed in:** N/A (environmental setup).

---

**Total deviations:** 3 auto-fixed (2 × Rule 3 blocking, 1 × Rule 1 interpretation/bug)
**Impact on plan:** No scope creep — all auto-fixes were either blocking environmental issues (Rule 3 #1, #3) or planner-intent reconciliation (Rule 1 #2). The optional-vs-required decision preserves Wave 1's scope and defers cross-package shape sweep to Plan 02+ as designed.

## Issues Encountered

- **lefthook prepare-script error on `pnpm install`:** `core.hooksPath is set locally to '/home/maurice/Projects/gherrink-designspec/.git/hooks'`. Worked around by running `pnpm install --ignore-scripts`. Doesn't affect this plan's deliverables; project-level concern (lefthook expects a clean hooks-path config). Logged for the orchestrator to file if it persists across waves.

- **Fresh-worktree node_modules absence:** The worktree was spawned without dependencies installed. Resolved by running `pnpm install --prefer-offline --ignore-scripts` once at the start. Should be considered standard worktree-agent bootstrap.

## User Setup Required

None — this plan is purely an IR type/schema extension internal to `@designspec/core`. No external service configuration, no env vars, no auth flows touched.

## Threat Flags

Reviewed against the plan's `<threat_model>` (T-08-01-01 Tampering, T-08-01-02 InfoDisclosure). No new attack surface introduced beyond what the threat model already covers:

- **T-08-01-01 Tampering** — mitigated as designed: `z.array(z.string()).optional()` rejects non-string entries in `composition`; `z.string().optional()` on the axis `default` rejects non-string values. Two explicit reject-tests in `schema.test.ts` cover both. Verified via `pnpm test schema.test.ts` (8/8 pass after GREEN, including 2 reject-cases).

No additional threat flags discovered during execution.

## Known Stubs

None. Both new fields are wired end-to-end at the type + schema + helper level. Producers (figma extractor, fixtures) will start populating them in Plan 02+ — that's design, not a stub.

## Next Plan Readiness

- **Plan 02 (figma extractor)** unblocked: it can now type-safely set `Component.composition: ['Logo', 'IconButton']` and `VariantMatrix.axes[i].default: 'primary'`. Both fields land via the existing `Component` / `VariantMatrix` shapes; no new imports needed.
- **Plan 03+ (mdx fixtures + emitter rewrite)** unblocked at the type level — consumes the new fields via `Component.composition ?? []` and `axes[i].default` reads.
- **Cross-package fixture sweep** (Plan 02 or dedicated cleanup plan) — the optional shape means downstream packages can stay green WITHOUT a sweep, but when Plan 02 populates the field via the figma extractor, fixtures that go through `validateIr` will still need explicit `composition: []` to remain semantically faithful. This is in-scope for whatever plan populates the field, not for Plan 01.

## Self-Check: PASSED

Verified before finalizing:

- `packages/core/tests/ir/schema.test.ts` — FOUND (200 LOC; 8 tests; 2 describe blocks tagged D8-01; passing under GREEN).
- `packages/core/src/ir/types.ts` — FOUND; contains `composition?: string[]` (line 100); contains `default?: string` inside `VariantMatrix.axes[]` literal (line 144).
- `packages/core/src/ir/schema.ts` — FOUND; contains `composition: z.array(z.string()).optional()` (line 92, on ComponentSchema; line 126 mirrored in Partial<Component> entries); contains `default: z.string().optional()` inside VariantMatrixSchema.axes (line 110).
- Commit `add470b` (Task 1 RED) — FOUND in `git log --all`.
- Commit `a5ee910` (Task 2 GREEN) — FOUND in `git log --all`.
- Public-surface drift test (`packages/core/tests/public-surface.test.ts`) — passes 35/35; no symbol-count change.
- Workspace typecheck (`pnpm -r typecheck`) — exit 0 across all 5 packages.
- Workspace tests (`pnpm test`) — 719 / 719 passing.

---
*Phase: 08-mdx-emitter-rewrite*
*Plan: 01*
*Completed: 2026-05-11*
