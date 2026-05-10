/**
 * Production no-op `Logger`.
 *
 * Used as the inner logger by `runValidate` when `--json` is passed (so
 * console writes don't interleave with the JSON output on stdout) and as
 * a default in any code path where logging is undesirable.
 *
 * Mirrors the `consoleLogger` shape from `@designspec/core` but discards
 * every call. Intentionally NOT `tests/helpers/silentLogger.ts` (which
 * captures and is test-only) — production source MUST NOT import from
 * `tests/` because tsup excludes `tests/` from the bundle entry points
 * (Plan-checker B1; see `packages/cli/tsup.config.ts`).
 *
 * Defensive choice: returns a fresh object on each call so callers cannot
 * accidentally mutate a shared singleton.
 */
import type { Logger } from '@designspec/core'

export function silentLogger(): Logger {
  return {
    debug(_message: string, _meta?: Record<string, unknown>): void { /* no-op */ },
    info(_message: string, _meta?: Record<string, unknown>): void { /* no-op */ },
    warn(_message: string, _meta?: Record<string, unknown>): void { /* no-op */ },
    error(_message: string, _meta?: Record<string, unknown>): void { /* no-op */ },
  }
}
