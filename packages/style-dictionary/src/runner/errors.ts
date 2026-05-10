/**
 * `SdConfigMissingError` (D6-14) — thrown when the user's Style Dictionary
 * config path does not exist (or is unreadable) at emit time.
 *
 * Mirrors the Phase 4 typed-error pattern from
 * `packages/figma/src/client/errors.ts:14-39` (`FigmaApiError`).
 *
 * Per ADR-0001 LOCKED + ROADMAP success criterion #2: there is NO in-package
 * runtime fallback when the SD config is missing. The emitter must surface a
 * clear error pointing the user at `designspec init`. Phase 7's CLI catches
 * this typed error and maps it to exit code 7 (emitter) per
 * `docs/technical-spec.md:419`.
 */

export interface SdConfigMissingErrorOpts {
  /** Absolute path that was checked. */
  configPath: string
}

export class SdConfigMissingError extends Error {
  readonly configPath: string
  readonly code = 'SD_CONFIG_NOT_FOUND' as const

  constructor(opts: SdConfigMissingErrorOpts) {
    super(
      `Style Dictionary config not found at ${opts.configPath}. `
      + `Run \`designspec init\` to scaffold a default style-dictionary.config.cjs.`,
    )
    this.name = 'SdConfigMissingError'
    this.configPath = opts.configPath
  }
}
