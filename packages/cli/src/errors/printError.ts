/**
 * `printErrorAndMap(err, opts)` — single site that prints a 1-line stderr
 * error + actionable hint, then returns the matching exit code via
 * `mapErrorToExitCode` (quick-260511-mlv).
 *
 * Purpose
 * -------
 * Pre-fix, `designspec validate` / `designspec pull` printed only the raw
 * `GET /v1/files/... { attempt: 0 }` debug chatter and exited with a status
 * code (e.g. `2` for auth) — leaving the user with NO human-readable
 * explanation. This helper closes that gap: every catch / exit-mapping site
 * in `validate.ts` and `pull.ts` routes through here so the printed message
 * and the returned exit code stay in lockstep with `mapErrorToExitCode`.
 *
 * Dispatch order
 * --------------
 * Mirrors `exitCode.ts` so the printed message and the computed exit code
 * cannot drift:
 *
 *   1. FigmaApiError (instanceof OR structural)
 *      - status 401/403           → `error: Figma rejected the API token (<status> …)`
 *      - 429 retryable=false      → `error: Figma rate limit exhausted …`
 *      - figmaMessage rate-limit  → `error: Figma rate limit exhausted …`
 *      - other                    → `error: Figma API request failed (…)`
 *   2. ConfigNotFoundError / ConfigLoadError / ConfigValidationError
 *      (instanceof OR structural)
 *   3. SdConfigMissingError (instanceof OR structural)
 *   4. `kind === 'pipeline'`      → `error: Pipeline transform failed …`
 *   5. `Invalid Config:` prefix   → routed as config (safety net)
 *   6. generic / unknown          → `error: <err.message>. Re-run with --verbose…`
 *
 *   `err === undefined` → returns 0 without writing to stderr (defensive
 *   no-op fallback for code paths that route through here on success).
 *
 * Stderr policy
 * -------------
 * The 1-line stderr message is written regardless of `opts.json`. Locked
 * decision (CONTEXT.md): errors always go to stderr; `--json` keeps stdout
 * clean (it does NOT mute the stderr error). `opts.json` is accepted on the
 * helper signature for future-proofing but does NOT change current behavior.
 *
 * Security
 * --------
 * Only PUBLIC error fields documented in the field-stability contract
 * (`exitCode.ts:36-39`) are surfaced — `message`, `code`, `status`,
 * `retryable`, `figmaMessage`, `searchedFrom`, `configPath`. Auth tokens,
 * raw `meta`, and stack traces NEVER reach stderr from this helper.
 */
import process from 'node:process'
import { FigmaApiError } from '@designspec/figma'
import { SdConfigMissingError } from '@designspec/style-dictionary'
import { mapErrorToExitCode } from './exitCode.js'
import { ConfigLoadError, ConfigNotFoundError, ConfigValidationError } from './index.js'
import { isConfigErrorShape, isFigmaApiErrorShape, isSdConfigMissingErrorShape } from './match.js'

export interface PrintErrorOptions {
  /**
   * When set, the error is treated as originating from `runPipeline` —
   * mirrors the `ErrorEntry.kind` discriminator on `mapErrorToExitCode`.
   */
  kind?: 'pipeline'
  /**
   * Optional emitter name (Phase 6 contract; surfaced in the manifest's
   * `errors[].emitter` field). Accepted here for symmetry with the upstream
   * `ErrorEntry` shape but does NOT change the printed message at present.
   */
  emitter?: string
  /**
   * Accepted for future-proofing. Per the locked CONTEXT.md decision,
   * `--json` keeps stdout clean but does NOT mute the stderr error line, so
   * this flag does not currently change behavior.
   */
  json?: boolean
}

/**
 * Build the category-specific 1-line message + actionable hint.
 *
 * Exported so `pull.ts` / `validate.ts` can compose the final-exit summary
 * line for the `errors.length > 0` path without re-implementing the
 * dispatch table.
 *
 * Returns `undefined` when no message should be written (e.g. on the
 * `err === undefined` success path).
 */
