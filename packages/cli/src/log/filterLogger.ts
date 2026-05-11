/**
 * `filterLogger(inner, { verbose })` — production-side level filter
 * (quick-260511-mlv).
 *
 * Why this exists
 * ---------------
 * The Figma client (`packages/figma/src/client/index.ts:88`) emits
 * `logger.debug('GET <path>', { attempt })` on every request. At the default
 * verbosity that chatter dominates stderr — and historically the user saw
 * ONLY those debug lines plus a bare non-zero exit code with no human-readable
 * explanation. By wrapping the inner `consoleLogger` with `filterLogger` at
 * the CLI layer, the `GET …` debug stream is silenced at the default level
 * and restored verbatim under `-v / --verbose`.
 *
 * Test-seam contract
 * ------------------
 * Callers (`runValidate`, `runPull`) construct this wrapper ONLY on the
 * production path (`opts.log` is unset). When tests pass their own
 * `opts.log: Logger`, the wrapper is bypassed entirely — tests retain full
 * control over the logger surface. This keeps `validate.test.ts` and
 * `pull.test.ts` green without modification.
 *
 * Why wrap inner BEFORE LoggerWithCapture
 * ---------------------------------------
 * The capture stream (manifest `issues[]` + 3-stream Issue aggregation) is
 * built by `new LoggerWithCapture(innerLog)`. The capture layer FORWARDS
 * `debug` to its inner but does NOT capture it (`loggerCapture.ts:41-42`).
 * Wrapping `filterLogger(consoleLogger, …)` BEFORE handing to
 * `LoggerWithCapture` means:
 *   - The captured Issue stream (info/warn/error) is UNAFFECTED by the
 *     `debug` filter — `LoggerWithCapture` continues to receive those calls
 *     and stamp them into the manifest.
 *   - The debug stream is filtered at the right boundary: it never reaches
 *     the user-visible console at the default verbosity, but tests bypass
 *     the wrap entirely via `opts.log`.
 *
 * Behavior summary
 * ----------------
 *   - `verbose: true`  → forward EVERY level (debug, info, warn, error)
 *     verbatim. Observationally indistinguishable from `inner`.
 *   - `verbose: false` (or omitted) → `.debug` is a no-op; `.info`, `.warn`,
 *     `.error` forward verbatim.
 *   - Returns a FRESH object on every call (mirrors silentLogger.ts;
 *     defensive against shared-singleton mutation).
 *   - Does NOT mutate `inner`.
 */
import type { Logger } from '@designspec/core'

export interface FilterLoggerOptions {
  /**
   * When `true`, the wrapper forwards `.debug(...)` to `inner` verbatim.
   * When omitted or `false`, `.debug(...)` is a no-op.
   */
  verbose?: boolean
}

export function filterLogger(inner: Logger, opts: FilterLoggerOptions): Logger {
  const verbose = opts.verbose === true
  return {
    debug(message: string, meta?: Record<string, unknown>): void {
      if (verbose)
        inner.debug(message, meta)
      // else: drop — this is the whole point of the helper.
    },
    info(message: string, meta?: Record<string, unknown>): void {
      inner.info(message, meta)
    },
    warn(message: string, meta?: Record<string, unknown>): void {
      inner.warn(message, meta)
    },
    error(message: string, meta?: Record<string, unknown>): void {
      inner.error(message, meta)
    },
  }
}
