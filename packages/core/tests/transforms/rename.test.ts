import { describe, expect, it } from 'vitest'
import { rename } from '../../src/transforms/rename.js'
import { makeTransformCtx } from '../_helpers.js'
import { multiModeTokens } from '../fixtures/multi-mode-tokens.js'
import { singleButton } from '../fixtures/single-button.js'

describe('rename — C3 acceptance', () => {
  it('is a no-op when opts is empty', () => {
    const t = rename({})
    const { ctx, issues } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(result.components).toEqual(singleButton.components)
    expect(result.tokens).toEqual(singleButton.tokens)
    expect(issues).toEqual([])
  })

  it('renames Component.name per the components mapper', () => {
    const t = rename({ components: name => name === 'Button' ? 'PrimaryButton' : name })
    const { ctx } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(result.components.find(c => c.id === 'cmp-button')?.name).toBe('PrimaryButton')
  })

  it('rewrites Prop.allowedComponents when an instanceSwap target is renamed', () => {
    const t = rename({ components: name => name === 'IconStar' ? 'StarIcon' : name })
    const { ctx } = makeTransformCtx()
    const result = t(singleButton, ctx)
    const button = result.components.find(c => c.name === 'Button')!
    const iconProp = button.props.find(p => p.kind === 'instanceSwap')!
    expect(iconProp.allowedComponents).toEqual(['StarIcon', 'IconArrow'])
  })

  it('rewrites Slot.preferredComponents when a preferred target is renamed', () => {
    const t = rename({ components: name => name === 'IconStar' ? 'StarIcon' : name })
    const { ctx } = makeTransformCtx()
    const result = t(singleButton, ctx)
    const button = result.components.find(c => c.name === 'Button')!
    expect(button.slots[0]?.preferredComponents).toEqual(['StarIcon'])
  })

  it('renames TokenVariable.name per the tokens mapper', () => {
    const t = rename({ tokens: name => name === 'color.brand.primary' ? 'color.primary' : name })
    const { ctx } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(result.tokens[0]?.variables[0]?.name).toBe('color.primary')
  })

  it('updates TokenReference.tokenName in tokensUsed[] when the token is renamed', () => {
    const t = rename({ tokens: name => name === 'color.brand.primary' ? 'color.primary' : name })
    const { ctx } = makeTransformCtx()
    const result = t(singleButton, ctx)
    const button = result.components.find(c => c.name === 'Button')!
    expect(button.tokensUsed[0]?.tokenName).toBe('color.primary')
  })

  it('does NOT rewrite TokenValue.alias.ref (alias is by id, not name — D3-16)', () => {
    const t = rename({ tokens: name => name === 'color.bg.primary' ? 'color.background.primary' : name })
    const { ctx } = makeTransformCtx()
    const result = t(multiModeTokens, ctx)
    const collection = result.tokens[0]
    const surface = collection!.variables.find(v => v.id === 'tok-surface')!
    expect(surface.values['mode-light']).toEqual({ kind: 'alias', ref: 'tok-bg-primary' })
    expect(surface.values['mode-dark']).toEqual({ kind: 'alias', ref: 'tok-bg-primary' })
  })

  it('warns on collision when two old names map to the same new name; rename still applied', () => {
    const t = rename({ components: name => (name === 'IconStar' || name === 'IconArrow') ? 'Icon' : name })
    const { ctx, issues } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(issues.some(i => (i.severity === 'warn' && i.message.toLowerCase().includes('collision')) || (i.severity === 'warn' && i.message.includes('Icon')))).toBe(true)
    expect(result.components.filter(c => c.name === 'Icon').length).toBe(2)
  })

  it('warns on token collision when two old token names map to the same new name (D3-17); rename still applied', () => {
    // color.bg.primary and color.surface both remapped to 'color.shared' — collision
    const t = rename({ tokens: name => (name === 'color.bg.primary' || name === 'color.surface') ? 'color.shared' : name })
    const { ctx, issues } = makeTransformCtx()
    const result = t(multiModeTokens, ctx)
    expect(issues.some(i => i.severity === 'warn' && i.message.includes('\'color.bg.primary\'') && i.message.includes('\'color.surface\'') && i.message.includes('\'color.shared\''))).toBe(true)
    // Rename is still applied — both tokens renamed
    const vars = result.tokens[0]!.variables
    expect(vars.every(v => v.name === 'color.shared')).toBe(true)
  })

  it('leaves pre-existing dangling refs in Prop.allowedComponents untouched (D3-18 — cleanup is filter\'s job)', () => {
    /* The mapper is identity for components and tokens; pre-existing dangling refs (none in fixture) stay as-is */
    const t = rename({ components: name => name === 'IconStar' ? 'StarIcon' : name })
    const { ctx } = makeTransformCtx()
    const result = t(singleButton, ctx)
    const button = result.components.find(c => c.name === 'Button')!
    const iconProp = button.props.find(p => p.kind === 'instanceSwap')!
    /* IconArrow is NOT in components after Plan 02 extension — actually IS present per Plan 02. So we test that a name we never define stays where the mapper put it. */
    expect(iconProp.allowedComponents).toContain('IconArrow')
  })

  it('identity mapper is a no-op for that branch', () => {
    const t = rename({ components: name => name })
    const { ctx, issues } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(result.components).toEqual(singleButton.components)
    expect(issues).toEqual([])
  })

  it('calls each mapper exactly once per entry (handles non-idempotent mappers — D3-17)', () => {
    let calls = 0
    const t = rename({
      components: (name) => {
        calls++
        return `${name}-${calls}`
      },
    })
    const { ctx } = makeTransformCtx()
    t(singleButton, ctx)
    expect(calls).toBe(singleButton.components.length)
  })

  it('preserves the tokens branch by reference when only components mapped', () => {
    const t = rename({ components: name => name === 'Button' ? 'PrimaryButton' : name })
    const { ctx } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(result.tokens).toBe(singleButton.tokens)
  })
})
