---
phase: 05-mdx-emitter
plan: "05"
subsystem: mdx
tags: [writer, cleanup, emitter, integration-tests, dryrun, roundtrip, determinism, collision, D5-12, D5-13, D5-14, D5-16, wave-4]
dependency_graph:
  requires:
    - packages/mdx/src/render.ts (renderComponent, from 05-04)
    - packages/mdx/src/writer/kebab.ts (toKebabCase, from 05-04)
    - packages/mdx/src/frontmatter/stripForEmit.ts (stripForEmit + types, from 05-02)
    - packages/mdx/src/body/compose.ts (composeBody, from 05-03)
    - packages/mdx/tests/fixtures/ir/multi-component.ts (from 05-01)
    - packages/mdx/tests/fixtures/ir/single-button.ts (from 05-01)
    - packages/mdx/tests/fixtures/ir/empty-ir.ts (from 05-01)
  provides:
    - packages/mdx/src/writer/write.ts (writeComponent)
    - packages/mdx/src/writer/cleanup.ts (cleanup)
    - packages/mdx/src/emitter.ts (mdxEmitter, detectKebabCollisions, MdxEmitterOptions)
    - packages/mdx/src/index.ts (updated: real split-form barrel)
    - packages/mdx/tests/smoke.test.ts (updated: real Emitter-shape assertion)
    - packages/mdx/tests/writer/write.test.ts (6 tests)
    - packages/mdx/tests/writer/cleanup.test.ts (5 tests)
    - packages/mdx/tests/emitter/dryrun.test.ts (5 tests)
    - packages/mdx/tests/emitter/roundtrip.test.ts (4 tests)
    - packages/mdx/tests/emitter/determinism.test.ts (4 tests)
    - packages/mdx/tests/emitter/collision.test.ts (5 tests)
  affects:
    - packages/mdx/src/index.ts (placeholder removed, real barrel)
    - packages/mdx/tests/smoke.test.ts (placeholder assertion replaced)
tech_stack:
  added: []
  patterns:
    - writeComponent: FS read-existing + write + dryRun gate via node:fs/promises
    - cleanup: readdir + 512-byte head read + frontmatter discriminator (no glob library)
    - detectKebabCollisions: pre-flight Map<kebab→names[]> pass before write loop
    - Issue source-tagging: all emitter issues spread with source:'emitter'
    - Cross-platform: path.join + os.tmpdir() + fs.mkdtempSync in all FS tests
key_files:
  created:
    - packages/mdx/src/writer/write.ts
    - packages/mdx/src/writer/cleanup.ts
    - packages/mdx/src/emitter.ts
    - packages/mdx/tests/writer/write.test.ts
    - packages/mdx/tests/writer/cleanup.test.ts
    - packages/mdx/tests/emitter/dryrun.test.ts
    - packages/mdx/tests/emitter/roundtrip.test.ts
    - packages/mdx/tests/emitter/determinism.test.ts
    - packages/mdx/tests/emitter/collision.test.ts
  modified:
    - packages/mdx/src/index.ts (placeholder removed, real mdxEmitter barrel)
    - packages/mdx/tests/smoke.test.ts (real Emitter-shape assertion)
key_decisions:
  - "writeComponent calls mkdir recursive before writeFile — creates outDir if it does not exist"
  - "cleanup uses 512-byte head read via fd.read + Buffer.slice rather than fs.readFile to bound memory per file"
  - "extractComponentName uses /^ {2}name: ([^\\n]+)$/m — fixed-length quantifier avoids regexp/no-super-linear-backtracking lint rule"
  - "detectKebabCollisions exported from emitter.ts (not writer/kebab.ts) — owned by the pre-flight caller"
  - "Empty-kebab escape (T-5-03) is a separate error path from collision — emits its own error Issue"
  - "cleanup returns CleanupResult {removed, issues} — emitter merges issues into the top-level issues[]"
