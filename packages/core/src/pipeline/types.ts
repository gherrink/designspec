import type { ResolvedConfig } from '../config/types.ts'
import type { Issue } from '../interfaces/issue.ts'
import type { Logger } from '../interfaces/logger.ts'
import type { Ir } from '../ir/types.ts'

/**
 * Context passed to every `Transform` invocation.
 *
 * Per D2-18 / ADR-0004:
 * - `config` is the FULLY RESOLVED config (absolute paths) — Phase 7 G2 ensures
 *   this invariant before invoking the pipeline runner.
 * - `report(issue)` accepts `Omit<Issue, 'source'>` — the runner stamps
 *   `source: 'transform'` automatically (Phase 3 C1). Use the convenience helpers
 *   `warn`/`error`/`info` from `@designspec/core` to construct issues.
 * - `log` is the project Logger (default: `consoleLogger`; CLI overrides in Phase 7).
 *
 * `runPipeline()` and the actual `report` closure that stamps the source live
 * in `./runner.ts` (Phase 3 — NOT shipped in Phase 2).
 */
export interface TransformContext {
  config: ResolvedConfig
  report: (issue: Omit<Issue, 'source'>) => void
  log: Logger
}

/**
 * Pure synchronous transform — `(ir, ctx) => ir`.
 *
 * Per ADR-0004 / CON-transform-contract:
 * - Pure: same input → same output; no side effects beyond `ctx.report` and `ctx.log`.
 * - Synchronous: returns `Ir`, not `Promise<Ir>`. v1 forbids async transforms.
 * - Receives `Ir`, returns `Ir` — usually a structurally-shared copy via the IR
 *   helpers in `@designspec/core/ir/helpers.ts`.
 */
export type Transform = (ir: Ir, ctx: TransformContext) => Ir
