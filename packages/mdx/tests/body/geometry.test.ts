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
import { stripForEmit } from '../../src/frontmatter/stripForEmit.js'
import { geometryBound } from '../fixtures/ir/geometry-bound.js'
import { geometryEmpty } from '../fixtures/ir/geometry-empty.js'
import { geometryLiteral } from '../fixtures/ir/geometry-literal.js'
import { geometryMultiAxis } from '../fixtures/ir/geometry-multi-axis.js'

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
  // Test 3d — CR-02 regression: axis name containing a backtick is escaped
  // inside the suppression note. Axis names come from Figma
  // `componentPropertyDefinitions` (user-controlled). Pre-fix, an axis name
  // like ``ab`cd`` would close the inline-code span and let downstream
  // Markdown render. Post-fix the backtick is escaped as `\``.
  // -------------------------------------------------------------------------
  it('test 3d — CR-02 regression: axis name containing a backtick is escaped in the suppression note', () => {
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
          // Adversarial axis name with a literal backtick. The axis must be
          // suppressed (no info) so it lands inside the suppression note.
          { name: 'a`b', values: ['x', 'y'] },
        ],
        entries: {
          'size=l,a`b=x': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.l' } } } },
          'size=l,a`b=y': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.l' } } } },
          'size=m,a`b=x': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.m' } } } },
          'size=m,a`b=y': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.m' } } } },
        },
      },
    })
    const out = renderGeometryBlock(c)
    // Backtick inside the axis name must be escaped (`\``) — otherwise the
    // inline-code span closes prematurely.
    expect(out).toContain('Geometry does not vary by `a\\`b`')
    // Negative: the unescaped form must NOT appear (would break Markdown).
    expect(out).not.toContain('vary by `a`b`')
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
  // Test 4b — CR-01 regression: multi-axis fallback with a SUPPRESSED axis
  // whose `default !== values[0]` must produce the same per-cell coverage as
  // the suppressed-axis-less baseline (i.e. the default cell — defined as
  // (axis.default ?? axis.values[0]) per non-suppressed axis, axis.values[0]
  // per suppressed axis — is OMITTED exactly once).
  //
  // Setup: 2 driving axes (size, state) + 1 suppressed axis (theme) whose
  // `default = 'dark'` but `values[0] = 'light'`. Pre-fix, defaultCellKey was
  // built with `theme=dark` (the declared default) while cartesian produced
  // cells with `theme=light` (values[0] collapse). The predicate never
  // matched → the cell `size=l,state=default,theme=light` (the actual
  // "default" cell for purposes of REQ-6 omission) was rendered. Post-fix,
  // both use `theme=light` and the cell is omitted.
  // -------------------------------------------------------------------------
  it('test 4b — CR-01 regression: suppressed axis with `default !== values[0]` does not leak the default cell (REQ-6)', () => {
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
          // Suppressed axis — geometry IDENTICAL across `theme` values for any
          // (size, state). `default !== values[0]` is the CR-01 trigger.
          { name: 'theme', values: ['light', 'dark'], default: 'dark' },
        ],
        entries: {
          // size=l,state=default — the cell SHOULD be omitted (it is the default).
          'size=l,state=default,theme=light': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.l' }, padding: { left: { token: 'spacing.button.l-x' } } } } },
          'size=l,state=default,theme=dark': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.l' }, padding: { left: { token: 'spacing.button.l-x' } } } } },
          'size=l,state=hover,theme=light': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { value: 8 }, padding: { left: { token: 'spacing.button.l-x-hover' } } } } },
          'size=l,state=hover,theme=dark': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { value: 8 }, padding: { left: { token: 'spacing.button.l-x-hover' } } } } },
          'size=m,state=default,theme=light': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.m' }, padding: { left: { token: 'spacing.button.m-x' } } } } },
          'size=m,state=default,theme=dark': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { token: 'radius.button.m' }, padding: { left: { token: 'spacing.button.m-x' } } } } },
          'size=m,state=hover,theme=light': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { value: 8 }, padding: { left: { token: 'spacing.button.m-x-hover' } } } } },
          'size=m,state=hover,theme=dark': { tree: { kind: 'element', id: '0:1', name: 'Button', children: [], style: { radius: { value: 8 }, padding: { left: { token: 'spacing.button.m-x-hover' } } } } },
        },
      },
    })
    const out = renderGeometryBlock(c)
    // theme is suppressed → only `theme=light` (values[0]) is iterated in the
    // cartesian product. The default cell `size=l,state=default,theme=light`
    // must be omitted (REQ-6 — default cell skipped).
    expect(out).not.toMatch(/^### size=l,state=default,theme=light$/m)
    // The remaining cells render.
    expect(out).toMatch(/^### size=l,state=hover,theme=light$/m)
    expect(out).toMatch(/^### size=m,state=default,theme=light$/m)
    expect(out).toMatch(/^### size=m,state=hover,theme=light$/m)
    // Exactly 3 headings (4 cells minus 1 default).
    const headings = out.match(/^### size=[^,]+,state=[^,]+,theme=\S+/gm) ?? []
    expect(headings.length).toBe(3)
    // Suppressed-axis note mentions `theme`.
    expect(out).toContain('Geometry does not vary by `theme`')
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

// ===========================================================================
// Phase 08.6 / Plan 07 — integration tests exercising the 4 D8.6-09 fixtures
// end-to-end through `renderGeometryBlock`. These tests use `.toContain(...)`
// and structural assertions (NOT snapshots) per Plan 07 Task 2 — snapshots
// are too brittle for the multi-axis fallback whose output spans many lines.
// ===========================================================================

// WR-06: integration-test labels (`IT-N`) intentionally use uppercase to match
// the surrounding comment-block convention. The `test/prefer-lowercase-title`
// rule is disabled across this describe block — the convention is documented
// and consistent.
/* eslint-disable test/prefer-lowercase-title */
describe('renderGeometryBlock — Phase 08.6 integration fixtures', () => {
  // -------------------------------------------------------------------------
  // IT-1 — geometry-bound: every key is a token; output carries token names
  // BARE (no `*(literal)*` flag anywhere).
  // -------------------------------------------------------------------------
  it('IT-1 (geometry-bound): token-only fixture renders token names bare with no `*(literal)*` flag (REQ-7)', () => {
    const stripped = stripForEmit(geometryBound)
    const c = stripped.components[0]!
    const out = renderGeometryBlock(c)
    // Non-empty atomic bullet list.
    expect(out.length).toBeGreaterThan(0)
    // Every referenced token name appears bare.
    expect(out).toContain('radius.button')
    expect(out).toContain('border.width.s')
    expect(out).toContain('spacing.button.gap')
    expect(out).toContain('spacing.button.l-x')
    expect(out).toContain('spacing.button.l-y')
    expect(out).toContain('size.button.l-w')
    // Sentinels render bare (no decoration).
    expect(out).toContain('fill')
    // Enum keys render bare.
    expect(out).toContain('row')
    expect(out).toContain('center')
    // CRITICAL: NO `*(literal)*` flag anywhere — every value is a token.
    expect(out).not.toContain('*(literal)*')
    // No `px` decoration on tokens — `px` only appears on `{ value: N }` rendered values.
    expect(out).not.toMatch(/\dpx/)
  })

  // -------------------------------------------------------------------------
  // IT-2 — geometry-literal: literals render with byte-exact `*(literal)*` flag
  // including the fractional case.
  // -------------------------------------------------------------------------
  it('IT-2 (geometry-literal): literal fixture renders integer + fractional `Npx *(literal)*` byte-exact (REQ-7)', () => {
    const stripped = stripForEmit(geometryLiteral)
    const c = stripped.components[0]!
    const out = renderGeometryBlock(c)
    expect(out.length).toBeGreaterThan(0)
    // Integer literals — byte-exact `Npx *(literal)*` per renderValueWithFlag.
    expect(out).toContain('1px *(literal)*') // borderWidth
    expect(out).toContain('8px *(literal)*') // radius
    expect(out).toContain('4px *(literal)*') // gap
    expect(out).toContain('16px *(literal)*') // padding-right / padding-left
    // Fractional literal — REQ-7 fractional path.
    expect(out).toContain('8.5px *(literal)*') // padding-top
    // Size numeric literals render with px + flag too.
    expect(out).toContain('200px *(literal)*')
    expect(out).toContain('40px *(literal)*')
    // No token names anywhere — fixture is literal-only.
    expect(out).not.toContain('radius.button')
    expect(out).not.toContain('spacing.')
  })

  // -------------------------------------------------------------------------
  // IT-3 — geometry-multi-axis: 2 axes both drive variance → multi-axis
  // fallback. Per-cell `### axis-tuple` headings; NO Markdown table delimiter.
  //
  // Decision: contains-assertions (NOT snapshot). The multi-axis fallback
  // emits 5 non-default-cell blocks (size×state = 6 cells, minus the default
  // size=l,state=default); the heading rendering AND the bullet-list shape
  // are individually pinned by the unit tests above (Tests 4 + 5 + 7).
  // Snapshot would re-encode that surface with no added signal.
  // -------------------------------------------------------------------------
  it('IT-3 (geometry-multi-axis): 2-axis variance produces ≥2 `### size=` headings and NO table delimiter (REQ-6)', () => {
    const stripped = stripForEmit(geometryMultiAxis)
    const c = stripped.components[0]!
    const out = renderGeometryBlock(c)
    expect(out.length).toBeGreaterThan(0)
    // Per-cell `### size=...,state=...` headings (multi-axis fallback shape).
    const headings = out.match(/^### size=[^,]+,state=\S+/gm) ?? []
    expect(headings.length).toBeGreaterThanOrEqual(2)
    // Multi-axis fallback uses bullets — NO Markdown table delimiter rows.
    expect(out).not.toContain('| --- |')
    expect(out).not.toMatch(/\| property \|/)
    // Literal flag persists in fallback bullets (borderWidth=1 / 2; padding values).
    expect(out).toContain('px *(literal)*')
    // Per-cell bullet format `- \`border-width\` → \`...\``.
    expect(out).toMatch(/- `border-width` → /)
    expect(out).toMatch(/- `padding-(top|right|bottom|left)` → /)
    // Default cell (size=l,state=default) is OMITTED per REQ-6.
    expect(out).not.toMatch(/^### size=l,state=default$/m)
  })

  // -------------------------------------------------------------------------
  // IT-4 — geometry-empty: atomic with no tree.style → '' (REQ-8 byte-exact).
  // -------------------------------------------------------------------------
  it('IT-4 (geometry-empty): atomic component with no tree.style returns exact `\'\'` (REQ-8)', () => {
    const stripped = stripForEmit(geometryEmpty)
    const c = stripped.components[0]!
    expect(renderGeometryBlock(c)).toBe('')
  })
})
/* eslint-enable test/prefer-lowercase-title */
