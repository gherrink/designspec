import type { Ir } from '@designspec/core'

/**
 * Orphaned-alias fixture — alias whose `ref` is NOT in any variable lookup.
 *
 * D6-21 fixture #4; exercises the D6-10 error-Issue path: when mapTokens
 * cannot resolve `ref` to a TokenVariable.name, it emits an `error`-severity
 * Issue (`source: 'emitter'`) and writes the raw ref as the SD reference value
 * (which will fail SD's reference resolver loudly at buildAllPlatforms() time
 * — surfaced via D6-13 try/catch).
 */
export const orphanedAlias = {
  source: {
    fileId: 'fixture-orphan',
    fileName: 'Orphaned Alias',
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
        { id: 'tok-broken', name: 'color.broken', type: 'COLOR', values: { 'mode-light': { kind: 'alias', ref: 'tok-does-not-exist' } } },
      ],
    },
  ],
  components: [],
} satisfies Ir
