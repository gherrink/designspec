import type { Ir } from '@designspec/core'

/**
 * Two-component fixture for cleanup tests (D5-13).
 * Run 1: emit IR with components Button, Card, Header → 3 .mdx files.
 * Run 2: emit IR with Button, Header (Card removed) → assert Card's .mdx is deleted.
 *
 * The `withoutCard` helper exposes the Run 2 IR for the test to call back-to-back.
 */
export const multiComponent = {
  source: {
    fileId: 'fixture-multi',
    fileName: 'Multi-Component Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-07T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [
    {
      id: 'cmp-button',
      name: 'Button',
      source: { figmaKey: 'kb', figmaName: 'Button', nodeId: '1:1' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      // Phase 08.2 / Plan 05 (D-01, D-35): atomic-shape per Pitfall 6.
      tree: { kind: 'element', id: '1:1', name: 'Button', children: [] },
    },
    {
      id: 'cmp-card',
      name: 'Card',
      source: { figmaKey: 'kc', figmaName: 'Card', nodeId: '2:1' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      tree: { kind: 'element', id: '2:1', name: 'Card', children: [] },
    },
    {
      id: 'cmp-header',
      name: 'Header',
      source: { figmaKey: 'kh', figmaName: 'Header', nodeId: '3:1' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      tree: { kind: 'element', id: '3:1', name: 'Header', children: [] },
    },
  ],
} satisfies Ir

/** IR identical to `multiComponent` but with `Card` removed — used as Run 2 in cleanup tests. */
export const multiComponentWithoutCard = {
  ...multiComponent,
  components: multiComponent.components.filter(c => c.name !== 'Card'),
} satisfies Ir
