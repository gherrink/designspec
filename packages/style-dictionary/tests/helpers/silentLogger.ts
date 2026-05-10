/**
 * Capturing Logger for unit-test assertions in `@designspec/style-dictionary`
 * (per D6-24).
 *
 * Mirrors `consoleLogger`'s shape (`packages/core/src/interfaces/logger.ts:37-58`)
 * including the `meta !== undefined` conditional so captured entries distinguish
 * meta-present vs meta-absent calls — needed by tests that assert on warning
 * Issues with `IssueLocation` payloads.
 *
 * Per-package copy (D6-24 / D5-22 / D2-26): kept local to this package until
 * 4+ packages duplicate it.
 *
 * Logging convention (D6-15): no `console.*` in `@designspec/style-dictionary`;
 * all runtime logging routes through `ctx.log` and tests use this helper.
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
