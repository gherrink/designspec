/**
 * `runEmitters` unit tests (Plan 07-04 Task 3, Tests 31-34).
 *
 * Verifies partial-failure semantics:
 *   - Both emitters run on success (Test 31)
 *   - Emitter A throwing does NOT skip emitter B (Test 32 — D7-19)
 *   - Both emitters throwing produces { results: [], errors: [...] }
 *     with no uncaught exception (Test 33)
 *   - dryRun propagates verbatim into each EmitContext (Test 34)
 */
import type { EmitContext, EmitResult, Emitter, Ir } from '@designspec/core'
import { describe, expect, it } from 'vitest'
import { silentLogger } from '../tests/helpers/silentLogger.js'
import { runEmitters } from './runEmitters.js'

const fakeIr = { source: undefined, components: [], tokens: [] } as unknown as Ir

function baseCtx(dryRun = false) {
  return { log: silentLogger().logger, outDir: '/tmp/x', dryRun }
}

function okEmitter(name: string, written: string[] = [`${name}.out`]): Emitter {
  return {
    name,
    async emit(_ir, _ctx): Promise<EmitResult> {
      return { written, removed: [], issues: [] }
    },
  }
}

function throwEmitter(name: string, err: Error): Emitter {
  return {
    name,
    async emit() { throw err },
  }
}

function recordingEmitter(name: string, sink: { ctx?: EmitContext }): Emitter {
  return {
    name,
    async emit(_ir, ctx): Promise<EmitResult> {
      sink.ctx = ctx
      return { written: [], removed: [], issues: [] }
    },
  }
}

describe('runEmitters (D7-19)', () => {
  it('test 31 — both succeed: results contains both, errors empty', async () => {
    const out = await runEmitters(fakeIr, [okEmitter('mdx'), okEmitter('style-dictionary')], baseCtx())
    expect(out.errors).toEqual([])
    expect(out.results.map(r => r.emitter)).toEqual(['mdx', 'style-dictionary'])
    expect(out.results[0]?.result.written).toEqual(['mdx.out'])
    expect(out.results[1]?.result.written).toEqual(['style-dictionary.out'])
  })

  it('test 32 — emitter A throws, B succeeds: B IS still called (partial-failure)', async () => {
    const aErr = new Error('A boom')
    const out = await runEmitters(fakeIr, [throwEmitter('mdx', aErr), okEmitter('style-dictionary')], baseCtx())
    expect(out.errors).toEqual([{ emitter: 'mdx', error: aErr }])
    // B was called and produced a result, despite A throwing.
    expect(out.results.map(r => r.emitter)).toEqual(['style-dictionary'])
    expect(out.results[0]?.result.written).toEqual(['style-dictionary.out'])
  })

  it('test 33 — both throw: results empty, errors aggregated, NO uncaught', async () => {
    const aErr = new Error('A boom')
    const bErr = new Error('B boom')
    // Wrapping in a no-throw-test guarantees runEmitters did not re-raise.
    const out = await runEmitters(
      fakeIr,
      [throwEmitter('mdx', aErr), throwEmitter('style-dictionary', bErr)],
      baseCtx(),
    )
    expect(out.results).toEqual([])
    expect(out.errors).toEqual([
      { emitter: 'mdx', error: aErr },
      { emitter: 'style-dictionary', error: bErr },
    ])
  })

  it('test 34 — dryRun propagates verbatim into each EmitContext', async () => {
    const sinkA: { ctx?: EmitContext } = {}
    const sinkB: { ctx?: EmitContext } = {}
    await runEmitters(
      fakeIr,
      [recordingEmitter('A', sinkA), recordingEmitter('B', sinkB)],
      baseCtx(true),
    )
    expect(sinkA.ctx?.dryRun).toBe(true)
    expect(sinkB.ctx?.dryRun).toBe(true)
    // outDir threaded through unchanged.
    expect(sinkA.ctx?.outDir).toBe('/tmp/x')
    expect(sinkB.ctx?.outDir).toBe('/tmp/x')
  })
})
