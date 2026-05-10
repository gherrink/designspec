/**
 * `runEmitters` — per-emitter try/catch loop with partial-failure semantics
 * (Phase 7 Plan 04 D7-19, REQ-cli-commands).
 *
 * Per RESEARCH § Pattern 3:
 *   - Each emitter runs in isolation. One emitter failing does NOT skip the
 *     others (token-flow failure does not abort component-flow and vice
 *     versa).
 *   - Aggregates `EmitResult`s and `errors` WITHOUT re-throwing — the caller
 *     drives exit-code resolution via `mapErrorToExitCode` (Plan 01).
 *   - `dryRun` propagates verbatim into each `EmitContext`. Phase 5/6
 *     emitters honor it by returning planned paths in `written[]` without
 *     touching disk.
 */
import type { EmitContext, EmitResult, Emitter, Ir, Logger } from '@designspec/core'

export interface RunEmittersResult {
  results: Array<{ emitter: string, result: EmitResult }>
  errors: Array<{ emitter: string, error: unknown }>
}

export interface RunEmittersBaseCtx {
  log: Logger
  outDir: string
  dryRun: boolean
}

export async function runEmitters(
  ir: Ir,
  emitters: Emitter[],
  baseCtx: RunEmittersBaseCtx,
): Promise<RunEmittersResult> {
  const results: RunEmittersResult['results'] = []
  const errors: RunEmittersResult['errors'] = []
  for (const emitter of emitters) {
    const ctx: EmitContext = {
      log: baseCtx.log,
      outDir: baseCtx.outDir,
      dryRun: baseCtx.dryRun,
    }
    try {
      const result = await emitter.emit(ir, ctx)
      results.push({ emitter: emitter.name, result })
    }
    catch (error) {
      errors.push({ emitter: emitter.name, error })
    }
  }
  return { results, errors }
}
