import { describe, expect, it } from 'vitest'
import { findComponent, findToken, mapComponents, mapTokens } from '../../src/ir/helpers.js'
import { emptyIr } from '../fixtures/empty-ir.js'
import { multiModeTokens } from '../fixtures/multi-mode-tokens.js'
import { singleButton } from '../fixtures/single-button.js'

describe('findComponent', () => {
  it('returns the matching component', () => {
    const result = findComponent(singleButton, c => c.id === 'cmp-button')
    expect(result?.name).toBe('Button')
  })

  it('returns undefined when no component matches', () => {
    expect(findComponent(singleButton, c => c.id === 'nope')).toBeUndefined()
  })

  it('returns undefined on empty IR', () => {
    expect(findComponent(emptyIr, () => true)).toBeUndefined()
  })
})

describe('findToken', () => {
  it('returns the matching variable', () => {
    const result = findToken(multiModeTokens, t => t.id === 'tok-bg-primary')
    expect(result?.name).toBe('color.bg.primary')
  })

  it('finds an alias variable across collection scan', () => {
    const result = findToken(multiModeTokens, t => t.id === 'tok-surface')
    expect(result?.name).toBe('color.surface')
  })

  it('returns undefined when no variable matches', () => {
    expect(findToken(multiModeTokens, t => t.id === 'nope')).toBeUndefined()
  })

  it('returns undefined on empty IR', () => {
    expect(findToken(emptyIr, () => true)).toBeUndefined()
  })
})

describe('mapComponents — Pattern 5 immutability invariant', () => {
  it('returns a new IR object (not the input)', () => {
    const result = mapComponents(singleButton, c => c)
    expect(result).not.toBe(singleButton)
  })

  it('preserves referential equality on the unchanged tokens branch', () => {
    const result = mapComponents(singleButton, c => c)
    // RESEARCH.md Pattern 5 invariant — Phase 3 composition depends on this.
    expect(result.tokens).toBe(singleButton.tokens)
  })

  it('applies the function to each component without mutating the input', () => {
    const result = mapComponents(singleButton, c => ({ ...c, name: 'Renamed' }))
    expect(result.components[0]?.name).toBe('Renamed')
    // Input untouched.
    expect(singleButton.components[0]?.name).toBe('Button')
  })

  it('handles empty IR', () => {
    const result = mapComponents(emptyIr, c => c)
    expect(result).not.toBe(emptyIr)
    expect(result.components).toEqual([])
  })
})

describe('mapTokens — Pattern 5 immutability invariant', () => {
  it('returns a new IR object', () => {
    const result = mapTokens(multiModeTokens, t => t)
    expect(result).not.toBe(multiModeTokens)
  })

  it('preserves referential equality on the unchanged components branch', () => {
    const result = mapTokens(multiModeTokens, t => t)
    expect(result.components).toBe(multiModeTokens.components)
  })

  it('applies the function to each variable across collections without mutating the input', () => {
    const result = mapTokens(multiModeTokens, t => ({ ...t, name: t.name.toUpperCase() }))
    expect(result.tokens[0]?.variables[0]?.name).toBe('COLOR.BG.PRIMARY')
    // Input untouched.
    expect(multiModeTokens.tokens[0]?.variables[0]?.name).toBe('color.bg.primary')
  })

  it('preserves the collection / mode structure', () => {
    const result = mapTokens(multiModeTokens, t => t)
    expect(result.tokens[0]?.modes).toHaveLength(2)
    expect(result.tokens[0]?.variables).toHaveLength(2)
  })
})
