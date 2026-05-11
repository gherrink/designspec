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
 *
 * Proposal `PROPOSAL-figma-api-efficiency.md` §2: four additive optional
 * fields carry the rate-limit / plan-tier headers Figma returns on 429s (and
 * sometimes on 5xx). They are purely diagnostic — the CLI's error formatter
 * surfaces them so users can distinguish "I hit my quota" (rate-limit-type:
 * high, plan-tier: org) from "this file lives outside my paid team and I get
 * Tier 1's 6/month cap regardless of plan" (rate-limit-type: low).
 */
export interface FigmaApiErrorOpts {
  status: number
  /** Server-returned `code` from Figma error JSON (best-effort; may be undefined). */
  figmaCode?: string
  /** Server-returned `message` from Figma error JSON; MUST NOT include the auth token. */
  figmaMessage?: string
  /** Whether the caller should attempt another retry (false for 60s ceiling, exhausted retries, non-recoverable 4xx). */
  retryable: boolean
  /**
   * Server `x-figma-rate-limit-type` header. Known values: `'low'` (Tier 1
   * cap, e.g. a file in Drafts or a free workspace) and `'high'` (Tier 3 cap,
   * file in a paid team). Carried as `string` so future Figma additions do
   * not break the type.
   */
  rateLimitType?: 'low' | 'high' | string
  /**
   * Server `x-figma-plan-tier` header (e.g. `'starter'`, `'pro'`, `'org'`,
   * `'enterprise'`). Carried as `string` so future Figma additions do not
   * break the type.
   */
  planTier?: 'starter' | 'pro' | 'org' | 'enterprise' | string
  /** Server `x-figma-upgrade-link` header — a Figma-hosted URL the user can follow to lift the cap. */
  upgradeLink?: string
  /** Parsed numeric `Retry-After` (digits-only — same rule as `retry.ts`). RFC-7231 HTTP-date values are not parsed. */
  retryAfterSeconds?: number
}

export class FigmaApiError extends Error {
  readonly status: number
  readonly figmaCode?: string
  readonly figmaMessage?: string
  readonly retryable: boolean
  readonly rateLimitType?: string
  readonly planTier?: string
  readonly upgradeLink?: string
  readonly retryAfterSeconds?: number

  constructor(opts: FigmaApiErrorOpts) {
    const suffix = opts.figmaMessage ? `: ${opts.figmaMessage}` : ''
    const details: string[] = []
    if (opts.rateLimitType !== undefined)
      details.push(`rate-limit-type=${opts.rateLimitType}`)
    if (opts.planTier !== undefined)
      details.push(`plan-tier=${opts.planTier}`)
    if (opts.retryAfterSeconds !== undefined)
      details.push(`retry-after=${opts.retryAfterSeconds}s`)
    const detailsSuffix = details.length > 0 ? ` (${details.join(', ')})` : ''
    const upgradeSuffix = opts.upgradeLink ? ` — see ${opts.upgradeLink}` : ''
    super(`Figma API ${opts.status}${suffix}${detailsSuffix}${upgradeSuffix}`)
    this.name = 'FigmaApiError'
    this.status = opts.status
    this.figmaCode = opts.figmaCode
    this.figmaMessage = opts.figmaMessage
    this.retryable = opts.retryable
    this.rateLimitType = opts.rateLimitType
    this.planTier = opts.planTier
    this.upgradeLink = opts.upgradeLink
    this.retryAfterSeconds = opts.retryAfterSeconds
  }
}
