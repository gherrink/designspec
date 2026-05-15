import type { Ir } from '@designspec/core'

/**
 * Multi-axis Button fixture (260515-cfa Task 4).
 *
 * Asserts the MDX emitter is multi-axis-capable end-to-end (RESEARCH §4 —
 * `schematic.ts`, `tables.ts`, `serialize.ts` already loop `axes`).
 *
 * Three axes (variant × size × state) with per-axis defaults; no other
 * Component fields populated so the rendered output isolates the variants
 * surface.
 */
export const multiAxisButton = {
  source: {
    fileId: 'fixture-multi-axis-button',
    fileName: 'Multi-Axis Button Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-15T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [
    {
      id: 'cmp-button',
      name: 'Button',
      source: { figmaKey: 'figma-key-multi-axis-button', figmaName: 'Button', nodeId: '1:10' },
      props: [],
      slots: [],
      tokensUsed: [],
      // 260515-cfa: three axes with per-axis defaults. Schematic + Variants
      // table + frontmatter all already iterate `axes` (no runtime changes
      // shipped in this task — fixture-only regression).
      variants: {
        axes: [
          { name: 'variant', values: ['primary', 'secondary', 'tertiary', 'gradient'], default: 'primary' },
          { name: 'size', values: ['s', 'm', 'l'], default: 'm' },
          { name: 'state', values: ['default', 'hover', 'focus'], default: 'default' },
        ],
        entries: {},
      },
      notes: [],
      composition: [],
    },
  ],
} satisfies Ir
