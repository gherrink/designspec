/**
 * Tests for mapTokens (D6-08 / D6-10) — pure function that converts
 * SerializableIr → DTCG-shaped JSON tree per (collection, mode).
 *
 * RED gate (Plan 06-04 Task 1): this file fails because
 * `../../src/source-builder/mapTokens.ts` does not yet exist or only
 * exposes a stub. GREEN gate (Plan 06-04 Task 2) implements `mapTokens`
 * and turns every assertion below green.
 *
 * Cases (13 total):
 *   1.  literal COLOR → { $value, $type: 'color' }
 *   2.  $type lowercased: COLOR/FLOAT/STRING/BOOLEAN → color/number/string/boolean
 *   3.  alias resolves to dot-path within same collection
 *   4.  cross-collection alias (single collection in fixture, but distinct subtree)
 *   5.  orphaned alias → error Issue + raw {ref} preserved
 *   6.  $description carries through verbatim
 *   7.  empty IR → no files, no issues
 *   8.  file count matches (collection × mode) Cartesian product
 *   9.  relativePath shape: <sanitize(collection)>/<sanitize(mode)>.json
 *   10. determinism: two calls produce JSON.stringify-identical content
 *   11. purity: input IR's tokens array reference unchanged
 *   12. variable missing for a mode is silently skipped (no error)
 *   13. literal preservation: '#FFFFFF' (uppercase) NOT lowercased
 */
import type { Ir } from '@designspec/core'
import { describe, expect, it } from 'vitest'
import { mapTokens } from '../../src/source-builder/mapTokens.js'
import { stripForEmit } from '../../src/source-builder/strip.js'
import { aliasedTokens } from '../fixtures/ir/aliased-tokens.js'
import { emptyIr } from '../fixtures/ir/empty-ir.js'
import { multiModeTokens } from '../fixtures/ir/multi-mode-tokens.js'
import { orphanedAlias } from '../fixtures/ir/orphaned-alias.js'
import { singleCollectionSingleMode } from '../fixtures/ir/single-collection-single-mode.js'

/** Helper: navigate a dot-path through a DTCG content tree. */
function dtcg(content: Record<string, unknown>, path: string): { $value: unknown, $type: string, $description?: string } {
  const parts = path.split('.')
  let node: unknown = content
  for (const p of parts) {
    node = (node as Record<string, unknown>)[p]
  }
  return node as { $value: unknown, $type: string, $description?: string }
}

/** Synthesized fixture exercising $description passthrough + uppercase literal preservation. */
function makeIrWithDescription(): Ir {
  return {
    source: {
      fileId: 'd',
      fileName: 'D',
      fileVersion: '1',
      pulledAt: '2026-05-10T00:00:00Z',
      designspecVersion: '0.1.0',
    },
    tokens: [
      {
        id: 'col-color',
        name: 'color',
        modes: [{ id: 'mode-light', name: 'Light' }],
        variables: [
          {
            id: 'tok-x',
            name: 'color.x',
            type: 'COLOR',
            description: 'A documented color.',
            values: { 'mode-light': { kind: 'literal', value: '#FFFFFF' } },
          },
        ],
      },
    ],
    components: [],
  } satisfies Ir
}

/** Synthesized fixture: one collection, one mode, four type-distinct literal variables. */
function makeIrAllTypes(): Ir {
  return {
    source: {
      fileId: 'types',
      fileName: 'AllTypes',
      fileVersion: '1',
      pulledAt: '2026-05-10T00:00:00Z',
      designspecVersion: '0.1.0',
    },
    tokens: [
      {
        id: 'col-mix',
        name: 'mix',
        modes: [{ id: 'mode-default', name: 'Default' }],
        variables: [
          { id: 't-c', name: 'mix.col', type: 'COLOR', values: { 'mode-default': { kind: 'literal', value: '#000000' } } },
          { id: 't-f', name: 'mix.num', type: 'FLOAT', values: { 'mode-default': { kind: 'literal', value: 12 } } },
          { id: 't-s', name: 'mix.str', type: 'STRING', values: { 'mode-default': { kind: 'literal', value: 'hello' } } },
          { id: 't-b', name: 'mix.flag', type: 'BOOLEAN', values: { 'mode-default': { kind: 'literal', value: true } } },
        ],
      },
    ],
    components: [],
  } satisfies Ir
}

