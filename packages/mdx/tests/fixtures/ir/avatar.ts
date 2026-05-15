import type { Ir } from '@designspec/core'

/**
 * Atomic-component IR fixture per ADR-0010 D-38 + RESEARCH Pitfall 6.
 *
 * Avatar is the canonical "no structure to add" component — a single self-
 * closing root tag with size variants, alt + src text props, and an
 * empty-children tree root. The empty-children form is REQUIRED (Pitfall 6:
 * `tree: undefined` / `tree: null` is rejected by the Plan 01 schema; the
 * empty children array `[]` is the explicit atomic shape).
 *
 * The walker (Plan 04 D-22..D-30) renders the atomic empty-children root as
 * `<Avatar />` — variant axes / prop attributes do NOT appear on the
 * schematic root; they live in the ## Variants / ## Props tables (D8-13 /
 * D8-14 preserved). The ADR-0010 D10-09 prose-form `<Avatar size="sm|md|lg"
 * alt="" src="" />` is descriptive of the Avatar's semantic shape, not the
 * canonical walker output.
 *
 * Phase 08.2 / Plan 05 Task 5.3.
 */
export const avatar = {
  source: {
    fileId: 'fixture-avatar',
    fileName: 'Avatar Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-15T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [
    {
      id: 'cmp-avatar',
      name: 'Avatar',
      source: { figmaKey: 'figma-key-avatar', figmaName: 'Avatar', nodeId: '1:1' },
      props: [
        { kind: 'text', name: 'alt', default: '' },
        { kind: 'text', name: 'src', default: '' },
      ],
      slots: [],
      tokensUsed: [],
      // D-38 / RESEARCH Pitfall 6: variants populated (size axis with 3
      // values), entries empty — atomic shape with axes still surfaces them
      // via the ## Variants table.
      variants: {
        axes: [{ name: 'size', values: ['sm', 'md', 'lg'] }],
        entries: {},
      },
      notes: [],
      // RESEARCH Pitfall 6 lines 680-700: empty-children root REQUIRED for
      // atomic Avatar. The walker (D-22..D-30) renders this as `<Avatar />`.
      tree: {
        kind: 'element',
        id: '1:1',
        name: 'Avatar',
        children: [],
      },
    },
  ],
} satisfies Ir
