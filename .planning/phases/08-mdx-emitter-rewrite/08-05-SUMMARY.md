---
phase: 08-mdx-emitter-rewrite
plan: 05
subsystem: emitter
tags: [mdx, schematic, xml-dsl, token-grouping, body-renderer, pure-function, tdd, green]

# Dependency graph
requires:
  - phase: 08-mdx-emitter-rewrite
    provides: "Plan 03 RED scaffolds (schematic/tokenGrouping/source `it.todo` placeholders) + extended IR types (Component.composition, VariantMatrix.axes[].default)"
provides:
  - "renderSource(irSource, componentSource, schemaVersion): pure 3-bullet `## Source` body renderer (D8-19)"
  - "groupTokens(tokensUsed): pure 6-bucket TokenReference partitioner with fixed iteration order (D8-27 / D8-28)"
  - "renderSchematic(component, composition): pure XML-DSL serializer covering 4-rule disambiguation + text-default escape + self-closing root (D8-20..D8-26)"
affects: [08-06]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Pure body-renderer module: hand-rolled template-string output, no XML library, no FS, no time/env reads — clones tables.ts idiom (D5-09 / D8-20 precedent)"
    - "Static dispatch table for token grouping: GROUP_ORDER readonly array drives Map insertion order regardless of input order (RESEARCH.md Pitfall 3 mitigation)"
    - "Plan-decoupled type widening: source.ts defines `RenderSourceIrSource extends SerializableIrSource` rather than mutating stripForEmit's SerializableIrSource — keeps Plan 05 independent of Plan 04's strip extension"

key-files:
  created:
    - packages/mdx/src/body/source.ts
    - packages/mdx/src/body/tokenGrouping.ts
    - packages/mdx/src/body/schematic.ts
  modified:
    - packages/mdx/tests/body/source.test.ts
    - packages/mdx/tests/body/tokenGrouping.test.ts
    - packages/mdx/tests/body/schematic.test.ts

key-decisions:
  - "source.ts widens SerializableIrSource locally (`RenderSourceIrSource extends SerializableIrSource`) instead of forcing Plan 04 to land first — keeps Wave 3 plans truly parallel. Plan 04's stripForEmit extension can drop the local widening later by adding `designspecVersion` directly to SerializableIrSource (the interface will narrow in-place)."
  - "groupTokens iteration order is driven by a STATIC `GROUP_ORDER` array (RESEARCH.md Pitfall 3) — first iterates the labels, then sets Map entries only when the bucket is non-empty. This makes Map insertion order independent of token arrival order even when JS engines change Object iteration semantics."
  - "renderSchematic's bucket-then-sort pattern: filter props by kind, slice + sort per kind, push into the attrs list in the D8-21 sequence. Alternative (single Array.sort with a kind-priority comparator) would have been more compact but harder to reason about; the bucket pattern keeps each disambiguation rule trivially auditable."
  - "Slot rendering reuses Slot.preferredComponents verbatim — no escaping. ADR-0008 line 220 shows the same pipe-joining for preferred; if preferred contains `|`, that's already a fixture-author error (component names cannot contain `|` per the IR contract). No defensive escape added."

patterns-established:
  - "Pure-renderer body module template: 30-50 LOC TSDoc header naming every D8-* decision the module realizes; `import type` for cross-package types; const helper functions for sub-rules (escapeTextDefault, classify, buildRootAttrs); single named export; trailing newline contract matches D8-26 / D8-16."
  - "Plan-decoupled type widening pattern: when a downstream type extension hasn't landed yet, the consumer defines a local `interface FooLocal extends Foo { newField: T }` rather than reaching into the shared type. The shared type narrows-in-place when the upstream plan lands; consumers automatically widen with it via TypeScript's structural subtyping."

requirements-completed: [REQ-mdx-emit]

# Metrics
duration: ~15min
completed: 2026-05-11
---

# Phase 8 Plan 05: New internal body modules (schematic + tokenGrouping + source) Summary

**Three pure internal body-renderer modules landed under `packages/mdx/src/body/`: `source.ts` (D8-19, 3-bullet provenance block), `tokenGrouping.ts` (D8-27/D8-28, 6-bucket partition with fixed iteration order), `schematic.ts` (D8-20..D8-26, XML-DSL serializer with 4-rule attribute disambiguation + text-default escape + self-closing root). All 25 Plan 03 `it.todo` placeholders converted to GREEN assertions. None re-exported from `src/index.ts` (D8-46 internal). Public-surface drift test stays green.**

