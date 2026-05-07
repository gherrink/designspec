import type { Ir } from '../../src/ir/types.ts'

/** Minimum valid IR — used as the simplest happy-path input for `validateIr`. D2-26 fixture #1. */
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
