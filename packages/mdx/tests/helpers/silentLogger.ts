/**
 * Capturing Logger for unit-test assertions (per D5-22).
 *
 * Mirrors `consoleLogger`'s shape (`packages/core/src/interfaces/logger.ts`)
 * including the `meta !== undefined` conditional so captured entries distinguish
 * meta-present vs meta-absent calls — needed by tests that assert on warning
 * Issues with `IssueLocation` payloads.
 *
 * Per D5-18: NO `console.*` anywhere in `@designspec/mdx`. All runtime logging
 * routes through `ctx.log`. Tests use this helper to capture without printing.
 *
 * Per-package copy by design (D2-26 / D5-22) — no shared test-helpers package
 * yet; defer creation until 3+ packages duplicate the same helper.
 */
import type { Logger } from '@designspec/core'

export interface CapturedLog {
  severity: 'debug' | 'info' | 'warn' | 'error'
  message: string
  meta?: Record<string, unknown>
}

export function silentLogger(): { logger: Logger, captured: CapturedLog[] } {
  const captured: CapturedLog[] = []
  const make = (severity: CapturedLog['severity']) =>
    (message: string, meta?: Record<string, unknown>) => {
      captured.push(meta !== undefined ? { severity, message, meta } : { severity, message })
    }
  return {
    logger: { debug: make('debug'), info: make('info'), warn: make('warn'), error: make('error') },
    captured,
  }
}
