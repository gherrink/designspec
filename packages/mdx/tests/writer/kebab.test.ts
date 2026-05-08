import { describe, expect, it } from 'vitest'
import { toKebabCase } from '../../src/writer/kebab.js'

describe('toKebabCase (D5-12, T-5-03)', () => {
  it.each([
    ['Button', 'button'],
    ['PageHeader', 'page-header'],
    ['iconStar', 'icon-star'],
    ['HTMLParser', 'html-parser'],
    ['IconStar', 'icon-star'],
    ['Btn 2.0', 'btn-2-0'],
    ['already-kebab', 'already-kebab'],
  ])('test 1-7 — %s → %s', (input, expected) => {
    expect(toKebabCase(input)).toBe(expected)
  })

  it('test 8 — T-5-03 path traversal (../etc/passwd) → no slashes, no dots, only [a-z0-9-]', () => {
    const out = toKebabCase('../etc/passwd')
    expect(out).not.toContain('/')
    expect(out).not.toContain('\\')
    expect(out).not.toContain('..')
    expect(out).not.toMatch(/^[./]/)
    expect(out).toMatch(/^[a-z0-9-]+$/)
  })
  it('test 9 — T-5-03 backslash sanitized', () => {
    const out = toKebabCase('foo\\bar')
    expect(out).not.toContain('\\')
    expect(out).toMatch(/^[a-z0-9-]+$/)
  })
  it('test 10 — T-5-03 null byte sanitized', () => {
    const out = toKebabCase('foo bar')
    expect(out).not.toContain(' ')
    expect(out).toMatch(/^[a-z0-9-]*$/)
  })
  it('test 11 — leading/trailing underscores stripped', () => {
    expect(toKebabCase('___X___')).toBe('x')
  })
  it('test 12 — consecutive separators collapsed', () => {
    expect(toKebabCase('Foo  Bar')).toBe('foo-bar')
  })
  it('test 13 — fully-sanitized input yields empty string (writer signals error elsewhere)', () => {
    expect(toKebabCase('___')).toBe('')
  })
  it('test 14 — non-ASCII (Café) replaced (D5-12 ASCII-only default)', () => {
    expect(toKebabCase('Café')).toMatch(/^[a-z0-9-]*$/)
    // Specifically: 'café' → 'caf-' after replace, then trim → 'caf'.
    expect(toKebabCase('Café')).toBe('caf')
  })
})
