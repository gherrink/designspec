/**
 * Plan 07-04 Task 1 — primitives unit tests:
 *   - stableStringify (Tests 1-6)
 *   - shortHash       (Tests 7-10)
 *   - diffById        (Tests 15-20)
 *
 * Task 2 will EXTEND this file with manifest-construction tests
 * (Tests 21-30 — buildManifest + writeManifest).
 *
 * Inline synthetic IR fixtures only — no committed fixture files needed for
 * pure-function unit tests.
 */
import { describe, expect, it } from 'vitest'
import { diffById, hashComponent, hashToken, shortHash, stableStringify } from './types.js'

// ============================================================================
// stableStringify — Tests 1-6
// ============================================================================

describe('stableStringify (D7-23)', () => {
  it('test 1 — sorts object keys lexicographically (key order normalized)', () => {
    expect(stableStringify({ b: 1, a: 2 })).toBe(stableStringify({ a: 2, b: 1 }))
  })

  it('test 2 — preserves array order (arrays are positionally significant)', () => {
    expect(stableStringify([1, 2, 3])).not.toBe(stableStringify([3, 2, 1]))
  })

  it('test 3 — null and undefined both serialize to "null"', () => {
    expect(stableStringify(null)).toBe('null')
    expect(stableStringify(undefined)).toBe('null')
  })

  it('test 4 — strings with quotes round-trip via standard JSON escapes', () => {
    const out = stableStringify({ s: 'with "quotes"' })
    // Outer wrapper plus the inner JSON-escaped string.
    expect(out).toContain('"s":"with \\"quotes\\""')
    // The whole thing must parse back as JSON.
    expect(() => JSON.parse(out)).not.toThrow()
  })

  it('test 5 — sorts inner-object keys at every level', () => {
    const out = stableStringify({ nested: { z: 1, a: 2 } })
    // Sorted: "a":2 must appear before "z":1 in the inner object.
    expect(out).toContain('"a":2,"z":1')
    expect(out).not.toContain('"z":1,"a":2')
  })

  it('test 6 — deterministic across 5 successive runs (REQ-non-functional/determinism)', () => {
    const complex = {
      source: { fileId: 'F1', fileName: 'X', fileVersion: 'v1' },
      components: [
        { id: 'C1', name: 'B', tokens: { x: 1, y: 2 } },
        { id: 'C2', name: 'A', tokens: { z: 3 } },
      ],
      misc: [null, 'string', 42, true, false],
    }
    const outs = Array.from({ length: 5 }, () => stableStringify(complex))
    // All 5 outputs byte-identical.
    expect(new Set(outs).size).toBe(1)
  })
})

// ============================================================================
// shortHash — Tests 7-10
// ============================================================================

describe('shortHash (D7-23)', () => {
  it('test 7 — returns a 16-character hex string', () => {
    const h = shortHash({ a: 1 })
    expect(h).toMatch(/^[0-9a-f]{16}$/)
  })

  it('test 8 — deterministic across calls with the same input', () => {
    expect(shortHash({ a: 1 })).toBe(shortHash({ a: 1 }))
  })

  it('test 9 — sensitive to value changes', () => {
    expect(shortHash({ a: 1 })).not.toBe(shortHash({ a: 2 }))
  })

  it('test 10 — key order does not affect hash (stableStringify normalizes)', () => {
    expect(shortHash({ a: 1, b: 2 })).toBe(shortHash({ b: 2, a: 1 }))
  })
})

// ============================================================================
// hashComponent / hashToken sanity (sub-tests for the helper combinators)
// ============================================================================

describe('hashComponent + hashToken — strip-key behavior (D7-23)', () => {
  it('hashComponent ignores `id` and `source.nodeId` but reflects `source.figmaKey`', () => {
    const a = { id: 'C1', name: 'Button', source: { figmaKey: 'F1', nodeId: '1:1' } }
    const b = { id: 'C2', name: 'Button', source: { figmaKey: 'F1', nodeId: '1:2' } }
    // Different ids and different nodeIds, same figmaKey + same name → same hash.
    expect(hashComponent(a)).toBe(hashComponent(b))
    const c = { id: 'C1', name: 'Button', source: { figmaKey: 'F2', nodeId: '1:1' } }
    // Different figmaKey → different hash.
    expect(hashComponent(a)).not.toBe(hashComponent(c))
  })

  it('hashToken ignores `id` but reflects `name` and `values`', () => {
    const a = { id: 'V1', name: 'color.primary', values: { 'M-LIGHT': { kind: 'literal', value: '#0066FF' } } }
    const b = { id: 'V2', name: 'color.primary', values: { 'M-LIGHT': { kind: 'literal', value: '#0066FF' } } }
    expect(hashToken(a)).toBe(hashToken(b))
    const c = { id: 'V1', name: 'color.primary', values: { 'M-LIGHT': { kind: 'literal', value: '#FF0000' } } }
    expect(hashToken(a)).not.toBe(hashToken(c))
  })
})

// ============================================================================
// diffById — Tests 15-20 (D7-24 + Backlog G8)
// ============================================================================

describe('diffById (D7-24 + Backlog G8)', () => {
  it('test 15 — both empty → all buckets empty', () => {
    expect(diffById([], [])).toEqual({ added: [], removed: [], renamed: [], modified: [] })
  })

  it('test 16 — id only in prev → removed; id only in curr → added', () => {
    const prev = [{ id: 'A', name: 'A', hash: 'h1' }]
    const curr = [{ id: 'B', name: 'B', hash: 'h2' }]
    const result = diffById(prev, curr)
    expect(result.removed).toEqual(['A'])
    expect(result.added).toEqual(['B'])
    expect(result.renamed).toEqual([])
    expect(result.modified).toEqual([])
  })

  it('test 17 — same id, different name → renamed (NOT in removed or added)', () => {
    const prev = [{ id: 'C1', name: 'OldName', hash: 'h1' }]
    const curr = [{ id: 'C1', name: 'NewName', hash: 'h1' }]
    const result = diffById(prev, curr)
    expect(result.renamed).toEqual([{ from: 'OldName', to: 'NewName' }])
    expect(result.removed).toEqual([])
    expect(result.added).toEqual([])
    expect(result.modified).toEqual([])
  })

  it('test 18 — same id, same name, different hash → modified', () => {
    const prev = [{ id: 'C1', name: 'Button', hash: 'h1' }]
    const curr = [{ id: 'C1', name: 'Button', hash: 'h2' }]
    const result = diffById(prev, curr)
    expect(result.modified).toEqual(['Button'])
    expect(result.added).toEqual([])
    expect(result.removed).toEqual([])
    expect(result.renamed).toEqual([])
  })

  it('test 19 — renamed-AND-modified appears in renamed ONLY (D7-24)', () => {
    const prev = [{ id: 'C1', name: 'OldName', hash: 'h1' }]
    const curr = [{ id: 'C1', name: 'NewName', hash: 'h2' }] // both name AND hash changed
    const result = diffById(prev, curr)
    expect(result.renamed).toEqual([{ from: 'OldName', to: 'NewName' }])
    // NOT in modified — renames carry strictly more information.
    expect(result.modified).toEqual([])
    expect(result.added).toEqual([])
    expect(result.removed).toEqual([])
  })

  it('test 20 — same id, same name, same hash → no bucket', () => {
    const prev = [{ id: 'C1', name: 'Button', hash: 'h1' }]
    const curr = [{ id: 'C1', name: 'Button', hash: 'h1' }]
    expect(diffById(prev, curr)).toEqual({ added: [], removed: [], renamed: [], modified: [] })
  })
})
