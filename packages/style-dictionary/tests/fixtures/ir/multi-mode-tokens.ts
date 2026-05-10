import type { Ir } from '@designspec/core'

/**
 * Multi-mode token fixture — exercises:
 * - TokenCollection with two modes (light/dark)
 * - TokenValue.kind: 'alias' resolving to another variable in the same collection
 * - findToken() searching across collections (D2-19)
 *
 * D6-21 fixture #1; used by tests/source-builder/mapTokens.test.ts,
 * tests/round-trip.test.ts, tests/determinism.test.ts.
 *
 * Copied from packages/core/tests/fixtures/multi-mode-tokens.ts per D6-21 / D2-26
 * (per-package fixture copy until shared test-helpers package exists).
 */
export const multiModeTokens = {
  source: {
    fileId: 'fixture-multi-mode',
    fileName: 'Multi-Mode Tokens Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-07T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [
    {
      id: 'col-color',
      name: 'color',
      modes: [
        { id: 'mode-light', name: 'Light' },
        { id: 'mode-dark', name: 'Dark' },
      ],
      variables: [
        {
          id: 'tok-bg-primary',
          name: 'color.bg.primary',
          type: 'COLOR',
          values: {
            'mode-light': { kind: 'literal', value: '#ffffff' },
            'mode-dark': { kind: 'literal', value: '#111111' },
          },
        },
        {
          id: 'tok-surface',
          name: 'color.surface',
          type: 'COLOR',
          description: 'Aliases color.bg.primary.',
          values: {
            'mode-light': { kind: 'alias', ref: 'tok-bg-primary' },
            'mode-dark': { kind: 'alias', ref: 'tok-bg-primary' },
          },
        },
      ],
    },
  ],
  components: [],
} satisfies Ir
