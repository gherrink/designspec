---
phase: 06-style-dictionary-emitter
plan: 04
subsystem: emitter
tags: [style-dictionary, dtcg, token-mapping, alias-resolution, pure-function, tdd]

requires:
  - phase: 06-02
    provides: stripForEmit, SerializableIr, SerializableTokenCollection
  - phase: 06-03
    provides: sanitizeName, detectCollectionCollisions, layoutFor
provides:
  - mapTokens (Token IR → DTCG-shaped JSON files per (collection, mode))
  - MapTokensFile / MapTokensResult interfaces
  - Pure transformation contract (no FS / Date.now / env reads / mutation)
  - Cross-collection alias resolution via Map<TokenVariable.id, name>
  - Orphan-alias error path (raw {ref} preserved + error Issue emitted)
affects:
  - 06-05 (emitter writer step — consumes MapTokensResult.files to write SD source JSON)
  - 06-06 (determinism / round-trip integration)

tech-stack:
  added: []
  patterns:
    - "DTCG envelope per source file: { $value, $type[, $description] } (D6-08)"
    - "Alias resolution via Map<id, name> dot-path lookup (D6-10)"
    - "Pure-transform pattern: build cross-collection lookup once, then emit per (collection, mode)"
    - "Determinism via pre-sorted SerializableIr + declaration-order tree insertion"
    - "Anti-Tampering posture: orphan aliases preserve raw {ref} so SD fails loudly downstream"
    - "Type-only imports use `import type`; runtime imports use `.js` extension (NodeNext + verbatimModuleSyntax)"

key-files:
  created:
    - packages/style-dictionary/src/source-builder/mapTokens.ts
    - packages/style-dictionary/tests/source-builder/mapTokens.test.ts
  modified: []

key-decisions:
  - "DTCG `$type` mapping is explicit-switch, NOT `type.toLowerCase()`. RESEARCH.md showed `.toLowerCase()` for brevity, but that produces `'float'` for FLOAT — DTCG expects `'number'`. The plan-spec table (FLOAT → 'number') is authoritative; the implementation uses an exhaustive switch."
  - "RED gate uses a minimal stub mapTokens.ts (returns `{ files: [], issues: [] }`) so the workspace pre-commit `tsc --noEmit` hook passes during the RED commit. The stub naturally fails 10/13 assertions; tests 7 (empty IR), 11 (purity, since stub never mutates), and the constant-shape one of `files === []` happen to pass trivially. GREEN gate replaces the body and turns all 13 green."
  - "idToName lookup is built across ALL collections (cross-collection scope) so the aliasedTokens fixture's `color.semantic.background → color.brand.primary` resolves correctly even though the alias and target sit in distinct subtrees of the same collection (and the design supports cross-collection aliases per D6-10)."
  - "Orphan aliases write `{<rawRefId>}` as `$value` (NOT throw). Choice deliberate per D6-10 + threat-model anti-Tampering note: SD's reference resolver fails loudly at `buildAllPlatforms()` (caught by D6-13 try/catch) rather than silently producing broken CSS."
  - "Use `value === undefined` (NOT `!value`) when checking whether a variable is defined for a mode. `false` and `0` are valid literal token values per TokenValue's `string | number | boolean` and would be incorrectly skipped by truthy-checks."

patterns-established:
  - "Pure pipeline stage signature: `(serializableInput) => { files, issues }` (issues stamped with `source` by caller)"
  - "DTCG leaf factory: `encodeValue(value, $type, idToName, tokenName, issues) → { $value, $type }`; `$description` appended by caller after"
  - "Dot-path tree insertion via `insertAtDotPath(tree, path, leaf)` — splits on `.`, walks declaration order, mutates `tree`"

requirements-completed: [REQ-style-dictionary-wrap]

duration: 11min
completed: 2026-05-10
---

# Phase 06 Plan 04: mapTokens Summary

**Pure SerializableIr → DTCG-shaped JSON transformation via Map<id, name> alias resolution; orphan aliases emit error Issues and preserve the raw {ref} so SD fails loudly downstream.**

## Performance

- **Duration:** ~11 min
- **Started:** 2026-05-10T07:26:00Z
- **Completed:** 2026-05-10T07:37:25Z
- **Tasks:** 2 (TDD: RED + GREEN)
- **Files modified:** 2 (created)

## Accomplishments

- DTCG envelope contract implemented per D6-08: `{ $value, $type[, $description] }`, lowercased `$type` (`COLOR → color`, `FLOAT → number`, `STRING → string`, `BOOLEAN → boolean`).
- Alias resolution per D6-10: cross-collection `Map<TokenVariable.id, TokenVariable.name>` lookup produces dot-path syntax `{color.brand.primary}`.
- Orphan-alias error path: pushes a single `error` Issue with `location: { tokenName }` and writes the raw `{<refId>}` as `$value` so Style Dictionary's reference resolver surfaces the broken reference at `buildAllPlatforms()` time (D6-13 try/catch boundary).
- Determinism gate: two calls on `multiModeTokens` produce JSON.stringify-identical content. Achieved by relying on `stripForEmit`'s pre-sort (collections by name, variables by name, modes by id) plus declaration-order tree insertion.
- Purity gate: zero FS imports, zero `Date.now`/`process.env` reads in code; reference equality preserved on input arrays (test 11).
- Sparse-mode safety: variables that lack a value for a particular mode are silently skipped, no error Issue emitted.

