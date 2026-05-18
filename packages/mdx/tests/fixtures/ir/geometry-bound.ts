import type { Ir } from '@designspec/core'

/**
 * Phase 08.6 fixture — token-bound geometry across every NodeStyle key (D8.6-09 bullet 1).
 *
 * Atomic Component with `variants: null`. `tree.style` populates the 8-key
 * `NodeStyle` (post-D10-06 amendment) entirely via `{ token: ... }` values
 * across every relevant property:
 *   - flow / align / justify (enums — bare)
 *   - gap (token)
 *   - padding-{top,right,bottom,left} (per-edge tokens)
 *   - radius (token)
 *   - borderWidth (token — Phase 08.6 D10-06 amendment)
 *   - size.width (token) + size.height (`'fill'` sentinel)
 *
 * Drives `renderGeometryBlock` to emit token names BARE (no `*(literal)*`
 * decoration anywhere) — the inverse of `geometry-literal`.
 *
 * Requirements covered: REQ-5 (single-axis path is irrelevant — atomic),
 * REQ-7 (token + enum + sentinel rendering), REQ-1 (borderWidth on
 * NodeStyle).
 *
 * The `tokens` collection lists every referenced token name so the fixture
 * is internally consistent (`IrSchema.parse` round-trip safe).
 */
export const geometryBound = {
  source: {
    fileId: 'fixture-geometry-bound',
    fileName: 'Geometry Bound Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-18T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [
    {
      id: 'col-geometry',
      name: 'geometry',
      modes: [{ id: 'mode-default', name: 'Default' }],
      variables: [
        {
          id: 'tok-radius-button',
          name: 'radius.button',
          type: 'FLOAT',
          values: { 'mode-default': { kind: 'literal', value: 8 } },
        },
        {
          id: 'tok-spacing-gap',
          name: 'spacing.button.gap',
          type: 'FLOAT',
          values: { 'mode-default': { kind: 'literal', value: 4 } },
        },
        {
          id: 'tok-spacing-l-x',
          name: 'spacing.button.l-x',
          type: 'FLOAT',
          values: { 'mode-default': { kind: 'literal', value: 16 } },
        },
        {
          id: 'tok-spacing-l-y',
          name: 'spacing.button.l-y',
          type: 'FLOAT',
          values: { 'mode-default': { kind: 'literal', value: 12 } },
        },
        {
          id: 'tok-border-width-s',
          name: 'border.width.s',
          type: 'FLOAT',
          values: { 'mode-default': { kind: 'literal', value: 1 } },
        },
        {
          id: 'tok-size-l-w',
          name: 'size.button.l-w',
          type: 'FLOAT',
          values: { 'mode-default': { kind: 'literal', value: 200 } },
        },
      ],
    },
  ],
  components: [
    {
      id: 'cmp-geometry-bound',
      name: 'GeometryBound',
      description: 'Phase 08.6 fixture — every NodeStyle key bound to a token.',
      source: { figmaKey: 'figma-key-geometry-bound', figmaName: 'GeometryBound', nodeId: '1:1' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      tree: {
        kind: 'element',
        id: '1:1',
        name: 'GeometryBound',
        style: {
          flow: 'row',
          gap: { token: 'spacing.button.gap' },
          padding: {
            top: { token: 'spacing.button.l-y' },
            right: { token: 'spacing.button.l-x' },
            bottom: { token: 'spacing.button.l-y' },
            left: { token: 'spacing.button.l-x' },
          },
          align: 'center',
          justify: 'center',
          radius: { token: 'radius.button' },
          borderWidth: { token: 'border.width.s' },
          size: { width: { token: 'size.button.l-w' }, height: 'fill' },
        },
        children: [],
      },
    },
  ],
} satisfies Ir
