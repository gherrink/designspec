/**
 * Geometry projection renderer tests (Phase 08.6 — D8.6-08).
 *
 * `renderGeometryBlock(component): string` projects the per-variant geometry
 * deltas of a Component into a Markdown block, with three rendering modes
 * (REQ-5 single-axis table, REQ-6 multi-axis per-cell fallback, REQ-7
 * literal/token/sentinel/enum value rendering). Empty-geometry suppression
 * returns `''` (REQ-8).
 *
 * Suppression-note grammar (LOCKED, Oxford-comma-free):
 *   1 axis  → `*Geometry does not vary by `<a>`.*`
 *   2 axes  → `*Geometry does not vary by `<a>` or `<b>`.*`
 *   3+ axes → `*Geometry does not vary by `<a>`, `<b>` or `<c>`.*`
 *
 * Literal flag format (REQ-7, byte-exact):
 *   `{ value: 12 }`   → `12px *(literal)*`
 *   `{ value: 8.5 }`  → `8.5px *(literal)*`
 *   `{ token: 'r.b' }` → `r.b` (bare, no decoration)
 */
import type { Component } from '@designspec/core'
import { describe, expect, it } from 'vitest'
import { renderGeometryBlock } from '../../src/body/geometry.js'

// ---------------------------------------------------------------------------
// Inline helpers — small typed factories to keep individual tests readable.
// ---------------------------------------------------------------------------

function atomic(overrides: Partial<Component> = {}): Component {
  return {
    id: 'cmp-x',
    name: 'X',
    source: { figmaKey: 'k', figmaName: 'X', nodeId: '0:1' },
    props: [],
    slots: [],
    tokensUsed: [],
    variants: null,
    notes: [],
    tree: { kind: 'element', id: '0:1', name: 'X', children: [] },
    ...overrides,
  }
}

