/**
 * Pipeline sub-barrel — re-exports the runtime `runPipeline` and the
 * `Transform` / `TransformContext` types (which other consumers, e.g. the
 * `Config.pipeline: Transform[]` field, reference).
 *
 * Per RESEARCH.md Pitfall 6 / D2-08: split-form under `verbatimModuleSyntax: true` —
 * runtime line uses `.js` specifier, type-only line uses `.ts` specifier.
 *
 * Phase 3 (D3-06): added `export { runPipeline } from './runner.js'` runtime line.
 * Phase 2 ships only the type-only line — see git history for the diff.
 */

export { runPipeline } from './runner.js'
export type { Transform, TransformContext } from './types.ts'
