/**
 * Tests for the source-builder layout utilities (D6-07, D6-11).
 *
 * RED gate: this file fails because `../../src/source-builder/layout.ts` does
 * not yet exist. GREEN gate (Plan 06-03 Task 2) implements the three exports
 * and turns every assertion below green.
 *
 * Cases are organized by exported function:
 *   1. sanitizeName       — `it.each` parameterized assertions (D6-11)
 *   2. detectCollectionCollisions — collision detection grouping (D6-11)
 *   3. layoutFor          — end-to-end layout derivation against IR-shaped input (D6-07)
 *
 * Phase 5 analog: packages/mdx/src/writer/kebab.ts + collision detection in
 * packages/mdx/src/emitter.ts. The Phase 6 sanitizer differs in two ways:
 *   - NO case-folding (preserves Figma's `Light` / `Dark` casing per D6-07).
 *   - Operates on collection + mode names separately (the layout joins them
 *     with `/` to form `<collection>/<mode>.json`).
 */
import type { SerializableIr } from '../../src/source-builder/strip.ts'
import { describe, expect, it } from 'vitest'
import { detectCollectionCollisions, layoutFor, sanitizeName } from '../../src/source-builder/layout.js'
import { multiModeTokens } from '../fixtures/ir/multi-mode-tokens.js'

// ---------------------------------------------------------------------------
// Local helper — synthesize a SerializableIr from minimal collection metadata.
// Variables/values are not consumed by layoutFor (which only reads collection
// and mode names), so we leave `variables: []` and supply just `id` + `name`.
// ---------------------------------------------------------------------------
function makeStrippedIr(
  collections: Array<{ id: string, name: string, modes: Array<{ id: string, name: string }> }>,
): SerializableIr {
  return {
    source: { fileId: 'fixture', fileVersion: '1' },
    tokens: collections.map(c => ({
      id: c.id,
      name: c.name,
      modes: c.modes,
      variables: [],
    })),
  }
}

// ---------------------------------------------------------------------------
// 1. sanitizeName (D6-11)
// ---------------------------------------------------------------------------
describe('sanitizeName (D6-11)', () => {
  it.each([
    ['color', 'color'], // 1: no change
    ['Color Light', 'Color-Light'], // 2: space → hyphen, NO lowercasing
    ['Color__Mode', 'Color-Mode'], // 3: underscores collapsed
    ['_Foo_', 'Foo'], // 4: leading/trailing hyphens stripped
    ['a/b\\c', 'a-b-c'], // 5: path separators replaced
    ['  spaces  ', 'spaces'], // 6: whitespace stripped
    ['___', ''], // 7: all-separator → empty (caller treats as invalid)
    ['a---b', 'a-b'], // 8: consecutive hyphens collapsed
  ])('case %# — %s → %s', (input, expected) => {
    expect(sanitizeName(input)).toBe(expected)
  })

  it('preserves casing (no case-folding per D6-07)', () => {
    expect(sanitizeName('Light')).toBe('Light')
    expect(sanitizeName('DARK')).toBe('DARK')
  })

  it('handles non-ASCII (Café) by replacing non-word characters with `-`', () => {
    // 'é' is a non-word character per JS \W; gets replaced with `-`, then trimmed.
    const out = sanitizeName('Café')
    expect(out).toBe('Caf')
  })
})

// ---------------------------------------------------------------------------
// 2. detectCollectionCollisions (D6-11)
// ---------------------------------------------------------------------------
describe('detectCollectionCollisions (D6-11)', () => {
  it('returns empty Map for a single non-empty input', () => {
    const collisions = detectCollectionCollisions(['Color'])
    expect(collisions.size).toBe(0)
  })

  it('returns empty Map when sanitized names differ', () => {
    const collisions = detectCollectionCollisions(['color', 'spacing'])
    expect(collisions.size).toBe(0)
  })

  it('detects exact duplicates: ["Color", "Color"] → Map{Color → [Color, Color]}', () => {
    const collisions = detectCollectionCollisions(['Color', 'Color'])
    expect(collisions.size).toBe(1)
    expect(collisions.get('Color')).toEqual(['Color', 'Color'])
  })

  it('detects sanitization collision: ["Color", "Color_"] → Map{Color → [Color, Color_]}', () => {
    // Both inputs sanitize to "Color" (the trailing underscore strips during
    // [\W_]+ replacement and the leading/trailing hyphen trim).
    const collisions = detectCollectionCollisions(['Color', 'Color_'])
    expect(collisions.size).toBe(1)
    const group = collisions.get('Color')
    expect(group).toBeDefined()
    expect(group!.sort()).toEqual(['Color', 'Color_'].sort())
  })

  it('does NOT case-fold: ["Color", "color"] → empty Map', () => {
    // Per D6-07 we do NOT lowercase. `Color` and `color` are distinct sanitized
    // names so they do not collide.
    const collisions = detectCollectionCollisions(['Color', 'color'])
    expect(collisions.size).toBe(0)
  })

  it('flags duplicate empty-sanitization: ["___", "___"] → Map{ "" → [___, ___] }', () => {
    const collisions = detectCollectionCollisions(['___', '___'])
    expect(collisions.size).toBe(1)
    expect(collisions.get('')).toEqual(['___', '___'])
  })

  it('flags single empty-sanitization: ["___"] → Map{ "" → [___] }', () => {
    // A single name that sanitizes to '' is also collision-worthy: the caller
    // routes the empty-string key to a "non-renderable name" Issue.
    const collisions = detectCollectionCollisions(['___'])
    expect(collisions.size).toBe(1)
    expect(collisions.get('')).toEqual(['___'])
  })
})

