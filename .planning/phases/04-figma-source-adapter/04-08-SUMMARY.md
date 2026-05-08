---
phase: 04-figma-source-adapter
plan: 08
subsystem: figma
tags: [normalizer, components, composition, tdd]
type: tdd
wave: 3
depends_on: [05, 06, 07]
requires:
  - "@designspec/figma normalizer/{props,slots,tokenRefs,names}.ts (Wave 2 outputs)"
  - "@designspec/figma extractor/components.ts (FigmaComponentNode tree-walker)"
  - "@designspec/figma client/types.ts (FigmaComponentNode, FigmaComponentMeta, GetFileResponse)"
  - "@designspec/core (Component, Issue, Logger, IR types)"
provides:
  - "normalizeComponent(node, parentSetKey, componentKeyToName, tokenIdLookup, componentMeta, log) → { component: Component, issues: Omit<Issue, 'source'>[] }"
affects:
  - "packages/figma/src/normalizer/components.ts (new)"
  - "Plan 09 (defaultNormalizer + figmaSource factory) — UNBLOCKED"
tech_stack:
  added: []
  patterns:
    - "Composer-with-issue-accumulator — single normalizer threads one issues[] through extractProps + extractSlots + extractTokenRefs (asymmetric APIs by design from Plan 06)."
    - "Pattern S5 (conditional-spread for optional IR fields) — `...(hasDescription ? { description } : {})` matches `packages/core/src/transforms/annotate.ts:76-80`."
    - "RED stub convention from Plan 04-07 — typecheck-clean stub that throws at runtime; keeps `pnpm -r typecheck` pre-commit hook green during the RED phase."
key_files:
  created:
    - "packages/figma/src/normalizer/components.ts"
    - "packages/figma/tests/normalizer/components.test.ts"
  modified: []
decisions:
  - "Followed Plan 04-07's RED-stub convention (typecheck-clean stub, throw at runtime) instead of leaving the import unresolved. The monorepo pre-commit hook runs `pnpm -r typecheck` and would block a commit with an unresolved module import; the stub matches the established pattern documented in Plan 04-07's SUMMARY decisions."
  - "`_parentSetKey` prefixed with underscore (unused-arg convention) — accepted in the signature for documentation only. Plan 09's defaultNormalizer consumes it as the discriminator for `groupVariantsHelper.match` after per-component normalization (D4-09 step 6)."
  - "Description guard uses `typeof description === 'string' && description.length > 0` — gates against the prototype-pollution surface for `componentMeta[componentNode.key]` (T-04-08-01) AND covers the empty-string omission case (Pattern S5)."
requirements_completed:
  - REQ-component-extract
metrics:
  duration: "~3 minutes"
  completed: "2026-05-08"
  tasks_completed: "2/2"
---

# Phase 04 Plan 08: normalizeComponent Composer Summary

**`normalizeComponent` composes Wave 2's extractProps + extractSlots + extractTokenRefs into a single per-component pass, emitting `{ component, issues }` with `variants: null` for Plan 09's defaultNormalizer to populate via `groupVariantsHelper`.**

## Performance

- **Duration:** ~3 min
- **Started:** 2026-05-08T05:46:38Z
- **Completed:** 2026-05-08T05:49:19Z
- **Tasks:** 2 (RED + GREEN)
- **Files created:** 2

## Accomplishments

- Per-component normalizer composing four Wave 2 outputs (props/slots/tokenRefs/names) into a single Component literal
- Verbatim description read from `response.components[node.key].description` (Pitfall 4 + D4-22) with Pattern S5 conditional-spread for empty values
- Issue accumulator threading — props mutates the caller-supplied array; slots returns its own tuple; tokenRefs mutates the array — all merged into a single `Omit<Issue, 'source'>[]` return
- `variants: null` placeholder for Plan 09's `groupVariantsHelper` step (D4-09 step 6)
- 6 tests covering: id/source/variants/notes; name normalization; verbatim description; empty-description omission; props+slots+tokensUsed composition; tokenRef resolution via idLookup
- Full figma project green: 11 test files, 62 tests, 0 failures

## Task Commits

Each task committed atomically:

1. **Task 1: RED — components normalizer test suite** — `900b8a4` (test)
2. **Task 2: GREEN — implement normalizeComponent** — `ce12e96` (feat)

_Plan metadata commit will follow this SUMMARY._

## Files Created

- `packages/figma/src/normalizer/components.ts` — `normalizeComponent` function (~75 lines including JSDoc)
- `packages/figma/tests/normalizer/components.test.ts` — 6-test integration suite (~120 lines)

## Function Signature

```typescript
export function normalizeComponent(
  componentNode: FigmaComponentNode,
  _parentSetKey: string | undefined,
  componentKeyToName: Map<string, string>,
  tokenIdLookup: Map<string, string>,
  componentMeta: Record<string, FigmaComponentMeta>,
  log: Logger,
): { component: Component, issues: Omit<Issue, 'source'>[] }
```

## Composition Order (D4-09 step 5)

1. `extractProps(node, componentKeyToName, issues)` → `Prop[]` (issues mutated in place; VARIANT/SLOT skipped)
2. `extractSlots(node, componentKeyToName, log)` → `{ slots, issues: slotIssues }` (own tuple; merged into accumulator)
3. `extractTokenRefs(node, tokenIdLookup, issues)` → `TokenReference[]` (issues mutated in place; recursive subtree walk)
4. Build `Component` literal:
   - `id = componentNode.key`
   - `name = normalizeComponentName(componentNode.name)` (strips trailing `=…`)
   - `description` via Pattern S5 conditional-spread (omitted when empty)
   - `source = { figmaKey, figmaName: componentNode.name, nodeId: componentNode.id }`
   - `props`, `slots`, `tokensUsed` from steps 1–3
   - `variants: null` (D4-09 step 6 — Plan 09 replaces via `groupVariantsHelper`)
   - `notes: []` (annotate transform populates user-side)

