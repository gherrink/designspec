---
phase: 03-pipeline-built-in-transforms
plan: "03"
subsystem: core/transforms
tags: [tdd, filter, transform, cleanup, alias-warn, ir]
dependency_graph:
  requires:
    - 03-01 (runPipeline runner — provides Transform/TransformContext types)
    - 03-02 (test infrastructure — provides makeTransformCtx, fixtures)
  provides:
    - filter transform factory at packages/core/src/transforms/filter.ts
  affects:
    - packages/core/src/transforms/ (new directory created)
    - packages/core/tests/transforms/ (new directory created)
tech_stack:
  added: []
  patterns:
    - TDD RED/GREEN cycle (test first, implementation second)
    - Pattern 5 ref-preservation (mapComponents for unchanged-branch identity)
    - Issue helpers warn/info (no Issue literals per D3-27)
    - Array.filter + spread for length-changing removal (mapComponents/mapTokens preserve length)
key_files:
  created:
    - packages/core/src/transforms/filter.ts
    - packages/core/tests/transforms/filter.test.ts
  modified: []
decisions:
  - "Used mapComponents for cleanup pass to preserve ref-preservation invariant on surviving components; skipped mapComponents entirely when neither branch changed"
  - "Token alias warn check walks cleaned.tokens after filtering (step 5), not pre-filter ir.tokens, so it only fires for surviving tokens with dangling refs"
  - "droppedTokenIds (by id) used for alias check (D3-13: alias.ref is by TokenVariable.id); droppedTokenNames (by name) used for tokensUsed cleanup (TokenReference.tokenName is dot-path name)"
metrics:
  duration: "~3 minutes"
  completed: "2026-05-07T16:13:22Z"
  tasks_completed: 2
  files_created: 2
  files_modified: 0
---

# Phase 03 Plan 03: filter Transform Summary

Shipped `transforms.filter` per D3-10 through D3-13: predicate-based component/token inclusion filter with dangling-reference cleanup and alias-warn.

## One-liner

`filter(opts: FilterOpts): Transform` — predicate-based IR filter with D3-11 reference cleanup (allowedComponents, preferredComponents, tokensUsed) and D3-13 alias dangling-ref warn, no auto-fix.

## What Was Built

### filter signature shipped

```typescript
export interface FilterOpts {
  components?: (c: Component) => boolean
  tokens?: (t: TokenVariable) => boolean
}

export function filter(opts: FilterOpts): Transform
```

The returned `Transform` is `(ir: Ir, ctx: TransformContext) => Ir`.

### Behaviors implemented

| Spec | Description | Tests |
|------|-------------|-------|
| D3-10 | Keeps entries whose predicate returns true; identity when predicate absent | Tests 1, 2, 6, 9, 10 |
| D3-11 | Cleans Prop.allowedComponents, Slot.preferredComponents, tokensUsed[] for dropped refs | Tests 3, 4, 5 |
| D3-12 | Each cleanup emits `info` Issue via ctx.report | Tests 3, 4, 5, 8 |
| D3-13 | Token alias dangling-ref emits `warn` Issue, no auto-fix | Test 7 |
| D3-27 | Issues via `info`/`warn` helpers only; no Issue literals | All tests (implicit) |
| D3-28 | No `console.*` calls | Verified by grep |
| Pattern 5 | Ref-preservation: unchanged branch returned by reference | Test 6 |

### Test count: 10 acceptance tests

1. Identity (empty opts) — D3-10
2. Component predicate keeps matching components — D3-10
3. Cleanup of Prop.allowedComponents + info Issue — D3-11/D3-12
4. Cleanup of Slot.preferredComponents + info Issue — D3-11/D3-12
5. Cleanup of tokensUsed[] + info Issue — D3-11/D3-12
6. Ref-preservation when only tokens predicate supplied and no cleanup needed — D3-27/Pattern 5
7. Token alias dangling-ref warn without auto-fix — D3-13
8. All Issues have source: 'transform' (stamped by makeTransformCtx) — D3-12
9. tokensUsed untouched for tokens that pass predicate (sanity) — D3-10
10. Empty IR returns empty IR with no issues — D3-10

## RED/GREEN Commit Pair

| Phase | Commit | Message |
|-------|--------|---------|
| RED | `8341568` | `test(03-03): add failing filter acceptance suite (RED)` |
| GREEN | `00bc6d0` | `feat(03-03): implement filter transform with cleanup and alias-warn (GREEN)` |

## TDD Gate Compliance

- RED gate: `test(03-03)` commit `8341568` exists — confirmed FAIL with "Cannot find module filter.js"
- GREEN gate: `feat(03-03)` commit `00bc6d0` exists — all 10 tests PASS

## Deviations from Plan

None - plan executed exactly as written.

The implementation follows the plan's provided code structure verbatim, including:
- The exact `FilterOpts` interface definition
- The 5-step logic flow (drop tokens, drop components, build intermediate, cleanup pass, alias check)
- Identical `mapComponents`-based cleanup structure
- Same import pattern (type-only `.ts` specifiers, runtime `.js` specifiers)

## Known Stubs

None. The filter transform is fully wired. No placeholder data, hardcoded values, or TODO markers.

## Threat Surface Scan

No new network endpoints, auth paths, file access patterns, or schema changes introduced. The filter transform is a pure synchronous function `(ir, ctx) => ir` with no I/O or trust boundary crossings. T-03-07 (cleanup correctness) and T-03-08 (alias dangling disclosure) are mitigated by Tests 3-7.

## Self-Check: PASSED

| Item | Status |
|------|--------|
| `packages/core/src/transforms/filter.ts` | FOUND |
| `packages/core/tests/transforms/filter.test.ts` | FOUND |
| `03-03-SUMMARY.md` | FOUND |
| RED commit `8341568` | FOUND |
| GREEN commit `00bc6d0` | FOUND |
| 10 tests passing | VERIFIED |
