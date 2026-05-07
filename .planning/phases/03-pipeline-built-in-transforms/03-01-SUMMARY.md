---
phase: 03-pipeline-built-in-transforms
plan: "01"
subsystem: core-pipeline
tags: [pipeline, runner, tdd, transforms]
dependency_graph:
  requires:
    - packages/core/src/pipeline/types.ts
    - packages/core/src/interfaces/issue.ts
    - packages/core/src/interfaces/logger.ts
    - packages/core/src/ir/types.ts
  provides:
    - packages/core/src/pipeline/runner.ts (runPipeline export)
  affects:
    - packages/core/tests/pipeline/runner.test.ts
tech_stack:
  added: []
  patterns:
    - "TDD RED/GREEN cycle with Vitest"
    - "Omit<TransformContext, 'report'> compile-time guard (D3-02)"
    - "Source stamping via spread: { ...issue, source: 'transform' }"
key_files:
  created:
    - packages/core/src/pipeline/runner.ts
    - packages/core/tests/pipeline/runner.test.ts
  modified: []
decisions:
  - "runner.ts does NOT try/catch transform exceptions (D3-04 — Phase 7 G7 owns exit code 6)"
  - "Return type is object { ir, issues } not tuple (D3-03, mirrors EmitResult)"
  - "Caller cannot pre-supply report — Omit<TransformContext,'report'> parameter is compile-time guard"
metrics:
  duration: "~5 minutes"
  completed_date: "2026-05-07T16:04:24Z"
  tasks_completed: 2
  files_created: 2
  files_modified: 0
---

# Phase 3 Plan 01: runPipeline Runner Summary

**One-liner:** Synchronous transform-pipeline runner with source-stamping report closure and no try/catch, following TDD RED/GREEN cycle.

## What Was Built

`runPipeline(ir, transforms, ctx) => { ir, issues }` at `packages/core/src/pipeline/runner.ts`.

Exact signature shipped:

```typescript
export function runPipeline(
  ir: Ir,
  transforms: Transform[],
  ctx: Omit<TransformContext, 'report'>,
): { ir: Ir, issues: Issue[] }
```

The runner:
1. Creates a fresh `issues: Issue[]` array per call (isolation guarantee)
2. Builds a `report` closure that spreads `{ ...issue, source: 'transform' }` before pushing — runtime guard complementing the compile-time `Omit<...,'report'>` guard
3. Assembles `fullCtx: TransformContext = { ...ctx, report }`
4. Threads transforms in order via `for...of`, accumulating the final `Ir`
5. Returns `{ ir: current, issues }` — no try/catch anywhere

## Test Count and D3-XX Decision Coverage

9 tests in `describe('runPipeline — C1 acceptance', ...)`:

| Test | Title | D3-XX decisions exercised |
|------|-------|--------------------------|
| 1 | returns { ir, issues } shape | D3-03 (object not tuple) |
| 2 | threads two no-op transforms in order, returning input IR by content | D3-01 (threading in order) |
| 3 | stamps source: "transform" on every reported Issue | D3-02 (source stamping), T-03-01 (tamper mitigation) |
| 4 | propagates transform exceptions unchanged (no swallow — D3-04) | D3-04, T-03-02 (accept DoS, no catch) |
| 5 | empty transforms[] returns input IR by content with no issues | D3-01 (zero-transform edge case) |
| 6 | applies transforms in declared order | D3-01 (order preservation) |
| 7 | issues arrays are isolated across runPipeline calls | D3-29 C1 correctness |
| 8 | forwards ctx.log unchanged to transforms | D3-02 ctx forwarding |
| 9 | forwards ctx.config unchanged to transforms | D3-03, T-03-03 (ctx forwarding by design) |

## RED -> GREEN Commit Pair

- RED:   `b61f5b8` — `test(03-01): add failing runPipeline acceptance suite (RED)`
- GREEN: `d3e0c16` — `feat(03-01): implement runPipeline (GREEN)`

## Deviations from Plan

None — plan executed exactly as written.

The pre-existing typecheck errors (`Cannot find module 'zod'` in `src/config/schema.ts`, `src/ir/schema.ts`, etc.) are pre-existing from Phase 2 and not caused by this plan. `runner.ts` itself is clean (`pnpm exec tsc --noEmit` produces zero errors for runner.ts specifically).

## TDD Gate Compliance

- RED gate: `test(03-01):` commit `b61f5b8` exists — test file created before implementation
- GREEN gate: `feat(03-01):` commit `d3e0c16` exists after RED — implementation makes all 9 tests pass
- REFACTOR gate: not needed (implementation is minimal and clean)

## Threat Surface Scan

No new network endpoints, auth paths, file access patterns, or schema changes introduced. The runner is a pure in-memory function.

Threat mitigations confirmed per plan's threat register:
- T-03-01 (Tampering): `{ ...issue, source: 'transform' }` spread overrides any transform-supplied source field — verified by Test 3
- T-03-04 (Elevation): `Omit<TransformContext, 'report'>` parameter prevents caller from injecting alternative report sink — verified at compile time

## Self-Check

Files created:
- packages/core/src/pipeline/runner.ts: FOUND
- packages/core/tests/pipeline/runner.test.ts: FOUND

Commits:
- b61f5b8: FOUND
- d3e0c16: FOUND

## Self-Check: PASSED
