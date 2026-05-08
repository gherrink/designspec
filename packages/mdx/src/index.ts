/**
 * Public API of `@designspec/mdx`.
 *
 * Per D5-02 / D2-21 / D4-07: re-exports are FLAT (no namespacing).
 *
 * Per D2-08: every sub-barrel that exports BOTH types and runtime values
 * requires TWO separate re-export lines (`export type { ... }` + `export { ... }`).
 *
 * Convention reminder:
 *   - Type-only re-exports use the `.ts` specifier (erased before NodeNext).
 *   - Runtime re-exports use the `.js` specifier (resolved at runtime under
 *     `module: NodeNext`).
 *
 * Public surface (D5-02):
 *   - mdxEmitter (runtime) + MdxEmitterOptions (type)
 */

// Emitter — runtime
export { mdxEmitter } from './emitter.js'
// Emitter — types
export type { MdxEmitterOptions } from './emitter.ts'
