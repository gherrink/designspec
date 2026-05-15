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
        // quick-260515-h0l: populate a representative subset of cells with
        // per-cell tokensUsed. cellKey format = `${axis.name}=${axis.value}`
        // segments joined by `,` (no spaces) in axes order. The render path
        // walks `axes` cartesian-product and looks up entries[cellKey] —
        // cells absent from this map (e.g. variant=tertiary,...) get skipped.
        entries: {
          'variant=primary,size=l,state=default': {
            tokensUsed: [
              { property: 'background', tokenName: 'action.primary.background' },
              { property: 'text', tokenName: 'action.primary.text' },
            ],
          },
          'variant=primary,size=l,state=hover': {
            tokensUsed: [
              { property: 'background', tokenName: 'action.primary.background-hover' },
            ],
          },
          'variant=secondary,size=m,state=default': {
            tokensUsed: [
              { property: 'background', tokenName: 'action.secondary.background' },
            ],
          },
        },
      },
      notes: [],
      // Phase 08.2 / Plan 05 (D-01, D-35): atomic-shape Button per RESEARCH
      // Pitfall 6. Multi-axis tree lives on the DEFAULT variant (D-34); per-cell
      // overrides in `entries` carry attribute-only changes and intentionally
      // omit `tree` (per-variant tree diffs deferred to ADR-0011 / D-33).
      tree: {
        kind: 'element',
        id: '1:10',
        name: 'Button',
        children: [],
      },
    },
  ],
} satisfies Ir
