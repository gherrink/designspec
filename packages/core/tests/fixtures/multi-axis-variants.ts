import type { Component, Ir } from '../../src/ir/types.ts'

/**
 * Multi-axis variant components — exercises `groupVariantsHelper` multi-axis
 * loop (260515-cfa Task 2).
 *
 * Twelve sibling Button components plus one unrelated Component, with names
 * shaped after Figma's variant-child convention (`variant=primary, size=s,
 * state=default`). Three axes (variant × size × state) at:
 *
 *   - `variant: [primary, secondary]` — two values per axis
 *   - `size:    [s, m, l]`
 *   - `state:   [default, hover]`
 *
 * 2 × 3 × 2 = 12 components.
 *
 * Used by:
 *   - tests/transforms/groupVariants.test.ts (multi-axis dedup + order tests)
 *
 * Imports follow D6-29 (bare-package import would require `from
 * '@designspec/core'`; we use the local source path because we're INSIDE
 * @designspec/core).
 */

/**
 * Per-cell tokensUsed map keyed by `variant-size-state` tuple. Populated for a
 * handful of representative cells so the per-cell entries population tests
 * (quick-260515-h0l Task 1) can assert both populated and empty cells.
 *
 * Cells NOT listed here get `tokensUsed: []` — empty per-cell entries.
 */
const PER_CELL_TOKENS: Record<string, Array<{ property: string, tokenName: string }>> = {
  'primary-l-default': [
    { property: 'background', tokenName: 'action.primary.background' },
    { property: 'text', tokenName: 'action.primary.text' },
  ],
  'primary-l-hover': [
    { property: 'background', tokenName: 'action.primary.background-hover' },
  ],
  'secondary-m-default': [
    { property: 'background', tokenName: 'action.secondary.background' },
  ],
}

function makeButton(variant: string, size: string, state: string, nodeIndex: number): Component {
  const figmaName = `variant=${variant}, size=${size}, state=${state}`
  const tokensUsed = PER_CELL_TOKENS[`${variant}-${size}-${state}`] ?? []
  return {
    id: `cmp-button-${variant}-${size}-${state}`,
    name: `Button/${figmaName}`,
    source: {
      figmaKey: `figma-key-button-${variant}-${size}-${state}`,
      figmaName,
      nodeId: `1:${100 + nodeIndex}`,
    },
    props: [],
    slots: [],
    tokensUsed,
    variants: null,
    notes: [],
    // Phase 08.2 / ADR-0010 D-01: Component.tree is REQUIRED.
    tree: { kind: 'element', id: `1:${100 + nodeIndex}`, name: `Button-${variant}-${size}-${state}`, children: [] },
  }
}

const variants = ['primary', 'secondary'] as const
const sizes = ['s', 'm', 'l'] as const
const states = ['default', 'hover'] as const

const buttonComponents = variants.flatMap((variant, vi) =>
  sizes.flatMap((size, si) =>
    states.map((state, sti) => makeButton(variant, size, state, vi * 6 + si * 2 + sti)),
  ),
)

export const multiAxisVariants = {
  source: {
    fileId: 'fixture-multi-axis-variants',
    fileName: 'Multi-Axis Variants Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-15T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [
    ...buttonComponents,
    // Unrelated component to verify the match predicate filters correctly.
    {
      id: 'cmp-unrelated',
      name: 'Unrelated',
      source: { figmaKey: 'figma-key-unrelated', figmaName: 'Unrelated', nodeId: '9:9' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      tree: { kind: 'element', id: '9:9', name: 'Unrelated', children: [] },
    },
  ],
} satisfies Ir
