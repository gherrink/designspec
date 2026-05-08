import type { Logger } from '@designspec/core'
import type {
  GetFileMetaResponse,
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
}

const DEFAULT_BASE_URL = 'https://api.figma.com'

export class FigmaClient {
  private readonly token: string
  private readonly baseUrl: string
  private readonly logger: Logger

  constructor(opts: FigmaClientOpts) {
    this.token = opts.token
    this.baseUrl = opts.baseUrl ?? DEFAULT_BASE_URL
    this.logger = opts.logger
  }

  async getFile(fileId: string): Promise<GetFileResponse> {
    // WR-02: `encodeURIComponent` on the user-supplied id so values like
    // `'abc/../variables'`, `'foo?bar'`, or whitespace-containing ids do not
    // shift the request path / attach unintended query strings / get
    // silently mangled by `fetch`.
    return this.request<GetFileResponse>(`/v1/files/${encodeURIComponent(fileId)}`)
  }

  async getFileMeta(fileId: string): Promise<GetFileMetaResponse> {
    return this.request<GetFileMetaResponse>(`/v1/files/${encodeURIComponent(fileId)}/meta`)
  }

  async getLocalVariables(fileId: string): Promise<GetLocalVariablesResponse> {
    return this.request<GetLocalVariablesResponse>(`/v1/files/${encodeURIComponent(fileId)}/variables/local`)
  }

  private async request<T>(path: string): Promise<T> {
    const url = `${this.baseUrl}${path}`
    return retry<T>(async (attempt) => {
      // NEVER pass `token` in logger meta; only the path + attempt count.
      this.logger.debug(`GET ${path}`, { attempt })
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'X-Figma-Token': this.token,
          'Accept': 'application/json',
        },
      })
      if (response.status >= 200 && response.status < 300) {
        // WR-06: malformed-JSON in a 2xx body would otherwise propagate as
        // a raw `SyntaxError` past `retry()` and out of `pull()`. Wrap so
        // callers catching `FigmaApiError` get a structured error and the
        // CLI's exit-code mapping still applies.
        let result: T
        try {
          result = await response.json() as T
        }
        catch (e) {
          throw new FigmaApiError({
            status: response.status,
            retryable: false,
            figmaMessage: `2xx response body parse failed: ${e instanceof Error ? e.message : 'unknown'}`,
          })
        }
        return { status: response.status, result }
      }
      // Retryable / non-retryable handling delegated to retry(); just surface status + Retry-After.
      const retryAfter = response.headers.get('Retry-After')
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
      // retry() does not attempt to retry. Surface server-returned `code`/`message`.
      if (response.status < 500 && response.status !== 429) {
        throw new FigmaApiError({
          status: response.status,
          retryable: false,
          ...(body.code ? { figmaCode: body.code } : {}),
          ...(body.message
            ? { figmaMessage: body.message }
            : body.err ? { figmaMessage: body.err } : {}),
        })
      }
      return { status: response.status, retryAfter }
    }, { logger: this.logger })
  }
}