## Decisions Made

- **RED-stub convention** — wrote a typecheck-clean stub that throws at runtime so the pre-commit `pnpm -r typecheck` hook stays green during RED. Matches the pattern Plan 04-07 established.
- **`_parentSetKey` underscore prefix** — accepted but unused at this layer; signature documents it for the orchestrator. Plan 09's defaultNormalizer consumes it for variant-grouping discrimination per D4-09 step 6.
- **Description guard combines two purposes** — `typeof description === 'string' && description.length > 0` mitigates the prototype-pollution surface T-04-08-01 (any non-string return from a malicious `__proto__` lookup fails the gate) AND covers the Pattern S5 empty-string omission requirement.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Added typecheck-clean RED stub for `components.ts`**
- **Found during:** Task 1 commit (pre-commit `pnpm -r typecheck` hook failed)
- **Issue:** With the test file referencing `normalizeComponent` but the source module absent, the figma package's `tsc --noEmit` failed with `Cannot find module '../../src/normalizer/components.js'` — blocking the RED commit. The plan's RED phase implicitly assumed the test file alone could land but the project's pre-commit hook (lefthook → typecheck) gates that.
- **Fix:** Wrote a typecheck-clean RED stub at `packages/figma/src/normalizer/components.ts` that throws `Error('normalizeComponent: not implemented (RED stub — Plan 04-08 Task 2 implements)')` at runtime. This matches the convention Plan 04-07 documented in its SUMMARY decisions ("RED stubs throw at runtime but typecheck cleanly"). The Task 2 GREEN commit replaced the stub body with the real composition.
- **Files modified:** `packages/figma/src/normalizer/components.ts`
- **Verification:** `pnpm --filter @designspec/figma typecheck` exited 0; `pnpm --filter @designspec/figma test normalizer/components` exited 1 with all 6 tests failing on the runtime throw — RED state preserved.
- **Committed in:** `900b8a4` (folded into the Task 1 commit per the spirit of TDD RED)

**2. [Rule 1 — Bug] Annotated `find` callback parameter type**
- **Found during:** Task 1 commit (typecheck error TS7006: implicit `any`)
- **Issue:** `component.tokensUsed.find(r => ...)` in Test 6 inferred `r` as `any` because `Component.tokensUsed` is typed via the IR but Vitest's stricter inference flagged the lambda; `tsc --noEmit` failed.
- **Fix:** Annotated the parameter explicitly: `component.tokensUsed.find((r: TokenReference) => r.property === 'background')` and added `import type { TokenReference } from '@designspec/core'`. The behavior is unchanged.
- **Files modified:** `packages/figma/tests/normalizer/components.test.ts`
- **Verification:** `pnpm --filter @designspec/figma typecheck` exits 0.
- **Committed in:** `900b8a4` (Task 1 commit)

**3. [Cosmetic] lint-staged lowercased `Test N:` → `test N:` in `it()` titles**
- **Found during:** Task 1 commit (lint-staged → eslint --fix)
- **Issue:** Project ESLint config normalizes `it()` description capitalization. The plan's test names used `'Test 1: …'` etc.; the linter rewrote them to `'test 1: …'`.
- **Fix:** Accepted the linter rewrite — no behavioral impact, matches the rest of the figma test corpus (`tests/normalizer/slots.test.ts` uses lowercase `'test 1'`).
- **Files modified:** `packages/figma/tests/normalizer/components.test.ts`
- **Verification:** All 6 tests still discoverable by Vitest and reported correctly in the runner output.
- **Committed in:** `900b8a4` (Task 1 commit)

---

**Total deviations:** 3 (1 blocking auto-fix, 1 bug auto-fix, 1 cosmetic lint normalization)
**Impact on plan:** All auto-fixes are mechanical correctness fixes that align with the project's pre-commit hooks and existing conventions. No behavioral or scope changes to `normalizeComponent`.

## TDD Gate Compliance

- RED commit: `900b8a4` (test) — 6 failing tests confirmed via the runtime stub throw
- GREEN commit: `ce12e96` (feat) — all 6 tests pass; full figma project green
- REFACTOR: not needed (single composition pass; no duplication)

## Issues Encountered

None beyond the deviations documented above.

## Next Phase Readiness

- **Plan 09 (defaultNormalizer + figmaSource factory) — UNBLOCKED.** All Wave 2/3 normalizer pieces are now in place: tokens (Plan 04), names (Plan 05), props/slots (Plan 06), tokenRefs (Plan 07), components (Plan 08).
- Plan 09's `defaultNormalizer` will:
  1. Walk components via `extractComponentNodes` (Plan 05)
  2. For each component, call `normalizeComponent` (this plan)
  3. Group COMPONENT_SET children via `groupVariantsHelper` from `@designspec/core` (D4-09 step 6) — replacing `variants: null` with a `VariantMatrix`
  4. Stamp `source: 'source'` on every accumulated `Issue` (D4-29)
- No outstanding blockers or concerns.

## Self-Check: PASSED

Verified file presence and commit existence:
- FOUND: `packages/figma/src/normalizer/components.ts`
- FOUND: `packages/figma/tests/normalizer/components.test.ts`
- FOUND: commit `900b8a4` (RED)
- FOUND: commit `ce12e96` (GREEN)
- VERIFIED: `pnpm --filter @designspec/figma typecheck` exits 0
- VERIFIED: `pnpm --filter @designspec/figma test` — 11 files, 62 tests, all green

---
*Phase: 04-figma-source-adapter*
*Completed: 2026-05-08*
