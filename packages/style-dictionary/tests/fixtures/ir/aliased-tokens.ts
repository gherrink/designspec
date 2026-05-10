import type { Ir } from '@designspec/core'

/**
 * Cross-collection alias fixture — semantic.background → brand.primary.
 *
 * D6-21 fixture #3; used by tests/source-builder/mapTokens.test.ts to assert
 * D6-10 alias resolution (TokenVariable.id → name dot-path lookup).
 */
export const aliasedTokens = {
  source: {
    fileId: 'fixture-aliased',
    fileName: 'Aliased Tokens',
    fileVersion: '1',
    pulledAt: '2026-05-10T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [
    {
      id: 'col-color',
      name: 'color',
      modes: [{ id: 'mode-light', name: 'Light' }],
      variables: [
        { id: 'tok-brand-primary', name: 'color.brand.primary', type: 'COLOR', values: { 'mode-light': { kind: 'literal', value: '#0066cc' } } },
        { id: 'tok-semantic-bg', name: 'color.semantic.background', type: 'COLOR', values: { 'mode-light': { kind: 'alias', ref: 'tok-brand-primary' } } },
      ],
    },
  ],
  components: [],
} satisfies Ir
