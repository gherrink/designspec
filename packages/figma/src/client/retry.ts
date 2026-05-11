import type { Logger } from '@designspec/core'
import { FigmaApiError } from './errors.js'

/**
 * Retry helper for the Figma REST API client (D4-02).
 *
 * Algorithm:
 *   - On 429 with `Retry-After`: parse as integer seconds; if > 60s ceiling →
 *     throw FigmaApiError immediately (Pitfall 2 — multi-day Retry-After can
 *     stall CI); else `setTimeout(seconds * 1000)` then retry.
 *   - On 429 without `Retry-After`: exponential backoff with FULL jitter —
 *     `min(cap, base * 2^attempt) * Math.random()`. Avoid additive jitter
 *     (thundering-herd retries — Anti-Patterns in 04-RESEARCH.md). Max 3 retries.
 *   - On 5xx (500/502/503/504): one retry with the same backoff math.
 *   - On other 4xx (e.g. 401, 403, 404): no retry; throw FigmaApiError
 *     immediately with `retryable: false`.
 *
 * The caller passes a function that returns `{ status, retryAfter?, result? }`.
 * On 2xx, `result` MUST be present and is returned. On retryable status, the
 * function may return `result: undefined` — the helper retries before checking
 * for it.
 *
 * Per D4-30 / Logger.ts:13-16: `logger` is optional and used for `debug`-level
 * "retry N/M after Xms" messages only. NEVER pass the token in `meta`.
 */

const RETRY_AFTER_CAP_SECONDS = 60
const BACKOFF_BASE_MS = 500
const BACKOFF_CAP_MS = 8_000
const MAX_RETRIES = 3

export interface RetryOpts {
  /** Default 500ms (D4-02). */
  base?: number
  /** Default 8000ms (D4-02). */
  cap?: number
  /** Default 3 (D4-02). */
  maxRetries?: number
  /** Optional logger for debug-level retry traces (D4-30 — NEVER pass tokens in meta). */
  logger?: Logger
}

export interface RetryFnResult<T> {
  status: number
  /**
   * `Retry-After` header value, if present. Parsed as STRICT integer seconds
   * (digits-only, optionally surrounded by whitespace) — values like `"120abc"`,
   * `"12.5"`, `"NaN"`, or RFC-7231 HTTP-date strings are ignored and fall
   * through to exponential backoff. HTTP-date support is documented as
   * out-of-scope (WR-07).
   */
  retryAfter?: string | null
  /** Present on 2xx; absent on retryable failures. */
  result?: T
  /**
   * Diagnostic Figma headers (proposal §2) forwarded by `request()` so the
   * internally-thrown `FigmaApiError` in `retry()` (ceiling-exceeded /
   * retry-exhausted) carries the same context as the request-side throws.
   */
  rateLimitType?: string
  planTier?: string
  upgradeLink?: string
  retryAfterSeconds?: number
}

export async function retry<T>(
  fn: (attempt: number) => Promise<RetryFnResult<T>>,
  opts: RetryOpts = {},
): Promise<T> {
  const base = opts.base ?? BACKOFF_BASE_MS
  const cap = opts.cap ?? BACKOFF_CAP_MS
  const maxRetries = opts.maxRetries ?? MAX_RETRIES
  const logger = opts.logger

  let attempt = 0
  let fivexxRetried = false

  while (true) {
    const res = await fn(attempt)

    // 2xx — success
    if (res.status >= 200 && res.status < 300) {
      if (res.result === undefined) {
        throw new FigmaApiError({
          status: res.status,
          retryable: false,
          figmaMessage: 'retry: 2xx response missing result',
        })
      }
      return res.result
    }

    // 429 — rate limit
    if (res.status === 429) {
      if (attempt >= maxRetries) {
        throw new FigmaApiError({
          status: 429,
          retryable: false,
          figmaMessage: `rate limit exhausted after ${maxRetries} retries`,
          ...(res.rateLimitType !== undefined ? { rateLimitType: res.rateLimitType } : {}),
          ...(res.planTier !== undefined ? { planTier: res.planTier } : {}),
          ...(res.upgradeLink !== undefined ? { upgradeLink: res.upgradeLink } : {}),
          ...(res.retryAfterSeconds !== undefined ? { retryAfterSeconds: res.retryAfterSeconds } : {}),
        })
      }

      let waitMs: number
      const ra = res.retryAfter
      // Strict integer parse (WR-07): `parseInt` accepts trailing garbage
      // (`"120abc"` → 120). Use a regex to enforce digits-only before
      // converting via `Number`. Whitespace-tolerant for forgiving headers.
      const trimmed = typeof ra === 'string' ? ra.trim() : ''
      const parsed = /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN
      if (Number.isFinite(parsed) && parsed > 0) {
        if (parsed > RETRY_AFTER_CAP_SECONDS) {
          throw new FigmaApiError({
            status: 429,
            retryable: false,
            figmaMessage: `Retry-After ${parsed}s exceeds ${RETRY_AFTER_CAP_SECONDS}s ceiling`,
            ...(res.rateLimitType !== undefined ? { rateLimitType: res.rateLimitType } : {}),
            ...(res.planTier !== undefined ? { planTier: res.planTier } : {}),
            ...(res.upgradeLink !== undefined ? { upgradeLink: res.upgradeLink } : {}),
            ...(res.retryAfterSeconds !== undefined ? { retryAfterSeconds: res.retryAfterSeconds } : {}),
          })
        }
        waitMs = parsed * 1000
      }
      else {
        // Full jitter: min(cap, base * 2^attempt) * random()
        const ceiling = Math.min(cap, base * 2 ** attempt)
        waitMs = ceiling * Math.random()
      }

      logger?.debug(`429 retry ${attempt + 1}/${maxRetries} after ${Math.round(waitMs)}ms`)
      await new Promise<void>(resolve => setTimeout(resolve, waitMs))
      attempt++
      continue
    }

    // 5xx — one retry
    if (res.status >= 500 && res.status < 600) {
      if (fivexxRetried) {
        throw new FigmaApiError({
          status: res.status,
          retryable: false,
          figmaMessage: `5xx retry exhausted (status ${res.status})`,
          ...(res.rateLimitType !== undefined ? { rateLimitType: res.rateLimitType } : {}),
          ...(res.planTier !== undefined ? { planTier: res.planTier } : {}),
          ...(res.upgradeLink !== undefined ? { upgradeLink: res.upgradeLink } : {}),
          ...(res.retryAfterSeconds !== undefined ? { retryAfterSeconds: res.retryAfterSeconds } : {}),
        })
      }
      const ceiling = Math.min(cap, base * 2 ** attempt)
      const waitMs = ceiling * Math.random()
      logger?.debug(`${res.status} retry after ${Math.round(waitMs)}ms`)
      await new Promise<void>(resolve => setTimeout(resolve, waitMs))
      fivexxRetried = true
      attempt++
      continue
    }

    // Other 4xx — never retry
    throw new FigmaApiError({
      status: res.status,
      retryable: false,
      figmaMessage: `non-retryable status ${res.status}`,
    })
  }
}