## Performance

- **Duration:** ~15 min (3 task commits)
- **Started:** 2026-05-11T18:25Z (approximate)
- **Completed:** 2026-05-11T18:51Z
- **Tasks:** 3 (all `type: auto, tdd=true`, no checkpoints)
- **Files created:** 3 (source.ts 45 LOC, tokenGrouping.ts 96 LOC, schematic.ts 173 LOC — 314 LOC total)
- **Files modified:** 3 (the three test files — Plan 03 scaffolds → GREEN assertions)
- **Tests turned GREEN:** 25 (source 4, tokenGrouping 9, schematic 12)

## Accomplishments

- **`renderSource` (D8-19) ships.** 3-bullet output exactly per ADR-0008: `` - Figma file `{fileId}` @ version `{fileVersion}` `` / `` - Node `{nodeId}` `` / `` - Generated by `designspec` v{designspecVersion}, schema v{schemaVersion} ``. Returns the bullets without the `## Source` heading (compose.ts owns headings, per D8-12). No trailing newline (compose.ts owns join semantics).
- **`groupTokens` (D8-27 / D8-28) ships with Pitfall 3 mitigated.** Six buckets (Color → Spacing → Typography → Border → Effect → Other) driven by a static `GROUP_ORDER` array; Map insertion order is FIXED regardless of input order. First-segment dispatch covers every alias from the D8-27 table (color/colour, spacing/space, typography/font/text, radius/border, shadow/effect). Empty groups omitted. Within-group sort by `property` ASCII reuses stripForEmit's `cmpStr` precedent.
- **`renderSchematic` (D8-20..D8-26) ships, hand-rolled — zero new deps.** Implements:
  - Root attribute order (D8-21): variants (Figma order) → boolean (alpha) → text (alpha) → instanceSwap (alpha).
  - Four-rule disambiguation (D8-22, first match wins): `name?`, `name="<...|...>"`, `name="a|b|c"`, `name="value"`.
  - Text-default escape (D8-23): `|<>&` → empty; `"` → `&quot;`; otherwise verbatim.
  - Children (D8-24): slots (alpha by Slot.name) THEN composition leaves (alpha by name), each indented 2 spaces. Composition leaves are self-closing with NO attributes (v1 instance-override rule).
  - `<Slot>` attrs (D8-25): name → preferred (pipe-joined, omit when empty) → default (bare flag, omit when false). Always self-closing.
  - Self-closing root when no children (D8-26 / RESEARCH.md Pitfall 4): emits `<Name ... />` not `<Name ...></Name>` (Avatar / Spinner pattern).
  - Exactly one trailing newline (D8-26).
- **All three modules are pure (D5-10 / D8-43):** no FS, no `Date.now()`, no `process.env`, no `console.*`. `grep -rE 'console\.'` across all three returns no matches.
- **None re-exported from `src/index.ts` (D8-46 internal):** public-surface drift test (`tests/public-surface.test.ts`) stays at the exact 1-runtime / 1-type-export count (5/5 GREEN, no change). Modules accessed via deep `src/body/{schematic,tokenGrouping,source}.js` specifiers from compose.ts only.

## Task Commits

Each task committed atomically (per per-task commit protocol):

1. **Task 1: Implement renderSource (D8-19)** — `be5c1ee` (feat) — `source.ts` (45 LOC) + `source.test.ts` (4 it cases GREEN). The smallest module; no edge-case logic; pure template-string concatenation.
2. **Task 2: Implement groupTokens (D8-27, D8-28)** — `799ba77` (feat) — `tokenGrouping.ts` (96 LOC) + `tokenGrouping.test.ts` (9 it cases GREEN). Pitfall 3 mitigation via static `GROUP_ORDER` array; lint-staged removed an inline eslint-disable comment between the `const` and the array literal (semantically equivalent — the literal stays on a single line).
3. **Task 3: Implement renderSchematic (D8-20..D8-26)** — `07fa2b9` (feat) — `schematic.ts` (173 LOC) + `schematic.test.ts` (12 it cases GREEN). The largest module; bucket-then-sort root-attribute assembly; text-default escape helper; self-closing-root branch.

