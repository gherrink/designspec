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
  VariantMatrixSchema,
} from './schema.js'

export type {
  Component,
  Ir,
  Prop,
  Slot,
  TokenCollection,
  TokenMode,
  TokenReference,
  TokenValue,
  TokenVariable,
  VariantMatrix,
} from './types.js'

export { validateIr } from './validate.js'
