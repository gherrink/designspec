/**
 * IR fixture: happy-path baseline with 3 components and 1 token collection.
 *
 * Used by Plan 04 unit tests (manifest baseline) and Plan 07 e2e tests (full
 * pull happy path).
 *
 * Field names follow the canonical `Ir` shape in
 * `packages/core/src/ir/types.ts`:
 *   - `source.fileId` (NOT `figmaKey`), `source.pulledAt`
 *   - `tokens` collection list (NOT `collections`)
 *   - `TokenVariable.values` keyed by mode id (NOT `valuesByMode`)
 *   - `TokenValue.kind` ('literal' | 'alias') with `value` for literal,
 *     `ref` for alias
 *   - `Component.source.figmaKey` / `figmaName` / `nodeId`
 *   - `Component.variants: VariantMatrix | null` (null for v1 simple cases)
 *
 * `source.pulledAt` is set so `stripPulledAt` has something to strip during
 * Test 37.
 */
import type { Ir } from '@designspec/core'

export const happyPath3Components: Ir = {
  source: {
    fileId: 'F-HAPPY',
    fileName: 'Happy Path Example',
    fileVersion: 'v1',
    pulledAt: '2026-05-10T12:00:00.000Z',
    designspecVersion: '0.6.0',
  },
  tokens: [
    {
      id: 'COL-COLOR',
      name: 'color',
      modes: [{ id: 'M-LIGHT', name: 'Light' }],
      variables: [
        {
          id: 'V-PRIMARY',
          name: 'color.primary',
          type: 'COLOR',
          values: { 'M-LIGHT': { kind: 'literal', value: '#0066FF' } },
        },
      ],
    },
  ],
  components: [
    {
      id: 'C-BUTTON',
      name: 'Button',
      description: '',
      source: { figmaKey: 'F-HAPPY', figmaName: 'Button', nodeId: '1:1' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      tree: { kind: 'element', id: '1:1', name: 'Button', children: [] },
    },
    {
      id: 'C-CARD',
      name: 'Card',
      description: '',
      source: { figmaKey: 'F-HAPPY', figmaName: 'Card', nodeId: '1:2' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      tree: { kind: 'element', id: '1:2', name: 'Card', children: [] },
    },
    {
      id: 'C-MODAL',
      name: 'Modal',
      description: '',
      source: { figmaKey: 'F-HAPPY', figmaName: 'Modal', nodeId: '1:3' },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      tree: { kind: 'element', id: '1:3', name: 'Modal', children: [] },
    },
  ],
}
