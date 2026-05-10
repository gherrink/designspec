/**
 * Capturing `Logger` for unit-test assertions (Phase 7 D7-29 — per-package
 * copy precedent established in Phase 4 D4-30 for `packages/figma`).
 *
 * Mirrors `consoleLogger`'s shape (`packages/core/src/interfaces/logger.ts:37-58`)
 * including the `meta !== undefined` conditional so captured entries
 * distinguish meta-present vs meta-absent calls — needed by tests that assert
 * on Issue payloads with optional `IssueLocation` data.
 *
 * Why a per-package copy and not a shared helper: D7-29 (mirrors D4-30) — the
 * shared `@designspec/test-helpers` package would be a circular dep target
 * (depends on `@designspec/core`'s public Logger interface, which `core`
 * itself imports). Each package's `tests/helpers/silentLogger.ts` is a
 * 16-line file; copying is cheaper than a shared package.
 *
 * Security (Logger.ts:13-16 + D7-29): tests asserting that `FIGMA_TOKEN`
 * never lands in `meta` use this helper —
 * `expect(captured.every(c => !JSON.stringify(c).includes(token))).toBe(true)`.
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