## Task Commits

Each task was committed atomically per the TDD gate sequence:

1. **Task 1 (RED): Failing tests for DTCG envelope + alias resolution** — `731f36c` (`test(06-04): RED — mapTokens.test.ts failing assertions for DTCG envelope + alias resolution`)
2. **Task 2 (GREEN): Implement mapTokens** — `71edeba` (`feat(06-04): GREEN — implement mapTokens with DTCG envelope and alias resolution`)

**Plan metadata commit:** Pending (parent orchestrator commits SUMMARY + STATE updates after merging the worktree).

## Files Created/Modified

- `packages/style-dictionary/src/source-builder/mapTokens.ts` — Pure transformation. Exports `mapTokens`, `MapTokensFile`, `MapTokensResult`. Internal helpers: `dtcgTypeFor`, `encodeValue`, `insertAtDotPath`. ~145 LOC including doc comments.
- `packages/style-dictionary/tests/source-builder/mapTokens.test.ts` — 13 vitest cases covering literal envelope, `$type` lowercasing across all four IR types, single + cross-collection alias, orphan path, `$description` passthrough, empty IR, file count, relative-path shape, JSON-stringify determinism, purity (reference equality), partial-mode skip, and verbatim literal preservation. Uses `mapTokens(stripForEmit(ir))` composition throughout.

## Decisions Made

See frontmatter `key-decisions`. Highlights:

1. **Explicit switch for `$type` mapping** rather than the `type.toLowerCase()` shortcut shown in RESEARCH.md. RESEARCH's variant would emit `'float'` for FLOAT, which is not the DTCG token (DTCG uses `'number'`). The plan's lookup table (FLOAT → 'number') is the source of truth; the implementation matches the plan, not the research draft.
2. **`value === undefined` rather than `!value`** in the per-mode lookup, so falsy literals (`false`, `0`) are emitted correctly.
3. **Cross-collection idToName scope.** The alias-target lookup spans every collection's variables, not just the current collection's. This matches D6-10 (alias resolution at IR layer is global) and the `aliasedTokens` fixture (which technically lives in one collection but exercises cross-subtree lookup).

## Deviations from Plan

None — plan executed exactly as written. The plan's `interfaces` block, the `<action>` body in Task 2, and the test scaffolding all flowed through verbatim. The two deviations from the EXECUTOR CONTEXT note (which were pre-flagged warnings, not surprises) were applied as documented:

- Used `.js` extensions for runtime imports (NOT `.ts` as the plan's example sketch showed in some places). This matches what 06-02 / 06-03 already shipped and is required by the workspace's `verbatimModuleSyntax` + NodeNext configuration.
- Created a minimal RED-stub `mapTokens.ts` so the cross-package `tsc --noEmit` pre-commit hook passes during the RED commit (the documented RED-stub convention).

## Issues Encountered

- **First commit attempt blocked by pre-commit `tsc --noEmit`** because `@designspec/figma`, `@designspec/mdx`, and `@designspec/style-dictionary` had no `dist/` (the worktree starts without built packages). Resolved by running `pnpm --filter ... build` for the three packages, then re-running `git commit`. This is workspace setup, not a plan deviation. Subsequent commits passed cleanly because the `dist/` artifacts persist within the worktree.
- **`pnpm install` produced a non-zero exit on the `prepare` lifecycle** because `lefthook install` warned about `core.hooksPath` being set locally (the parent repo configures hooks centrally). Dependencies installed correctly anyway; the failure was post-install hook noise. Tests + typecheck ran fine.

## TDD Gate Compliance

`git log --oneline 731f36c^..71edeba`:
- `731f36c test(06-04): RED — ...` (RED gate ✔)
- `71edeba feat(06-04): GREEN — ...` (GREEN gate ✔)

REFACTOR not needed — implementation was simple enough to land cleanly in GREEN.

Per the MVP+TDD halt-and-report protocol, no gate trips occurred (this plan IS a TDD plan with a clean RED → GREEN sequence; the gate would only trip on missing RED).

## User Setup Required

None — pure transformation, no external services, no environment configuration.

## Next Phase Readiness

- `mapTokens` is ready to be consumed by the next emitter pipeline stage (writer step) which serializes `MapTokensResult.files` to disk.
- The function pairs naturally with `layoutFor` (06-03): both produce `relativePath` strings that the writer can use to materialize `<sourceDir>/<relativePath>` files. They share the `sanitizeName` invariant.
- Determinism contract (D6-12) is now established for the in-memory representation. The end-to-end byte-deterministic gate still depends on `JSON.stringify` ordering and writer behavior — those land in subsequent plans.
- No blockers; full style-dictionary suite (54 tests, 5 files) green, typecheck clean.

## Self-Check: PASSED

- `packages/style-dictionary/src/source-builder/mapTokens.ts` — FOUND
- `packages/style-dictionary/tests/source-builder/mapTokens.test.ts` — FOUND
- Commit `731f36c` (RED) — FOUND
- Commit `71edeba` (GREEN) — FOUND
- All 13 mapTokens tests pass; full style-dictionary suite (54 tests) passes; typecheck clean.

---
*Phase: 06-style-dictionary-emitter*
*Plan: 04*
*Completed: 2026-05-10*
