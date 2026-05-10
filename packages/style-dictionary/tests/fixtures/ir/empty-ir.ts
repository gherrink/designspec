import type { Ir } from '@designspec/core'

/**
 * Empty IR — used by tests that assert `emit(emptyIr, ctx)` returns
 * `{ written: [], removed: [], issues: [] }` and does NOT call
 * `buildAllPlatforms()` (skip SD invocation when zero source files).
 *
 * D6-21 fixture #5; exercises the no-op SD-skip path.
 */
export const emptyIr = {
  source: {
    fileId: 'fixture-empty',
    fileName: 'Empty Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-10T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [],
} satisfies Ir
