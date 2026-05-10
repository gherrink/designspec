/**
 * @designspec/style-dictionary — Public surface (D6-02, D6-25 + Phase 7 D7-08).
 *
 * Split-form barrel per Phase 2 D2-08 / D2-21 / Phase 4 D4-07 / Phase 5 D5-02:
 * `verbatimModuleSyntax: true` requires separate `export type` and `export {}`
 * lines (no mixed import+export form). `.js` for runtime imports, `.ts` for
 * type-only imports.
 *
 * Three runtime exports + two type-only exports:
 *   - styleDictionaryEmitter: factory that returns Emitter
 *   - defaultSdConfig: Array<Config> ready for Phase 7's `init` to scaffold
 *   - SdConfigMissingError: typed error class — Phase 7 D7-20 CLI mapper
 *     uses `instanceof SdConfigMissingError` to map to exit code 7 (emitter);
 *     class identity must cross the package boundary (single-class principle).
 *   - SdEmitterOptions: type for opts argument to the factory
 *   - SdConfigMissingErrorOpts: type for opts argument to the error constructor
 *
 * Drift-tested by tests/public-surface.test.ts (D6-25 + D7-08).
 */

export { defaultSdConfig } from './defaultSdConfig.js'
// Emitter — runtime
export { styleDictionaryEmitter } from './emitter.js'
// Emitter — types
export type { SdEmitterOptions } from './emitter.ts'

// Errors — runtime (Phase 7 D7-08 / D7-20: required for CLI mapper instanceof checks)
export { SdConfigMissingError } from './runner/errors.js'
// Errors — types
export type { SdConfigMissingErrorOpts } from './runner/errors.ts'
