import { describe, expect, it } from 'vitest'
import { normalizeComponentName, sanitizeSlotName } from '../../src/normalizer/names.js'

describe('sanitizeSlotName (D4-16)', () => {
  it('strips trailing #0:N suffix', () => {
    expect(sanitizeSlotName('content#0:1')).toBe('content')
    expect(sanitizeSlotName('header#12:5')).toBe('header')
    expect(sanitizeSlotName('content')).toBe('content') // no suffix → unchanged
  })
  it('does NOT strip mid-string # tokens', () => {
    expect(sanitizeSlotName('content#tag')).toBe('content#tag') // not the disambiguator pattern
  })
})

describe('normalizeComponentName (D4-09 step 5, Open Question 5)', () => {
  it('strips trailing variant-value annotations (=…)', () => {
    expect(normalizeComponentName('Button=Primary')).toBe('Button')
    expect(normalizeComponentName('Tone=Secondary,Size=md')).toBe('Tone')
    // The first `=` and everything after MUST be stripped (variant component naming convention)
  })
  it('leaves names without `=` unchanged', () => {
    expect(normalizeComponentName('Card')).toBe('Card')
    expect(normalizeComponentName('Button/Primary')).toBe('Button/Primary') // user-side rename territory
  })
})
