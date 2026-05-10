/**
 * @designspec/style-dictionary — Public surface (D6-02, D6-25).
 *
 * Split-form barrel per Phase 2 D2-08 / D2-21 / Phase 4 D4-07 / Phase 5 D5-02:
 * `verbatimModuleSyntax: true` requires separate `export type` and `export {}`
 * lines (no mixed import+export form). `.js` for runtime imports, `.ts` for
 * type-only imports.
 *
 * Two runtime exports + one type-only export:
 *   - styleDictionaryEmitter: factory that returns Emitter
 *   - defaultSdConfig: Array<Config> ready for Phase 7's `init` to scaffold
 *   - SdEmitterOptions: type for opts argument to the factory
 *
 * Drift-tested by tests/public-surface.test.ts (D6-25).
 */

export { defaultSdConfig } from './defaultSdConfig.js'
// Emitter — runtime
export { styleDictionaryEmitter } from './emitter.js'
// Emitter — types
export type { SdEmitterOptions } from './emitter.ts'