// ---------------------------------------------------------------------------
// 3. layoutFor (D6-07 / D6-11)
// ---------------------------------------------------------------------------
describe('layoutFor (D6-07 / D6-11)', () => {
  it('produces one entry per (collection, mode) on multi-mode-tokens fixture', () => {
    // multiModeTokens has the full Ir shape; layoutFor consumes the
    // SerializableIr shape (drops pulledAt + components). Build an in-memory
    // stripped view from the fixture's tokens.
    const stripped: SerializableIr = {
      source: {
        fileId: multiModeTokens.source.fileId,
        fileVersion: multiModeTokens.source.fileVersion,
      },
      tokens: multiModeTokens.tokens.map(c => ({
        id: c.id,
        name: c.name,
        modes: c.modes,
        variables: c.variables,
      })),
    }

    const result = layoutFor(stripped)

    expect(result.issues).toHaveLength(0)
    expect(result.entries).toHaveLength(2)
    const paths = result.entries.map(e => e.relativePath).sort()
    expect(paths).toEqual(['color/Dark.json', 'color/Light.json'])

    // Verify the original names round-trip into LayoutEntry.
    for (const entry of result.entries) {
      expect(entry.collectionName).toBe('color')
      expect(entry.collectionId).toBe('col-color')
      expect(['mode-light', 'mode-dark']).toContain(entry.modeId)
      expect(['Light', 'Dark']).toContain(entry.modeName)
    }
  })

  it('emits 2 error issues + 0 entries when two collections sanitize to the same name', () => {
    // `color` and `Color_` both produce sanitized name `color`/`Color`...
    // wait — sanitizeName('Color_') → 'Color' (trailing underscore stripped).
    // For these to collide, both sanitized names must match. Pick `Color` and
    // `Color_` so they collide on `Color`.
    const ir = makeStrippedIr([
      { id: 'col-1', name: 'Color', modes: [{ id: 'm1', name: 'Light' }] },
      { id: 'col-2', name: 'Color_', modes: [{ id: 'm2', name: 'Light' }] },
    ])

    const result = layoutFor(ir)

    expect(result.entries).toHaveLength(0)
    expect(result.issues).toHaveLength(2)

    for (const issue of result.issues) {
      expect(issue.severity).toBe('error')
      expect(issue.message).toContain('both produce sanitized name')
    }

    // Each issue should mention the OTHER colliding collection's name.
    const messages = result.issues.map(i => i.message)
    const issueForColor = messages.find(m => m.includes('\'Color\'') && m.includes('\'Color_\''))
    const issueForUnderscore = messages.find(m => m.includes('\'Color_\'') && m.includes('\'Color\''))
    expect(issueForColor).toBeDefined()
    expect(issueForUnderscore).toBeDefined()
  })

  it('emits well-formed messages (no `\'\'`) for exact-duplicate collection names — WR-03', () => {
    // Two collections with the *same* original name (e.g. `Color` / `Color`):
    // `originals.filter(n => n !== name)` produced an empty array, and the
    // rendered string contained `"and ''"`. The fix de-duplicates and
    // special-cases the all-duplicates path with a "is duplicated" message.
    const ir = makeStrippedIr([
      { id: 'col-1', name: 'Color', modes: [{ id: 'm1', name: 'Light' }] },
      { id: 'col-2', name: 'Color', modes: [{ id: 'm2', name: 'Light' }] },
    ])

    const result = layoutFor(ir)

    expect(result.entries).toHaveLength(0)
    expect(result.issues).toHaveLength(2)

    for (const issue of result.issues) {
      expect(issue.severity).toBe('error')
      // The malformed `''` empty-string token must NEVER appear in the message.
      expect(issue.message).not.toContain('\'\'')
      expect(issue.message).toContain('\'Color\'')
      expect(issue.message).toContain('is duplicated')
    }
  })

  it('emits an error issue and skips a collection whose sanitized name is empty', () => {
    const ir = makeStrippedIr([
      { id: 'col-bad', name: '___', modes: [{ id: 'm1', name: 'Light' }] },
      { id: 'col-good', name: 'spacing', modes: [{ id: 'm2', name: 'Default' }] },
    ])

    const result = layoutFor(ir)

    // Only `spacing/Default.json` survives.
    expect(result.entries).toHaveLength(1)
    expect(result.entries[0]!.relativePath).toBe('spacing/Default.json')
    expect(result.entries[0]!.collectionName).toBe('spacing')

    // One error issue for the empty-sanitization collection.
    const errorIssues = result.issues.filter(i => i.severity === 'error')
    expect(errorIssues).toHaveLength(1)
    expect(errorIssues[0]!.message).toContain('\'___\'')
    expect(errorIssues[0]!.message).toMatch(/empty/i)
  })

  it('emits an error issue and skips a single mode whose sanitized name is empty', () => {
    // Mode-name collisions across the same collection are impossible (modes
    // have unique IDs scoped per-collection), but a single mode whose
    // sanitized name is empty MUST be skipped with an error Issue.
    const ir = makeStrippedIr([
      {
        id: 'col-1',
        name: 'color',
        modes: [
          { id: 'm-good', name: 'Light' },
          { id: 'm-bad', name: '___' },
        ],
      },
    ])

    const result = layoutFor(ir)

    expect(result.entries).toHaveLength(1)
    expect(result.entries[0]!.relativePath).toBe('color/Light.json')

    const errorIssues = result.issues.filter(i => i.severity === 'error')
    expect(errorIssues).toHaveLength(1)
    expect(errorIssues[0]!.message).toContain('\'___\'')
  })

  it('returns empty entries + empty issues for an empty IR', () => {
    const ir = makeStrippedIr([])
    const result = layoutFor(ir)
    expect(result.entries).toEqual([])
    expect(result.issues).toEqual([])
  })

  it('emits an error issue and skips ALL colliding modes inside a single collection — WR-02', () => {
    // Two modes inside `color` with the same sanitized name (`Light`/`Light`).
    // Both must be skipped (no LayoutEntry produced for either) and a single
    // error Issue must be raised so the emitter never silently overwrites.
    const ir = makeStrippedIr([
      {
        id: 'col-color',
        name: 'color',
        modes: [
          { id: 'mode-1', name: 'Light' },
          { id: 'mode-2', name: 'Light' },
          { id: 'mode-3', name: 'Dark' },
        ],
      },
    ])

    const result = layoutFor(ir)

    // Only `Dark` survives; both colliding `Light` modes are skipped.
    expect(result.entries).toHaveLength(1)
    expect(result.entries[0]!.relativePath).toBe('color/Dark.json')
    expect(result.entries[0]!.modeId).toBe('mode-3')

    const errorIssues = result.issues.filter(i => i.severity === 'error')
    expect(errorIssues).toHaveLength(1)
    expect(errorIssues[0]!.message).toContain('color')
    expect(errorIssues[0]!.message).toContain('Light')
    expect(errorIssues[0]!.message).toMatch(/multiple modes/)
  })

  it('emits an error issue when modes collide via sanitization (e.g. `Light Mode` vs `Light_Mode`) — WR-02', () => {
    // sanitizeName('Light Mode') === 'Light-Mode' === sanitizeName('Light_Mode').
    // Distinct original strings, same sanitized output → silent file overwrite
    // without WR-02 enforcement. Both modes must be skipped.
    const ir = makeStrippedIr([
      {
        id: 'col-color',
        name: 'color',
        modes: [
          { id: 'mode-1', name: 'Light Mode' },
          { id: 'mode-2', name: 'Light_Mode' },
        ],
      },
    ])

    const result = layoutFor(ir)

    expect(result.entries).toHaveLength(0)

    const errorIssues = result.issues.filter(i => i.severity === 'error')
    expect(errorIssues).toHaveLength(1)
    expect(errorIssues[0]!.message).toContain('color')
    expect(errorIssues[0]!.message).toContain('Light-Mode')
    expect(errorIssues[0]!.message).toContain('\'Light Mode\'')
    expect(errorIssues[0]!.message).toContain('\'Light_Mode\'')
  })

  it('does NOT emit a per-collection mode-collision issue for a solo empty-sanitized mode — WR-02 boundary', () => {
    // Single mode with empty-sanitized name is handled by the existing
    // per-mode 'sanitizes to an empty string' branch, NOT the new
    // per-collection collision branch. We must NOT double-emit.
    const ir = makeStrippedIr([
      {
        id: 'col-1',
        name: 'color',
        modes: [
          { id: 'm-good', name: 'Light' },
          { id: 'm-bad', name: '___' },
        ],
      },
    ])

    const result = layoutFor(ir)

    // Light survives; '___' is skipped.
    expect(result.entries).toHaveLength(1)
    expect(result.entries[0]!.modeId).toBe('m-good')

    const errorIssues = result.issues.filter(i => i.severity === 'error')
    expect(errorIssues).toHaveLength(1)
    // Per-mode message — NOT the per-collection 'multiple modes' message.
    expect(errorIssues[0]!.message).toMatch(/sanitizes to an empty string/)
    expect(errorIssues[0]!.message).not.toMatch(/multiple modes/)
  })
})
