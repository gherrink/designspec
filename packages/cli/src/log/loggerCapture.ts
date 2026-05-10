/**
 * `LoggerWithCapture` — Logger proxy that forwards calls to an inner logger
 * AND captures `info`/`warn`/`error` into an `Issue[]`-shaped buffer (Phase 7
 * Plan 04 D7-17).
 *
 * Used by:
 *   - Plan 04 `runPull` to capture source-adapter `ctx.log.{info,warn,error}`
 *     calls into the change manifest's `issues[]` (REQ-change-manifest —
 *     checker W7). Source-adapter Issues stamped `source: 'source'` at the
 *     merge site in pull.ts.
 *   - Plan 05 `runValidate` for the 3-stream Issue aggregation (source +
 *     transforms + validate).
 *
 * Per D7-17:
 *   - `debug` is FORWARDED but NOT captured (debug-channel chatter must not
 *     reach manifest issues).
 *   - The captured records are `Omit<Issue, 'source'>`. The caller stamps
 *     `source: 'source'` (or `'validate'` for Plan 05) when merging into the
 *     final Issue[].
 *
 * Defense-in-depth (Logger.ts:13-16): the meta argument is open-ended
 * `Record<string, unknown>`. Only fields that match the documented
 * `IssueLocation` shape are coerced into `Issue.location`; arbitrary meta
 * fields (auth tokens, env values, internal debug data) MUST NOT leak into a
 * captured Issue. `coerceLocation` enforces this whitelist.
 */
import type { Issue, IssueLocation, Logger } from '@designspec/core'
import { error, info, warn } from '@designspec/core'

export class LoggerWithCapture implements Logger {
  /**
   * Captured records. Caller stamps `source` when merging — left off the type
   * here so the same instance can serve both pull (`source: 'source'`) and
   * validate (`source: 'validate'`) without re-allocating.
   */
  readonly captured: Array<Omit<Issue, 'source'>> = []

  constructor(private readonly inner: Logger) {}

  debug(message: string, meta?: Record<string, unknown>): void {
    // Forward to inner — debug is too noisy to capture into manifest issues.
    this.inner.debug(message, meta)
  }

  info(message: string, meta?: Record<string, unknown>): void {
    this.inner.info(message, meta)
    const location = this.coerceLocation(meta)
    this.captured.push(location !== undefined ? info(message, location) : info(message))
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    this.inner.warn(message, meta)
    const location = this.coerceLocation(meta)
    this.captured.push(location !== undefined ? warn(message, location) : warn(message))
  }

  error(message: string, meta?: Record<string, unknown>): void {
    this.inner.error(message, meta)
    const location = this.coerceLocation(meta)
    this.captured.push(location !== undefined ? error(message, location) : error(message))
  }

  /**
   * Best-effort coerce `meta` → `IssueLocation`.
   *
   * Whitelists exactly the four caller-supplied IssueLocation fields
   * (componentName, slotName, tokenName, figmaNodeId). The fifth field
   * `figmaUrl` is NOT whitelisted here — it is built downstream by the
   * `validate` rendering layer (Plan 05) from `figmaNodeId` + the file id.
   *
   * Returns `undefined` when no whitelisted fields are present, so the
   * resulting Issue has NO `location` property at all (matches the helpers
   * in `@designspec/core/interfaces/issue.ts`).
   */
  private coerceLocation(meta?: Record<string, unknown>): IssueLocation | undefined {
    if (!meta)
      return undefined
    const out: IssueLocation = {}
    if (typeof meta.componentName === 'string')
      out.componentName = meta.componentName
    if (typeof meta.slotName === 'string')
      out.slotName = meta.slotName
    if (typeof meta.tokenName === 'string')
      out.tokenName = meta.tokenName
    if (typeof meta.figmaNodeId === 'string')
      out.figmaNodeId = meta.figmaNodeId
    return Object.keys(out).length > 0 ? out : undefined
  }
}
