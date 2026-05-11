import type { Ir } from '@designspec/core'

/**
 * HeaderMobile IR fixture — Phase 8 success-criterion-#4 smoketest target (D8-35).
 *
 * Mirrors ADR-0008 § Worked Examples "Composing — HeaderMobile" (lines 326-345)
 * with three multi-axis variants, a populated `composition`, and three slots.
 * The atomic `IconButton` and `Logo` components are included so the composition
 * leaves resolve to in-fixture components (self-consistency for any future
 * end-to-end test that walks the composition graph).
 *
 * Exercises in one fixture:
 *   - composition: ['IconButton', 'Logo'] (populated, alphabetical) — D8-04
 *   - 3 multi-axis variants, all with `default` populated (D8-01 / D8-05)
 *   - 3 slots (leading, title, actions) covering preferredComponents + hasDefaultContent permutations
 *   - tokensUsed populated across multiple groups (color + spacing) for D8-27 grouping
 *   - notes empty (HeaderMobile case is structural, not annotated)
 *   - designspecVersion pinned to '0.1.0' per RESEARCH.md Pitfall 2
 */
export const headerMobile = {
  source: {
    fileId: 'fixture-header-mobile',
    fileName: 'Header Mobile Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-11T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [
    {
      id: 'cmp-header-mobile',
      name: 'HeaderMobile',
      description: 'Mobile-format header with leading icon, centred title, and trailing actions.',
      source: { figmaKey: 'figma-key-header-mobile', figmaName: 'HeaderMobile', nodeId: '10:1' },
      props: [],
      slots: [
        {
          name: 'leading',
          description: 'Leading slot — typically the brand logo.',
          preferredComponents: ['Logo'],
          hasDefaultContent: true,
        },
        {
          name: 'title',
          description: 'Centred title text node.',
          preferredComponents: [],
          hasDefaultContent: false,
        },
        {
          name: 'actions',
          description: 'Trailing actions row (icon buttons).',
          preferredComponents: ['IconButton'],
          hasDefaultContent: false,
        },
      ],
      tokensUsed: [
        { property: 'background', tokenName: 'color.surface.elevated' },
        { property: 'paddingX', tokenName: 'spacing.md' },
      ],
      variants: {
        axes: [
          { name: 'sidebar', values: ['open', 'close'], default: 'close' },
          { name: 'size', values: ['s', 'l'], default: 's' },
          { name: 'state', values: ['default', 'hover'], default: 'default' },
        ],
        entries: {},
      },
      notes: [],
      // Phase 8 D8-04: composition is alphabetical (extractor contract).
      composition: ['IconButton', 'Logo'],
    },
    {
      id: 'cmp-icon-button',
      name: 'IconButton',
      source: { figmaKey: 'figma-key-icon-button', figmaName: 'IconButton', nodeId: '11:1' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      composition: [],
    },
    {
      id: 'cmp-logo',
      name: 'Logo',
      source: { figmaKey: 'figma-key-logo', figmaName: 'Logo', nodeId: '12:1' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      composition: [],
    },
  ],
} satisfies Ir
