/**
 * Config sub-barrel — re-exports the full public Config surface for the
 * top-level `@designspec/core` barrel (Plan 06) to consume.
 *
 * Per RESEARCH.md Pitfall 6: the `export type {}` form is split from the
 * runtime `export {}` form to keep `verbatimModuleSyntax: true` clean.
 * Type-only re-exports use the `.ts` specifier (erased); runtime re-exports
 * use the `.js` specifier (resolved at runtime under module: NodeNext
 * without enabling `allowImportingTsExtensions`).
 */

export { defineConfig } from './defineConfig.js'
export { ConfigSchema } from './schema.js'
export type { Config, ResolvedConfig } from './types.ts'
export { validateConfig } from './validate.js'
