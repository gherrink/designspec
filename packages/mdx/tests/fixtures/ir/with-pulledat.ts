import type { Ir } from '@designspec/core'

/**
 * Fixture with an explicit recent pulledAt. Determinism test renders this
 * with two different pulledAt values back-to-back and asserts byte-identical
 * output (D5-11 / T-5-01).
 */
export const withPulledAt = {
  source: {
    fileId: 'fixture-with-pulledat',
    fileName: 'With PulledAt',
    fileVersion: '1',
    pulledAt: '2026-05-08T12:34:56.789Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [
    {
      id: 'cmp-button',
      name: 'Button',
      source: { figmaKey: 'kb', figmaName: 'Button', nodeId: '1:2' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      // Phase 08.2 / Plan 05 (D-01, D-35): tree REQUIRED, composition REMOVED.
      // Atomic shape per RESEARCH Pitfall 6 — empty-children root.
      tree: {
        kind: 'element',
        id: '1:2',
        name: 'Button',
        children: [],
      },
    },
  ],
} satisfies Ir