**Plan metadata commit:** to be created by the orchestrator alongside this SUMMARY.

## Files Created/Modified

**Created:**

- `packages/mdx/src/body/source.ts` (45 LOC) — exports `renderSource(irSource, componentSource, schemaVersion): string` + type `RenderSourceIrSource extends SerializableIrSource { designspecVersion: string }`. Pure 3-bullet renderer per D8-19. No trailing newline.
- `packages/mdx/src/body/tokenGrouping.ts` (96 LOC) — exports `groupTokens(tokensUsed: readonly TokenReference[]): Map<GroupLabel, TokenReference[]>` + type `GroupLabel`. Internal `GROUP_ORDER` + `FIRST_SEGMENT_TO_GROUP` dispatch table. Pure partition with fixed iteration order per D8-27 / D8-28.
- `packages/mdx/src/body/schematic.ts` (173 LOC) — exports `renderSchematic(component: SerializableComponent, composition: readonly string[]): string`. Internal helpers: `escapeTextDefault`, `buildRootAttrs`, `renderSlotLine`, `cmpStr`. Pure XML-DSL serializer per D8-20..D8-26.

**Modified:**

- `packages/mdx/tests/body/source.test.ts` — Plan 03's 4 `it.todo` placeholders converted to GREEN `it(...)` cases with concrete assertions verbatim per inline comments.
- `packages/mdx/tests/body/tokenGrouping.test.ts` — Plan 03's 9 `it.todo` placeholders converted to GREEN cases (6 dispatch + within-group sort + empty Map + fixed iteration order).
- `packages/mdx/tests/body/schematic.test.ts` — Plan 03's 12 `it.todo` placeholders converted to GREEN cases (3 disambiguation rules + 3 text-escape edge cases + composition sort + 2 slot variations + self-closing root + child no-attrs + formatting / trailing newline).

## Decisions Made

- **Plan-decoupled type widening (`RenderSourceIrSource extends SerializableIrSource`):** Plan 04 hasn't landed yet (Wave 3 sibling), but Plan 05's `renderSource` needs `designspecVersion` on its input. Two options: (1) Force Plan 04 to land first (serializes Wave 3); (2) Define a local type widening in `source.ts`. Chose (2): keeps Wave 3 truly parallel; Plan 04 can drop the local widening when it adds `designspecVersion` directly to `SerializableIrSource` (TypeScript structural subtyping makes the widening invisible to callers). Documented in source.ts TSDoc.
- **Static `GROUP_ORDER` array drives Map insertion order:** Per RESEARCH.md Pitfall 3, JavaScript's `Map` preserves insertion order. If we iterate input tokens and `map.set(label, ...)` on first occurrence, Map order would mirror input order (data-dependent). Mitigation: build per-label buckets, then iterate `GROUP_ORDER` and only `map.set(label, ...)` when the bucket is non-empty. Test 9 in tokenGrouping.test.ts verifies this with mixed-order input.
- **Bucket-then-push pattern for root attributes** (vs. single sort with kind priority): four `filter` + `slice` + `sort` blocks instead of one `sort` with a multi-key comparator. Trade-off: slightly more LOC but each disambiguation rule is trivially auditable in isolation. With four kinds and at most ~tens of props per component, perf is irrelevant.
- **Slot `preferredComponents` joined verbatim with `|`:** ADR-0008 line 220 shows the same pipe-joining; component names cannot contain `|` per IR contract (PascalCase + alphanumerics). No defensive escape added — if preferred ever contains `|`, that's a fixture-author error to be caught upstream.
- **Defensive `[...component.slots].sort(...)` in renderSchematic:** stripForEmit already sorts slots alpha by name (D5-10), so the sort here is a no-op on production input. Kept it anyway: makes schematic.ts robust to future strip-layer refactors and lets the unit test pass arbitrary unsorted slots without setting up a full stripForEmit fixture chain.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Workspace `pnpm -r typecheck` requires dist/ for all packages on first commit**

