import type { Ir } from '@designspec/core'

/** Empty IR — used by tests that assert `emit(emptyIr, ctx)` returns `{ written: [], removed: [], issues: [] }`. */
export const emptyIr = {
  source: {
    fileId: 'fixture-empty',
    fileName: 'Empty Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-07T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [],
} satisfies Ir
