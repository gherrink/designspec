// @ts-expect-error Plan 02-02 ships src/ir/types.ts; until then this import is unresolved (per plan 02-01 Wave 0 forward-reference contract). Plan 02-02 MUST remove this directive.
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
    },
  ],
} satisfies Ir
