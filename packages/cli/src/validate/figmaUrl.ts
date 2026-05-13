/**
 * `buildFigmaUrl(fileId, nodeId)` — pure helper producing a Figma deep-link
 * targeting a specific node (Phase 7 D7-18).
 *
 * Format per `docs/technical-spec.md:406`:
 *
 *     https://www.figma.com/file/<encoded-fileId>/?node-id=<encoded-nodeId>
 *
 * `fileId` and `nodeId` are user-supplied (sourced from `Config` + `Ir`); both
 * pass through `encodeURIComponent` per the precedent at
 * `packages/figma/src/client/index.ts:65,69,73`. `nodeId` typically contains a
 * colon (`1:1`) which must be percent-encoded to survive copy/paste through
 * URL-aware shells and chat clients (`%3A`).
 *
 * CLI-local — NOT in `@designspec/figma` — so URL conventions can evolve
 * without a semver bump on the source-adapter package surface (D7-18
 * rationale).
 *
 * quick-260513-l2q: this file now hosts BOTH a builder (`buildFigmaUrl`) and
 * an extractor (`parseFigmaUrl`). Colocation is the explicit choice from
 * CONTEXT.md §Claude's Discretion — URL-shape logic stays in one place so a
 * future change to Figma's canonical URL forms touches one module, not two.
 * The extractor is consumed by `designspec init`'s file-id prompt
 * (`commands/init.ts`) to accept either a bare id or a Figma URL.
 */

import { ConfigValidationError } from '../errors/index.js'

export function buildFigmaUrl(fileId: string, nodeId: string): string {
  return `https://www.figma.com/file/${encodeURIComponent(fileId)}/?node-id=${encodeURIComponent(nodeId)}`
}

/**
 * quick-260513-l2q RED stub. The real implementation lands in the GREEN
 * commit; this stub exists so the workspace typecheck (run as part of the
 * pre-commit hook) succeeds even with the new tests staged. Calling it
 * throws — every parseFigmaUrl test in `figmaUrl.test.ts` fails at runtime,
 * which is the RED signal the GREEN commit then resolves.
 */
export function parseFigmaUrl(_input: string): string {
  throw new ConfigValidationError(
    '--file-id',
    new Error('parseFigmaUrl is not yet implemented (RED stub — quick-260513-l2q).'),
  )
}
