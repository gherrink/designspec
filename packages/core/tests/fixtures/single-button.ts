import type { Ir } from '../../src/ir/types.ts'

/**
 * Full-featured single-component IR — exercises every Component branch:
 * - props: one of each Prop kind (boolean, text, instanceSwap)
 * - slots: one Slot with all fields populated
 * - tokensUsed: one TokenReference
 * - variants: a non-null VariantMatrix with axes + entries
 * - notes: one entry
 *
 * Used by:
 *   - tests/ir/helpers.test.ts (findComponent, mapComponents, immutability)
 *   - tests/ir/validate.test.ts (happy path)
 * D2-26 fixture #2.
 *
 * Phase 3 (D3-31): IconStar and IconArrow appended so rename ref-update tests have materialized references for `Prop.allowedComponents: ['IconStar', 'IconArrow']` and `Slot.preferredComponents: ['IconStar']` to walk.
 */
export const singleButton = {
  source: {
    fileId: 'fixture-single-button',
    fileName: 'Single Button Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-07T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [
    {
      id: 'col-color',
      name: 'color',
      modes: [{ id: 'mode-light', name: 'Light' }],
      variables: [
        {
          id: 'tok-brand-primary',
          name: 'color.brand.primary',
          type: 'COLOR',
          values: { 'mode-light': { kind: 'literal', value: '#0055ff' } },
        },
      ],
    },
  ],
  components: [
    {
      id: 'cmp-button',
      name: 'Button',
      description: 'Primary call-to-action button.',
      source: { figmaKey: 'figma-key-button', figmaName: 'Button', nodeId: '1:2' },
      props: [
        { kind: 'boolean', name: 'disabled', default: false },
        { kind: 'text', name: 'label', default: 'Click me' },
        { kind: 'instanceSwap', name: 'icon', allowedComponents: ['IconStar', 'IconArrow'] },
      ],
      slots: [
        {
          name: 'content',
          description: 'Inner content of the button.',
          preferredComponents: ['IconStar'],
          hasDefaultContent: true,
          nodeId: '1:3',
        },
      ],
      tokensUsed: [{ property: 'background', tokenName: 'color.brand.primary' }],
      variants: {
        axes: [{ name: 'tone', values: ['primary', 'secondary'] }],
        entries: { 'tone=secondary': { description: 'Secondary tone variant.' } },
      },
      notes: ['Use Title Case for button labels.'],
      // Phase 08.2 / ADR-0010 D-01: Component.tree is REQUIRED; minimal atomic
      // tree for the existing fixture (no children → renders self-closing).
      tree: { kind: 'element', id: '1:2', name: 'Button', children: [] },
    },
    {
      id: 'cmp-icon-star',
      name: 'IconStar',
      source: { figmaKey: 'figma-key-icon-star', figmaName: 'IconStar', nodeId: '2:1' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      tree: { kind: 'element', id: '2:1', name: 'IconStar', children: [] },
    },
    {
      id: 'cmp-icon-arrow',
      name: 'IconArrow',
      source: { figmaKey: 'figma-key-icon-arrow', figmaName: 'IconArrow', nodeId: '2:2' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      tree: { kind: 'element', id: '2:2', name: 'IconArrow', children: [] },
    },
  ],
} satisfies Ir
