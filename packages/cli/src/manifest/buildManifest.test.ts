/**
 * Plan 07-04 Task 1 + Task 2 — manifest unit tests:
 *   - stableStringify (Tests 1-6)
 *   - shortHash       (Tests 7-10)
 *   - diffById        (Tests 15-20)
 *   - buildManifest   (Tests 21-26)
 *   - writeManifest   (Tests 27-30)
 *
 * Inline synthetic IR fixtures — no committed fixture files needed for
 * pure-function unit tests.
 */
import type { Ir, Issue } from '@designspec/core'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { buildManifest, readPreviousManifest, writeManifest } from './buildManifest.js'
import { MANIFEST_SCHEMA_VERSION } from './schema.js'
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

// ============================================================================
// buildManifest + writeManifest — Tests 21-30
// ============================================================================

/**
 * Synthetic IR helper. Real Ir field names per
 * `packages/core/src/ir/types.ts` (`tokens`, not `collections`;
 * `source.fileId`, not `figmaKey`).
 */
function makeIrWith3Components(): Ir {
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
      makeComponent('C-A', 'A'),
      makeComponent('C-B', 'B'),
      makeComponent('C-C', 'C'),
    ],
  }
}

function makeComponent(id: string, name: string, description = ''): Ir['components'][number] {
  const nodeId = `1:${id}`
  return {
    id,
    name,
    description,
    source: { figmaKey: 'F123', figmaName: name, nodeId },
    props: [],
    slots: [],
    tokensUsed: [],
    variants: null,
    notes: [],
    tree: { kind: 'element', id: nodeId, name, children: [] },
  }
}

describe('buildManifest (D7-21 + D7-22)', () => {
  it('test 21 — first run (no previous IR) reports every component as added', () => {
    const ir = makeIrWith3Components()
    const manifest = buildManifest({
      previous: undefined,
      previousIr: undefined,
      ir,
      fileId: 'F123',
      issues: [],
      pulledAt: '2026-05-10T12:00:00Z',
    })
    expect(manifest.schemaVersion).toBe(MANIFEST_SCHEMA_VERSION)
    expect(manifest.pulledAt).toBe('2026-05-10T12:00:00Z')
    expect(manifest.source).toEqual({ kind: 'figma', fileId: 'F123' })
    expect(manifest.components.added).toEqual(['A', 'B', 'C'])
    expect(manifest.components.removed).toEqual([])
    expect(manifest.components.renamed).toEqual([])
    expect(manifest.components.modified).toEqual([])
  })

  it('test 22 — rename + add detected by id; bucket assignments correct', () => {
    // Previous: A, B. Current: A_new (renamed from A), B, C (new).
    const previousIr = makeIrWith3Components()
    previousIr.components = [makeComponent('C-A', 'A'), makeComponent('C-B', 'B')]
    const ir = makeIrWith3Components()
    ir.components = [
      makeComponent('C-A', 'A_new'), // renamed
      makeComponent('C-B', 'B'),
      makeComponent('C-C', 'C'), // added
    ]
    const manifest = buildManifest({
      previous: undefined,
      previousIr,
      ir,
      fileId: 'F123',
      issues: [],
      pulledAt: '2026-05-10T12:00:00Z',
    })
    expect(manifest.components.renamed).toEqual([{ from: 'A', to: 'A_new' }])
    expect(manifest.components.added).toEqual(['C'])
    expect(manifest.components.modified).toEqual([])
    expect(manifest.components.removed).toEqual([])
  })

  it('test 23 — content change with same id+name → modified (uses hashComponent)', () => {
    // Same id + name; component description differs → hashComponent diverges.
    const previousIr = makeIrWith3Components()
    previousIr.components = [makeComponent('C-A', 'A', 'old description')]
    const ir = makeIrWith3Components()
    ir.components = [makeComponent('C-A', 'A', 'new description')]
    const manifest = buildManifest({
      previous: undefined,
      previousIr,
      ir,
      fileId: 'F123',
      issues: [],
      pulledAt: '2026-05-10T12:00:00Z',
    })
    expect(manifest.components.modified).toEqual(['A'])
    expect(manifest.components.added).toEqual([])
    expect(manifest.components.removed).toEqual([])
    expect(manifest.components.renamed).toEqual([])
  })

  it('test 24 — renamed AND modified → renamed only (D7-24 re-verified at manifest level)', () => {
    const previousIr = makeIrWith3Components()
    previousIr.components = [makeComponent('C-A', 'OldName', 'old description')]
    const ir = makeIrWith3Components()
    ir.components = [makeComponent('C-A', 'NewName', 'new description')] // both changed
    const manifest = buildManifest({
      previous: undefined,
      previousIr,
      ir,
      fileId: 'F123',
      issues: [],
      pulledAt: '2026-05-10T12:00:00Z',
    })
    expect(manifest.components.renamed).toEqual([{ from: 'OldName', to: 'NewName' }])
    expect(manifest.components.modified).toEqual([])
  })

  it('test 25 — token changes detected by hashToken (changing one mode value flips bucket)', () => {
    const previousIr = makeIrWith3Components()
    const ir = makeIrWith3Components()
    // Identical tokens initially → no bucket.
    let manifest = buildManifest({
      previous: undefined,
      previousIr,
      ir,
      fileId: 'F123',
      issues: [],
      pulledAt: '2026-05-10T12:00:00Z',
    })
    expect(manifest.tokens.modified).toEqual([])
    expect(manifest.tokens.added).toEqual([])
    // Change one mode value → modified.
    ir.tokens[0]!.variables[0]!.values['M-LIGHT'] = { kind: 'literal', value: '#FF0000' }
    manifest = buildManifest({
      previous: undefined,
      previousIr,
      ir,
      fileId: 'F123',
      issues: [],
      pulledAt: '2026-05-10T12:00:00Z',
    })
    expect(manifest.tokens.modified).toEqual(['color.primary'])
  })

  it('test 26 — manifest.issues preserves each Issue.source field verbatim', () => {
    const ir = makeIrWith3Components()
    const issues: Issue[] = [
      { severity: 'warn', source: 'transform', message: 'x' },
      { severity: 'error', source: 'emitter', message: 'y' },
      { severity: 'info', source: 'source', message: 'z', location: { componentName: 'A' } },
    ]
    const manifest = buildManifest({
      previous: undefined,
      previousIr: undefined,
      ir,
      fileId: 'F123',
      issues,
      pulledAt: '2026-05-10T12:00:00Z',
    })
    expect(manifest.issues).toEqual(issues)
    // Each source field travels verbatim — no collapsing or re-stamping.
    expect(manifest.issues.map(i => i.source)).toEqual(['transform', 'emitter', 'source'])
  })
})

