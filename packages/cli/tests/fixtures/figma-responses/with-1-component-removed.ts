/**
 * IR fixture: only Button + Modal (Card has been removed in Figma).
 *
 * Differs from `happy-path-3-components.ts` only in the `components` array
 * length: 2 instead of 3. Bucket: `Card` → `removed`.
 *
 * Used by Plan 04's runPull integration test for the removal path. The MDX
 * emitter's removal flow (Phase 5 D5-13) is exercised separately by Plan 07
 * e2e tests; here we verify the manifest bookkeeping.
 */
import type { Ir } from '@designspec/core'

export const with1ComponentRemoved: Ir = {
  source: {
    fileId: 'F-HAPPY',
    fileName: 'Happy Path Example',
    fileVersion: 'v3',
    pulledAt: '2026-05-10T12:10:00.000Z',
    designspecVersion: '0.6.0',
  },
  tokens: [
    {
      id: 'COL-COLOR',
      name: 'color',
      modes: [{ id: 'M-LIGHT', name: 'Light' }],
      variables: [
        {
          id: 'V-PRIMARY',
          name: 'color.primary',
          type: 'COLOR',
          values: { 'M-LIGHT': { kind: 'literal', value: '#0066FF' } },
        },
      ],
    },
  ],
  components: [
    {
      id: 'C-BUTTON',
      name: 'Button',
      description: '',
      source: { figmaKey: 'F-HAPPY', figmaName: 'Button', nodeId: '1:1' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      tree: { kind: 'element', id: '1:1', name: 'Button', children: [] },
    },
    {
      id: 'C-MODAL',
      name: 'Modal',
      description: '',
      source: { figmaKey: 'F-HAPPY', figmaName: 'Modal', nodeId: '1:3' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      tree: { kind: 'element', id: '1:3', name: 'Modal', children: [] },
    },
  ],
}
