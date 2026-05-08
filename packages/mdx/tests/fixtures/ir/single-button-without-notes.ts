import type { Ir } from '@designspec/core'

/**
 * Variant of singleButton with empty notes. Asserts D5-07:
 *   `## Notes` section is omitted entirely when `notes.length === 0`.
 */
export const singleButtonWithoutNotes = {
  source: {
    fileId: 'fixture-single-button-without-notes',
    fileName: 'Single Button Without Notes',
    fileVersion: '1',
    pulledAt: '2026-05-07T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [
    {
      id: 'cmp-button',
      name: 'Button',
      description: 'Primary button.',
      source: { figmaKey: 'k', figmaName: 'Button', nodeId: '1:2' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
    },
  ],
} satisfies Ir
