import { describe, expect, it } from 'vitest'
import { composeBody } from '../../src/body/compose.js'
import { DELIMITER_END, DELIMITER_START } from '../../src/body/delimiter.js'
import { stripForEmit } from '../../src/frontmatter/stripForEmit.js'
import { singleButtonWithNotes } from '../fixtures/ir/single-button-with-notes.js'
import { singleButtonWithoutNotes } from '../fixtures/ir/single-button-without-notes.js'
import { singleButton } from '../fixtures/ir/single-button.js'

const stripped = stripForEmit(singleButton)
const button = stripped.components.find(c => c.name === 'Button')!
const stripWithNotes = stripForEmit(singleButtonWithNotes).components[0]!
const stripNoNotes = stripForEmit(singleButtonWithoutNotes).components[0]!
const empty = {
  id: 'x',
  name: 'Empty',
  source: { figmaKey: 'k', figmaName: 'Empty', nodeId: '0:1' },
  props: [],
  slots: [],
  tokensUsed: [],
  variants: null,
  notes: [],
  // Phase 8 D8-04: SerializableComponent now requires composition (always present after strip).
  composition: [],
} as typeof button

describe('composeBody (D5-07, T-5-02)', () => {
  it('test 1 — description present + first run', () => {
    const r = composeBody({ description: 'Primary call-to-action button.', component: button })
    expect(r.body.startsWith('Primary call-to-action button.')).toBe(true)
    expect(r.body).toContain(DELIMITER_START)
    expect(r.body).toContain(DELIMITER_END)
  })
  it('test 2 — description absent', () => {
    const r = composeBody({ component: button })
    expect(r.body.startsWith(DELIMITER_START)).toBe(true)
  })
  it('test 3 — notes present, INSIDE delimiters, in order', () => {
    const r = composeBody({ component: stripWithNotes })
    const start = r.body.indexOf(DELIMITER_START)
    const end = r.body.indexOf(DELIMITER_END)
    const notesIdx = r.body.indexOf('## Notes')
    expect(notesIdx).toBeGreaterThan(start)
    expect(notesIdx).toBeLessThan(end)
    expect(r.body.indexOf('Zebra:')).toBeLessThan(r.body.indexOf('Apple:'))
    expect(r.body.indexOf('Apple:')).toBeLessThan(r.body.indexOf('Mango:'))
  })
  it('test 4 — notes empty omits ## Notes section', () => {
    const r = composeBody({ component: stripNoNotes })
    expect(r.body).not.toContain('## Notes')
  })
  it('test 5 — existing file with delimiters preserves user prose', () => {
    const existing = `User intro\n${DELIMITER_START}\nOLD\n${DELIMITER_END}\nUser outro`
    const r = composeBody({ description: 'desc', component: button, existingFile: existing })
    expect(r.refusedOverwrite).toBe(false)
    expect(r.body).toContain('User intro')
    expect(r.body).toContain('User outro')
    expect(r.body).not.toContain('OLD')
  })
  it('test 6 — existing file missing end delimiter → refusedOverwrite + warn', () => {
    const existing = `${DELIMITER_START}\nUnclosed`
    const r = composeBody({ component: button, existingFile: existing })
    expect(r.refusedOverwrite).toBe(true)
    expect(r.issues.some(i => i.severity === 'warn')).toBe(true)
  })
  it('test 7 — T-5-02: description contains literal delimiter → warn but proceed', () => {
    const r = composeBody({
      description: `Sneaky: ${DELIMITER_START} embedded`,
      component: button,
    })
    expect(r.refusedOverwrite).toBe(false)
    const reservedWarn = r.issues.find(i => /reserved delimiter/i.test(i.message))
    expect(reservedWarn).toBeDefined()
    expect(reservedWarn?.severity).toBe('warn')
    expect(reservedWarn?.location?.componentName).toBe('Button')
  })
  it('test 8 — empty component yields delimited block with no tables/notes', () => {
    const r = composeBody({ component: empty })
    expect(r.body).toContain(DELIMITER_START)
    expect(r.body).toContain(DELIMITER_END)
    expect(r.body).not.toContain('| Axis |')
    expect(r.body).not.toContain('| Name |')
    expect(r.body).not.toContain('## Notes')
  })
  it('test 9 — return shape', () => {
    const r = composeBody({ component: button })
    expect(typeof r.body).toBe('string')
    expect(Array.isArray(r.issues)).toBe(true)
    expect(typeof r.refusedOverwrite).toBe('boolean')
    for (const i of r.issues)
      expect((i as unknown as Record<string, unknown>).source).toBeUndefined()
  })
  it('test 10 — reference block ordering: variants → props → slots → tokens → notes', () => {
    const r2 = composeBody({ component: button })
    const idx = (s: string) => r2.body.indexOf(s)
    // variants table uses '| Axis |' header
    expect(idx('| Axis |')).toBeGreaterThan(-1)
    // props/slots/tokens use '| Name |' header — verify variants appears before props
    const variantsIdx = idx('| Axis |')
    const propsIdx = idx('| Name |') // first occurrence is props (after variants)
    expect(propsIdx).toBeGreaterThan(variantsIdx)
  })
})
