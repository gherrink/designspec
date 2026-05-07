/* eslint-disable no-console -- consoleLogger is the minimal console-backed reference Logger (D2-13); console.debug / console.info are required here. */

/**
 * Synchronous logger interface — four severity levels.
 *
 * Per D2-12 / ADR-0004: the interface MUST be synchronous. Async transforms are
 * forbidden in v1; an async Logger would force transforms to swallow promises
 * or `.then` results.
 *
 * The `meta` argument lets adapters surface structured context (fileId, version,
 * retry count) without packing it into the message string.
 *
 * **Security:** Callers MUST NOT pass secrets to `meta`. The `consoleLogger`
 * reference implementation forwards `meta` verbatim to `console.X(...)`, where
 * it lands in stdout/stderr. Phase 4's Figma adapter, the first downstream
 * consumer, MUST NOT log auth tokens or other credentials in `meta`.
 */
export interface Logger {
  debug: (message: string, meta?: Record<string, unknown>) => void
  info: (message: string, meta?: Record<string, unknown>) => void
  warn: (message: string, meta?: Record<string, unknown>) => void
  error: (message: string, meta?: Record<string, unknown>) => void
}

/**
 * Reference Logger implementation backed by the global `console`.
 *
 * Per D2-13 / RESEARCH.md "Don't Hand-Roll": this is the **minimal** reference
 * implementation — no `chalk`, `picocolors`, or `ora`. The CLI's pretty-print
 * Logger (with colors and icons) lands in Phase 7 G7.
 *
 * Per RESEARCH.md Open Question 2 (default): `meta` is forwarded as a SECOND
 * argument to `console.X` (browser/`util.inspect`-friendly), not stringified
 * into the message. Callers wanting JSON-serialized output should wrap this
 * implementation.
 */
export const consoleLogger: Logger = {
  debug(message, meta) {
    if (meta !== undefined)
      console.debug(message, meta)
    else console.debug(message)
  },
  info(message, meta) {
    if (meta !== undefined)
      console.info(message, meta)
    else console.info(message)
  },
  warn(message, meta) {
    if (meta !== undefined)
      console.warn(message, meta)
    else console.warn(message)
  },
  error(message, meta) {
    if (meta !== undefined)
      console.error(message, meta)
    else console.error(message)
  },
}
