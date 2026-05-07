import { describe, expect, it } from 'vitest'
import { filter } from '../../src/transforms/filter.js'
import { emptyIr } from '../fixtures/empty-ir.js'
import { multiModeTokens } from '../fixtures/multi-mode-tokens.js'
import { singleButton } from '../fixtures/single-button.js'
import { makeTransformCtx } from '../_helpers.js'

describe('filter — C2 acceptance', () => {
  it('returns input IR unchanged when opts is empty (identity)', () => {
    const t = filter({})
    const { ctx, issues } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(result.components).toEqual(singleButton.components)
    expect(result.tokens).toEqual(singleButton.tokens)
    expect(issues).toEqual([])
  })

  it('keeps components whose predicate returns true', () => {
    const t = filter({ components: c => c.name === 'Button' })
    const { ctx } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(result.components.map(c => c.name)).toEqual(['Button'])
  })

  it('removes filtered-out component names from Prop.allowedComponents and reports info', () => {
    const t = filter({ components: c => c.name !== 'IconStar' })
    const { ctx, issues } = makeTransformCtx()
    const result = t(singleButton, ctx)
    const button = result.components.find(c => c.name === 'Button')!
    const iconProp = button.props.find(p => p.kind === 'instanceSwap')!
    expect(iconProp.allowedComponents).toEqual(['IconArrow'])
    expect(issues.some(i => i.severity === 'info' && i.message.includes('IconStar'))).toBe(true)
  })

  it('removes filtered-out component names from Slot.preferredComponents and reports info', () => {
    const t = filter({ components: c => c.name !== 'IconStar' })
    const { ctx, issues } = makeTransformCtx()
    const result = t(singleButton, ctx)
    const button = result.components.find(c => c.name === 'Button')!
    expect(button.slots[0]?.preferredComponents).toEqual([])
    expect(issues.some(i => i.severity === 'info' && i.message.includes('IconStar') && i.message.includes('preferredComponents'))).toBe(true)
  })

  it('removes TokenReference entries when the referenced token is filtered out and reports info', () => {
    const t = filter({ tokens: tok => tok.name !== 'color.brand.primary' })
    const { ctx, issues } = makeTransformCtx()
    const result = t(singleButton, ctx)
    const button = result.components.find(c => c.name === 'Button')!
    expect(button.tokensUsed).toEqual([])
    expect(issues.some(i => i.severity === 'info' && i.message.includes('color.brand.primary'))).toBe(true)
  })

  it('preserves the components branch by reference when only tokens predicate is supplied AND no token-cleanup is needed', () => {
    const t = filter({ tokens: () => true })
    const { ctx } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(result.components).toBe(singleButton.components)
  })

  it('warns on dangling alias when the aliased token is filtered out (D3-13) — does not auto-fix', () => {
    const t = filter({ tokens: tok => tok.id !== 'tok-bg-primary' })
    const { ctx, issues } = makeTransformCtx()
    const result = t(multiModeTokens, ctx)
    expect(issues.some(i => i.severity === 'warn' && i.message.includes('alias') && i.message.includes('tok-bg-primary'))).toBe(true)
    const surface = result.tokens[0]?.variables.find(v => v.id === 'tok-surface')!
    expect(surface.values['mode-light']).toEqual({ kind: 'alias', ref: 'tok-bg-primary' })
  })

  it('every reported Issue has source: "transform" (stamped by makeTransformCtx)', () => {
    const t = filter({ components: c => c.name !== 'IconStar' })
    const { ctx, issues } = makeTransformCtx()
    t(singleButton, ctx)
    for (const i of issues) expect(i.source).toBe('transform')
  })

  it('does not modify tokensUsed for tokens that pass the predicate', () => {
    const t = filter({ tokens: () => true })
    const { ctx, issues } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(result.components.find(c => c.name === 'Button')?.tokensUsed).toEqual(singleButton.components.find(c => c.name === 'Button')?.tokensUsed)
    expect(issues).toEqual([])
  })

  it('returns empty IR with no issues for empty input', () => {
    const t = filter({ components: () => false, tokens: () => false })
    const { ctx, issues } = makeTransformCtx()
    const result = t(emptyIr, ctx)
    expect(result.components).toEqual([])
    expect(result.tokens).toEqual([])
    expect(issues).toEqual([])
  })
})
