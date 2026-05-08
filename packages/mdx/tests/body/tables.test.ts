import { describe, expect, it } from 'vitest'
import {
  renderPropsTable,
  renderSlotsTable,
  renderTokensTable,
  renderVariantsTable,
} from '../../src/body/tables.js'

describe('table renderers (D5-07)', () => {
  it('test 1 — variants null → empty string', () => {
    expect(renderVariantsTable(null)).toBe('')
  })
  it('test 1b — variants with empty axes → empty string', () => {
    expect(renderVariantsTable({ axes: [], entries: {} })).toBe('')
  })
  it('test 2 — variants populated produces table with axis row', () => {
    const out = renderVariantsTable({
      axes: [{ name: 'tone', values: ['primary', 'secondary'] }],
      entries: {},
    })
    expect(out).toContain('tone')
    expect(out).toContain('primary')
    expect(out).toContain('secondary')
    // Pipe-table shape: 3 lines (header, separator, row), trailing newline.
    expect(out.trimEnd().split('\n').length).toBe(3)
  })
  it('test 3 — variant value order preserved', () => {
    const out = renderVariantsTable({
      axes: [{ name: 'size', values: ['lg', 'md', 'sm'] }],
      entries: {},
    })
    expect(out.indexOf('lg')).toBeLessThan(out.indexOf('md'))
    expect(out.indexOf('md')).toBeLessThan(out.indexOf('sm'))
  })
  it('test 4 — props empty', () => {
    expect(renderPropsTable([])).toBe('')
  })
  it('test 5 — props with all three kinds', () => {
    const out = renderPropsTable([
      { kind: 'boolean', name: 'disabled', default: false },
      { kind: 'text', name: 'label', default: 'Click me' },
      { kind: 'instanceSwap', name: 'icon', allowedComponents: ['IconStar', 'IconArrow'] },
    ])
    expect(out).toContain('disabled')
    expect(out).toContain('boolean')
    expect(out).toContain('label')
    expect(out).toContain('text')
    expect(out).toContain('icon')
    expect(out).toContain('instanceSwap')
    expect(out).toContain('IconStar')
  })
  it('test 6 — slots empty', () => {
    expect(renderSlotsTable([])).toBe('')
  })
  it('test 7 — slot populated', () => {
    const out = renderSlotsTable([{
      name: 'content',
      description: 'Inner.',
      preferredComponents: ['IconStar'],
      hasDefaultContent: true,
    }])
    expect(out).toContain('content')
    expect(out).toContain('Inner.')
    expect(out).toContain('IconStar')
  })
  it('test 8 — slot without description renders empty cell, not "undefined"', () => {
    const out = renderSlotsTable([{
      name: 'content',
      preferredComponents: [],
      hasDefaultContent: false,
    }])
    expect(out).not.toContain('undefined')
  })
  it('test 9 — tokensUsed empty', () => {
    expect(renderTokensTable([])).toBe('')
  })
  it('test 10 — tokensUsed populated', () => {
    const out = renderTokensTable([{ property: 'background', tokenName: 'color.brand.primary' }])
    expect(out).toContain('background')
    expect(out).toContain('color.brand.primary')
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
})