metrics:
  duration: ~6 minutes
  completed: 2026-05-08T09:50:24Z
  tasks: 3
  files_created: 9 (7 new + 2 modified)
---

# Phase 5 Plan 05: Wave 4 writer + cleanup + emitter factory + integration tests Summary

**`mdxEmitter()` factory composing writer/write + writer/cleanup with D5-12 kebab-collision pre-flight, 29 new integration tests (write, cleanup, dryRun, roundtrip, determinism, collision)**

## Performance

- **Duration:** ~6 minutes
- **Started:** 2026-05-08T09:44:30Z
- **Completed:** 2026-05-08T09:50:24Z
- **Tasks:** 3 (writer, emitter, integration tests)
- **Files created:** 9 new + 2 modified = 11 total

## Accomplishments

- `writeComponent()` — FS write + read-existing for round-trip + dryRun gating (D5-11/D5-14). Creates outDir recursively. Forwards existing file content to `renderComponent()` for delimiter splice.
- `cleanup()` — outDir scan via `fs.readdir`, reads first 512 bytes per file to extract frontmatter, uses `designspec.schemaVersion` discriminator to identify emitter-produced files. Leaves user-parked files untouched. Honors `dryRun`.
- `mdxEmitter()` factory — `detectKebabCollisions()` pre-flight BEFORE the write loop; error Issues for all colliding components; alphabetical iteration; all Issues source-tagged `'emitter'`.
- `detectKebabCollisions()` exported as a named function — used directly in collision tests.
- `src/index.ts` updated: placeholder constant removed, real split-form barrel with `mdxEmitter` + `MdxEmitterOptions`.
- `tests/smoke.test.ts` updated: real `mdxEmitter()` Emitter-shape assertion (D5-03).
- 29 new integration tests across 6 test files.

## Task Commits

| Task | Name | Commit | Tests |
|------|------|--------|-------|
| 1 | writer/write.ts + writer/cleanup.ts | bdd5bf3 | 11 (write:6, cleanup:5) |
| 2 | emitter.ts + index.ts + smoke.test.ts | 364e83a | 2 smoke |
| 3 | Integration tests (dryrun, roundtrip, determinism, collision) | f4efab6 | 18 |

## Files Created

| File | Role | Exports |
|------|------|---------|
| `packages/mdx/src/writer/write.ts` | FS write + read-existing + dryRun gate | `writeComponent`, `WriteComponentOptions`, `WriteComponentResult` |
| `packages/mdx/src/writer/cleanup.ts` | Cleanup via frontmatter discriminator | `cleanup`, `CleanupResult` |
| `packages/mdx/src/emitter.ts` | `mdxEmitter()` factory with collision pre-flight | `mdxEmitter`, `detectKebabCollisions`, `MdxEmitterOptions` |
| `packages/mdx/tests/writer/write.test.ts` | Write unit + integration tests | 6 tests |
| `packages/mdx/tests/writer/cleanup.test.ts` | Cleanup tests (discriminator + user-file protection) | 5 tests |
| `packages/mdx/tests/emitter/dryrun.test.ts` | dryRun integration test | 5 tests |
| `packages/mdx/tests/emitter/roundtrip.test.ts` | Round-trip preservation integration test | 4 tests |
| `packages/mdx/tests/emitter/determinism.test.ts` | Byte-identical determinism test | 4 tests |
| `packages/mdx/tests/emitter/collision.test.ts` | D5-12 collision integration test | 5 tests |

## D5-12 Collision Detection

`detectKebabCollisions(componentNames: string[]): Map<string, string[]>`:
- Builds `Map<kebabName → names[]>` using `toKebabCase()` (same function as write path)
- Returns only groups with 2+ members
- Empty-kebab (`''`) excluded from collision tracking — handled separately by T-5-03 escape

