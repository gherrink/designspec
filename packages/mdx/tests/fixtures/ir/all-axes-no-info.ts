import type { Ir } from '@designspec/core'

/**
 * All-axes-no-info IR fixture (Phase 08.5 Plan 01 Task 1 — D8.5-15 edge case).
 *
 * Synthetic 2-axis Component where EVERY axis is "no-info" per the D8.5-03
 * predicate: for every cartesian tuple of the other axes, the set of
 * `(property, tokenName, nodeName ?? '')` triples is identical across all
 * values of the axis. The simplest construction satisfying this for both
 * axes simultaneously: identical `tokensUsed` on every cell of the matrix.
 *
 * Shape:
 *   - Axes: `mode` × `density`, each with 2 values (2 × 2 = 4 cells).
 *   - Every cell carries the same single `tokensUsed` ref
 *     `{ property: 'background', tokenName: 'surface.base' }` (no `nodeName`).
 *   - Top-level `Component.tokensUsed` post-stripForEmit is the union-dedup:
 *     a single ref matching every cell's contribution.
 *   - Component name `SwatchPanel` — root `tree.name === 'SwatchPanel'` (NOT
 *     a variant-axis name) so Phase 08.5 Wave 5's root-tag override is a
 *     no-op here and the fixture isolates the no-info-axis suppression
 *     path under the upcoming Wave 4 changes.
 *
 * Why a separate fixture (Landmine #8 of 08.5-RESEARCH.md):
 * `multi-axis-button.ts` has sparse `entries` where each axis varies — none
 * of its axes are no-info. The degenerate "every axis is no-info" path
 * (Wave 4 — D8.5-15) has no existing fixture; this file fills the gap.
 *
 * Wave 1 usage: this fixture is consumed by the round-trip property test
 * `tests/body/parse-body.test.ts` to assert the parser handles a fully
 * symmetric `entries` map. Wave 4 will use it to exercise the no-info-axis
 * suppression renderer (`*Tokens do not vary by \`mode\`.*` etc.).
 */
export const allAxesNoInfo = {
  source: {
    fileId: 'fixture-all-axes-no-info',
    fileName: 'All-Axes-No-Info Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-16T00:00:00.000Z',
    designspecVersion: '0.0.0-test',
  },
  tokens: [],
  components: [
    {
      id: 'cmp-swatch-panel',
      name: 'SwatchPanel',
      source: {
        figmaKey: 'figma-key-swatch-panel',
        figmaName: 'SwatchPanel',
        nodeId: '900:0',
      },
      props: [],
      slots: [],
      // Union-dedup: every cell carries the same single ref → top-level is a
      // single-element array. Matches `stripForEmit.ts:83-94` three-tuple
      // pre-sort (single element so order is trivially stable).
      tokensUsed: [{ property: 'background', tokenName: 'surface.base' }],
      variants: {
        // Two axes — both will be flagged "no-info" by the D8.5-03 predicate.
        axes: [
          { name: 'mode', values: ['light', 'dark'], default: 'light' },
          { name: 'density', values: ['compact', 'comfortable'], default: 'compact' },
        ],
        // Cartesian product: 4 cells. Identical `tokensUsed` on every cell.
        // cellKey format `${axis.name}=${axis.value}` segments joined by `,`
        // (no spaces) in axes-index order — matches `compose.ts:161`.
        entries: {
          'mode=light,density=compact': {
            tokensUsed: [{ property: 'background', tokenName: 'surface.base' }],
          },
          'mode=light,density=comfortable': {
            tokensUsed: [{ property: 'background', tokenName: 'surface.base' }],
          },
          'mode=dark,density=compact': {
            tokensUsed: [{ property: 'background', tokenName: 'surface.base' }],
          },
          'mode=dark,density=comfortable': {
            tokensUsed: [{ property: 'background', tokenName: 'surface.base' }],
          },
        },
      },
      notes: [],
      // Root tag is the Component name itself — NOT a variant-axis name. This
      // keeps Wave 5's D8.5-05 root-tag override a no-op for this fixture so
      // the no-info-axis path is isolated.
      tree: {
        kind: 'element',
        id: '900:0',
        name: 'SwatchPanel',
        children: [],
      },
    },
  ],
} as const satisfies Ir
