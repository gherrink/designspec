/**
 * Opt-in value-based token-reference backfill (D4-10).
 *
 * Returns a sync `Transform` (composes with `runPipeline`). The v1
 * implementation preserves the IR unchanged — see 04-CONTEXT.md /
 * 04-RESEARCH.md "Open Question" for the design constraint: by the time
 * `inferTokens` runs, the IR no longer carries raw Figma fill/stroke RGBA
 * values; the upstream `extractTokenRefs` normalizer (Plan 07
 * `normalizer/tokenRefs.ts`) is the actual reference-detection mechanism.
 *
 * This function exists as the public-API surface (D4-10 — `import { inferTokens }
 * from 'designspec/figma'`), reserving the slot for future-version backfill
 * and a future `opts.exact: false` tolerance mode (D4-11).
 *
 * Per ADR-0004: `Transform` is pure synchronous. NEVER mutate `ir`; return
 * the same reference when no change occurs.
 *
 * @example
 * ```ts
 * import { defineConfig } from '@designspec/core'
 * import { inferTokens } from 'designspec/figma'
 *
 * export default defineConfig({
 *   pipeline: [inferTokens({ exact: true })],
 * })
 * ```
 */
import type { Transform } from '@designspec/core'

/**
 * Options for `inferTokens` (D4-10, D4-11).
 *
 * Per D4-11 v1: `exact: true` is the only mode. The literal-true type
 * reserves `false` for a future tolerance mode without breaking the API
 * surface. v1 NEVER applies floating-point tolerance
 * (REQ-token-reference-detection).
 */
export interface InferTokensOpts {
  exact: true
}

export function inferTokens(_opts: InferTokensOpts): Transform {
  return (ir, _ctx) => ir
}