**Collision test coverage:**
- Test 1 (pure pair): `Button` + `button` → 2 error Issues, both with `source: 'emitter'`, message contains `kebab-collide`, `written[]` empty, no files on disk
- Test 2 (mixed): `PageHeader` + `page-header` + `IconStar` → 2 error Issues for colliders, `icon-star.mdx` IS in `written[]` and on disk, `page-header.mdx` not present anywhere

## Test Counts

| File | Tests |
|------|-------|
| `tests/smoke.test.ts` | 2 |
| `tests/writer/write.test.ts` | 6 |
| `tests/writer/cleanup.test.ts` | 5 |
| `tests/emitter/dryrun.test.ts` | 5 |
| `tests/emitter/roundtrip.test.ts` | 4 |
| `tests/emitter/determinism.test.ts` | 4 |
| `tests/emitter/collision.test.ts` | 5 |

**Total package tests after Plan 05:** 116 (87 existing + 29 new)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] ESLint import/no-duplicates in cleanup.ts**

- **Found during:** Task 1 commit attempt (lint-staged hook)
- **Issue:** Two separate `import type { ... } from '@designspec/core'` lines — ESLint `import/no-duplicates` rejected them
- **Fix:** Merged into single `import type { EmitContext, Issue } from '@designspec/core'`
- **Files modified:** `packages/mdx/src/writer/cleanup.ts`
- **Committed in:** bdd5bf3 (after linter auto-fix)

**2. [Rule 3 - Blocking] ESLint regexp/no-super-linear-backtracking in cleanup.ts**

- **Found during:** Task 1 commit attempt (lint-staged hook)
- **Issue:** `nameMatch = yamlText.match(/^  name:\s+(.+)$/m)` — `\s+` can exchange with `.+` causing polynomial backtracking
- **Fix:** Replaced `\s+(.+)` with `([^\n]+)` — fixed-length character class eliminates overlap
- **Files modified:** `packages/mdx/src/writer/cleanup.ts`
- **Committed in:** bdd5bf3 (after linter auto-fix)

**3. [Rule 3 - Blocking] ESLint node/prefer-global/buffer in cleanup.ts**

- **Found during:** Task 1 commit attempt (lint-staged hook)
- **Issue:** `Buffer.alloc(512)` used without importing `Buffer` from `node:buffer`
- **Fix:** Added `import { Buffer } from 'node:buffer'` at top of file
- **Files modified:** `packages/mdx/src/writer/cleanup.ts`
- **Committed in:** bdd5bf3 (after linter auto-fix)

## Known Stubs

None. All emitter paths are fully implemented. The `detectKebabCollisions()` function is not a stub — it is the complete pre-flight implementation.

## Threat Surface Scan

No new network endpoints, auth paths, or file access patterns beyond what was planned:
- `writeComponent` writes to `outDir` (trusted absolute path from `EmitContext.outDir`, resolved by CLI per D5-15)
- `cleanup` reads and optionally deletes from `outDir` (same trust boundary)
- No new trust boundaries introduced

## Self-Check: PASSED

- packages/mdx/src/writer/write.ts — FOUND
- packages/mdx/src/writer/cleanup.ts — FOUND
- packages/mdx/src/emitter.ts — FOUND
- packages/mdx/tests/writer/write.test.ts — FOUND
- packages/mdx/tests/writer/cleanup.test.ts — FOUND
- packages/mdx/tests/emitter/dryrun.test.ts — FOUND
- packages/mdx/tests/emitter/roundtrip.test.ts — FOUND
- packages/mdx/tests/emitter/determinism.test.ts — FOUND
- packages/mdx/tests/emitter/collision.test.ts — FOUND
- Commits bdd5bf3, 364e83a, f4efab6 — all FOUND in git log
- grep -c "detectKebabCollisions" packages/mdx/src/emitter.ts: 3 — PASS
- grep -c "kebab-collide" packages/mdx/src/emitter.ts: 1 — PASS
- pnpm --filter @designspec/mdx test: 116 passed (15 files) — PASS
- pnpm --filter @designspec/mdx typecheck: exit 0 — PASS
