---
phase: 06-style-dictionary-emitter
plan: 03
subsystem: emitter
tags: [style-dictionary, layout, sanitization, collision-detection, dtcg, pure-functions]

# Dependency graph
requires:
  - phase: 06-style-dictionary-emitter
    provides: "Wave 0 (06-01): style-dictionary@^5.4.0 dep, IR fixtures, silentLogger helper"
  - phase: 06-style-dictionary-emitter
    provides: "Wave 1 sibling (06-02): SerializableIr type from src/source-builder/strip.ts"
provides:
  - "sanitizeName(name): replaces [\\W_]+ with `-`, no case-folding, trims hyphens"
  - "detectCollectionCollisions(names): Map<sanitized, originals[]> for groups of 2+ AND for empty-string sanitizations"
  - "layoutFor(strippedIr): one LayoutEntry per (collection, mode) → relativePath '<sanitize(collection)>/<sanitize(mode)>.json'"
  - "LayoutEntry / LayoutResult interfaces"
affects: [06-04 (mapTokens.ts uses LayoutEntry to write JSON), 06-06 (emitter.ts composes layoutFor + writer), 06-07 (tests), Phase 7 CLI (consumes EmitResult.issues from collision errors)]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "RED-stub pattern: typecheck-clean throwing-body stubs in src/ to keep `pnpm -r typecheck` (pre-commit hook) green during the RED phase of TDD"
    - "Cross-wave dependency stub: minimal type-only stand-in (.ts file) for parallel-wave deliverables, conflict-resolved at orchestrator merge"

key-files:
  created:
    - "packages/style-dictionary/src/source-builder/layout.ts"
    - "packages/style-dictionary/tests/source-builder/layout.test.ts"
    - "packages/style-dictionary/src/source-builder/strip.ts (cross-wave stub; will be superseded by 06-02's full file at merge)"
  modified: []

key-decisions:
  - "sanitizeName preserves Figma's `Light` / `Dark` mode-name casing (NO case-folding; D6-07) — this is the structural difference from Phase 5's toKebabCase"
  - "Single-name empty-sanitization (e.g. ['___']) is itself a collision-worthy condition — added to detectCollectionCollisions even though the cardinal collision rule is groups of 2+"
  - "relativePath uses POSIX forward slash (per RESEARCH Pitfall 5: SD's `globSync({posix: true})` consumes forward slashes); callers concatenate via `path.join` for OS-native write paths"
  - "Mode-name collisions across the same collection are impossible at the IR level (modes have unique IDs scoped per-collection), so layoutFor only handles the single-mode-empty-sanitization case (skip with error Issue)"

patterns-established:
  - "Pure function module under src/source-builder/: zero FS, zero env reads, zero Date.now — verified by absence in source"
  - "Issue construction: import { error } from '@designspec/core'; caller stamps `source: 'emitter'` (D6-15)"
  - "Type-import + .js runtime convention: `import type { SerializableIr } from './strip.js'` (verbatimModuleSyntax + module: NodeNext, the `.js` extension survives erasure)"

requirements-completed: [REQ-style-dictionary-wrap]

# Metrics
duration: ~7min
completed: 2026-05-10
---

# Phase 6 Plan 03: Layout — Sanitization + Collision Detection Summary

**Three pure functions for SD source-JSON layout: `sanitizeName` (no case-folding), `detectCollectionCollisions` (groups + empty-string), `layoutFor` (per-(collection,mode) LayoutEntry with POSIX relativePath).**

## Performance

- **Duration:** ~7 min (RED commit → GREEN commit, wall clock)
- **Started:** 2026-05-10T07:20:11Z (chore stub commit)
- **Completed:** 2026-05-10T07:27:50Z (verification sweep)
- **Tasks:** 2 (RED + GREEN)
- **Files created:** 3 (test, stub strip, layout.ts)

## Accomplishments

- `sanitizeName` matches all 8 it.each cases + 2 explicit (case-preservation, non-ASCII)
- `detectCollectionCollisions` covers 7 cases including the critical empty-string-sanitization edge
- `layoutFor` produces 2-entry LayoutResult on the multi-mode-tokens fixture (color/Light.json + color/Dark.json) with zero issues; emits per-collider error Issues + skips both colliding collections; emits per-mode error Issue for empty-sanitized modes; handles empty IR cleanly
- Pre-commit hook compatibility: RED gate enforced via typecheck-clean throwing-body stub (matches Phase 4 / 5 / 06-02 convention)

## Task Commits

1. **Task 0 (deviation): SerializableIr stub for parallel-wave dep** — `10ff746` (chore)
2. **Task 1 (RED): layout.test.ts failing assertions + RED stub for layout.ts** — `596342d` (test)
3. **Task 2 (GREEN): implement sanitizeName + detectCollectionCollisions + layoutFor** — `51a2458` (feat)

## Files Created/Modified

