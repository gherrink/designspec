/**
 * Plan 07-04 Task 1 — `stripPulledAt` (Tests 11-14).
 *
 * Verifies the determinism guarantor that lives BEFORE the emitter loop in
 * `runPull` (REQ-non-functional/determinism, threat T-7-08).
 */
import type { Ir } from '@designspec/core'
import { describe, expect, it } from 'vitest'
import { stripPulledAt } from './stripPulledAt.js'

// Synthetic IR fixture — uses real `Ir` field names (`tokens`, not
// `collections`; `source.fileId`, not `figmaKey`) per
// `packages/core/src/ir/types.ts`.
function makeFixtureIr(): Ir {
  return {
    source: {
      fileId: 'F123',
      fileName: 'Example',
      fileVersion: 'v1',
      pulledAt: '2026-05-10T12:00:00Z',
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
        source: { figmaKey: 'F123', figmaName: 'Button', nodeId: '1:1' },
        props: [],
        slots: [],
        tokensUsed: [],
        variants: null,
        notes: [],
        tree: { kind: 'element', id: '1:1', name: 'Button', children: [] },
      },
    ],
  }
}

describe('stripPulledAt (REQ-non-functional/determinism)', () => {
  it('test 11 — removes source.pulledAt from the IR', () => {
    const ir = makeFixtureIr()
    const stripped = stripPulledAt(ir)
    // pulledAt must not survive the strip — emitters cannot accidentally include it.
    expect((stripped.source as Record<string, unknown>).pulledAt).toBeUndefined()
  })

  it('test 12 — does not mutate the input', () => {
    const ir = makeFixtureIr()
    const before = ir.source.pulledAt
    stripPulledAt(ir)
    expect(ir.source.pulledAt).toBe(before)
    expect(ir.source.pulledAt).toBe('2026-05-10T12:00:00Z')
  })

  it('test 13 — defensive: missing source returns the IR unchanged (no throw)', () => {
    // Synthetic shape — the canonical Ir type requires source, but tests/utility
    // callers may construct IRs without it. The function MUST be total here.
    const ir = { ...makeFixtureIr(), source: undefined } as unknown as Ir
    const stripped = stripPulledAt(ir)
    expect(stripped.source).toBeUndefined()
  })

  it('test 14 — all other IR fields round-trip unchanged', () => {
    const ir = makeFixtureIr()
    const stripped = stripPulledAt(ir)
    expect(stripped.components).toEqual(ir.components)
    expect(stripped.tokens).toEqual(ir.tokens)
    // Only pulledAt should differ on the source.
    const originalSourceMinusPulledAt = { ...ir.source }
    delete (originalSourceMinusPulledAt as Record<string, unknown>).pulledAt
    expect(stripped.source).toEqual(originalSourceMinusPulledAt)
  })
})
