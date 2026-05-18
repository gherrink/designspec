import type { Ir } from '@designspec/core'

/**
 * Phase 08.6 fixture — pure-literal geometry across every NodeStyle key (D8.6-09 bullet 2).
 *
 * Atomic Component with `variants: null`. `tree.style` populates with raw
 * `{ value: N }` literals (NEVER tokens) — every numeric field renders with
 * the byte-exact `*(literal)*` flag.
 *
 * Mix of integer + fractional literals to exercise REQ-7's
 * `${n}px *(literal)*` template:
 *   - integer literals: gap=4, padding={4,8,4,16}, radius=8, borderWidth=1
 *   - fractional literal: padding-top=8.5 (covers REQ-7 fractional path)
 *   - size.width=200 + size.height=40 (numeric)
 *
 * Note: the fixture is PRE-meaning-filter. `applyMeaningFilter` (Plan 04)
 * would drop `gap: { value: 0 }` because zero is the default — but `gap:
 * { value: 4 }` survives the filter. Use this fixture upstream of the
 * filter or alongside fixtures whose meaning-filter behavior is asserted
 * separately.
 *
 * Requirements covered: REQ-5 (atomic — no projection table), REQ-7
 * (literal rendering with `px` + italic flag, fractional literals),
 * REQ-1 (borderWidth as 8th NodeStyle key).
 */
export const geometryLiteral = {
  source: {
    fileId: 'fixture-geometry-literal',
    fileName: 'Geometry Literal Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-18T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [
    {
      id: 'cmp-geometry-literal',
      name: 'GeometryLiteral',
      description: 'Phase 08.6 fixture — every numeric NodeStyle key as a literal value.',
      source: { figmaKey: 'figma-key-geometry-literal', figmaName: 'GeometryLiteral', nodeId: '1:1' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      tree: {
        kind: 'element',
        id: '1:1',
        name: 'GeometryLiteral',
        style: {
          flow: 'row',
          gap: { value: 4 },
          padding: {
            top: { value: 8.5 }, // REQ-7 fractional literal
            right: { value: 16 },
            bottom: { value: 8 },
            left: { value: 16 },
          },
          align: 'center',
          justify: 'center',
          radius: { value: 8 },
          borderWidth: { value: 1 },
          size: { width: { value: 200 }, height: { value: 40 } },
        },
        children: [],
      },
    },
  ],
} satisfies Ir
