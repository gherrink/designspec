import type { Ir } from '@designspec/core'

/**
 * Phase 08.6 fixture — multi-axis geometry variance (D8.6-09 bullet 3).
 *
 * Variant Component with TWO axes:
 *   - `size: ['l', 'm', 's']`     — drives `padding` variance
 *   - `state: ['default', 'hover']` — drives `borderWidth` variance
 *
 * Because BOTH axes drive geometry variance, the no-info predicate
 * (`computeGeometryNoInfoAxes` in `body/geometry.ts`) returns the empty
 * set — i.e. `survivingAxes.length === 2` → `renderMultiAxisFallback`
 * (REQ-6 per-cell `### axis-tuple` block path), NOT the single-axis
 * projection table (REQ-5).
 *
 * Tree shape: every entry carries a full TreeNode (per `schema.ts:281`
 * — full, not partial). All cells share the same `kind`/`id`/`name`/
 * `children` shape; only `tree.style` differs across cells.
 *
 * Cells populated (6 of 6, no sparse entries — exercises the path where
 * every cell has its own `tree`):
 *   - size=l,state=default — padding 16/12, borderWidth 1
 *   - size=l,state=hover   — padding 16/12, borderWidth 2
 *   - size=m,state=default — padding 12/8,  borderWidth 1
 *   - size=m,state=hover   — padding 12/8,  borderWidth 2
 *   - size=s,state=default — padding 8/4,   borderWidth 1
 *   - size=s,state=hover   — padding 8/4,   borderWidth 2
 *
 * Requirements covered: REQ-5 (single-axis path negative — does NOT fire),
 * REQ-6 (multi-axis fallback heading rendering), REQ-7 (`*(literal)*`
 * formatting persists in fallback bullets), REQ-1 (borderWidth on
 * NodeStyle).
 */
export const geometryMultiAxis = {
  source: {
    fileId: 'fixture-geometry-multi-axis',
    fileName: 'Geometry Multi-Axis Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-18T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [
    {
      id: 'cmp-geometry-multi-axis',
      name: 'GeometryMultiAxis',
      description: 'Phase 08.6 fixture — 2 axes (size + state) both driving geometry variance.',
      source: {
        figmaKey: 'figma-key-geometry-multi-axis',
        figmaName: 'GeometryMultiAxis',
        nodeId: '1:10',
      },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: {
        axes: [
          { name: 'size', values: ['l', 'm', 's'], default: 'l' },
          { name: 'state', values: ['default', 'hover'], default: 'default' },
        ],
        // Per-cell entries with per-cell `tree.style` overrides. Shape
        // mirrors what Plan 03's `groupVariantsHelper` extension would
        // populate (08.6-ASSUMPTIONS-CONFIRMED §1) — the test fixture
        // pre-populates these directly so Plan 05 / Plan 06 paths exercise
        // BRANCH A end-to-end.
        entries: {
          'size=l,state=default': {
            tree: {
              kind: 'element',
              id: '1:10',
              name: 'GeometryMultiAxis',
              style: {
                padding: {
                  top: { value: 12 },
                  right: { value: 16 },
                  bottom: { value: 12 },
                  left: { value: 16 },
                },
                borderWidth: { value: 1 },
              },
              children: [],
            },
          },
          'size=l,state=hover': {
            tree: {
              kind: 'element',
              id: '1:10',
              name: 'GeometryMultiAxis',
              style: {
                padding: {
                  top: { value: 12 },
                  right: { value: 16 },
                  bottom: { value: 12 },
                  left: { value: 16 },
                },
                borderWidth: { value: 2 },
              },
              children: [],
            },
          },
          'size=m,state=default': {
            tree: {
              kind: 'element',
              id: '1:10',
              name: 'GeometryMultiAxis',
              style: {
                padding: {
                  top: { value: 8 },
                  right: { value: 12 },
                  bottom: { value: 8 },
                  left: { value: 12 },
                },
                borderWidth: { value: 1 },
              },
              children: [],
            },
          },
          'size=m,state=hover': {
            tree: {
              kind: 'element',
              id: '1:10',
              name: 'GeometryMultiAxis',
              style: {
                padding: {
                  top: { value: 8 },
                  right: { value: 12 },
                  bottom: { value: 8 },
                  left: { value: 12 },
                },
                borderWidth: { value: 2 },
              },
              children: [],
            },
          },
          'size=s,state=default': {
            tree: {
              kind: 'element',
              id: '1:10',
              name: 'GeometryMultiAxis',
              style: {
                padding: {
                  top: { value: 4 },
                  right: { value: 8 },
                  bottom: { value: 4 },
                  left: { value: 8 },
                },
                borderWidth: { value: 1 },
              },
              children: [],
            },
          },
          'size=s,state=hover': {
            tree: {
              kind: 'element',
              id: '1:10',
              name: 'GeometryMultiAxis',
              style: {
                padding: {
                  top: { value: 4 },
                  right: { value: 8 },
                  bottom: { value: 4 },
                  left: { value: 8 },
                },
                borderWidth: { value: 2 },
              },
              children: [],
            },
          },
        },
      },
      notes: [],
      // Default-cell tree (D-34) — matches the size=l,state=default cell's
      // style verbatim per the Plan 03 variant-tree population contract.
      tree: {
        kind: 'element',
        id: '1:10',
        name: 'GeometryMultiAxis',
        style: {
          padding: {
            top: { value: 12 },
            right: { value: 16 },
            bottom: { value: 12 },
            left: { value: 16 },
          },
          borderWidth: { value: 1 },
        },
        children: [],
      },
    },
  ],
} satisfies Ir