- **Found during:** Task 1 commit (first attempt).
- **Issue:** The worktree's `lefthook.yml` pre-commit job runs `pnpm -r typecheck` across the whole workspace. The CLI package failed because `@designspec/figma`, `@designspec/style-dictionary`, and `@designspec/mdx` had no `dist/` (worktree was freshly reset to base commit `79f7e37`; only `@designspec/core/dist/` had been built during environment bootstrap). This blocked the first task commit even though only `@designspec/mdx` source was touched.
- **Fix:** Ran `pnpm --filter <pkg> build` for figma, style-dictionary, and mdx (mdx was needed because its dist is consumed by the CLI's e2e tests' typecheck). One-time per-worktree bootstrap; not a code change.
- **Files affected:** none (build artifacts only, not committed).
- **Verification:** `pnpm -r typecheck` exits 0 across all 5 packages; Task 1 commit then succeeded with the typecheck hook green.
- **Committed in:** N/A (env fix; same issue Plan 03 SUMMARY documents at the worktree level).

**2. [Rule 3 — Blocking] Plan 04's `SerializableIrSource` extension hasn't landed yet**

- **Found during:** Task 1 (writing source.ts).
- **Issue:** The plan's `<interfaces>` block specifies `irSource: SerializableIrSource`, and source.test.ts test 1 passes `{ fileId, fileVersion, designspecVersion }`. But Plan 04 (Wave 3 sibling) is what extends `SerializableIrSource` to include `designspecVersion`. Plan 04 has not been committed in this worktree — `SerializableIrSource` at base `79f7e37` only has `fileId` + `fileVersion`. Using it as-is would force the test inputs to be typed as `as any` or fail typecheck.
- **Fix:** Defined `RenderSourceIrSource extends SerializableIrSource { designspecVersion: string }` inside source.ts. Keeps the type import of `SerializableIrSource` (satisfies the plan acceptance criterion "imports type SerializableIrSource"), and adds `designspecVersion` locally. Plan 04 will widen `SerializableIrSource` in-place; this local widening becomes redundant but stays harmless (structural subtyping).
- **Files affected:** packages/mdx/src/body/source.ts (TSDoc + interface declaration only).
- **Verification:** `pnpm --filter @designspec/mdx typecheck` exits 0; tests pass with inline object literals; Plan 04 can adopt the wider `SerializableIrSource` and the import keeps resolving.
- **Committed in:** `be5c1ee` (Task 1 commit). Documented in source.ts TSDoc.

**3. [Rule 3 — Linter] Lint-staged stripped an inline eslint-disable comment in tokenGrouping.ts**

