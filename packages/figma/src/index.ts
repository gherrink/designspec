/**
 * Public API of `@designspec/figma`.
 *
 * Per D4-07 / D2-21 / D2-06: re-exports are FLAT (no namespacing). The
 * `transforms` namespace is reserved for `@designspec/core` only — Figma-side
 * `inferTokens` ships as a flat symbol per D4-10.
 *
 * Per D2-08: every sub-barrel that exports BOTH types and runtime values
 * requires TWO separate re-export lines (`export type { ... }` + `export { ... }`).
 *
 * Convention reminder (mirrors `packages/core/src/index.ts:11-17`):
 *   - Type-only re-exports use the `.ts` specifier (erased before NodeNext).
 *   - Runtime re-exports use the `.js` specifier (resolved at runtime under
 *     `module: NodeNext` without enabling `allowImportingTsExtensions`).
 *
 * Public surface (D4-07 + Phase 7 D7-08):
 *   - figmaSource (runtime) + FigmaSourceOptions (type)
 *   - inferTokens (runtime) + InferTokensOpts (type)
 *   - FigmaApiError (runtime class) + FigmaApiErrorOpts (type) — Phase 7 D7-20
 *     CLI mapErrorToExitCode discriminates auth/figma-api/rate-limit via
 *     `instanceof FigmaApiError`; the class identity must cross the package
 *     boundary so the mapper and the FigmaClient share one constructor.
 */

// Errors — runtime (Phase 7 D7-08 / D7-20: required for CLI mapper instanceof checks)
export { FigmaApiError } from './client/errors.js'
// Errors — types
export type { FigmaApiErrorOpts } from './client/errors.ts'

// Source — runtime
export { figmaSource } from './source.js'
// Source — types
export type { FigmaSourceAdapter, FigmaSourceOptions } from './source.ts'

// Transforms — runtime (Figma-source-specific; D4-10)
export { inferTokens } from './transforms/inferTokens.js'
// Transforms — types
export type { InferTokensOpts } from './transforms/inferTokens.ts'
