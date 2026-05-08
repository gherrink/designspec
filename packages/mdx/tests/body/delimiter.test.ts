import { describe, expect, it } from 'vitest'
import {
  DELIMITER_END,
  DELIMITER_START,
  MULTI_PAIR_PATTERN,
  SINGLE_PAIR_PATTERN,
  spliceReference,
} from '../../src/body/delimiter.js'

const fresh = `${DELIMITER_START}\nNEW\n${DELIMITER_END}`

describe('spliceReference (D5-08)', () => {
  it('test 1 — normal replace; outside content byte-identical', () => {
    const existing = `# Top\n${DELIMITER_START}\nOLD\n${DELIMITER_END}\n# Bottom`
    const r = spliceReference(existing, fresh, 'X')
    expect(r.result).toBe(`# Top\n${DELIMITER_START}\nNEW\n${DELIMITER_END}\n# Bottom`)
    expect(r.issues).toEqual([])
  })
  it('test 2 — user prose above start marker preserved', () => {
    const existing = `My notes\n\n${DELIMITER_START}\nOLD\n${DELIMITER_END}`
    const r = spliceReference(existing, fresh, 'X')
    expect(r.result?.startsWith('My notes\n\n')).toBe(true)
  })
  it('test 3 — user prose below end marker preserved', () => {
    const existing = `${DELIMITER_START}\nOLD\n${DELIMITER_END}\nMy notes below`
    const r = spliceReference(existing, fresh, 'X')
    expect(r.result?.endsWith('\nMy notes below')).toBe(true)
  })
  it('test 4 — edge 1: missing end delimiter → null result + warn', () => {
    const existing = `${DELIMITER_START}\nUnclosed`
    const r = spliceReference(existing, fresh, 'X')
    expect(r.result).toBeNull()
    expect(r.issues).toHaveLength(1)
    expect(r.issues[0]!.severity).toBe('warn')
    expect(r.issues[0]!.message).toMatch(/end-delimiter missing/i)
    expect(r.issues[0]!.location?.componentName).toBe('X')
  })
  it('test 5 — edge 2: multiple pairs collapse to outermost + warn', () => {
    const existing = `A\n${DELIMITER_START}\nFIRST\n${DELIMITER_END}\nMIDDLE\n${DELIMITER_START}\nSECOND\n${DELIMITER_END}\nB`
    const r = spliceReference(existing, fresh, 'X')
    expect(r.result).not.toBeNull()
    expect(r.result?.startsWith('A\n')).toBe(true)
    expect(r.result?.endsWith('\nB')).toBe(true)
    expect(r.result).not.toContain('FIRST')
    expect(r.result).not.toContain('MIDDLE') // collapsed
    expect(r.result).not.toContain('SECOND')
    expect(r.result).toContain('NEW')
    expect(r.issues.some(i => /multiple/i.test(i.message) && i.severity === 'warn')).toBe(true)
  })
  it('test 6 — edge 3: user moved markers; no warn', () => {
    const existing = `New top section\n\n## Custom heading\n${DELIMITER_START}\nold\n${DELIMITER_END}\n\n## More user prose`
    const r = spliceReference(existing, fresh, 'X')
    expect(r.result?.startsWith('New top section\n\n## Custom heading\n')).toBe(true)
    expect(r.result?.endsWith('\n\n## More user prose')).toBe(true)
    expect(r.issues).toEqual([])
  })
  it('test 7 — no delimiters at all → null result + warn', () => {
    const r = spliceReference('No delimiters here', fresh, 'X')
    expect(r.result).toBeNull()
    expect(r.issues).toHaveLength(1)
    expect(r.issues[0]!.severity).toBe('warn')
  })
  it('test 8 — constants and patterns shape', () => {
    expect(DELIMITER_START).toBe('<!-- designspec:reference:start -->')
    expect(DELIMITER_END).toBe('<!-- designspec:reference:end -->')
    expect(SINGLE_PAIR_PATTERN.source).toContain('[\\s\\S]*?')
    expect(MULTI_PAIR_PATTERN.source).toContain('[\\s\\S]*')
    expect(MULTI_PAIR_PATTERN.source).not.toContain('[\\s\\S]*?')
  })
  it('test 9 — returned issues omit source field (caller stamps it)', () => {
    const r = spliceReference('No delimiters', fresh, 'X')
    expect((r.issues[0] as unknown as Record<string, unknown>).source).toBeUndefined()
  })
})
