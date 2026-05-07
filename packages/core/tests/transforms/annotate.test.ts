import { describe, expect, it } from 'vitest'
import { annotate } from '../../src/transforms/annotate.js'
import { makeTransformCtx } from '../_helpers.js'
import { emptyIr } from '../fixtures/empty-ir.js'
import { singleButton } from '../fixtures/single-button.js'

describe('annotate — C5 acceptance', () => {
  it('is a no-op when components opts is empty', () => {
    const t = annotate({ components: {} })
    const { ctx, issues } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(result.components).toEqual(singleButton.components)
    expect(issues).toEqual([])
  })

  it('overrides Component.description (D3-23)', () => {
    const t = annotate({ components: { Button: { description: 'Override description.' } } })
    const { ctx } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(result.components.find(c => c.name === 'Button')?.description).toBe('Override description.')
  })

  it('appends slotHints as "<slotName>: <hint>" strings to Component.notes[]', () => {
    const t = annotate({ components: { Button: { slotHints: { content: 'Keep it short.' } } } })
    const { ctx } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(result.components.find(c => c.name === 'Button')?.notes).toContain('content: Keep it short.')
  })

  it('preserves existing notes; appends new entries', () => {
    const t = annotate({ components: { Button: { slotHints: { content: 'Keep it short.' } } } })
    const { ctx } = makeTransformCtx()
    const result = t(singleButton, ctx)
    const button = result.components.find(c => c.name === 'Button')!
    expect(button.notes).toEqual(['Use Title Case for button labels.', 'content: Keep it short.'])
  })

  it('deduplicates notes by exact-match string (D3-23 default)', () => {
    const t = annotate({ components: { Button: { slotHints: { content: 'Keep it short.' } } } })
    const { ctx } = makeTransformCtx()
    const once = t(singleButton, ctx)
    const { ctx: ctx2 } = makeTransformCtx()
    const twice = t(once, ctx2)
    const button = twice.components.find(c => c.name === 'Button')!
    const matches = button.notes.filter(n => n === 'content: Keep it short.')
    expect(matches).toHaveLength(1)
  })

  it('emits info when an annotation key does not match any component (D3-25)', () => {
    const t = annotate({ components: { NopeNeverMatches: { description: 'x' } } })
    const { ctx, issues } = makeTransformCtx()
    t(singleButton, ctx)
    expect(issues.some(i => i.severity === 'info' && i.message.includes('NopeNeverMatches') && i.message.toLowerCase().includes('no component matched'))).toBe(true)
  })

  it('matched-key with no description and no slotHints is a no-op for that component', () => {
    const t = annotate({ components: { Button: {} } })
    const { ctx, issues } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(result.components.find(c => c.name === 'Button')?.description).toBe(singleButton.components[0]?.description)
    expect(result.components.find(c => c.name === 'Button')?.notes).toEqual(singleButton.components[0]?.notes)
    /* No info issue — Button DID match; the description+slotHints absence is the user's choice */
    expect(issues.filter(i => i.message.includes('Button'))).toEqual([])
  })

  it('preserves the tokens branch by reference (Pattern 5 invariant)', () => {
    const t = annotate({ components: { Button: { description: 'x' } } })
    const { ctx } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(result.tokens).toBe(singleButton.tokens)
  })

  it('content is preserved when no annotation matches but mapComponents still walks the IR', () => {
    const t = annotate({ components: { NopeNeverMatches: { description: 'x' } } })
    const { ctx } = makeTransformCtx()
    const result = t(singleButton, ctx)
    /* Every component still equal-by-content to input */
    expect(result.components).toEqual(singleButton.components)
  })

  it('only-description (no slotHints) does NOT add notes', () => {
    const t = annotate({ components: { Button: { description: 'override' } } })
    const { ctx } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(result.components.find(c => c.name === 'Button')?.notes).toEqual(singleButton.components[0]?.notes)
  })

  it('only-slotHints (no description) does NOT change description', () => {
    const t = annotate({ components: { Button: { slotHints: { content: 'hint' } } } })
    const { ctx } = makeTransformCtx()
    const result = t(singleButton, ctx)
    expect(result.components.find(c => c.name === 'Button')?.description).toBe(singleButton.components[0]?.description)
  })

  it('emits info for every unmatched key on empty IR', () => {
    const t = annotate({ components: { A: { description: 'x' }, B: { description: 'y' } } })
    const { ctx, issues } = makeTransformCtx()
    t(emptyIr, ctx)
    expect(issues.filter(i => i.severity === 'info' && (i.message.includes('\'A\'') || i.message.includes('\'B\'')))).toHaveLength(2)
  })
})