describe('writeManifest (D7-22)', () => {
  let tmpDir: string

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'designspec-manifest-'))
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  it('test 27 — writes <outDir>/last-pull.json (creates dir if missing) — v0.7 quick-260511-lr3', async () => {
    const ir = makeIrWith3Components()
    const manifest = buildManifest({
      previous: undefined,
      previousIr: undefined,
      ir,
      fileId: 'F123',
      issues: [],
      pulledAt: '2026-05-10T12:00:00Z',
    })
    // v0.7: writeManifest's first param is `outDir` (renamed from `configDir`)
    // and the file lives directly at <outDir>/last-pull.json — no `.designspec`
    // child segment. In a default-config project where the user's
    // `outDir: './.designspec'`, the physical path is identical to the pre-fix
    // <configDir>/.designspec/last-pull.json, preserving existing manifests.
    const filePath = await writeManifest(tmpDir, manifest)
    expect(filePath).toBe(path.join(tmpDir, 'last-pull.json'))
    expect(fs.existsSync(filePath)).toBe(true)
  })

  it('test 28 — written file is valid JSON deeply equal to the input manifest', async () => {
    const ir = makeIrWith3Components()
    const manifest = buildManifest({
      previous: undefined,
      previousIr: undefined,
      ir,
      fileId: 'F123',
      issues: [{ severity: 'warn', source: 'transform', message: 'demo' }],
      pulledAt: '2026-05-10T12:00:00Z',
    })
    const filePath = await writeManifest(tmpDir, manifest)
    const content = fs.readFileSync(filePath, 'utf8')
    const parsed = JSON.parse(content)
    expect(parsed).toEqual(manifest)
  })

  it('test 29 — written file ends with a single trailing newline', async () => {
    const ir = makeIrWith3Components()
    const manifest = buildManifest({
      previous: undefined,
      previousIr: undefined,
      ir,
      fileId: 'F123',
      issues: [],
      pulledAt: '2026-05-10T12:00:00Z',
    })
    const filePath = await writeManifest(tmpDir, manifest)
    const content = fs.readFileSync(filePath, 'utf8')
    expect(content.endsWith('\n')).toBe(true)
    expect(content.endsWith('\n\n')).toBe(false)
  })

  it('test 30 — idempotent: two writes of the same manifest produce byte-identical files', async () => {
    const ir = makeIrWith3Components()
    const manifest = buildManifest({
      previous: undefined,
      previousIr: undefined,
      ir,
      fileId: 'F123',
      issues: [],
      pulledAt: '2026-05-10T12:00:00Z',
    })
    const filePath = await writeManifest(tmpDir, manifest)
    const content1 = fs.readFileSync(filePath, 'utf8')
    await writeManifest(tmpDir, manifest)
    const content2 = fs.readFileSync(filePath, 'utf8')
    expect(content2).toBe(content1)
  })
})

describe('readPreviousManifest', () => {
  let tmpDir: string

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'designspec-manifest-'))
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  it('returns undefined on first run (file missing)', async () => {
    expect(await readPreviousManifest(tmpDir)).toBeUndefined()
  })

  it('round-trips a previously written manifest', async () => {
    const ir = makeIrWith3Components()
    const manifest = buildManifest({
      previous: undefined,
      previousIr: undefined,
      ir,
      fileId: 'F123',
      issues: [],
      pulledAt: '2026-05-10T12:00:00Z',
    })
    await writeManifest(tmpDir, manifest)
    const loaded = await readPreviousManifest(tmpDir)
    expect(loaded).toEqual(manifest)
  })
})
