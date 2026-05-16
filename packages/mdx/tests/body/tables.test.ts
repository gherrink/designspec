import { describe, expect, it } from 'vitest'
import {
  renderPropsTable,
  renderSlotsTable,
  renderVariantsTable,
} from '../../src/body/tables.js'

describe('table renderers (D8-13 / D8-15)', () => {
  it('test 1 — variants null → empty string', () => {
    expect(renderVariantsTable(null)).toBe('')
  })
  it('test 1b — variants with empty axes → empty string', () => {
    expect(renderVariantsTable({ axes: [], entries: {} })).toBe('')
  })
  it('test 2 — variants populated produces 3-column table with axis row + em-dash default when absent', () => {
    const out = renderVariantsTable({
      axes: [{ name: 'tone', values: ['primary', 'secondary'] }],
      entries: {},
    })
    expect(out).toContain('| axis | values | default |')
    expect(out).toContain('| --- | --- | --- |')
    expect(out).toContain('tone')
    expect(out).toContain('primary, secondary')
    // Em-dash (U+2014) for the missing-default cell per D8-13.
    expect(out).toContain('—')
    // Pipe-table shape: 3 lines (header, separator, row), trailing newline.
    expect(out.trimEnd().split('\n').length).toBe(3)
  })
  it('test 3 — variant value order preserved (3-column shape)', () => {
    const out = renderVariantsTable({
      axes: [{ name: 'size', values: ['lg', 'md', 'sm'], default: 'md' }],
      entries: {},
    })
    // Confirm new 3-column header order.
    expect(out).toMatch(/^\| axis \| values \| default \|/)
    expect(out.indexOf('lg')).toBeLessThan(out.indexOf('md'))
    expect(out.indexOf('md')).toBeLessThan(out.indexOf('sm'))
    // Populated default emits as a value (not the em-dash).
    expect(out).toContain('| size | lg, md, sm | md |')
  })
  it('test 3b — em-dash on missing variant default (D8-13)', () => {
    const out = renderVariantsTable({
      axes: [{ name: 'tone', values: ['primary'] }],
      entries: {},
    })
    expect(out).toMatch(/\| tone \| primary \| — \|/)
  })
  it('test 4 — props empty', () => {
    expect(renderPropsTable([])).toBe('')
  })
  it('test 5 — props with all three kinds emit 3-column table; instanceSwap with allowed surfaces interleaved sub-bullet (D8.5-08, D8.5-14)', () => {
    const out = renderPropsTable([
      { kind: 'boolean', name: 'disabled', default: false },
      { kind: 'text', name: 'label', default: 'Click me' },
      { kind: 'instanceSwap', name: 'icon', allowedComponents: ['IconStar', 'IconArrow'] },
    ])
    // 3-col header — no `allowed` column.
    expect(out).toContain('| name | kind | default |')
    expect(out).toContain('| --- | --- | --- |')
    expect(out).not.toContain('| name | kind | default | allowed |')
    // boolean row — no trailing allowed cell.
    expect(out).toContain('| disabled | boolean | false |')
    expect(out).not.toContain('| disabled | boolean | false | — |')
    // text row — no trailing allowed cell.
    expect(out).toContain('| label | text | Click me |')
    expect(out).not.toContain('| label | text | Click me | — |')
    // instanceSwap row — no inline allowed cell; em-dash for absent default.
    expect(out).toContain('| icon | instanceSwap | — |')
    expect(out).not.toContain('| icon | instanceSwap | — | IconStar, IconArrow |')
    // Interleaved sub-bullet appears below the broken sub-table.
    expect(out).toContain('- allowed: IconStar, IconArrow')
  })
  // -------------------------------------------------------------------------
  // D8.4-08 — instanceSwap Prop `default` cell projection in the Props table.
  // Updated for D8.5-08 / D8.5-16 Cosmetic-B: the 3-col table drops the
  // `allowed` column; rows that carry a default OR non-empty
  // `allowedComponents` are KEPT (triple-conjunction Cosmetic-B does NOT
  // suppress them).
  // -------------------------------------------------------------------------
  it('d8.4-08: instanceSwap Prop with default renders default cell (not em-dash) in props table', () => {
    const out = renderPropsTable([
      { kind: 'instanceSwap', name: 'icon', default: 'icon/chevron-right', allowedComponents: [] },
    ])
    // 3-col row with default cell populated; no inline allowed cell.
    expect(out).toContain('| icon | instanceSwap | icon/chevron-right |')
    expect(out).not.toContain('| icon | instanceSwap | icon/chevron-right | — |')
  })
  it('test 6 — slots empty', () => {
    expect(renderSlotsTable([])).toBe('')
  })
  it('test 7 — slot populated emits 4-column shape (D8-15)', () => {
    const out = renderSlotsTable([{
      name: 'content',
      description: 'Inner.',
      preferredComponents: ['IconStar'],
      hasDefaultContent: true,
    }])
    expect(out).toContain('| name | preferred | default content | description |')
    expect(out).toContain('| --- | --- | --- | --- |')
    expect(out).toContain('| content | IconStar | yes | Inner. |')
  })
  it('test 8 — slot without description / preferred / default renders em-dashes (D8-15)', () => {
    const out = renderSlotsTable([{
      name: 'content',
      preferredComponents: [],
      hasDefaultContent: false,
    }])
    expect(out).not.toContain('undefined')
    expect(out).toContain('| content | — | no | — |')
  })
  it('test 11 — non-empty tables end with single newline', () => {
    const out = renderPropsTable([{ kind: 'boolean', name: 'x', default: false }])
    expect(out.endsWith('\n')).toBe(true)
    expect(out.endsWith('\n\n')).toBe(false)
  })
  it('test 12 — pipe in slot description does not split columns', () => {
    const out = renderSlotsTable([{
      name: 'content',
      description: 'a | b',
      preferredComponents: [],
      hasDefaultContent: false,
    }])
    expect(out.trimEnd().split('\n').length).toBe(3) // header + sep + 1 row
  })

  // -------------------------------------------------------------------------
  // Phase 08.5 D8.5-07 / D8.5-13 — props table prop names are BARE.
  //
  // Figma-style `#<nodeId>` suffixes (e.g. `icon-leading-instance#39:111`) are
  // retained on `Prop.name` in the IR (so the IR JSON sidecar carries them)
  // but stripped at render time only — the body's `## Props` table emits a
  // bare prop name. Idempotent on already-bare names (Determinism Invariant
  // #8): the same render-time strip produces the same bytes on every run.
  // -------------------------------------------------------------------------
  it('test 13 — props table prop names are bare; #nodeId stripped (D8.5-07 / D8.5-13)', () => {
    const out = renderPropsTable([
      { kind: 'instanceSwap', name: 'icon-leading-instance#39:111', default: 'icon/chevron-right', allowedComponents: [] },
    ])
    // Render-time strip: bare prop name appears, suffix is absent.
    expect(out).toContain('| icon-leading-instance | instanceSwap | icon/chevron-right')
    expect(out).not.toContain('#39:111')
  })
  it('test 14 — #nodeId strip is idempotent on already-bare name (Determinism Invariant #8)', () => {
    const out = renderPropsTable([
      { kind: 'text', name: 'plain-name', default: 'value' },
    ])
    // Bare name renders unchanged — strip is a no-op (idempotent).
    expect(out).toContain('| plain-name |')
    expect(out).toContain('| plain-name | text | value |')
  })
  it('test 14b — WR-01 (REVIEW): #-bearing prop name (non-suffix) is preserved (mirrors sanitizeSlotName contract)', () => {
    // Phase 08.5 REVIEW WR-01: the Phase 08.5 wide regex (`/#.*$/`) would
    // have truncated EVERYTHING after the first `#`. The Figma-side
    // `sanitizeSlotName` is strict trailing `#<digits>:<digits>` only —
    // mid-string `#` tokens (e.g. `tag#hot`, `Header#1`) must survive the
    // render-time strip. The regex was tightened to match the Figma-side
    // contract; this guard regresses any future re-widening.
    const out = renderPropsTable([
      { kind: 'text', name: 'tag#hot', default: 'v' },
      { kind: 'text', name: 'Header#1', default: 'v' },
      // Counter-example: trailing #N:M is still stripped (idempotent on bare).
      { kind: 'text', name: 'plain#39:111', default: 'v' },
    ])
    expect(out).toContain('| tag#hot | text | v |')
    expect(out).toContain('| Header#1 | text | v |')
    // Trailing #N:M still stripped per D8.5-07.
    expect(out).toContain('| plain | text | v |')
    expect(out).not.toContain('#39:111')
  })

  // -------------------------------------------------------------------------
  // Phase 08.5 D8.5-08 / D8.5-14 / D8.5-16 — Props table reshape: 3-col + interleaved
  // `- allowed: ...` sub-bullets between broken sub-tables + Cosmetic-A/B.
  //
  // D8.5-14 whitespace lock (exact-string assertion in test 16): sub-bullet
  // shape is `- allowed: a, b` (hyphen, space, the word `allowed`, colon,
  // single space, comma-space separator between items). One blank line BEFORE
  // and AFTER the bullet. Fresh `| name | kind | default |` / `| --- | --- |
  // --- |` header for the next sub-table. Inter-block separator is `\n\n`
  // (one blank line) produced by the `blocks.join('\n\n')` discipline.
  // -------------------------------------------------------------------------
  it('test 15 — props table is 3-column, allowed column dropped (D8.5-08)', () => {
    const out = renderPropsTable([
      { kind: 'boolean', name: 'disabled', default: false },
      { kind: 'text', name: 'label', default: 'Click me' },
      { kind: 'instanceSwap', name: 'icon', default: 'icon/chevron-right', allowedComponents: ['IconStar', 'IconArrow'] },
    ])
    // 3-col header only (NO `| allowed |`).
    expect(out).toContain('| name | kind | default |')
    expect(out).toContain('| --- | --- | --- |')
    expect(out).not.toMatch(/\| name \| kind \| default \| allowed \|/)
    expect(out).not.toMatch(/\| --- \| --- \| --- \| --- \|/)
  })

  it('test 16 — instanceSwap row with non-empty allowedComponents emits interleaved sub-bullet; whitespace LOCKED (D8.5-14)', () => {
    const out = renderPropsTable([
      { kind: 'text', name: 'label', default: 'Click me' },
      { kind: 'instanceSwap', name: 'icon-leading-instance', default: 'icon/chevron-right', allowedComponents: ['icon/chevron-right', 'icon/check'] },
      { kind: 'boolean', name: 'disabled', default: false },
    ])
    // EXACT-STRING WHITESPACE LOCK (D8.5-14):
    //   - Sub-table-A: header + row for `label` and `icon-leading-instance`.
    //   - Blank line.
    //   - Sub-bullet: `- allowed: icon/chevron-right, icon/check`.
    //   - Blank line.
    //   - Sub-table-B: fresh header + row for `disabled`.
    //   - Trailing newline.
    const expected = [
      '| name | kind | default |',
      '| --- | --- | --- |',
      '| label | text | Click me |',
      '| icon-leading-instance | instanceSwap | icon/chevron-right |',
      '',
      '- allowed: icon/chevron-right, icon/check',
      '',
      '| name | kind | default |',
      '| --- | --- | --- |',
      '| disabled | boolean | false |',
      '',
    ].join('\n')
    expect(out).toBe(expected)
  })

  it('test 17 — Cosmetic-A: text-row trailing whitespace stripped from default cell (D8.5-16)', () => {
    const out = renderPropsTable([
      { kind: 'text', name: 'price', default: '3.150€ ' }, // trailing space
    ])
    // The rendered cell shows the trimmed value — no trailing space before the pipe.
    expect(out).toContain('| price | text | 3.150€ |')
    // Negative: the un-trimmed (`3.150€  |` with double space) shape must NOT appear.
    expect(out).not.toContain('| price | text | 3.150€  |')
  })

  it('test 18 — Cosmetic-B: skip instanceSwap row with empty allowedComponents AND no default (D8.5-16)', () => {
    const out = renderPropsTable([
      { kind: 'instanceSwap', name: 'icon', allowedComponents: [] },
    ])
    // Strict triple-conjunction suppression: the row + table + sub-bullet are gone.
    expect(out).toBe('')
    expect(out).not.toContain('| icon | instanceSwap |')
  })

  it('test 19 — Cosmetic-B inverse: KEEP instanceSwap row with allowedComponents (no default) (D8.5-16)', () => {
    const out = renderPropsTable([
      { kind: 'instanceSwap', name: 'icon', allowedComponents: ['IconStar'] },
    ])
    // Row present with em-dash default; sub-bullet follows.
    expect(out).toContain('| icon | instanceSwap | — |')
    expect(out).toContain('- allowed: IconStar')
  })

  it('test 20 — Cosmetic-B inverse: KEEP instanceSwap row with resolved default (no allowedComponents) (D8.4-08 carry-over)', () => {
    const out = renderPropsTable([
      { kind: 'instanceSwap', name: 'icon', default: 'icon/chevron-right', allowedComponents: [] },
    ])
    // Phase 08.4 INSTANCE_SWAP-resolved default rows SURVIVE the Cosmetic-B filter.
    expect(out).toContain('| icon | instanceSwap | icon/chevron-right |')
    // No sub-bullet because allowedComponents is empty.
    expect(out).not.toContain('- allowed:')
  })

  it('test 21 — multiple consecutive instanceSwap-with-allowed rows produce stacked sub-tables (D8.5-14)', () => {
    const out = renderPropsTable([
      { kind: 'instanceSwap', name: 'icon-a', default: 'icon/a', allowedComponents: ['a'] },
      { kind: 'instanceSwap', name: 'icon-b', default: 'icon/b', allowedComponents: ['b'] },
    ])
    // Two sub-bullets, in row order.
    expect(out).toContain('- allowed: a')
    expect(out).toContain('- allowed: b')
    // Ordering: row-A < sub-bullet-A < row-B < sub-bullet-B.
    const idxRowA = out.indexOf('| icon-a |')
    const idxAllowedA = out.indexOf('- allowed: a')
    const idxRowB = out.indexOf('| icon-b |')
    const idxAllowedB = out.indexOf('- allowed: b')
    expect(idxRowA).toBeLessThan(idxAllowedA)
    expect(idxAllowedA).toBeLessThan(idxRowB)
    expect(idxRowB).toBeLessThan(idxAllowedB)
    // Fresh header appears between sub-bullet-A and row-B (table break + resume).
    const headerCount = (out.match(/\| name \| kind \| default \|/g) ?? []).length
    expect(headerCount).toBe(2)
  })
})
