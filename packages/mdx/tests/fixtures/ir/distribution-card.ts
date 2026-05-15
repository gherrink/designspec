import type { Ir } from '@designspec/core'

/**
 * ADR-0010 D10-09 worked-example IR fixture — Distribution-Card.
 *
 * Phase 08.2 / Plan 05 Task 5.3 / D-37. Companion calibration target to
 * section-dark-cta-card; this fixture exercises the deeper / nested side of
 * the worked-example pair (HeroBlock + ItemList containing 3 Items each
 * with 2 Text children — a 3-deep nesting at the leaves).
 *
 * Tree shape per ADR-0010 lines 240-261:
 *   - Root element flow=column, gap=md, padding=lg, background.section.dark.
 *   - Child 1: HeroBlock element flow=column, gap=xs, with 3 Text children
 *     (boundProp title color text.inverse; boundProp value color text.inverse;
 *     boundProp date color text.inverse-muted).
 *   - Child 2: ItemList element flow=column, gap=sm, with 3 Item element
 *     children. Each Item is flow=row, justify=between, with 2 Text children
 *     (item-N-name boundProp + color text.inverse-muted; item-N-amount
 *     boundProp + color text.inverse).
 *
 * Naming: `Distribution / Card` Figma name → `Distribution-Card`. HeroBlock
 * + ItemList + Item are designer-named frames preserved verbatim by the
 * normalizer + walker (D-09 / D10-02).
 *
 * Composition derivation (D-32): NO InstanceNode entries in this tree —
 * every child is an ElementNode or TextNode — so the derived
 * `composition:` array is empty and OMITTED from the frontmatter per the
 * D8-08 omit-empty rule.
 */
export const distributionCard = {
  source: {
    fileId: 'fixture-distribution-card',
    fileName: 'Distribution Card Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-15T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [
    {
      id: 'cmp-distribution-card',
      name: 'Distribution-Card',
      source: {
        figmaKey: 'figma-key-distribution-card',
        figmaName: 'Distribution / Card',
        nodeId: '200:0',
      },
      props: [
        { kind: 'text', name: 'date' },
        { kind: 'text', name: 'item-1-amount' },
        { kind: 'text', name: 'item-1-name' },
        { kind: 'text', name: 'item-2-amount' },
        { kind: 'text', name: 'item-2-name' },
        { kind: 'text', name: 'item-3-amount' },
        { kind: 'text', name: 'item-3-name' },
        { kind: 'text', name: 'title' },
        { kind: 'text', name: 'value' },
      ],
      slots: [],
      tokensUsed: [
        { property: 'background', tokenName: 'background.section.dark' },
      ],
      variants: null,
      notes: [],
      tree: {
        kind: 'element',
        id: '200:0',
        name: 'Distribution-Card',
        style: {
          flow: 'column',
          gap: { token: 'md' },
          padding: {
            top: { token: 'lg' },
            right: { token: 'lg' },
            bottom: { token: 'lg' },
            left: { token: 'lg' },
          },
        },
        tokens: [{ property: 'background', tokenName: 'background.section.dark' }],
        children: [
          {
            kind: 'element',
            id: '200:1',
            name: 'HeroBlock',
            style: { flow: 'column', gap: { token: 'xs' } },
            children: [
              {
                kind: 'text',
                id: '200:2',
                name: 'Title',
                boundProp: 'title',
                tokens: [{ property: 'color', tokenName: 'text.inverse' }],
              },
              {
                kind: 'text',
                id: '200:3',
                name: 'Value',
                boundProp: 'value',
                tokens: [{ property: 'color', tokenName: 'text.inverse' }],
              },
              {
                kind: 'text',
                id: '200:4',
                name: 'Date',
                boundProp: 'date',
                tokens: [{ property: 'color', tokenName: 'text.inverse-muted' }],
              },
            ],
          },
          {
            kind: 'element',
            id: '200:5',
            name: 'ItemList',
            style: { flow: 'column', gap: { token: 'sm' } },
            children: [
              {
                kind: 'element',
                id: '200:6',
                name: 'Item',
                style: { flow: 'row', justify: 'between' },
                children: [
                  {
                    kind: 'text',
                    id: '200:7',
                    name: 'ItemName',
                    boundProp: 'item-1-name',
                    tokens: [{ property: 'color', tokenName: 'text.inverse-muted' }],
                  },
                  {
                    kind: 'text',
                    id: '200:8',
                    name: 'ItemAmount',
                    boundProp: 'item-1-amount',
                    tokens: [{ property: 'color', tokenName: 'text.inverse' }],
                  },
                ],
              },
              {
                kind: 'element',
                id: '200:9',
                name: 'Item',
                style: { flow: 'row', justify: 'between' },
                children: [
                  {
                    kind: 'text',
                    id: '200:10',
                    name: 'ItemName',
                    boundProp: 'item-2-name',
                    tokens: [{ property: 'color', tokenName: 'text.inverse-muted' }],
                  },
                  {
                    kind: 'text',
                    id: '200:11',
                    name: 'ItemAmount',
                    boundProp: 'item-2-amount',
                    tokens: [{ property: 'color', tokenName: 'text.inverse' }],
                  },
                ],
              },
              {
                kind: 'element',
                id: '200:12',
                name: 'Item',
                style: { flow: 'row', justify: 'between' },
                children: [
                  {
                    kind: 'text',
                    id: '200:13',
                    name: 'ItemName',
                    boundProp: 'item-3-name',
                    tokens: [{ property: 'color', tokenName: 'text.inverse-muted' }],
                  },
                  {
                    kind: 'text',
                    id: '200:14',
                    name: 'ItemAmount',
                    boundProp: 'item-3-amount',
                    tokens: [{ property: 'color', tokenName: 'text.inverse' }],
                  },
                ],
              },
            ],
          },
        ],
      },
    },
  ],
} satisfies Ir