/** Synthesized fixture: variable defined ONLY in Light mode, missing from Dark mode. */
function makeIrPartialMode(): Ir {
  return {
    source: {
      fileId: 'partial',
      fileName: 'Partial',
      fileVersion: '1',
      pulledAt: '2026-05-10T00:00:00Z',
      designspecVersion: '0.1.0',
    },
    tokens: [
      {
        id: 'col-color',
        name: 'color',
        modes: [
          { id: 'mode-light', name: 'Light' },
          { id: 'mode-dark', name: 'Dark' },
        ],
        variables: [
          {
            id: 'tok-only-light',
            name: 'color.onlyLight',
            type: 'COLOR',
            // Note: only defined for mode-light; mode-dark has no entry.
            values: { 'mode-light': { kind: 'literal', value: '#abcdef' } },
          },
        ],
      },
    ],
    components: [],
  } satisfies Ir
}

describe('mapTokens (D6-08 / D6-10)', () => {
  it('test 1 — literal COLOR value produces DTCG envelope on multiModeTokens (color, Light)', () => {
    const result = mapTokens(stripForEmit(multiModeTokens))
    const lightFile = result.files.find(f => f.relativePath === 'color/Light.json')
    expect(lightFile).toBeDefined()
    const node = dtcg(lightFile!.content, 'color.bg.primary')
    expect(node).toEqual({ $value: '#ffffff', $type: 'color' })
  })

  it('test 2 — $type is lowercased: COLOR/FLOAT/STRING/BOOLEAN → color/number/string/boolean', () => {
    const result = mapTokens(stripForEmit(makeIrAllTypes()))
    const file = result.files.find(f => f.relativePath === 'mix/Default.json')
    expect(file).toBeDefined()
    expect(dtcg(file!.content, 'mix.col').$type).toBe('color')
    expect(dtcg(file!.content, 'mix.num').$type).toBe('number')
    expect(dtcg(file!.content, 'mix.str').$type).toBe('string')
    expect(dtcg(file!.content, 'mix.flag').$type).toBe('boolean')
    expect(dtcg(file!.content, 'mix.col').$value).toBe('#000000')
    expect(dtcg(file!.content, 'mix.num').$value).toBe(12)
    expect(dtcg(file!.content, 'mix.str').$value).toBe('hello')
    expect(dtcg(file!.content, 'mix.flag').$value).toBe(true)
  })

  it('test 3 — alias resolves to dot-path on multiModeTokens (color, Light)', () => {
    const result = mapTokens(stripForEmit(multiModeTokens))
    const lightFile = result.files.find(f => f.relativePath === 'color/Light.json')
    expect(lightFile).toBeDefined()
    const node = dtcg(lightFile!.content, 'color.surface')
    expect(node.$value).toBe('{color.bg.primary}')
    expect(node.$type).toBe('color')
  })

  it('test 4 — cross-collection alias on aliasedTokens fixture', () => {
    const result = mapTokens(stripForEmit(aliasedTokens))
    const file = result.files.find(f => f.relativePath === 'color/Light.json')
    expect(file).toBeDefined()
    const node = dtcg(file!.content, 'color.semantic.background')
    expect(node.$value).toBe('{color.brand.primary}')
    expect(node.$type).toBe('color')
  })

  it('test 5 — orphaned alias emits error Issue + raw {ref} preserved', () => {
    const result = mapTokens(stripForEmit(orphanedAlias))
    const errs = result.issues.filter(i => i.severity === 'error')
    expect(errs).toHaveLength(1)
    expect(errs[0]!.message).toContain('tok-does-not-exist')
    expect(errs[0]!.message).toContain('unknown variable id')
    expect(errs[0]!.location).toEqual({ tokenName: 'color.broken' })

    const file = result.files.find(f => f.relativePath === 'color/Light.json')
    expect(file).toBeDefined()
    const node = dtcg(file!.content, 'color.broken')
    expect(node.$value).toBe('{tok-does-not-exist}')
    expect(node.$type).toBe('color')
  })

  it('test 6 — $description carries through verbatim', () => {
    const result = mapTokens(stripForEmit(makeIrWithDescription()))
    const file = result.files.find(f => f.relativePath === 'color/Light.json')
    expect(file).toBeDefined()
    const node = dtcg(file!.content, 'color.x')
    expect(node.$description).toBe('A documented color.')
    expect(node.$value).toBe('#FFFFFF')
    expect(node.$type).toBe('color')
  })

  it('test 7 — empty IR produces no files and no issues', () => {
    const result = mapTokens(stripForEmit(emptyIr))
    expect(result.files).toEqual([])
    expect(result.issues).toEqual([])
  })

  it('test 8 — file count matches (collection × mode): multi=2, aliased=1, single=1', () => {
    expect(mapTokens(stripForEmit(multiModeTokens)).files).toHaveLength(2)
    expect(mapTokens(stripForEmit(aliasedTokens)).files).toHaveLength(1)
    expect(mapTokens(stripForEmit(singleCollectionSingleMode)).files).toHaveLength(1)
  })

  it('test 9 — relative paths match <sanitize(collection)>/<sanitize(mode)>.json (multiMode)', () => {
    const result = mapTokens(stripForEmit(multiModeTokens))
    // After stripForEmit modes are sorted by id ASCII:
    //   'mode-dark' < 'mode-light' → Dark first, Light second.
    expect(result.files.map(f => f.relativePath)).toEqual([
      'color/Dark.json',
      'color/Light.json',
    ])
  })

  it('test 10 — determinism: two calls produce JSON.stringify-identical content', () => {
    const r1 = mapTokens(stripForEmit(multiModeTokens))
    const r2 = mapTokens(stripForEmit(multiModeTokens))
    expect(r1.files).toHaveLength(r2.files.length)
    for (let i = 0; i < r1.files.length; i++) {
      expect(r1.files[i]!.relativePath).toBe(r2.files[i]!.relativePath)
      expect(JSON.stringify(r1.files[i]!.content)).toBe(JSON.stringify(r2.files[i]!.content))
    }
  })

  it('test 11 — purity: input IR\'s tokens array reference unchanged (no mutation)', () => {
    const stripped = stripForEmit(multiModeTokens)
    const tokensRef = stripped.tokens
    const firstCollectionRef = stripped.tokens[0]
    const firstVariablesRef = stripped.tokens[0]!.variables
    void mapTokens(stripped)
    expect(stripped.tokens).toBe(tokensRef)
    expect(stripped.tokens[0]).toBe(firstCollectionRef)
    expect(stripped.tokens[0]!.variables).toBe(firstVariablesRef)
  })

  it('test 12 — variable missing for a mode is silently skipped (no error)', () => {
    const result = mapTokens(stripForEmit(makeIrPartialMode()))
    const lightFile = result.files.find(f => f.relativePath === 'color/Light.json')
    const darkFile = result.files.find(f => f.relativePath === 'color/Dark.json')
    expect(lightFile).toBeDefined()
    expect(darkFile).toBeDefined()
    expect(dtcg(lightFile!.content, 'color.onlyLight').$value).toBe('#abcdef')
    // Dark file has no entry for color.onlyLight (variable absent for that mode).
    expect((darkFile!.content as { color?: { onlyLight?: unknown } }).color?.onlyLight).toBeUndefined()
    // No issues — silent skip per behavior contract.
    expect(result.issues).toEqual([])
  })

  it('test 13 — strict literal preservation: \'#FFFFFF\' (uppercase) is NOT lowercased', () => {
    const result = mapTokens(stripForEmit(makeIrWithDescription()))
    const file = result.files.find(f => f.relativePath === 'color/Light.json')
    expect(file).toBeDefined()
    expect(dtcg(file!.content, 'color.x').$value).toBe('#FFFFFF')
  })

  it('test 14 — overlapping dot-paths emit error Issue (leaf-then-subtree direction) — WR-01', () => {
    // After stripForEmit's per-collection name sort, 'color.bg' comes before
    // 'color.bg.primary'. The leaf 'color.bg' is inserted first; the deeper
    // path 'color.bg.primary' walks INTO the leaf and would silently produce
    // a hybrid `{ $value, $type, primary: { ... } }` node. WR-01 detects
    // this and emits an error Issue instead.
    const ir: Ir = {
      source: {
        fileId: 'collision-1',
        fileName: 'Collision1',
        fileVersion: '1',
        pulledAt: '2026-05-10T00:00:00Z',
        designspecVersion: '0.1.0',
      },
      tokens: [
        {
          id: 'col-color',
          name: 'color',
          modes: [{ id: 'mode-light', name: 'Light' }],
          variables: [
            // 'color.bg' (leaf) — alphabetically first.
            {
              id: 't-bg',
              name: 'color.bg',
              type: 'COLOR',
              values: { 'mode-light': { kind: 'literal', value: '#000000' } },
            },
            // 'color.bg.primary' (deeper path) — would walk INTO the leaf.
            {
              id: 't-bg-primary',
              name: 'color.bg.primary',
              type: 'COLOR',
              values: { 'mode-light': { kind: 'literal', value: '#ffffff' } },
            },
          ],
        },
      ],
      components: [],
    } satisfies Ir

    const result = mapTokens(stripForEmit(ir))
    const errs = result.issues.filter(i => i.severity === 'error')
    expect(errs).toHaveLength(1)
    expect(errs[0]!.message).toContain('color.bg')
    expect(errs[0]!.message).toMatch(/(overlap|overwrite)/)
    expect(errs[0]!.location).toEqual({ tokenName: 'color.bg.primary' })

    // The conflicting deeper path is NOT inserted: the leaf at 'color.bg'
    // remains intact (no `primary` child).
    const file = result.files.find(f => f.relativePath === 'color/Light.json')
    expect(file).toBeDefined()
    const bg = (file!.content as { color?: { bg?: Record<string, unknown> } }).color?.bg
    expect(bg).toBeDefined()
    expect(bg!.$value).toBe('#000000')
    expect(bg!.primary).toBeUndefined()
  })

  it('test 15 — overlapping dot-paths emit error Issue (subtree-then-leaf direction) — WR-01', () => {
    // Bypass stripForEmit's sort by passing a hand-crafted SerializableIr
    // directly to mapTokens with 'color.bg.primary' first and 'color.bg'
    // second. The deeper path establishes a subtree; the shorter path
    // would replace it. WR-01 detects the final-segment overwrite and
    // emits an error Issue without mutating the tree.
    const stripped = {
      source: { fileId: 'collision-2', fileVersion: '1' },
      tokens: [
        {
          id: 'col-color',
          name: 'color',
          modes: [{ id: 'mode-light', name: 'Light' }],
          variables: [
            // Note: explicit ORDER — primary first to build subtree before leaf.
            {
              id: 't-bg-primary',
              name: 'color.bg.primary',
              type: 'COLOR' as const,
              values: { 'mode-light': { kind: 'literal' as const, value: '#ffffff' } },
            },
            {
              id: 't-bg',
              name: 'color.bg',
              type: 'COLOR' as const,
              values: { 'mode-light': { kind: 'literal' as const, value: '#000000' } },
            },
          ],
        },
      ],
    }

    const result = mapTokens(stripped)
    const errs = result.issues.filter(i => i.severity === 'error')
    expect(errs).toHaveLength(1)
    expect(errs[0]!.message).toContain('color.bg')
    expect(errs[0]!.message).toMatch(/overwrite/)
    expect(errs[0]!.location).toEqual({ tokenName: 'color.bg' })

    // The pre-existing subtree 'color.bg.primary' remains intact; the
    // conflicting leaf was NOT applied.
    const file = result.files.find(f => f.relativePath === 'color/Light.json')
    expect(file).toBeDefined()
    const bg = (file!.content as { color?: { bg?: Record<string, unknown> } }).color?.bg
    expect(bg).toBeDefined()
    // Subtree shape: 'primary' exists with $value; the parent has NO $value.
    expect((bg as { primary?: { $value?: unknown } }).primary?.$value).toBe('#ffffff')
    expect((bg as { $value?: unknown }).$value).toBeUndefined()
  })
})
