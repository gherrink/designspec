import type { Ir } from '@designspec/core'

/**
 * Primary IR fixture for Phase 5 — copied from packages/core/tests/fixtures/single-button.ts
 * per D5-19 (cross-package test-internal imports break encapsulation per D2-26).
 *
 * Exercises every Component branch:
 *   - props: one of each Prop kind (boolean, text, instanceSwap)
 *   - slots: one Slot with all fields populated INCLUDING nodeId (must be stripped per D5-10)
 *   - tokensUsed: one TokenReference
 *   - variants: a non-null VariantMatrix with axes + entries
 *   - notes: one entry (must render in `## Notes` section per D5-07)
 *   - source.pulledAt: present (must be stripped per D5-11)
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
      // Phase 8 D8-01: axes[0] omits `default` to exercise the omit-default path
      // (the populated-default path is exercised by single-button-with-notes / single-button-without-notes).
      variants: {
        axes: [{ name: 'tone', values: ['primary', 'secondary'] }],
        entries: { 'tone=secondary': { description: 'Secondary tone variant.' } },
      },
      notes: ['Use Title Case for button labels.'],
      // Phase 08.2 / Plan 05 (D-01, D-35): tree REQUIRED, composition REMOVED.
      // The Button root contains the `content` slot and 2 InstanceNode children
      // (IconArrow, IconStar). InstanceNode.componentName drives the
      // emit-time-derived frontmatter `composition: [IconArrow, IconStar]`
      // (D-32, alpha sort AFTER dedup) AND the schematic walker emits
      // <IconArrow /> and <IconStar /> per D-30 (instance leaves, self-closing).
      tree: {
        kind: 'element',
        id: '1:2',
        name: 'Button',
        children: [
          { kind: 'slot', id: '1:3', name: 'content', slotName: 'content' },
          { kind: 'instance', id: '1:4', name: 'IconArrow', componentName: 'IconArrow' },
          { kind: 'instance', id: '1:5', name: 'IconStar', componentName: 'IconStar' },
        ],
      },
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
