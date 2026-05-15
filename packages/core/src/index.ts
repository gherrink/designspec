/**
 * Public API of `@designspec/core`.
 *
 * Per D2-21 / D2-06: re-exports are FLAT (no namespacing). Tree-shaking +
 * bundler-optimization works best with flat exports — same convention as
 * drizzle-zod, tRPC, and similar Zod-extension libraries.
 *
 * Per RESEARCH.md Pitfall 6: under `verbatimModuleSyntax: true`, every
 * sub-barrel that exports BOTH types and runtime values requires TWO
 * separate re-export lines (`export type { … }` + `export { … }`).
 *
 * Convention reminder (PATTERNS.md "Shared Patterns → Import-specifier extensions"
 * and `src/config/index.ts`):
 *   - Type-only re-exports use the `.ts` specifier (erased before NodeNext sees them).
 *   - Runtime re-exports use the `.js` specifier (resolved at runtime under
 *     `module: NodeNext` without enabling `allowImportingTsExtensions`).
 *   This matches every other barrel under `packages/core/src/`.
 *
 * The four sub-barrels under `./ir`, `./interfaces`, `./config`, `./pipeline`
 * each follow the same convention so this top-level barrel can re-export
 * cleanly.
 *
 * Sub-barrels covered (alphabetised by @antfu/eslint-config sort-keys rule):
 *   - Config:     ConfigSchema, defineConfig, validateConfig + Config, ResolvedConfig
 *   - Interfaces: consoleLogger, error, info, warn + adapter/emitter/issue/logger types
 *   - IR:         10 schemas + 5 validators/helpers + 10 types
 *   - Pipeline:   runPipeline + Transform, TransformContext (Phase 3 — added runtime)
 *   - Transforms: transforms namespace + groupVariantsHelper (Phase 3 — D2-22 reserved)
 */

// Config — runtime
export { ConfigSchema, defineConfig, validateConfig } from './config/index.js'
// Config — types
// Phase 08.2 / ADR-0010 D-18 — TreeNormalizerOptions joins the config surface.
export type { Config, ResolvedConfig, TreeNormalizerOptions } from './config/index.ts'

// Interfaces — runtime
export { consoleLogger, error, info, warn } from './interfaces/index.js'
// Interfaces — types
export type {
  EmitContext,
  EmitResult,
  Emitter,
  Issue,
  IssueLocation,
  Logger,
  SourceAdapter,
  SourceContext,
} from './interfaces/index.ts'

// IR — runtime
export {
  ComponentSchema,
  findComponent,
  findToken,
  IrSchema,
  mapComponents,
  mapTokens,
  PropSchema,
  SlotSchema,
  TokenCollectionSchema,
  TokenModeSchema,
  TokenReferenceSchema,
  TokenValueSchema,
  TokenVariableSchema,
  // Phase 08.2 / ADR-0010 D-04 — TreeNodeSchema is the single new runtime
  // export from the IR surface (the four node-kind sub-schemas are internal).
  TreeNodeSchema,
  validateIr,
  VariantMatrixSchema,
} from './ir/index.js'
// IR — types
// Phase 08.2 / ADR-0010 D-04 — 8 new tree-shape type exports.
export type {
  Component,
  ElementNode,
  InstanceNode,
  Ir,
  NodeStyle,
  NodeTokenReference,
  Prop,
  Slot,
  SlotNode,
  TextNode,
  TokenCollection,
  TokenMode,
  TokenOrLiteral,
  TokenReference,
  TokenValue,
  TokenVariable,
  TreeNode,
  VariantMatrix,
} from './ir/index.ts'

// Pipeline — runtime
export { runPipeline } from './pipeline/index.js'
// Pipeline — types
export type { Transform, TransformContext } from './pipeline/index.ts'

// Transforms — runtime (Phase 3 — D2-22 reserved the namespace name)
export { groupVariantsHelper, transforms } from './transforms/index.js'