export function buildErrorLine(err: unknown, opts: PrintErrorOptions = {}): string | undefined {
  if (err === undefined)
    return undefined

  // 1. FigmaApiError (instanceof OR structural).
  if (err instanceof FigmaApiError || isFigmaApiErrorShape(err)) {
    const status = (err as { status: number }).status
    const retryable = (err as { retryable: boolean }).retryable
    const figmaMessage = (err as { figmaMessage?: string }).figmaMessage
    if (status === 401 || status === 403) {
      const reason = figmaMessage ? ` ${figmaMessage}` : ''
      return `error: Figma rejected the API token (${status}${reason}). `
        + `Check that FIGMA_TOKEN is set and has the 'file_read' scope.`
    }
    if (status === 429 && retryable === false) {
      return `error: Figma rate limit exhausted. `
        + `Retry after the limit window resets; see https://www.figma.com/developers/api#rate-limits for current quotas.`
    }
    if (figmaMessage?.includes('rate limit exhausted')) {
      return `error: Figma rate limit exhausted. `
        + `Retry after the limit window resets; see https://www.figma.com/developers/api#rate-limits for current quotas.`
    }
    const detail = figmaMessage ? `${status} ${figmaMessage}` : `${status}`
    return `error: Figma API request failed (${detail}). Re-run with --verbose for the request trace.`
  }

  // 2. Config errors (instanceof OR structural). Discriminate by class /
  //    structural code so we can surface the path each one carries.
  if (err instanceof ConfigNotFoundError
    || (err instanceof Error && (err as { code?: unknown }).code === 'CONFIG_NOT_FOUND')) {
    const searchedFrom = (err as { searchedFrom?: unknown }).searchedFrom
    const where = typeof searchedFrom === 'string' ? searchedFrom : 'the current directory'
    return `error: No designspec.config.{ts,js,mjs,cjs} found searching from ${where}. `
      + `Run \`designspec init\` to create one.`
  }
  if (err instanceof ConfigLoadError
    || (err instanceof Error && (err as { code?: unknown }).code === 'CONFIG_LOAD_FAILED')) {
    const configPath = (err as { configPath?: unknown }).configPath ?? '<unknown path>'
    const cause = (err as { cause?: unknown }).cause
    const causeMsg = cause instanceof Error ? cause.message : cause !== undefined ? String(cause) : err.message
    return `error: Failed to load ${String(configPath)}: ${causeMsg}. Fix the config file syntax and retry.`
  }
  if (err instanceof ConfigValidationError
    || (err instanceof Error && (err as { code?: unknown }).code === 'CONFIG_INVALID')) {
    const configPath = (err as { configPath?: unknown }).configPath ?? '<unknown path>'
    const cause = (err as { cause?: unknown }).cause
    const causeMsg = cause instanceof Error ? cause.message : cause !== undefined ? String(cause) : err.message
    return `error: Invalid config at ${String(configPath)}: ${causeMsg}. Update the config to match the schema and retry.`
  }
  if (isConfigErrorShape(err)) {
    // Generic structural config error (cross-realm fallback when `instanceof`
    // misses and the code prefix didn't match the three specific classes).
    return `error: Config error: ${(err as Error).message}. Update the config and retry.`
  }

  // 3. SdConfigMissingError (instanceof OR structural).
  if (err instanceof SdConfigMissingError || isSdConfigMissingErrorShape(err)) {
    const configPath = (err as { configPath?: unknown }).configPath ?? '<unknown path>'
    return `error: Style Dictionary config not found at ${String(configPath)}. `
      + `Run \`designspec init\` to scaffold style-dictionary.config.cjs, or set \`emitters[].opts.configPath\` in designspec.config.ts.`
  }

  // 4. kind === 'pipeline' — Plan 04 stamps this on runPipeline rejections.
  if (opts.kind === 'pipeline') {
    const msg = err instanceof Error ? err.message : String(err)
    return `error: Pipeline transform failed: ${msg}. Re-run with --verbose for the transform call stack.`
  }

  // 5. `Invalid Config:` prefix — safety net for direct validateConfig throws
  //    that bypassed ConfigValidationError wrapping.
  if (err instanceof Error && err.message.startsWith('Invalid Config:')) {
    return `error: ${err.message}. Update the config to match the schema and retry.`
  }

  // 6. Generic fallback.
  const msg = err instanceof Error ? err.message : String(err)
  return `error: ${msg}. Re-run with --verbose for the full trace.`
}

/**
 * Print the 1-line error to stderr and return the matching exit code via
 * `mapErrorToExitCode`. See module JSDoc for the dispatch order.
 */
export function printErrorAndMap(err: unknown, opts: PrintErrorOptions = {}): number {
  if (err === undefined)
    return 0

  const line = buildErrorLine(err, opts)
  if (line !== undefined)
    process.stderr.write(`${line}\n`)

  // Compute the exit code through the SAME mapper used by every other
  // call site — never re-implement the classification here.
  const entry = {
    error: err,
    ...(opts.kind !== undefined ? { kind: opts.kind } : {}),
    ...(opts.emitter !== undefined ? { emitter: opts.emitter } : {}),
  } as const
  return mapErrorToExitCode([entry], [])
}
