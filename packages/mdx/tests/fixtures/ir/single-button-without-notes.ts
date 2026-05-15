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
      // Phase 8 D8-01 / D8-05: axes[0].default populated to exercise the
      // populated-default path (frontmatter `default` key emitted; Variants
      // table `default` column non-empty).
      variants: {
        axes: [{ name: 'tone', values: ['primary', 'secondary'], default: 'primary' }],
        entries: {},
      },
      notes: [],
      // Phase 08.2 / Plan 05 (D-01, D-35): atomic-shape Button per RESEARCH
      // Pitfall 6 — empty-children root; tree REQUIRED, composition REMOVED.
      tree: {
        kind: 'element',
        id: '1:2',
        name: 'Button',
        children: [],
      },
    },
  ],
} satisfies Ir
