import type { Component, Ir, TokenVariable } from './types.js'

/** RED stub — implementation lands in the GREEN commit (Plan 02-04 step 4). */
export function findComponent(_ir: Ir, _predicate: (c: Component) => boolean): Component | undefined {
  throw new Error('findComponent: not implemented (RED stub)')
}

/** RED stub — implementation lands in the GREEN commit (Plan 02-04 step 4). */
export function findToken(_ir: Ir, _predicate: (t: TokenVariable) => boolean): TokenVariable | undefined {
  throw new Error('findToken: not implemented (RED stub)')
}

/** RED stub — implementation lands in the GREEN commit (Plan 02-04 step 4). */
export function mapComponents(_ir: Ir, _fn: (c: Component) => Component): Ir {
  throw new Error('mapComponents: not implemented (RED stub)')
}

/** RED stub — implementation lands in the GREEN commit (Plan 02-04 step 4). */
export function mapTokens(_ir: Ir, _fn: (t: TokenVariable) => TokenVariable): Ir {
  throw new Error('mapTokens: not implemented (RED stub)')
}