- `packages/style-dictionary/src/source-builder/layout.ts` — three pure functions (`sanitizeName`, `detectCollectionCollisions`, `layoutFor`) + `LayoutEntry` / `LayoutResult` interfaces. ~129 LoC.
- `packages/style-dictionary/tests/source-builder/layout.test.ts` — 22 test assertions (8 sanitize it.each + 2 explicit, 7 collision cases, 5 layoutFor cases). ~240 LoC.
- `packages/style-dictionary/src/source-builder/strip.ts` — minimal `SerializableIr` / `SerializableIrSource` / `SerializableTokenCollection` type-only stub for the cross-wave dependency on Plan 06-02. The orchestrator's merge of the 06-02 worktree will supersede this stub with 06-02's full implementation (which adds `stripForEmit` and an `Ir` import). 06-02 has already committed its version (`da641ba` on its worktree branch), and the type surfaces match — merge resolution is trivial.

## Decisions Made

- **NO case-folding** in `sanitizeName` (D6-07) — preserves `Light` / `Dark` casing from Figma, which is essential for the round-trip-through-SD verification (the user's `defaultSdConfig` filter uses `endsWith('Light.json')`).
- **Single empty-sanitization is collision-worthy** — `detectCollectionCollisions(['___'])` returns `Map{'' → ['___']}` (length-1 group). The plan's GREEN reference code includes this branch (`else if (sanitized === '') collisions.set(...)`) and a dedicated test case asserts it. Without this, `layoutFor` would write a JSON file at `/Light.json` (no collection sub-dir), which is unrecoverable.
- **`relativePath` uses forward slashes** even on Windows — RESEARCH Pitfall 5 documents that SD's `globSync({posix: true})` consumes POSIX paths. Callers will use `path.join(sourceDir, relativePath)` to derive OS-native write paths, but the SD config's `source` glob always sees POSIX.
- **Mode-name uniqueness within a collection is an IR-level invariant** (per Phase 4's `normalizeTokens` behavior), so `layoutFor` does NOT need cross-mode collision detection within the same collection — only empty-mode-sanitization handling. Documented in test case "skips a single mode whose sanitized name is empty".

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Cross-wave dependency: Plan 06-02's `src/source-builder/strip.ts` does not exist in this worktree**
- **Found during:** Task 1 setup (before writing tests)
- **Issue:** This worktree was branched from `main`, which has Wave 0 (06-01) only. Plans 06-02, 06-03, 06-05 all run in parallel as Wave 1 in separate worktrees. My Plan 06-03 imports `SerializableIr` from `./strip.ts` (Plan 06-02's deliverable) — without that file, both `tsc --noEmit` (pre-commit hook) and `vitest` fail at module-resolution time, blocking even the RED commit.
- **Fix:** Created a minimal type-only stub at `packages/style-dictionary/src/source-builder/strip.ts` exposing only the `SerializableIr` / `SerializableIrSource` / `SerializableTokenCollection` interfaces — the type surface 06-03 consumes. The 06-02 worktree (commit `da641ba`) already has its full version of `strip.ts` (with the `stripForEmit` runtime export); when the orchestrator merges the parallel-wave worktrees, 06-02's version supersedes my stub with no semantic conflict (my types match 06-02's exactly because both follow the same plan spec).
- **Files modified:** `packages/style-dictionary/src/source-builder/strip.ts` (created)
- **Verification:** `tsc --noEmit` passes; the test file's `import type { SerializableIr } from '../../src/source-builder/strip.ts'` resolves cleanly.
- **Committed in:** `10ff746`

**2. [Rule 3 - Blocking] Plan instructs `.ts` extensions on internal RUNTIME imports — violates project's `verbatimModuleSyntax + module: NodeNext` convention**
- **Found during:** Task 1 (writing the test file)
- **Issue:** Plan task 1's import block specifies `import { sanitizeName, ... } from '../../src/source-builder/layout.ts'`. Under `verbatimModuleSyntax: true` + `module: NodeNext` (the project's tsconfig.base.json), TypeScript rejects `.ts` extensions on RUNTIME imports unless `allowImportingTsExtensions: true` is set (which it is NOT). Established convention (Phase 4 and Phase 5 — e.g. `packages/mdx/tests/frontmatter/stripForEmit.test.ts:3` uses `from '../../src/frontmatter/stripForEmit.js'`) is `.js` for runtime imports; `.ts` only for type-only imports (which get erased). The 06-02 worktree applied the same Rule 3 fix — see commit `da641ba`'s message.
- **Fix:** Changed the test file's runtime imports of `layout.ts` and `multi-mode-tokens.ts` to `.js`. Kept `import type { SerializableIr } from '../../src/source-builder/strip.ts'` (type-only imports survive `.ts` because they're erased by `verbatimModuleSyntax`). Also changed `layout.ts`'s `import type { SerializableIr } from './strip.ts'` to `'./strip.js'` for consistency.
- **Files modified:** `packages/style-dictionary/tests/source-builder/layout.test.ts`, `packages/style-dictionary/src/source-builder/layout.ts`
- **Verification:** `tsc --noEmit` exits 0; lint clean.
- **Committed in:** `596342d` (folded into RED commit)