- **Found during:** Task 2 commit.
- **Issue:** I added `// eslint-disable-next-line style/array-element-newline` above the `GROUP_ORDER` const so the literal could stay on a single line (acceptance criterion required `['Color', 'Spacing', 'Typography', 'Border', 'Effect', 'Other']` as a literal substring). lint-staged ran during the commit hook and stripped the disable comment.
- **Fix:** None needed — the array literal remained on one line (eslint must have already been satisfied without the disable comment, since lint-staged did not reformat the array itself). Acceptance criterion `grep -F "['Color', 'Spacing', 'Typography', 'Border', 'Effect', 'Other']"` still matches.
- **Files affected:** packages/mdx/src/body/tokenGrouping.ts (cosmetic — comment line stripped).
- **Verification:** literal array still present on a single line; all 9 tokenGrouping tests still pass; typecheck clean.
- **Committed in:** `799ba77` (Task 2 commit; lint-staged's reformat was rolled into the same commit).

---

**Total deviations:** 3 auto-fixed (all Rule 3 — Blocking / Linter).
**Impact on plan:** None on the externally observable contract. Deviation 1 is identical to Plan 03's worktree-bootstrap finding (rolled forward). Deviation 2 is a deliberate plan-decoupling choice documented inline in source.ts; Plan 04 can absorb the widening at zero cost. Deviation 3 is a cosmetic lint-staged side-effect with no semantic change.

## Issues Encountered

- **Pre-existing test failure (NOT introduced by this plan):** `packages/mdx/tests/render.test.ts` test 12 (`snapshot match: single-button-without-notes`) still fails — same root cause as Plan 03's SUMMARY documents (Plan 03 added a `variants` block to the fixture, but the legacy `.mdx` golden lacks variants). Plan 06 will regenerate the goldens. Not in this plan's scope. All other 146 tests pass.

## User Setup Required

None — Plan 05 is pure internal-module work; no external services touched.

## Next Phase Readiness

- **Plan 06 (compose.ts / render.ts rewrite)** is unblocked. The three building blocks it will call are landed and exercised in isolation:
  - `import { renderSource } from './source.js'` — emits the 3-bullet block; compose.ts wraps with `## Source\n\n{block}`.
  - `import { groupTokens } from './tokenGrouping.js'` — partitions tokens; compose.ts iterates `Array.from(map.entries())` to emit `**{label}**` + bullets per group.
  - `import { renderSchematic } from './schematic.js'` — emits the XML-DSL body; compose.ts wraps with ` ```xml ` fence.
- **Plan 04 (frontmatter extensions + omit-empty)** can land in parallel without churning Plan 05. When Plan 04 widens `SerializableIrSource` to include `designspecVersion`, the local `RenderSourceIrSource` interface in source.ts becomes redundant; a follow-up cleanup commit can collapse it to use `SerializableIrSource` directly (no production behavior change).
- **No new external dependencies introduced.** Zero `package.json` changes.

## Self-Check: PASSED

Verified the claims in this Summary against disk and git:

**Files exist:**

- packages/mdx/src/body/source.ts: FOUND
- packages/mdx/src/body/tokenGrouping.ts: FOUND
- packages/mdx/src/body/schematic.ts: FOUND
- packages/mdx/tests/body/source.test.ts: FOUND (modified — 4 GREEN it cases)
- packages/mdx/tests/body/tokenGrouping.test.ts: FOUND (modified — 9 GREEN it cases)
- packages/mdx/tests/body/schematic.test.ts: FOUND (modified — 12 GREEN it cases)

**Commits exist in git log:**

- be5c1ee (Task 1: implement renderSource): FOUND
- 799ba77 (Task 2: implement groupTokens): FOUND
- 07fa2b9 (Task 3: implement renderSchematic): FOUND

**Acceptance criteria (per plan):**

- `pnpm --filter @designspec/mdx test source.test.ts` exits 0: PASS (4/4 GREEN).
- `pnpm --filter @designspec/mdx test tokenGrouping.test.ts` exits 0: PASS (9/9 GREEN).
- `pnpm --filter @designspec/mdx test schematic.test.ts` exits 0: PASS (12/12 GREEN).
- `pnpm --filter @designspec/mdx test public-surface.test.ts` exits 0: PASS (5/5 GREEN — no surface change per D8-46).
- `pnpm --filter @designspec/mdx typecheck` exits 0: PASS.
- `grep -rE 'console\.' packages/mdx/src/body/{schematic,tokenGrouping,source}.ts` returns no matches: PASS (D8-43 purity).
- `grep -c 'console' packages/mdx/src/body/{schematic,tokenGrouping,source}.ts` each returns 0: PASS.
- `grep -c 'Date.now' packages/mdx/src/body/{schematic,tokenGrouping,source}.ts` each returns 0: PASS.
- All three modules export the required named function (`renderSource`, `groupTokens`, `renderSchematic`): PASS (greps confirm).
- `tokenGrouping.ts` contains literal array `['Color', 'Spacing', 'Typography', 'Border', 'Effect', 'Other']`: PASS (single-line form, confirmed via `grep -F`).
- `tokenGrouping.ts` contains dispatch entries for color/colour/spacing/space/typography/font/text/radius/border/shadow/effect: PASS (11/11 entries grepped individually).
- `schematic.ts` contains escape logic for `|`, `<`, `>`, `&`, `"` characters: PASS (`/[|<>&]/.test(...)` + `.replaceAll('"', '&quot;')`).
- `schematic.ts` contains self-closing branch + children branch: PASS (`<${name}${attrs} />\n` self-close + `</${name}>\n` close-tag both present).
- `schematic.ts` contains 2-space indent literal for children: PASS (`` `  <Slot ... />` `` and `` `  <${leaf} />` `` template literals).
- `source.ts` imports `type { SerializableIrSource }`: PASS (`import type { SerializableIrSource } from '../frontmatter/stripForEmit.js'`).
- `source.ts` contains literal `schema v`: PASS (` schema v${schemaVersion}`).
- `source.ts` contains literal `Figma file`: PASS (`- Figma file \`${irSource.fileId}\` ...`).
- 3 modules NOT re-exported from `src/index.ts` (D8-46): PASS (`grep -E 'schematic|tokenGrouping|source' packages/mdx/src/index.ts` returns no matches).

---
*Phase: 08-mdx-emitter-rewrite*
*Plan: 05*
*Completed: 2026-05-11*
