import { describe, expect, it } from 'vitest'
import { validateIr } from '../../src/ir/validate.js'
import { emptyIr } from '../fixtures/empty-ir.js'
import {
  invalidComponentMissingId,
  invalidPropDiscriminator,
  invalidSlotShape,
  invalidSourcePulledAt,
  invalidTokenValueDiscriminator,
} from '../fixtures/invalid-ir.js'
import { multiModeTokens } from '../fixtures/multi-mode-tokens.js'
import { singleButton } from '../fixtures/single-button.js'

describe('validateIr — happy paths', () => {
  it('accepts the empty IR fixture', () => {
    expect(validateIr(emptyIr)).toEqual(emptyIr)
  })

  it('accepts the single-button fixture (variants, props, slots, tokensUsed all round-trip)', () => {
    const result = validateIr(singleButton)
    expect(result).toEqual(singleButton)
    expect(result.components[0]?.name).toBe('Button')
    expect(result.components[0]?.props.find(p => p.kind === 'instanceSwap')).toBeDefined()
    expect(result.components[0]?.slots[0]?.nodeId).toBe('1:3')
    expect(result.components[0]?.variants?.entries['tone=secondary']).toBeDefined()
  })

  it('accepts multi-mode tokens with an alias TokenValue', () => {
    const result = validateIr(multiModeTokens)
    expect(result).toEqual(multiModeTokens)
    const surface = result.tokens[0]?.variables.find(v => v.id === 'tok-surface')
    expect(surface?.values['mode-light']).toEqual({ kind: 'alias', ref: 'tok-bg-primary' })
  })
})

describe('validateIr — invalid paths', () => {
  it('throws plain Error (not ZodError) on invalid Prop discriminator', () => {
    expect(() => validateIr(invalidPropDiscriminator)).toThrow(Error)
    try {
      validateIr(invalidPropDiscriminator)
    }
    catch (e) {
      expect(e).toBeInstanceOf(Error)
      expect((e as Error).constructor.name).toBe('Error')
    }
  })

  it('prettifyError output contains the Prop kind path AND discriminator option list', () => {
    expect(() => validateIr(invalidPropDiscriminator)).toThrow(/components\[0\]\.props\[1\]\.kind/)
    expect(() => validateIr(invalidPropDiscriminator)).toThrow(/Expected.*'boolean'.*'text'.*'instanceSwap'/)
  })

  it('error message has the "Invalid IR:" prefix', () => {
    expect(() => validateIr(invalidPropDiscriminator)).toThrow(/^Invalid IR:/)
  })

  it('rejects invalid TokenValue discriminator', () => {
    expect(() => validateIr(invalidTokenValueDiscriminator)).toThrow(Error)
    expect(() => validateIr(invalidTokenValueDiscriminator)).toThrow(/'literal'.*'alias'|'alias'.*'literal'/)
  })

  it('rejects component missing required id field', () => {
    expect(() => validateIr(invalidComponentMissingId)).toThrow(Error)
    expect(() => validateIr(invalidComponentMissingId)).toThrow(/components\[0\]\.id/)
  })

  it('rejects slot with wrong shape (preferredComponents must be string[])', () => {
    expect(() => validateIr(invalidSlotShape)).toThrow(Error)
    expect(() => validateIr(invalidSlotShape)).toThrow(/components\[0\]\.slots\[0\]\.preferredComponents/)
  })

  it('rejects source.pulledAt that is not an ISO timestamp (WR-01)', () => {
    // The TSDoc on `Ir.source.pulledAt` (D2-24) claims it is an "ISO timestamp";
    // the schema must enforce that contract or the change-manifest pipeline
    // (Phase 5/7) would silently misbehave on bogus values like 'tomorrow'.
    expect(() => validateIr(invalidSourcePulledAt)).toThrow(Error)
    // prettifyError output must point at `source.pulledAt` so consumers can
    // localise the failure without parsing.
    expect(() => validateIr(invalidSourcePulledAt)).toThrow(/source\.pulledAt/)
  })
})