**3. [Rule 3 - Blocking] Pre-commit hook runs `pnpm -r typecheck` — bare RED test (without a stub) fails the hook**
- **Found during:** Task 1 first commit attempt
- **Issue:** The repo's lefthook pre-commit hook runs `pnpm -r typecheck` across the whole workspace. A bare RED test that imports a non-existent `layout.ts` produces a TS2307 ("Cannot find module") error at commit time, blocking the commit. The plan's RED gate semantics (test fails because target file doesn't exist) is incompatible with this hook.
- **Fix:** Adopted the Phase 4 / 5 / 06-02 RED-stub convention: created `src/source-builder/layout.ts` with typecheck-clean function bodies that throw at runtime (`throw new Error('not implemented (RED stub ...)')`). This keeps the pre-commit `pnpm -r typecheck` green while every test still fails at vitest time with the expected runtime error. Folded the stub into the same commit as the test file. Confirmed pattern matches 06-02's commit `da641ba` (which uses the identical stub pattern for `stripForEmit`).
- **Files modified:** `packages/style-dictionary/src/source-builder/layout.ts` (created with throwing stubs)
- **Verification:** Pre-commit `pnpm -r typecheck` passes; `pnpm test tests/source-builder/layout.test.ts` shows 22 failures with messages like `"layoutFor: not implemented (RED stub — Plan 06-03 Task 2 implements)"` — i.e., the right RED reason.
- **Committed in:** `596342d`

---

**Total deviations:** 3 auto-fixed (all Rule 3 — Blocking). All three are pre-existing project conventions or cross-wave-coordination concerns that the plan author did not pre-empt; none are scope creep. The 06-02 worktree applied the same fixes for the same reasons.

**Impact on plan:** Plan executed exactly as specified semantically — all 22 documented test cases pass against the implementation that matches the plan's reference code byte-for-byte (modulo `'./strip.ts'` → `'./strip.js'` import). The only added artifact is the cross-wave `strip.ts` stub, which the orchestrator's merge step will resolve.

## Issues Encountered

- **Workspace not built in fresh worktree** — `pnpm -r typecheck` initially failed because `@designspec/core`'s `dist/` did not exist in this worktree. Resolved by running `pnpm -r build` once to bootstrap the workspace's package boundaries (resolved via `package.json#exports` types-first paths). This is a worktree-bootstrap concern, not a plan deviation; not surfaced as a Rule 3 deviation in commits.
- **lint autofixes during commit** — initial GREEN had two style autofixable lint errors (`perfectionist/sort-imports` ordering of `Issue` vs `SerializableIr` type imports; `style/quotes` requiring single quotes inside the template literal's `'\', \''` separator). Applied fixes manually before re-committing — clean GREEN commit, no follow-up.

## User Setup Required

None — pure functions; no external service configuration.

## Next Phase Readiness

- **06-04 (mapTokens.ts)** consumes `LayoutEntry` (specifically `relativePath`, `collectionId`, `modeId`) to know which JSON file to emit each token under. Ready.
- **06-06 (emitter.ts)** composes `layoutFor(strippedIr)` → for each entry, write the JSON. Issues from `LayoutResult.issues` get stamped `source: 'emitter'` and forwarded into `EmitResult.issues`. Ready.
- **Cross-wave merge:** orchestrator must resolve the dual `strip.ts` (06-02's full version + my stub) — 06-02's version supersedes mine. No code conflict; my stub is a strict subset of 06-02's type surface, and 06-02 also provides the runtime `stripForEmit` function that I omitted. Merge `--theirs` for 06-02's `strip.ts` is the cleanest resolution.

## Self-Check: PASSED

**Created files:**
- `packages/style-dictionary/src/source-builder/layout.ts` — FOUND
- `packages/style-dictionary/tests/source-builder/layout.test.ts` — FOUND
- `packages/style-dictionary/src/source-builder/strip.ts` — FOUND (cross-wave stub)
- `.planning/phases/06-style-dictionary-emitter/06-03-SUMMARY.md` — FOUND (this file)

**Commits:**
- `10ff746` chore(06-03): add minimal SerializableIr stub for parallel-wave dep — FOUND in `git log`
- `596342d` test(06-03): RED — layout.test.ts failing assertions for sanitizeName + buildLayout — FOUND
- `51a2458` feat(06-03): GREEN — implement sanitizeName, detectCollectionCollisions, layoutFor — FOUND

**Verification gates:**
- `pnpm --filter @designspec/style-dictionary test tests/source-builder/layout.test.ts` → 22/22 pass
- `pnpm --filter @designspec/style-dictionary typecheck` → exit 0
- `pnpm exec eslint <files>` → No issues found

**Acceptance-criteria greps (per plan):**
- `grep -q "export function sanitizeName"` → exit 0
- `grep -q "export function detectCollectionCollisions"` → exit 0
- `grep -q "export function layoutFor"` → exit 0
- `grep -q "import { error } from '@designspec/core'"` → exit 0
- `grep -E "console\.(log|error|warn|info)"` (excluding comments) → 0 hits
- `grep -E "toLowerCase|toUpperCase"` → 0 hits (no case-folding per D6-07)

---
*Phase: 06-style-dictionary-emitter*
*Plan: 03*
*Completed: 2026-05-10*
