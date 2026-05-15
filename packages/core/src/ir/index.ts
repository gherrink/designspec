/**
 * IR sub-barrel — re-exports the full public IR surface for the top-level
 * `@designspec/core` barrel (Plan 06) to consume.
 *
 * Per RESEARCH.md Pitfall 6: the `export type {}` form is split from the
 * runtime `export {}` form. Even though no single file mixes types and
 * runtime here, the split convention matches the top-level barrel.
 */

export { findComponent, findToken, mapComponents, mapTokens } from './helpers.js'

export {
  ComponentSchema,
  IrSchema,
  PropSchema,
  SlotSchema,
  TokenCollectionSchema,
  TokenModeSchema,
  TokenReferenceSchema,
  TokenValueSchema,
  TokenVariableSchema,
  // Phase 08.2 / ADR-0010 D-04 — only TreeNodeSchema is exported (the four
  // node-kind sub-schemas + NodeStyleSchema + NodeTokenReferenceSchema +
  // TokenOrLiteralSchema are internal to the package).
  TreeNodeSchema,
  VariantMatrixSchema,
} from './schema.js'

export type {
  Component,
  // Phase 08.2 / ADR-0010 D-04 — 8 new tree-shape type exports.
  // NodeBase is intentionally NOT exported (internal helper interface;
  // consumers narrow via the `kind` discriminator).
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
} from './types.js'

export { validateIr } from './validate.js'