describe('renderGeometryBlock — Phase 08.6 (D8.6-08)', () => {
  // -------------------------------------------------------------------------
  // Test 1 — empty suppression (REQ-8): atomic with no tree.style → '' .
  // -------------------------------------------------------------------------
  it('test 1 — atomic with no style returns empty string (REQ-8)', () => {
    const c = atomic()
    expect(renderGeometryBlock(c)).toBe('')
  })

  // -------------------------------------------------------------------------
  // Test 2 — atomic with populated tree.style: gap + radius bullet list.
  // -------------------------------------------------------------------------
  it('test 2 — atomic with style produces a bullet list with bare token + literal flag (REQ-7)', () => {
    const c = atomic({
      tree: {
        kind: 'element',
        id: '0:1',
        name: 'X',
        children: [],
        style: { radius: { token: 'radius.button' }, gap: { value: 8 } },
      },
    })
    const out = renderGeometryBlock(c)
    expect(out.length).toBeGreaterThan(0)
    // Token renders bare (no decoration)
    expect(out).toContain('radius.button')
    expect(out).not.toMatch(/radius\.button.*\*\(literal\)\*/)
    // Literal renders with byte-exact px + italic flag
    expect(out).toContain('8px *(literal)*')
  })

  // -------------------------------------------------------------------------
  // Test 3 — single-axis projection, ONE other axis (REQ-5).
  // Variants: size:[l,m,s] × state:[default,hover]. Geometry varies by size only.
  // -------------------------------------------------------------------------
  it('test 3 — single-axis projection with 1 other axis suppression note (REQ-5)', () => {
    const c = atomic({
      tree: {
        kind: 'element',
        id: '0:1',
        name: 'Button',
        children: [],
        style: { radius: { token: 'radius.button' } },
      },
      variants: {
        axes: [
          { name: 'size', values: ['l', 'm', 's'] },
          { name: 'state', values: ['default', 'hover'] },
        ],
        entries: {
          'size=l,state=default': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.l' } } } },
          'size=l,state=hover': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.l' } } } },
          'size=m,state=default': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.m' } } } },
          'size=m,state=hover': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.m' } } } },
          'size=s,state=default': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.s' } } } },
          'size=s,state=hover': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.s' } } } },
        },
      },
    })
    const out = renderGeometryBlock(c)
    // Suppression note — byte-exact (1 other axis grammar)
    expect(out).toContain('*Geometry does not vary by `state`.*')
    // Single-axis projection table with columns in declared order
    expect(out).toContain('| property | size=l | size=m | size=s |')
    expect(out).toContain('radius.button.l')
    expect(out).toContain('radius.button.m')
    expect(out).toContain('radius.button.s')
  })

  // -------------------------------------------------------------------------
  // Test 3b — single-axis, TWO other axes (REQ-5 grammar lock).
  // -------------------------------------------------------------------------
  it('test 3b — single-axis projection with 2 other axes uses `or` between them (REQ-5)', () => {
    const c = atomic({
      tree: {
        kind: 'element',
        id: '0:1',
        name: 'Button',
        children: [],
        style: { radius: { token: 'radius.button' } },
      },
      variants: {
        axes: [
          { name: 'size', values: ['l', 'm', 's'] },
          { name: 'state', values: ['default', 'hover'] },
          { name: 'variant', values: ['primary', 'secondary'] },
        ],
        entries: Object.fromEntries(
          ['l', 'm', 's'].flatMap(sz =>
            ['default', 'hover'].flatMap(st =>
              ['primary', 'secondary'].map(va => [
                `size=${sz},state=${st},variant=${va}`,
                { tree: { kind: 'element' as const, id: '0:1', name: 'Button', children: [], style: { radius: { token: `radius.button.${sz}` } } } },
              ]),
            ),
          ),
        ),
      },
    })
    const out = renderGeometryBlock(c)
    // Byte-exact 2-other-axes grammar: `or` between, NO comma, declared order.
    expect(out).toContain('*Geometry does not vary by `state` or `variant`.*')
  })

  // -------------------------------------------------------------------------
  // Test 3c — single-axis, THREE other axes (REQ-5 grammar lock).
  // -------------------------------------------------------------------------
  it('test 3c — single-axis projection with 3 other axes uses comma + `or` before last (REQ-5)', () => {
    const c = atomic({
      tree: {
        kind: 'element',
        id: '0:1',
        name: 'Button',
        children: [],
        style: { radius: { token: 'radius.button' } },
      },
      variants: {
        axes: [
          { name: 'size', values: ['l', 'm', 's'] },
          { name: 'state', values: ['default', 'hover'] },
          { name: 'variant', values: ['primary', 'secondary'] },
          { name: 'theme', values: ['light', 'dark'] },
        ],
        entries: Object.fromEntries(
          ['l', 'm', 's'].flatMap(sz =>
            ['default', 'hover'].flatMap(st =>
              ['primary', 'secondary'].flatMap(va =>
                ['light', 'dark'].map(th => [
                  `size=${sz},state=${st},variant=${va},theme=${th}`,
                  { tree: { kind: 'element' as const, id: '0:1', name: 'Button', children: [], style: { radius: { token: `radius.button.${sz}` } } } },
                ]),
              ),
            ),
          ),
        ),
      },
    })
    const out = renderGeometryBlock(c)
    // Byte-exact 3-other-axes grammar: comma-separated, `or` before last, NO Oxford comma.
    expect(out).toContain('*Geometry does not vary by `state`, `variant` or `theme`.*')
  })

  // -------------------------------------------------------------------------
  // Test 4 — multi-axis fallback (REQ-6): size and state both vary.
  // -------------------------------------------------------------------------
  it('test 4 — multi-axis variance produces per-cell `### axis-tuple` bullet lists (REQ-6)', () => {
    const c = atomic({
      tree: {
        kind: 'element',
        id: '0:1',
        name: 'Button',
        children: [],
        style: { radius: { token: 'radius.button' } },
      },
      variants: {
        axes: [
          { name: 'size', values: ['l', 'm'] },
          { name: 'state', values: ['default', 'hover'] },
        ],
        entries: {
          'size=l,state=default': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.l' }, padding: { left: { token: 'spacing.button.l-x' } } } } },
          'size=l,state=hover': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { value: 8 }, padding: { left: { token: 'spacing.button.l-x-hover' } } } } },
          'size=m,state=default': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.m' }, padding: { left: { token: 'spacing.button.m-x' } } } } },
          'size=m,state=hover': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { value: 8 }, padding: { left: { token: 'spacing.button.m-x-hover' } } } } },
        },
      },
    })
    const out = renderGeometryBlock(c)
    // Multi-axis fallback emits per-cell `###` headings comma-joined in declared-axis order.
    expect(out).toMatch(/^### size=[lm],state=(default|hover)/m)
    // At least 2 such headings exist.
    const matches = out.match(/^### size=[^,]+,state=\S+/gm) ?? []
    expect(matches.length).toBeGreaterThanOrEqual(2)
    // Per-cell bullets follow the existing `## Tokens` shape `- \`<prop>\` → \`<value>\``.
    expect(out).toMatch(/- `padding-left` → `spacing\.button\.[lm]-x[^`]*`/)
    // Literal flag appears for `{ value: 8 }` cell.
    expect(out).toContain('8px *(literal)*')
  })

  // -------------------------------------------------------------------------
  // Test 5 — literal flag byte-exact (REQ-7).
  // -------------------------------------------------------------------------
  it('test 5 — `{ value: 12 }` renders as `12px *(literal)*` byte-exact (REQ-7)', () => {
    const c = atomic({
      tree: {
        kind: 'element',
        id: '0:1',
        name: 'X',
        children: [],
        style: { radius: { value: 12 } },
      },
    })
    expect(renderGeometryBlock(c)).toContain('12px *(literal)*')
  })

  // -------------------------------------------------------------------------
  // Test 6 — fractional literal preserved.
  // -------------------------------------------------------------------------
  it('test 6 — fractional literal `{ value: 8.5 }` preserved as `8.5px *(literal)*`', () => {
    const c = atomic({
      tree: {
        kind: 'element',
        id: '0:1',
        name: 'X',
        children: [],
        style: { radius: { value: 8.5 } },
      },
    })
    expect(renderGeometryBlock(c)).toContain('8.5px *(literal)*')
  })

  // -------------------------------------------------------------------------
  // Test 7 — token renders bare (no decoration, REQ-7).
  // -------------------------------------------------------------------------
  it('test 7 — `{ token: \'spacing.button.l-x\' }` renders bare with no `*(literal)*` flag (REQ-7)', () => {
    const c = atomic({
      tree: {
        kind: 'element',
        id: '0:1',
        name: 'X',
        children: [],
        style: { padding: { left: { token: 'spacing.button.l-x' } } },
      },
    })
    const out = renderGeometryBlock(c)
    expect(out).toContain('spacing.button.l-x')
    // The line carrying spacing.button.l-x must NOT carry the literal flag.
    const lineWithToken = out.split('\n').find(l => l.includes('spacing.button.l-x'))
    expect(lineWithToken).toBeDefined()
    expect(lineWithToken!).not.toContain('*(literal)*')
  })

  // -------------------------------------------------------------------------
  // Test 8 — size sentinels render bare (no `px`, no flag).
  // -------------------------------------------------------------------------
  it('test 8 — size sentinels `fill` / `hug` render bare (no px, no literal flag)', () => {
    const c = atomic({
      tree: {
        kind: 'element',
        id: '0:1',
        name: 'X',
        children: [],
        style: { size: { width: 'fill', height: 'hug' } },
      },
    })
    const out = renderGeometryBlock(c)
    expect(out).toContain('fill')
    expect(out).toContain('hug')
    // Sentinel lines must NOT carry `px` or `*(literal)*`.
    const lines = out.split('\n')
    const fillLine = lines.find(l => l.includes('fill'))
    const hugLine = lines.find(l => l.includes('hug'))
    expect(fillLine).toBeDefined()
    expect(hugLine).toBeDefined()
    expect(fillLine!).not.toMatch(/fill[^a-zA-Z]*px/)
    expect(fillLine!).not.toContain('*(literal)*')
    expect(hugLine!).not.toMatch(/hug[^a-zA-Z]*px/)
    expect(hugLine!).not.toContain('*(literal)*')
  })

  // -------------------------------------------------------------------------
  // Test 9 — enum-valued keys render bare.
  // -------------------------------------------------------------------------
  it('test 9 — enum keys (flow / align / justify) render bare strings (REQ-7)', () => {
    const c = atomic({
      tree: {
        kind: 'element',
        id: '0:1',
        name: 'X',
        children: [],
        style: { flow: 'row', align: 'center', justify: 'between' },
      },
    })
    const out = renderGeometryBlock(c)
    expect(out).toContain('row')
    expect(out).toContain('center')
    expect(out).toContain('between')
    expect(out).not.toContain('*(literal)*')
    // No `px` decoration on enum strings.
    const flowLine = out.split('\n').find(l => l.includes('row'))
    expect(flowLine).toBeDefined()
    expect(flowLine!).not.toMatch(/row[^a-zA-Z]*px/)
  })

  // -------------------------------------------------------------------------
  // Test 10 — composite padding decomposes into per-edge rows.
  // -------------------------------------------------------------------------
  it('test 10 — composite padding decomposes into per-edge rows (padding-top/right/bottom/left)', () => {
    const c = atomic({
      tree: {
        kind: 'element',
        id: '0:1',
        name: 'X',
        children: [],
        style: {
          padding: {
            top: { value: 4 },
            right: { value: 8 },
            bottom: { value: 4 },
            left: { value: 8 },
          },
        },
      },
    })
    const out = renderGeometryBlock(c)
    expect(out).toContain('padding-top')
    expect(out).toContain('padding-right')
    expect(out).toContain('padding-bottom')
    expect(out).toContain('padding-left')
    // No shorthand `padding` row.
    expect(out).not.toMatch(/^- `padding` →/m)
    expect(out).not.toMatch(/\| padding \|/)
  })

  // -------------------------------------------------------------------------
  // Test 11 — Pitfall 7 fallback: entries[cellKey].tree undefined → use component.tree.
  // -------------------------------------------------------------------------
  it('test 11 — variant cells without `tree` fall back to component.tree.style (Pitfall 7)', () => {
    const c = atomic({
      tree: {
        kind: 'element',
        id: '0:1',
        name: 'Button',
        children: [],
        style: { radius: { token: 'radius.button' } },
      },
      variants: {
        axes: [
          { name: 'size', values: ['l', 'm'] },
          { name: 'state', values: ['default', 'hover'] },
        ],
        // All entries carry ONLY tokensUsed — no `tree` overrides. The
        // projection MUST fall back to component.tree.style for every cell.
        entries: {
          'size=l,state=default': { tokensUsed: [] },
          'size=l,state=hover': { tokensUsed: [] },
          'size=m,state=default': { tokensUsed: [] },
          'size=m,state=hover': { tokensUsed: [] },
        },
      },
    })
    const out = renderGeometryBlock(c)
    // No axis varies → all suppressed → renders as the default tree's flat list OR
    // includes the radius token bare, AND must NOT crash / return empty.
    expect(out.length).toBeGreaterThan(0)
    expect(out).toContain('radius.button')
  })

  // -------------------------------------------------------------------------
  // Test 12 — determinism (REQ-8 byte-stability constraint).
  // -------------------------------------------------------------------------
  it('test 12 — two consecutive renders on the same input return byte-identical strings (REQ-8)', () => {
    const c = atomic({
      tree: {
        kind: 'element',
        id: '0:1',
        name: 'Button',
        children: [],
        style: {
          radius: { token: 'radius.button' },
          padding: { top: { value: 4 }, left: { value: 8 } },
          gap: { token: 'spacing.gap' },
          flow: 'row',
          size: { width: 'fill' },
        },
      },
      variants: {
        axes: [
          { name: 'size', values: ['l', 'm'] },
          { name: 'state', values: ['default', 'hover'] },
        ],
        entries: {
          'size=l,state=default': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.l' } } } },
          'size=l,state=hover': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.l' } } } },
          'size=m,state=default': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.m' } } } },
          'size=m,state=hover': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.m' } } } },
        },
      },
    })
    const a = renderGeometryBlock(c)
    const b = renderGeometryBlock(c)
    expect(a).toBe(b)
  })
})
