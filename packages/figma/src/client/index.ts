import type { Logger } from '@designspec/core'
import type {
  GetFileResponse,
  GetLocalVariablesResponse,
} from './types.ts'
import { FigmaApiError } from './errors.js'
import { retry } from './retry.js'

/**
 * Figma REST API client (D4-03).
 *
 * Constructor: `{ token, baseUrl?, logger }`.
 *   - `token` is the personal access token. Set on every request as
 *     `X-Figma-Token: <token>`. NEVER passed to `logger.meta` (Logger.ts:13-16
 *     + D4-30). NEVER persisted to disk (REQ-constraints + REQ-figma-fetch).
 *   - `baseUrl` defaults to `https://api.figma.com`. Override is for testing
 *     (D4-25 — also used by Plan 09 figmaSource if a user wants to point at
 *     a proxy, but the standard production path is the default).
 *   - `logger` receives `debug` calls only (operation traces + retry counters);
 *     `info`/`warn`/`error` levels are reserved for higher layers.
 *
 * Three typed methods (D4-04). Each routes through `retry()` (D4-02) so 429
 * + 5xx behavior is uniform.
 *
 * Security (Logger.ts:13-16, D4-30): the token MUST NOT appear in any
 * `logger.X(message, meta?)` call. Plan 03 Test 6 enforces this.
 */
export interface FigmaClientOpts {
  token: string
  baseUrl?: string
  logger: Logger
  /**
   * Per-attempt fetch timeout in milliseconds (WR-01). Defaults to 30_000.
   * Each retry attempt gets its own timer; on `AbortError` the client throws
   * `FigmaApiError({ status: 0, retryable: true, figmaMessage: 'request
   * timeout (Nms)' })` so a hung Figma response cannot stall `pull()`
   * indefinitely (vitest's per-test timeout is the only safety net otherwise).
   * Set lower in tests to keep them fast.
   */
  timeoutMs?: number
}

const DEFAULT_BASE_URL = 'https://api.figma.com'
const DEFAULT_TIMEOUT_MS = 30_000

export class FigmaClient {
  private readonly token: string
  private readonly baseUrl: string
  private readonly logger: Logger
  private readonly timeoutMs: number

  constructor(opts: FigmaClientOpts) {
    this.token = opts.token
    this.baseUrl = opts.baseUrl ?? DEFAULT_BASE_URL
    this.logger = opts.logger
    this.timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS
  }

  /**
   * Wrapped return type for `getFile` — proposal §3 surfaces the 2xx
   * `x-figma-rate-limit-type` and `x-figma-plan-tier` headers so callers
   * (`figmaSource.pull`) can proactively warn on `'low'`. This is an INTERNAL
   * API; the public-surface export from `src/index.ts` is `figmaSource`, not
   * `FigmaClient`.
   */
  async getFile(fileId: string): Promise<{
    data: GetFileResponse
    rateLimitType?: string
    planTier?: string
  }> {
    // WR-02: `encodeURIComponent` on the user-supplied id so values like
    // `'abc/../variables'`, `'foo?bar'`, or whitespace-containing ids do not
    // shift the request path / attach unintended query strings / get
    // silently mangled by `fetch`.
    return this.request<GetFileResponse>(`/v1/files/${encodeURIComponent(fileId)}`)
  }

  async getLocalVariables(fileId: string): Promise<GetLocalVariablesResponse> {
    return (await this.request<GetLocalVariablesResponse>(`/v1/files/${encodeURIComponent(fileId)}/variables/local`)).data
  }

