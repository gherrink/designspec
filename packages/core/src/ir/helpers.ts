import type { Component, Ir, TokenVariable } from './types.js'

/**
 * Find the first component matching `predicate`.
 *
 * Returns `undefined` when no component matches OR when `ir.components` is empty.
 * Per `tsconfig.base.json`'s `noUncheckedIndexedAccess`, `Array.find()` already
 * returns `T | undefined` natively — the signature is honest.
 */
export function findComponent(ir: Ir, predicate: (c: Component) => boolean): Component | undefined {
  return ir.components.find(predicate)
}

/**
 * Find the first token variable matching `predicate` across ALL collections.
 *
 * Uses `for...of` so we return early on first match without allocating an
 * intermediate flattened array.
 */
export function findToken(ir: Ir, predicate: (t: TokenVariable) => boolean): TokenVariable | undefined {
  for (const collection of ir.tokens) {
    const found = collection.variables.find(predicate)
    if (found !== undefined)
      return found
  }
  return undefined
}

/**
 * Map components, returning a new IR. Tokens branch is preserved by reference
 * (`result.tokens === ir.tokens`) — RESEARCH.md Pattern 5 invariant; Phase 3
 * transform composition depends on this for performance.
 *
 * Pure / immutable per D2-20.
 */
export function mapComponents(ir: Ir, fn: (c: Component) => Component): Ir {
  return { ...ir, components: ir.components.map(fn) }
}

/**
 * Map tokens, returning a new IR. Components branch is preserved by reference
 * (`result.components === ir.components`).
 *
 * Pure / immutable per D2-20. Each collection is rebuilt via spread; only the
 * `variables[]` array is rewritten with `fn`.
 */
export function mapTokens(ir: Ir, fn: (t: TokenVariable) => TokenVariable): Ir {
  return {
    ...ir,
    tokens: ir.tokens.map(collection => ({
      ...collection,
      variables: collection.variables.map(fn),
    })),
  }
}
