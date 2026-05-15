/**
 * IR fixture: 3 components with `Card`'s description changed.
 *
 * Differs from `happy-path-3-components.ts` only in `Card.description` (`''`
 * → `'Updated description'`). Same id and same name → bucket: `modified`
 * via `hashComponent` divergence.
 *
 * Used by Plan 04's runPull integration test for the modify-detection path.
 */
import type { Ir } from '@designspec/core'

export const with1ComponentModified: Ir = {
  source: {
    fileId: 'F-HAPPY',
    fileName: 'Happy Path Example',
    fileVersion: 'v2',
    pulledAt: '2026-05-10T12:05:00.000Z',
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
      id: 'C-CARD',
      name: 'Card',
      description: 'Updated description',
      source: { figmaKey: 'F-HAPPY', figmaName: 'Card', nodeId: '1:2' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      tree: { kind: 'element', id: '1:2', name: 'Card', children: [] },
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
