/**
 * Capturing Logger for unit-test assertions (per D4-30).
 *
 * Mirrors `consoleLogger`'s shape (`packages/core/src/interfaces/logger.ts:37-58`)
 * including the `meta !== undefined` conditional so captured entries distinguish
 * meta-present vs meta-absent calls — needed by tests that assert on warning
 * Issues with `IssueLocation` payloads.
 *
 * Security (D4-30 / Logger.ts:13-16): tests asserting that `FIGMA_TOKEN` never
 * lands in `meta` use this helper — `expect(captured.every(c => !JSON.stringify(c).includes(token))).toBe(true)`.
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
