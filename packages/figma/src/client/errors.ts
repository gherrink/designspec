/**
 * `FigmaApiError` — the structured error type the FigmaClient throws on
 * non-recoverable HTTP failures.
 *
 * Per D4-05: shape `{ status, figmaCode?, figmaMessage?, retryable: boolean }`.
 * Per Logger.ts:13-16 + D4-30 + Pitfall 1: the auth token MUST NEVER appear in
 * `message`, `name`, or any field of this error. Constructors take only
 * server-returned values; the calling code (FigmaClient) MUST NOT pass the
 * token in.
 *
 * Phase 7 G7's CLI uses this to map exit codes (auth=2, Figma API=3,
 * rate-limit-after-retries=4 per `docs/technical-spec.md:412-421`).
 */
export interface FigmaApiErrorOpts {
  status: number
  /** Server-returned `code` from Figma error JSON (best-effort; may be undefined). */
  figmaCode?: string
  /** Server-returned `message` from Figma error JSON; MUST NOT include the auth token. */
  figmaMessage?: string
  /** Whether the caller should attempt another retry (false for 60s ceiling, exhausted retries, non-recoverable 4xx). */
  retryable: boolean
}

export class FigmaApiError extends Error {
  readonly status: number
  readonly figmaCode?: string
  readonly figmaMessage?: string
  readonly retryable: boolean

  constructor(opts: FigmaApiErrorOpts) {
    const suffix = opts.figmaMessage ? `: ${opts.figmaMessage}` : ''
    super(`Figma API ${opts.status}${suffix}`)
    this.name = 'FigmaApiError'
    this.status = opts.status
    this.figmaCode = opts.figmaCode
    this.figmaMessage = opts.figmaMessage
    this.retryable = opts.retryable
  }
}
