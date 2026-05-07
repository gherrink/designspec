import type { ResolvedConfig } from '../src/config/types.ts'
import type { Issue } from '../src/interfaces/issue.ts'
import type { TransformContext } from '../src/pipeline/types.ts'
import { consoleLogger } from '../src/interfaces/logger.js'

/**
 * Stub `ResolvedConfig` for transform unit tests.
 *
 * Cast through `unknown` to avoid constructing real `SourceAdapter`/`Emitter`
 * factories — those are Phase 4/5/6 territory. Transform unit tests under
 * `tests/transforms/` do not touch `ctx.config` directly; they read `ctx.report`
 * and `ctx.log` only.
 */
export const stubResolvedConfig = {
  source: { name: 'stub-source', pull: async () => ({ source: { fileId: '', fileName: '', fileVersion: '', pulledAt: '', designspecVersion: '' }, tokens: [], components: [], issues: [] }) },
  emitters: [],
  pipeline: [],
} as unknown as ResolvedConfig

/**
 * Build a `TransformContext` for unit-testing a single transform in isolation.
 *
 * Returns `{ ctx, issues }` — `issues` is the captured-array reference the
 * transform's `ctx.report(...)` calls accumulate into. Test bodies assert
 * against `issues[i]` after running the transform.
 *
 * The returned context stamps `source: 'transform'` on every captured Issue —
 * mirrors what `runPipeline` does, so transforms behave the same as in production.
 */
export function makeTransformCtx(): { ctx: TransformContext, issues: Issue[] } {
  const issues: Issue[] = []
  const report: TransformContext['report'] = (issue) => {
    issues.push({ ...issue, source: 'transform' })
  }
  return {
    ctx: { config: stubResolvedConfig, log: consoleLogger, report },
    issues,
  }
}
