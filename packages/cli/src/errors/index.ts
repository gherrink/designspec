/**
 * CLI-local typed error classes (Phase 7 D7-08, RESEARCH Pitfall 1).
 *
 * Mirrors the discriminator pattern from
 * `packages/style-dictionary/src/runner/errors.ts:20-32` (`SdConfigMissingError`)
 * and `packages/figma/src/client/errors.ts:24-39` (`FigmaApiError`):
 *   - `code` is a typed literal string for ergonomic discrimination from JS code
 *   - `instanceof` is the discrimination mechanism for TypeScript code
 *
 * Phase 7 D7-20 + the CLI mapErrorToExitCode wires all three classes to exit
 * code 5 (config). Wave 1 plans (config-loader/load-config / validate) construct
 * these errors at the trust boundary where TS config files are loaded.
 *
 * Pitfall reminder (RESEARCH § Pitfall 1): `validateConfig` from
 * `@designspec/core` throws a plain `Error('Invalid Config: …')` — NOT a
 * `ZodError`. `ConfigValidationError.cause` therefore wraps a plain Error,
 * not a Zod issue list.
 */

export class ConfigNotFoundError extends Error {
  readonly code = 'CONFIG_NOT_FOUND' as const
  readonly searchedFrom: string

  constructor(searchedFrom: string) {
    super(
      `No designspec.config.{ts,js,mjs,cjs} found in ${searchedFrom} or any parent directory. `
      + `Run \`designspec init\` to create one.`,
    )
    this.name = 'ConfigNotFoundError'
    this.searchedFrom = searchedFrom
  }
}

export class ConfigLoadError extends Error {
  readonly code = 'CONFIG_LOAD_FAILED' as const
  readonly configPath: string
  readonly cause: unknown

  constructor(configPath: string, cause: unknown) {
    const causeMsg = cause instanceof Error ? cause.message : String(cause)
    super(`Failed to load ${configPath}: ${causeMsg}`)
    this.name = 'ConfigLoadError'
    this.configPath = configPath
    this.cause = cause
  }
}

export class ConfigValidationError extends Error {
  readonly code = 'CONFIG_INVALID' as const
  readonly configPath: string
  readonly cause: Error

  constructor(configPath: string, cause: Error) {
    super(`Invalid config at ${configPath}: ${cause.message}`)
    this.name = 'ConfigValidationError'
    this.configPath = configPath
    this.cause = cause
  }
}
