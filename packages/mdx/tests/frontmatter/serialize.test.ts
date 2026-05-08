import { Buffer } from 'node:buffer'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { serializeFrontmatter } from '../../src/frontmatter/serialize.js'

describe('serializeFrontmatter (D5-05, D5-06)', () => {
  it('test 1 — does not emit document-start `---` directive (Pitfall 7)', () => {
    const out = serializeFrontmatter({ a: 1 })
    expect(out.startsWith('---')).toBe(false)
    expect(out).not.toContain('---\n')
  })
  it('test 2 — deterministic across two calls', () => {
    const input = { designspec: { schemaVersion: 1 }, component: { name: 'X' } }
    const a = serializeFrontmatter(input)
    const b = serializeFrontmatter(input)
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true)
  })
  it('test 3 — applies four-group key ordering', () => {
    const out = serializeFrontmatter({
      component: { tokensUsed: [], slots: [], name: 'X' },
      designspec: { source: { fileId: 'a', fileVersion: 'b' }, schemaVersion: 1 },
    })
    expect(out.indexOf('designspec:')).toBeLessThan(out.indexOf('component:'))
    expect(out.indexOf('name:')).toBeLessThan(out.indexOf('slots:'))
    expect(out.indexOf('slots:')).toBeLessThan(out.indexOf('tokensUsed:'))
  })
  it('test 4 — escapes colon-containing strings safely', () => {
    const out = serializeFrontmatter({ description: 'A: thing' })
    expect(parse(out).description).toBe('A: thing')
  })
  it('test 5 — preserves the literal string "yes" without coercing to boolean', () => {
    const out = serializeFrontmatter({ tag: 'yes' })
    expect(parse(out).tag).toBe('yes')
  })
  it('test 6 — lineWidth: 0 prevents long-string wrapping', () => {
    const long = 'x'.repeat(200)
    const out = serializeFrontmatter({ note: long })
    // Single line for the value (no embedded newline mid-string)
    expect(out.split('\n').filter(l => l.includes('xxxxxxxxxx')).length).toBe(1)
  })
  it('test 7 — empty object does not throw', () => {
    expect(() => serializeFrontmatter({})).not.toThrow()
  })
  it('test 8 — round-trip parses back to the same shape (full frontmatter)', () => {
    const input = {
      designspec: { schemaVersion: 1, source: { fileId: 'abc', fileVersion: '9876' } },
      component: {
        name: 'Button',
        variants: [{ name: 'tone', values: ['primary', 'secondary'] }],
        props: [{ name: 'disabled', kind: 'boolean', default: false }],
        slots: [{ name: 'label', preferredComponents: [], hasDefaultContent: false }],
        tokensUsed: [{ property: 'background', tokenName: 'color.brand.primary' }],
      },
    }
    const out = serializeFrontmatter(input)
    expect(parse(out)).toEqual(input)
  })
})
