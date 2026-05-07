import type { Issue } from '../interfaces/issue.ts'
import type { Ir } from '../ir/types.ts'
import type { Transform, TransformContext } from './types.ts'

/**
 * Run an ordered, synchronous pipeline of pure `(ir, ctx) => ir` transforms.
 *
 * Per D3-02 / D3-03: signature is locked. The runner OWNS the `report` closure
 * that stamps `source: 'transform'` on every Issue — callers cannot pre-supply
 * a report (the `Omit<TransformContext, 'report'>` parameter is the compile-
 * time guard).
 *
 * Per D3-04 / ADR-0004 / CON-error-handling: transform exceptions propagate
 * UNCHANGED. The runner does NOT try/catch; Phase 7 G7's CLI is responsible
 * for attaching the transform name/index and translating to exit code 6.
 *
 * @param ir          The input Intermediate Representation.
 * @param transforms  Ordered list of transforms (`Transform[]`).
 * @param ctx         Partial context — the runner injects `report`.
 * @returns           `{ ir, issues }` — the final IR plus every reported Issue.
 */
export function runPipeline(
  ir: Ir,
  transforms: Transform[],
  ctx: Omit<TransformContext, 'report'>,
): { ir: Ir, issues: Issue[] } {
  const issues: Issue[] = []
  const report: TransformContext['report'] = (issue) => {
    issues.push({ ...issue, source: 'transform' })
  }
  const fullCtx: TransformContext = { ...ctx, report }
  let current = ir
  for (const t of transforms) current = t(current, fullCtx)
  return { ir: current, issues }
}
