import type { Ir } from '@designspec/core'

/**
 * One component with a Slot containing nodeId. Asserts D5-10 / T-5-01:
 *   `Slot.nodeId` MUST NOT appear in any committed .mdx output.
 *   stripForEmit() removes the field structurally before renderComponent() sees it.
 */
export const slotWithNodeId = {
  source: {
    fileId: 'fixture-slot-with-nodeid',
    fileName: 'Slot With NodeId',
    fileVersion: '1',
    pulledAt: '2026-05-07T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [
    {
      id: 'cmp-modal',
      name: 'Modal',
      source: { figmaKey: 'km', figmaName: 'Modal', nodeId: '5:1' },
      props: [],
      slots: [
        {
          name: 'header',
          preferredComponents: [],
          hasDefaultContent: false,
          nodeId: 'figma:123',
        },
      ],
      tokensUsed: [],
      variants: null,
      notes: [],
      composition: [],
    },
  ],
} satisfies Ir