  private async request<T>(path: string): Promise<{ data: T, rateLimitType?: string, planTier?: string }> {
    const url = `${this.baseUrl}${path}`
    const timeoutMs = this.timeoutMs
    interface Wrapped { data: T, rateLimitType?: string, planTier?: string }
    return retry<Wrapped>(async (attempt) => {
      // NEVER pass `token` in logger meta; only the path + attempt count.
      this.logger.debug(`GET ${path}`, { attempt })
      // WR-01: per-attempt AbortController + timeout. A hung Figma response
      // would otherwise leave `pull()` waiting indefinitely (no built-in
      // fetch timeout in Node 22). On `AbortError`, throw a structured
      // `FigmaApiError` so callers catching it get a typed error AND the
      // CLI exit-code mapping still applies.
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)
      let response: Response
      try {
        response = await fetch(url, {
          method: 'GET',
          headers: {
            'X-Figma-Token': this.token,
            'Accept': 'application/json',
          },
          signal: controller.signal,
        })
      }
      catch (e) {
        // AbortError when our timer fires; rethrow as FigmaApiError. Other
        // errors (network failure, DNS) wrap into the same shape so callers
        // never see raw Node fetch errors. Per T-04-01 the message MUST NOT
        // include the token; `e.message` is the underlying fetch/abort
        // string and never carries the request headers.
        if (e instanceof Error && (e.name === 'AbortError' || (e as { code?: string }).code === 'ABORT_ERR')) {
          throw new FigmaApiError({
            status: 0,
            retryable: true,
            figmaMessage: `request timeout (${timeoutMs}ms)`,
          })
        }
        throw new FigmaApiError({
          status: 0,
          retryable: true,
          figmaMessage: `network error: ${e instanceof Error ? e.message : 'unknown'}`,
        })
      }
      finally {
        clearTimeout(timer)
      }
      if (response.status >= 200 && response.status < 300) {
        // WR-06: malformed-JSON in a 2xx body would otherwise propagate as
        // a raw `SyntaxError` past `retry()` and out of `pull()`. Wrap so
        // callers catching `FigmaApiError` get a structured error and the
        // CLI's exit-code mapping still applies.
        let data: T
        try {
          data = await response.json() as T
        }
        catch (e) {
          throw new FigmaApiError({
            status: response.status,
            retryable: false,
            figmaMessage: `2xx response body parse failed: ${e instanceof Error ? e.message : 'unknown'}`,
          })
        }
        // Proposal §3: surface rate-limit / plan-tier headers on 2xx so
        // figmaSource.pull can warn proactively on `'low'` BEFORE the user
        // burns through their 6/month Tier 1 quota.
        const okRateLimitType = response.headers.get('x-figma-rate-limit-type') ?? undefined
        const okPlanTier = response.headers.get('x-figma-plan-tier') ?? undefined
        const wrapped: Wrapped = {
          data,
          ...(okRateLimitType !== undefined ? { rateLimitType: okRateLimitType } : {}),
          ...(okPlanTier !== undefined ? { planTier: okPlanTier } : {}),
        }
        return { status: response.status, result: wrapped }
      }
      // Retryable / non-retryable handling delegated to retry(); just surface
      // status, Retry-After, and the rate-limit / plan-tier diagnostic
      // headers (proposal §2). All four are forwarded to retry() so the
      // internally-thrown FigmaApiError on ceiling-exceeded / retry-exhausted
      // also carries them.
      const retryAfter = response.headers.get('Retry-After')
      const rateLimitType = response.headers.get('x-figma-rate-limit-type') ?? undefined
      const planTier = response.headers.get('x-figma-plan-tier') ?? undefined
      const upgradeLink = response.headers.get('x-figma-upgrade-link') ?? undefined
      // Same strict digit-only parse rule as retry.ts so both paths stay
      // consistent — `"120abc"`, `"12.5"`, HTTP-date strings all yield undefined.
      const retryAfterTrimmed = typeof retryAfter === 'string' ? retryAfter.trim() : ''
      const retryAfterSeconds = /^\d+$/.test(retryAfterTrimmed) ? Number(retryAfterTrimmed) : undefined
      // Best-effort body parse for figmaCode/figmaMessage; never throw on malformed JSON.
      let body: { err?: string, message?: string, status?: number, code?: string } = {}
      try {
        body = (await response.json()) as typeof body
      }
      catch {
        // Ignore — figmaMessage stays undefined; retry() composes its own message.
        body = {}
      }
      // If the status is non-recoverable (other 4xx), throw immediately so
      // retry() does not attempt to retry. Surface server-returned `code`/`message`
      // plus the rate-limit / plan-tier headers (4xx may still carry them).
      if (response.status < 500 && response.status !== 429) {
        throw new FigmaApiError({
          status: response.status,
          retryable: false,
          ...(body.code ? { figmaCode: body.code } : {}),
          ...(body.message
            ? { figmaMessage: body.message }
            : body.err ? { figmaMessage: body.err } : {}),
          ...(rateLimitType !== undefined ? { rateLimitType } : {}),
          ...(planTier !== undefined ? { planTier } : {}),
          ...(upgradeLink !== undefined ? { upgradeLink } : {}),
          ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
        })
      }
      return {
        status: response.status,
        retryAfter,
        ...(rateLimitType !== undefined ? { rateLimitType } : {}),
        ...(planTier !== undefined ? { planTier } : {}),
        ...(upgradeLink !== undefined ? { upgradeLink } : {}),
        ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
      }
    }, { logger: this.logger })
  }
}
