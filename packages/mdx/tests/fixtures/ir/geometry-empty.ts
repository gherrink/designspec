import type { Ir } from '@designspec/core'

/**
 * Phase 08.6 fixture — atomic component with NO geometry (D8.6-09 bullet 4).
 *
 * Atomic Component (`variants: null`) whose root tree carries NO `style`
 * field. Drives the REQ-8 omit-empty path:
 *   - `renderGeometryBlock(c)` returns `''`.
 *   - `composeBody({ component: c, ... })` MUST NOT emit the `## Geometry`
 *     heading anywhere in `r.body`.
 *
 * Mirrors the `icon-search` smoketest scenario (an atomic component whose
 * sole purpose is to render the icon glyph; no layout vocabulary applies).
 *
 * Requirements covered: REQ-8 (omit-empty gate at both renderer + composer
 * level), regression guard against the `*Geometry does not vary by ...*`
 * suppression-note bug (Plan 06 GREEN — empty-bullet output suppresses the
 * note too).
 */
export const geometryEmpty = {
  source: {
    fileId: 'fixture-geometry-empty',
    fileName: 'Geometry Empty Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-18T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [
    {
      id: 'cmp-geometry-empty',
      name: 'GeometryEmpty',
      description: 'Phase 08.6 fixture — atomic component with no geometry; REQ-8 omit-empty.',
      source: { figmaKey: 'figma-key-geometry-empty', figmaName: 'GeometryEmpty', nodeId: '1:1' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      tree: {
        kind: 'element',
        id: '1:1',
        name: 'GeometryEmpty',
        // NO style field — Zod .strip() preserves the absence; renderer
        // sees undefined, decomposeNodeStyleToProperties returns [],
        // collectTriplesFromTree returns [], renderAtomicBulletList
        // returns '', and renderGeometryBlock returns '' (REQ-8).
        children: [],
      },
    },
  ],
} satisfies Ir
