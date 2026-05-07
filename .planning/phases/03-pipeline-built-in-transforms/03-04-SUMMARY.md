---
phase: 03-pipeline-built-in-transforms
plan: 04
subsystem: pipeline
tags: [typescript, transforms, rename, ir, vitest, tdd]

requires:
  - phase: 03-pipeline-built-in-transforms
    provides: plan-02 (filter transform, mapComponents/mapTokens helpers, singleButton fixture with IconStar/IconArrow)

provides:
  - rename transform factory at packages/core/src/transforms/rename.ts
  - C3 acceptance test suite (12 tests) at packages/core/tests/transforms/rename.test.ts

affects:
  - 03-07 (barrel — rename must be wired into index exports)
  - any plan that uses transforms.rename in config examples

tech-stack:
  added: []
  patterns:
    - "Map<old, new> built once per entry — prevents non-idempotent mapper compounding"
    - "Two-pass: components pass (name + allowedComponents + preferredComponents + tokensUsed), then tokens pass (TokenVariable.name only)"
    - "TokenValue.alias.ref NEVER touched — alias resolves by id, not name"
    - "Collision detection via newToOld Map — emits warn, still applies rename"

key-files:
  created:
    - packages/core/src/transforms/rename.ts
    - packages/core/tests/transforms/rename.test.ts
  modified: []

key-decisions:
  - "alias.ref is by TokenVariable.id (not name) — NOT rewritten in rename pass (D3-16, types.ts:65 comment)"
  - "Mapper called once per entry via Map lookup — handles non-idempotent mappers safely (D3-17)"
  - "Collision warns but still applies rename — last-writer-wins would be surprising (D3-17)"
  - "Dangling refs in allowedComponents left untouched — cleanup belongs to filter transform (D3-18)"

patterns-established:
  - "Pattern: build Map<old,new> from mapper before walking IR — safe for non-idempotent user mappers"

requirements-completed:
  - REQ-pipeline-transforms

duration: 15min
completed: 2026-05-07
---

# Phase 03 Plan 04: rename Transform Summary

**`transforms.rename` factory shipping ref-update propagation: Component.name, Prop.allowedComponents, Slot.preferredComponents, TokenVariable.name, TokenReference.tokenName rewritten in lockstep; alias.ref untouched; collisions emit warn**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-05-07T00:00:00Z
- **Completed:** 2026-05-07T00:00:00Z
- **Tasks:** 2 (TDD RED + GREEN) + 1 style fix
- **Files modified:** 2

## Accomplishments

- `rename(opts: RenameOpts): Transform` factory implemented per D3-14 through D3-18
- Ref-update propagation: renaming a Component also updates all `allowedComponents`/`preferredComponents` references in the same pass
- Token rename propagates to `TokenReference.tokenName` across all components' `tokensUsed[]`
- `TokenValue.alias.ref` correctly left untouched (alias is by `TokenVariable.id`, not name)
- Non-idempotent mapper safety via single `Map<old, new>` build before walking IR
- Collision detection emits `warn` Issue when two old names map to same new name; rename still applied
- 12 tests cover all D3-14 through D3-18 acceptance criteria (TDD RED → GREEN)

## Rename Signature Shipped

```typescript
export interface RenameOpts {
  components?: (name: string) => string
  tokens?: (path: string) => string
}

export function rename(opts: RenameOpts): Transform
```

## D3-XX Decisions Exercised by Tests

| Test | Decision |
|------|----------|
| no-op on empty opts | D3-14 (optional mappers) |
| Component.name rename | D3-14 |
| Prop.allowedComponents rewrite | D3-15 |
| Slot.preferredComponents rewrite | D3-15 |
| TokenVariable.name rename | D3-14 |
| TokenReference.tokenName rewrite | D3-16 |
| alias.ref NOT rewritten | D3-16, D3-13 |
| collision → warn | D3-17 |
| dangling refs untouched | D3-18 |
| identity mapper = no-op | D3-14 |
| mapper called once per entry | D3-17 |
| token ref preserved by reference | Pattern 5 / D3-17 |

## Task Commits

Each task was committed atomically:

1. **Task 1: RED — write failing test suite** - `a6f22b1` (test)
2. **Task 2: GREEN — implement rename** - `dbe3bf1` (feat)
3. **Style fix — lint issues auto/manual fixed** - `f0de227` (style)

## Files Created/Modified

- `packages/core/src/transforms/rename.ts` — `rename` factory + `RenameOpts` interface; no barrel (Plan 07)
- `packages/core/tests/transforms/rename.test.ts` — 12-test C3 acceptance suite

## Decisions Made

- `TokenValue.alias.ref` is NOT rewritten because it references `TokenVariable.id`, not `name` (D3-16, `src/ir/types.ts:65` inline comment). This is a correctness invariant — rewriting it would break alias resolution.
- Map built once per mapper run (D3-17) — prevents non-idempotent mapper compounding (e.g. `name => name + '_v2'` called multiple times would compound).
- Collision `warn` + continue (not error + halt) — renames applied, user can audit via `validate` in Phase 7.
- Dangling refs in `Prop.allowedComponents` left untouched per D3-18 — `filter` is responsible for cleanup.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Style] Applied lint auto-fix and manual style corrections**
- **Found during:** Post-GREEN verification
- **Issue:** `@antfu/eslint-config` rules flagged style/indent, antfu/if-newline, style/no-mixed-operators, ts/no-non-null-asserted-optional-chain, and style/max-statements-per-line in both new files
- **Fix:** `eslint --fix` for auto-fixable issues; manual fixes for mixed-operator parenthesisation, optional-chain non-null assertion, and multi-statement line split
- **Files modified:** `src/transforms/rename.ts`, `tests/transforms/rename.test.ts`
- **Verification:** `pnpm exec eslint src/transforms/rename.ts tests/transforms/rename.test.ts` — No issues found; all 12 tests still pass
- **Committed in:** `f0de227` (style(03-04) commit)

Note: `runner.test.ts` has 10 pre-existing lint errors (style/max-statements-per-line, perfectionist/sort-imports, unused-imports). These are out of scope for Plan 03-04 and logged here for awareness.

---

**Total deviations:** 1 auto-fixed (Rule 1 — style compliance)
**Impact on plan:** Lint fixes do not change logic or test behavior. All 12 tests remain GREEN.

## Issues Encountered

None beyond the expected RED→GREEN TDD flow and lint cleanup.

## Next Phase Readiness

- `rename` transform is complete and tested; ready for Plan 07 to wire it into the barrel export
- Does NOT appear in any barrel yet — Plan 07's job
- Ref-update pattern established: build Map once from mapper, walk IR once per affected branch

---
*Phase: 03-pipeline-built-in-transforms*
*Completed: 2026-05-07*
