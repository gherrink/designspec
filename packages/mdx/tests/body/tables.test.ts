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
  it('test 5 — props with all three kinds emit 4-column table (D8-15)', () => {
    const out = renderPropsTable([
      { kind: 'boolean', name: 'disabled', default: false },
      { kind: 'text', name: 'label', default: 'Click me' },
      { kind: 'instanceSwap', name: 'icon', allowedComponents: ['IconStar', 'IconArrow'] },
    ])
    expect(out).toContain('| name | kind | default | allowed |')
    expect(out).toContain('| --- | --- | --- | --- |')
    // boolean: default value, allowed em-dash.
    expect(out).toContain('| disabled | boolean | false | — |')
    // text: default value, allowed em-dash.
    expect(out).toContain('| label | text | Click me | — |')
    // instanceSwap: default em-dash, allowed comma-joined.
    expect(out).toContain('| icon | instanceSwap | — | IconStar, IconArrow |')
  })
  // -------------------------------------------------------------------------
  // D8.4-08 — instanceSwap Prop `default` cell projection in the Props table.
  //
  // Mirrors the variants-table conditional at line 56 (`a.default !== undefined
  // ? escapeCell(a.default) : EM_DASH`). When the IR carries
  // `Prop.instanceSwap.default`, the props table's default cell shows the
  // resolved component name (e.g. `icon/chevron-right`) instead of the
  // em-dash fallback.
  // -------------------------------------------------------------------------
  it('d8.4-08: instanceSwap Prop with default renders default cell (not em-dash) in props table', () => {
    const out = renderPropsTable([
      { kind: 'instanceSwap', name: 'icon', default: 'icon/chevron-right', allowedComponents: [] },
    ])
    expect(out).toContain('| icon | instanceSwap | icon/chevron-right | — |')
  })
  it('d8.4-08: instanceSwap Prop without default keeps em-dash in default cell (regression)', () => {
    const out = renderPropsTable([
      { kind: 'instanceSwap', name: 'icon', allowedComponents: [] },
    ])
    expect(out).toContain('| icon | instanceSwap | — | — |')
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
})
