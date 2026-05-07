// @ts-expect-error Plan 02-02 ships src/ir/types.ts; until then this import is unresolved (per plan 02-01 Wave 0 forward-reference contract). Plan 02-02 MUST remove this directive.
import type { Ir } from '../../src/ir/types.ts'

/**
 * Multi-mode token fixture — exercises:
 * - TokenCollection with two modes (light/dark)
 * - TokenValue.kind: 'alias' resolving to another variable in the same collection
 * - findToken() searching across collections (D2-19)
 *
 * Used by:
 *   - tests/ir/helpers.test.ts (findToken, mapTokens)
 *   - tests/ir/validate.test.ts (happy path with alias TokenValue)
 * D2-26 fixture #3.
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
