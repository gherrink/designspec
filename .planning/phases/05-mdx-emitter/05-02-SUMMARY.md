---
phase: 05-mdx-emitter
plan: "02"
subsystem: mdx
tags: [tdd, frontmatter, wave-1, stripForEmit, keyOrderComparator, serializeFrontmatter]
dependency_graph:
  requires:
    - packages/mdx/tests/fixtures/ir/*.ts (from 05-01)
    - yaml@2.8.4 runtime dep (from 05-01)
  provides:
    - packages/mdx/src/frontmatter/stripForEmit.ts (stripForEmit + SerializableIr* types)
    - packages/mdx/src/frontmatter/keyOrder.ts (keyOrderComparator)
    - packages/mdx/src/frontmatter/serialize.ts (serializeFrontmatter)
    - packages/mdx/tests/frontmatter/stripForEmit.test.ts (10 tests)
    - packages/mdx/tests/frontmatter/keyOrder.test.ts (7 tests)
    - packages/mdx/tests/frontmatter/serialize.test.ts (8 tests)
  affects:
    - packages/mdx/src/frontmatter/ (new directory with 3 modules)
    - packages/mdx/tests/frontmatter/ (new directory with 3 test files)
tech_stack:
  added: []
  patterns:
    - TDD RED/GREEN per task (stub-first to satisfy strict typecheck hook)
    - verbatimModuleSyntax .js imports for runtime, type-only @designspec/core barrel imports
    - sortMapEntries Pair-node comparator pattern (D5-05 / RESEARCH.md Pattern 2)
    - structural type elimination for T-5-01 (SerializableSlot omits nodeId by design)
key_files:
  created:
    - packages/mdx/src/frontmatter/stripForEmit.ts
    - packages/mdx/src/frontmatter/keyOrder.ts
    - packages/mdx/src/frontmatter/serialize.ts
    - packages/mdx/tests/frontmatter/stripForEmit.test.ts
    - packages/mdx/tests/frontmatter/keyOrder.test.ts
    - packages/mdx/tests/frontmatter/serialize.test.ts
decisions:
  - "stub-first RED commits: strict typecheck pre-commit hook requires source file to exist for type resolution; stubs use `void x; throw new Error('Not implemented')` to avoid unused-var ESLint errors"
  - "test fixture imports use .js extension (not .ts) per verbatimModuleSyntax + NodeNext module resolution"
  - "structuredClone(singleButton) cast to Ir: satisfies-typed fixture returns narrow literal type; explicit cast needed for mutation in tests 4/5"
  - "Buffer import from node:buffer: antfu ESLint config enforces node/prefer-global/buffer rule"
metrics:
  duration: ~7 minutes
  completed: 2026-05-08
  tasks_completed: 3
  files_created: 6
  files_modified: 0
---

# Phase 5 Plan 02: Wave 1 TDD Frontmatter Primitives Summary

Shipped three pure-function frontmatter primitives for the `@designspec/mdx` package via TDD: `stripForEmit` (pre-pass removing volatile IR fields + pre-sorting arrays), `keyOrderComparator` (YAML `sortMapEntries` comparator for four-group key ordering), and `serializeFrontmatter` (yaml.stringify wrapper with locked D5-05 option set). All 25 tests pass. T-5-01 mitigation is observable via structural type omissions.

## Tasks Completed

| # | Task | RED Commit | GREEN Commit | Tests |
|---|------|------------|--------------|-------|
| 1 | `stripForEmit(ir): SerializableIr` | be13b7c | 6eec17f | 10 |
| 2 | `keyOrderComparator(a, b)` | 7442614 | ee7db20 | 7 |
| 3 | `serializeFrontmatter(value)` | 0d395ad | 8ba7f05 | 8 |

## Verification Results

All plan verification steps pass:

1. `pnpm --filter @designspec/mdx test` — 4 test files, **26 tests passed**, exit 0 (10 stripForEmit + 7 keyOrder + 8 serialize + 1 smoke)
2. `pnpm --filter @designspec/mdx typecheck` — exit 0, no errors
3. `git log -10 --oneline` shows 6 task commits (3 RED + 3 GREEN) + previous Wave 0 commits

## Wave 1 Commit Ordering

RED/GREEN ordering per task (required TDD gate):

```
be13b7c  test(05-02): add failing stripForEmit tests       ← RED 1
6eec17f  feat(05-02): implement stripForEmit per D5-11 / T-5-01  ← GREEN 1
7442614  test(05-02): add failing keyOrderComparator tests  ← RED 2
ee7db20  feat(05-02): implement keyOrderComparator per D5-05  ← GREEN 2
0d395ad  test(05-02): add failing serializeFrontmatter tests  ← RED 3
8ba7f05  feat(05-02): implement serializeFrontmatter per D5-05/D5-06  ← GREEN 3
```

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Stub-first approach for strict typecheck pre-commit hook**

- **Found during:** Task 1 RED commit attempt
- **Issue:** The project's pre-commit hook runs `pnpm -r typecheck` which blocks commits if TypeScript type errors exist. The RED step's test file imported from `stripForEmit.js` which didn't exist, causing `TS2307: Cannot find module` during typecheck.
- **Fix:** Created minimal stub implementations (`throw new Error('Not implemented')`) alongside each test file in the RED commit. This satisfies the typecheck hook (types resolve) while keeping tests failing at runtime (true RED state).
- **Files modified:** All 3 src stubs created in RED commits, then replaced with full implementations in GREEN commits.
- **Note:** This is a known project pattern from Wave 0 (05-01-SUMMARY documents the same issue with dist/ artifacts).

**2. [Rule 3 - Blocking] `.ts` extension imports fail with NodeNext + verbatimModuleSyntax**

- **Found during:** Task 1 RED commit attempt (ESLint + typecheck hook)
- **Issue:** The plan scaffold used `.ts` extensions in imports (`import { ... } from '../fixtures/ir/single-button.ts'`). The project's `tsconfig.base.json` uses `module: NodeNext` + `verbatimModuleSyntax: true` without `allowImportingTsExtensions`, so `.ts` extensions in imports are not allowed.
- **Fix:** Changed all fixture imports to use `.js` extensions (NodeNext module resolution maps `.js` → `.ts` at compile time). This matches the convention in all existing test files (e.g., `packages/figma/tests/source.test.ts` imports `'./helpers/silentLogger.js'`).
- **Files modified:** `stripForEmit.test.ts` (imports updated)

**3. [Rule 3 - Blocking] `structuredClone` return type is too narrow for mutation**

- **Found during:** Task 1 RED commit attempt (typecheck hook)
- **Issue:** `singleButton` uses `satisfies Ir`, which causes TypeScript to infer the narrow literal type rather than widening to `Ir`. `structuredClone(singleButton)` returns the same narrow type, making `.slots.push({ name: 'apple', ... })` fail with `TS2345: Argument of type '...' is not assignable to type 'never'`.
- **Fix:** Added `as unknown as Ir` cast on `structuredClone(singleButton)` in tests 4 and 5. Also added `import type { Ir } from '@designspec/core'` to the test file.
- **Files modified:** `stripForEmit.test.ts`

**4. [Rule 3 - Blocking] ESLint `node/prefer-global/buffer` rule**

- **Found during:** Task 3 RED commit attempt (lint-staged hook)
- **Issue:** The plan scaffold used the global `Buffer` class directly. The antfu ESLint config enforces `node/prefer-global/buffer: error` requiring `import { Buffer } from 'node:buffer'`.
- **Fix:** Added the explicit import at the top of `serialize.test.ts`.
- **Files modified:** `serialize.test.ts`

**5. [Rule 3 - Blocking] Dist artifacts needed for CLI typecheck**

- **Found during:** Task 1 RED commit attempt
- **Issue:** The CLI package imports from `@designspec/mdx` and `@designspec/style-dictionary`, which have no `dist/` in the fresh worktree. The pre-commit typecheck hook runs for all packages including `@designspec/cli`, causing it to fail.
- **Fix:** Ran `pnpm --filter @designspec/mdx build` and `pnpm --filter @designspec/style-dictionary build` before each commit where needed.
- **Files modified:** Only `dist/` artifacts (gitignored, not tracked)

## T-5-01 Mitigation Confirmation

The T-5-01 (Information Disclosure) threat is mitigated structurally:

1. **Type system enforcement:** `SerializableSlot` has no `nodeId` field; `SerializableIrSource` has no `pulledAt`/`fileName`/`designspecVersion` fields. Any future code attempting to serialize these stripped fields fails at compile time.

2. **Test coverage:** Tests 1 and 2 in `stripForEmit.test.ts` use `Object.keys()` inspection to assert at runtime that the stripped fields are genuinely absent from output objects (not merely `undefined`-valued properties).

3. **Structural destructure:** `stripSlot` uses `const { nodeId: _nodeId, ...rest } = slot` — this eliminates `nodeId` structurally rather than setting it to `undefined`, so `Object.keys(result)` does not include `nodeId`.

## API Surface Conformance

All exported symbols match the plan's `<interfaces>` spec exactly:

| Symbol | File | Matches Spec |
|--------|------|--------------|
| `stripForEmit(ir: Ir): SerializableIr` | stripForEmit.ts | Yes |
| `SerializableIr` | stripForEmit.ts | Yes |
| `SerializableIrSource` | stripForEmit.ts | Yes |
| `SerializableComponent` | stripForEmit.ts | Yes |
| `SerializableSlot` | stripForEmit.ts | Yes |
| `keyOrderComparator(a: Pair, b: Pair): number` | keyOrder.ts | Yes |
| `serializeFrontmatter(value: unknown): string` | serialize.ts | Yes |

## Wave 2 Notes

1. **`yaml.parse` round-trip behavior with `defaultStringType: 'PLAIN'`:** String `'yes'` is serialized as a quoted string (yaml escapes it to prevent boolean coercion on parse). This is handled automatically by the `yaml` library with these options. No quirks observed.

2. **`directives: false` behavior:** Confirmed that no `---` document-start marker is emitted. The writer (Wave 3) must add its own `---\n...\n---\n` wrapper around the output of `serializeFrontmatter()`.

3. **Key ordering at nested levels:** The `keyOrderComparator` uses a global rank table (all three order tables merged into `ALL_TABLES`). This means at nested levels (e.g., inside `designspec.source`) keys like `fileId` and `fileVersion` that aren't in any table fall back to alphabetical. This is correct per D5-05.

4. **`SerializableComponent` extends `Omit<Component, 'slots'>` — includes `description?: string`:** Wave 3's `renderComponent()` will have access to the verbatim Figma description through `SerializableComponent.description` (inherited from `Component`). No additional stripping needed.

## Known Stubs

None. All 3 source modules are fully implemented with no stubs or placeholder values.

## Threat Surface Scan

No new network endpoints, auth paths, file access patterns, or schema changes introduced. All three modules are pure functions with no I/O. T-5-01 is mitigated (see above).

## TDD Gate Compliance

- RED gate: test commits `be13b7c`, `7442614`, `0d395ad` exist with `test(...)` prefix
- GREEN gate: feat commits `6eec17f`, `ee7db20`, `8ba7f05` exist after corresponding RED commits
- REFACTOR gate: not needed (GREEN implementations are already clean)

## Self-Check: PASSED

- packages/mdx/src/frontmatter/stripForEmit.ts — FOUND
- packages/mdx/src/frontmatter/keyOrder.ts — FOUND
- packages/mdx/src/frontmatter/serialize.ts — FOUND
- packages/mdx/tests/frontmatter/stripForEmit.test.ts — FOUND
- packages/mdx/tests/frontmatter/keyOrder.test.ts — FOUND
- packages/mdx/tests/frontmatter/serialize.test.ts — FOUND
- Commits be13b7c, 6eec17f, 7442614, ee7db20, 0d395ad, 8ba7f05 — all FOUND in git log
