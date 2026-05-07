import type { ResolvedConfig } from '../../src/config/types.ts'
import type { Transform, TransformContext } from '../../src/pipeline/types.ts'
import { describe, expect, it } from 'vitest'
import { info, warn } from '../../src/interfaces/issue.js'
import { consoleLogger } from '../../src/interfaces/logger.js'
import { runPipeline } from '../../src/pipeline/runner.js'
import { emptyIr } from '../fixtures/empty-ir.js'
import { singleButton } from '../fixtures/single-button.js'

const stubResolvedConfig = {
  source: { name: 'stub-source', pull: async () => ({ source: emptyIr.source, tokens: [], components: [], issues: [] }) },
  emitters: [],
  pipeline: [],
} as unknown as ResolvedConfig

const baseCtx: Omit<TransformContext, 'report'> = {
  config: stubResolvedConfig,
  log: consoleLogger,
}

describe('runPipeline — C1 acceptance', () => {
  it('returns { ir, issues } shape', () => {
    const r = runPipeline(emptyIr, [], baseCtx)
    expect(r).toHaveProperty('ir')
    expect(r).toHaveProperty('issues')
    expect(Array.isArray(r.issues)).toBe(true)
  })

  it('threads two no-op transforms in order, returning input IR by content', () => {
    const noop: Transform = ir => ir
    const r = runPipeline(emptyIr, [noop, noop], baseCtx)
    expect(r.ir).toEqual(emptyIr)
    expect(r.issues).toEqual([])
  })

  it('stamps source: "transform" on every reported Issue', () => {
    const t: Transform = (ir, c) => {
      c.report(info('hi-from-transform'))
      return ir
    }
    const r = runPipeline(emptyIr, [t], baseCtx)
    expect(r.issues).toHaveLength(1)
    expect(r.issues[0]?.source).toBe('transform')
    expect(r.issues[0]?.severity).toBe('info')
    expect(r.issues[0]?.message).toBe('hi-from-transform')
  })

  it('propagates transform exceptions unchanged (no swallow — D3-04)', () => {
    const t: Transform = () => {
      throw new Error('boom')
    }
    expect(() => runPipeline(emptyIr, [t], baseCtx)).toThrow(/boom/)
  })

  it('empty transforms[] returns input IR by content with no issues', () => {
    const r = runPipeline(singleButton, [], baseCtx)
    expect(r.ir).toEqual(singleButton)
    expect(r.issues).toEqual([])
  })

  it('applies transforms in declared order', () => {
    const a: Transform = (ir, c) => {
      c.report(info('A'))
      return ir
    }
    const b: Transform = (ir, c) => {
      c.report(warn('B'))
      return ir
    }
    const r = runPipeline(emptyIr, [a, b], baseCtx)
    expect(r.issues.map(i => i.message)).toEqual(['A', 'B'])
  })

  it('issues arrays are isolated across runPipeline calls', () => {
    const t: Transform = (ir, c) => {
      c.report(info('X'))
      return ir
    }
    const r1 = runPipeline(emptyIr, [t], baseCtx)
    const r2 = runPipeline(emptyIr, [t], baseCtx)
    expect(r1.issues).toHaveLength(1)
    expect(r2.issues).toHaveLength(1)
    expect(r1.issues).not.toBe(r2.issues)
  })

  it('forwards ctx.log unchanged to transforms', () => {
    let captured: TransformContext['log'] | null = null
    const t: Transform = (ir, c) => {
      captured = c.log
      return ir
    }
    runPipeline(emptyIr, [t], baseCtx)
    expect(captured).toBe(consoleLogger)
  })

  it('forwards ctx.config unchanged to transforms', () => {
    let captured: TransformContext['config'] | null = null
    const t: Transform = (ir, c) => {
      captured = c.config
      return ir
    }
    runPipeline(emptyIr, [t], baseCtx)
    expect(captured).toBe(stubResolvedConfig)
  })
})
