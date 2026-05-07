---
phase: 03-pipeline-built-in-transforms
plan: "06"
subsystem: transforms
tags:
  - annotate
  - built-in-transforms
  - pipeline
  - tdd
dependency_graph:
  requires:
    - 03-02  # mapComponents helper, IR helpers
    - 03-03  # pipeline runner and TransformContext
  provides:
    - annotate transform factory
    - AnnotateOpts interface
  affects:
    - packages/core/src/transforms/annotate.ts
    - packages/core/tests/transforms/annotate.test.ts
tech_stack:
  added: []
  patterns:
    - TDD RED/GREEN cycle (D3-30)
    - mapComponents for tokens-branch-preserving IR mutation (Pattern 5)
    - info() helper for unmatched-key reporting (no console.*)
key_files:
  created:
    - packages/core/src/transforms/annotate.ts
    - packages/core/tests/transforms/annotate.test.ts
  modified: []
decisions:
  - annotate routes slot hints through existing Component.notes[] channel (D3-24) — no new IR fields
  - unmatched keys emit info Issues sorted alphabetically for deterministic output (D3-25)
  - deduplication uses exact-match Set comparison; run-twice idempotent (D3-23)
metrics:
  duration: "3 minutes"
  completed: "2026-05-07T16:14:01Z"
  tasks_completed: 2
  files_created: 2
  files_modified: 0
---

# Phase 03 Plan 06: annotate Transform — Summary

Shipped `transforms.annotate` per D3-23 through D3-26. The factory takes `AnnotateOpts = { components: Record<componentName, { description?, slotHints? }> }` and augments matched IR components by name using `mapComponents` (preserving the tokens branch by reference), with `info` Issues for unmatched keys and exact-match deduplication of note strings.

## What Was Built

### annotate Signature

```typescript
export interface AnnotateOpts {
  components: Record<string, { description?: string, slotHints?: Record<string, string> }>
}

export function annotate(opts: AnnotateOpts): Transform
```

- `description` overrides `Component.description` when supplied (D3-23)
- `slotHints: Record<slotName, hintString>` appends `"<slotName>: <hint>"` strings to `Component.notes[]` (D3-23)
- Existing notes preserved; new entries appended and deduplicated by exact-match string (D3-23)
- Unmatched annotation keys emit `info` Issue: `"annotate: no component matched name '<name>'"` (D3-25)
- Uses `mapComponents` helper — tokens branch preserved by reference, Pattern 5 invariant (D3-27)
- No new IR fields — slot hints route through existing `Component.notes[]` (D3-24)
- Does NOT operate on tokens in v1 (D3-26)
- No `console.*` calls — only `info()` helper used (D3-27, D3-28)

### Test Coverage (12 tests, all GREEN)

| # | Test | Decision |
|---|------|---------|
| 1 | empty `components: {}` is a no-op | D3-23 |
| 2 | description override replaces Component.description | D3-23 |
| 3 | slotHints appends `"<slotName>: <hint>"` to notes | D3-23 |
| 4 | existing notes preserved; new entries appended | D3-23 |
| 5 | deduplication by exact-match string (run-twice idempotent) | D3-23 |
| 6 | unmatched annotation key emits `info` Issue | D3-25 |
| 7 | matched-key with no description/slotHints is a silent no-op | D3-23 |
| 8 | tokens branch preserved by reference (Pattern 5) | D3-27 / D2-19 |
| 9 | content preserved when no annotation matches (mapComponents walks IR) | D3-27 |
| 10 | only-description does NOT add notes | D3-23 |
| 11 | only-slotHints does NOT change description | D3-23 |
| 12 | empty IR + annotations all become unmatched info Issues | D3-25 |

## TDD Gate Compliance

RED gate: commit `7831fe8` — `test(03-06): add failing annotate acceptance suite (RED)`
GREEN gate: commit `35d3ad8` — `feat(03-06): implement annotate (GREEN)`

Both gates present in correct order.

## Commits

| Commit | Type | Description |
|--------|------|-------------|
| 7831fe8 | RED | `test(03-06): add failing annotate acceptance suite (RED)` |
| 35d3ad8 | GREEN | `feat(03-06): implement annotate (GREEN)` |
| 6896e59 | fix | `fix(03-06): antfu/if-newline lint in annotate.ts` |
| d4bc479 | fix | `fix(03-06): lint fixes in annotate.test.ts` |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] antfu/if-newline lint violations in annotate.ts**
- **Found during:** Task 2 GREEN verification (`pnpm exec eslint`)
- **Issue:** Three single-statement `if` bodies without newlines: `if (!ann) return c`, `if (additions.length > 0) nextNotes = ...`, `if (!descriptionChanged && !notesChanged) return c`
- **Fix:** Added newlines after each `if` condition per `antfu/if-newline` rule
- **Files modified:** `packages/core/src/transforms/annotate.ts`
- **Commit:** 6896e59

**2. [Rule 1 - Bug] Lint violations in annotate.test.ts**
- **Found during:** Task 2 lint verification
- **Issue:** `perfectionist/sort-imports` required `../_helpers.js` before `../fixtures/single-button.js`; `style/quotes` required single-quotes for `"'A'"` and `"'B'"` literals on test 12
- **Fix:** Reordered imports; changed double-quote strings to single-quote escaped strings
- **Files modified:** `packages/core/tests/transforms/annotate.test.ts`
- **Commit:** d4bc479

## Threat Surface Scan

No new security-relevant surface introduced. `annotate` is a pure transform that reads user-supplied config (trusted, authored by the same developer running the CLI) and writes only to `Component.description` and `Component.notes[]`. No network, file access, or auth paths introduced. T-03-18 (tamper surface) is mitigated as planned by Test 8 (tokens preserved by reference) and `grep -cE "\.tokens\b"` returning 0.

## Known Stubs

None. `annotate` is fully wired; it reads real IR data and writes real IR fields.

## Self-Check: PASSED

- `packages/core/src/transforms/annotate.ts` — FOUND
- `packages/core/tests/transforms/annotate.test.ts` — FOUND
- Commit 7831fe8 (RED) — FOUND
- Commit 35d3ad8 (GREEN) — FOUND
- All 12 tests passing — CONFIRMED
- No console.* calls — CONFIRMED
- Tokens branch untouched — CONFIRMED
- Not in barrel (Plan 07's job) — CONFIRMED
