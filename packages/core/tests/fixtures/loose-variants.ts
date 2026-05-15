import type { Ir } from '../../src/ir/types.ts'

/**
 * Loose variant components — exercises groupVariants happy path.
 *
 * Three sibling components named "Button/<Tone>" — the canonical Figma
 * loose-variant shape (a designer made three separate components instead of
 * one component with a `tone` variant property). All structurally identical
 * except for `name` and `id` — minimal "merge into one" case.
 *
 * Used by:
 *   - tests/transforms/groupVariants.test.ts (C4 acceptance)
 *   - Phase 4 figma normalizer tests (D3-31 cross-phase reuse)
 *
 * D3-31 Phase 3 fixture (NEW).
 */
export const looseVariants = {
  source: {
    fileId: 'fixture-loose-variants',
    fileName: 'Loose Variants Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-07T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [
    {
      id: 'cmp-button-primary',
      name: 'Button/Primary',
      source: { figmaKey: 'figma-key-button-primary', figmaName: 'Button/Primary', nodeId: '1:10' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      // Phase 08.2 / ADR-0010 D-01: Component.tree is REQUIRED.
      tree: { kind: 'element', id: '1:10', name: 'ButtonPrimary', children: [] },
    },
    {
      id: 'cmp-button-secondary',
      name: 'Button/Secondary',
      source: { figmaKey: 'figma-key-button-secondary', figmaName: 'Button/Secondary', nodeId: '1:11' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      tree: { kind: 'element', id: '1:11', name: 'ButtonSecondary', children: [] },
    },
    {
      id: 'cmp-button-danger',
      name: 'Button/Danger',
      source: { figmaKey: 'figma-key-button-danger', figmaName: 'Button/Danger', nodeId: '1:12' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      tree: { kind: 'element', id: '1:12', name: 'ButtonDanger', children: [] },
    },
  ],
} satisfies Ir
