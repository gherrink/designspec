---
phase: 03-pipeline-built-in-transforms
plan: "02"
subsystem: core-test-infrastructure
tags: [test-fixtures, transform-context, wave-1]
dependency_graph:
  requires: []
  provides:
    - packages/core/tests/fixtures/loose-variants.ts (looseVariants IR for groupVariants tests)
    - packages/core/tests/fixtures/single-button.ts (extended with IconStar/IconArrow)
    - packages/core/tests/_helpers.ts (makeTransformCtx for all transform tests)
  affects:
    - packages/core/tests/transforms/groupVariants.test.ts (Wave 2 consumer)
    - packages/core/tests/transforms/rename.test.ts (Wave 2 consumer)
    - packages/core/tests/transforms/filter.test.ts (Wave 2 consumer)
    - packages/core/tests/transforms/annotate.test.ts (Wave 2 consumer)
tech_stack:
  added: []
  patterns:
    - satisfies Ir constraint for fixture type checking (D2-26)
    - import type with .ts specifier for type-only imports (verbatimModuleSyntax)
    - runtime import with .js specifier for consoleLogger
    - as unknown as ResolvedConfig cast for stub construction
key_files:
  created:
    - packages/core/tests/fixtures/loose-variants.ts
    - packages/core/tests/_helpers.ts
  modified:
    - packages/core/tests/fixtures/single-button.ts
decisions:
  - APPENDED IconStar/IconArrow after Button in single-button.ts (not prepended) to preserve components[0].name === 'Button' invariant required by existing validate.test.ts
  - stubResolvedConfig uses double cast (as unknown as ResolvedConfig) to avoid constructing real SourceAdapter/Emitter in test context
  - report closure stamps source:'transform' identically to runPipeline (T-03-05 threat mitigation)
metrics:
  duration: "2m"
  completed: "2026-05-07T16:05:01Z"
  tasks_completed: 3
  files_changed: 3
---

# Phase 3 Plan 02: Test Infrastructure for Transform Tests Summary

Shared test infrastructure for Wave 2 transform plans (03/04/05/06): one new fixture, one fixture extension, and one helper module.

## What Was Built

### Fixture: loose-variants.ts

Three sibling Button/<Tone> components for `groupVariants` happy-path tests (D3-31):

| id | name | nodeId |
|----|------|--------|
| cmp-button-primary | Button/Primary | 1:10 |
| cmp-button-secondary | Button/Secondary | 1:11 |
| cmp-button-danger | Button/Danger | 1:12 |

All components are minimal: required fields only (`id`, `name`, `source`, `props`, `slots`, `tokensUsed`, `variants`, `notes`), no `description`. Uses `satisfies Ir` constraint (D2-26). Tokens array is empty since `groupVariants` operates on the components branch only.

### Fixture Extension: single-button.ts

APPENDED (not prepended) two new components after the existing Button entry:

| id | name | nodeId |
|----|------|--------|
| cmp-icon-star | IconStar | 2:1 |
| cmp-icon-arrow | IconArrow | 2:2 |

Button remains at array index 0. This preserves the `components[0].name === 'Button'` invariant that `tests/ir/validate.test.ts` relies on. The new entries provide materialized components for `Prop.allowedComponents: ['IconStar', 'IconArrow']` and `Slot.preferredComponents: ['IconStar']` so rename ref-update tests can walk real references.

### Helper Module: tests/_helpers.ts

```typescript
export function makeTransformCtx(): { ctx: TransformContext, issues: Issue[] }
```

Returns a `TransformContext` backed by `stubResolvedConfig` and `consoleLogger`, plus a captured `Issue[]` array. The `report` closure stamps `source: 'transform'` on every captured issue — mirrors `runPipeline` behavior exactly (T-03-05 threat mitigation). The underscore prefix prevents vitest from picking it up as a test file.

## Files Wave 2 Plans Can Import From

| File | Export | Consumers |
|------|--------|-----------|
| `tests/fixtures/loose-variants.ts` | `looseVariants` | 03-04 groupVariants.test.ts |
| `tests/fixtures/single-button.ts` | `singleButton` | 03-03 rename, 03-04 groupVariants, 03-05 filter, 03-06 annotate |
| `tests/_helpers.ts` | `makeTransformCtx`, `stubResolvedConfig` | 03-03, 03-04, 03-05, 03-06 |

## Deviations from Plan

None — plan executed exactly as written.

Note: `tests/ir/validate.test.ts` fails in the worktree due to missing `zod` package symlinks (pre-existing environmental issue, unrelated to this plan). The `tests/ir/helpers.test.ts` suite passes 15/15.

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | ac7a5fe | feat(03-02): add loose-variants.ts fixture with 3 Button/<Tone> components |
| 2 | 8a76874 | feat(03-02): extend single-button.ts — append IconStar and IconArrow components |
| 3 | aa314e0 | feat(03-02): add tests/_helpers.ts with makeTransformCtx() for transform tests |

## Self-Check: PASSED

- [x] packages/core/tests/fixtures/loose-variants.ts exists (ac7a5fe)
- [x] packages/core/tests/fixtures/single-button.ts modified (8a76874)
- [x] packages/core/tests/_helpers.ts exists (aa314e0)
- [x] looseVariants has 3 components: Button/Primary, Button/Secondary, Button/Danger
- [x] single-button.ts: Button at index 0, IconStar/IconArrow appended
- [x] _helpers.ts: makeTransformCtx exported, source:'transform' stamp present
- [x] helpers.test.ts 15/15 passing
- [x] _helpers.ts not picked up as vitest test file
