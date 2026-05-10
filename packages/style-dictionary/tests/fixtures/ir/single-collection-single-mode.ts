import type { Ir } from '@designspec/core'

/**
 * Minimal happy-path IR fixture: one collection, one mode, three literal values.
 *
 * D6-21 fixture #2; used by tests/source-builder/mapTokens.test.ts and
 * tests/source-builder/layout.test.ts to assert the simplest happy-path source build.
 */
export const singleCollectionSingleMode = {
  source: {
    fileId: 'fixture-single',
    fileName: 'Single Collection Single Mode',
    fileVersion: '1',
    pulledAt: '2026-05-10T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [
    {
      id: 'col-spacing',
      name: 'spacing',
      modes: [{ id: 'mode-default', name: 'Default' }],
      variables: [
        { id: 'tok-sp-sm', name: 'spacing.sm', type: 'FLOAT', values: { 'mode-default': { kind: 'literal', value: 4 } } },
        { id: 'tok-sp-md', name: 'spacing.md', type: 'FLOAT', values: { 'mode-default': { kind: 'literal', value: 8 } } },
        { id: 'tok-sp-lg', name: 'spacing.lg', type: 'FLOAT', values: { 'mode-default': { kind: 'literal', value: 16 } } },
      ],
    },
  ],
  components: [],
} satisfies Ir
