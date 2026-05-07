/**
 * Structured issue record raised by source adapters, transforms, emitters, and
 * the `validate` CLI command. Same shape used everywhere a problem is reported.
 *
 * Per ADR-0007 / REQ-validate-hygiene / REQ-change-manifest: this shape is committed
 * under semver from v1.
 */
export interface Issue {
  severity: 'error' | 'warn' | 'info'
  message: string
  /** Who raised it. */
  source: 'source' | 'transform' | 'emitter' | 'validate'
  /** Optional — some issues are global. */
  location?: IssueLocation
}

/**
 * Location data for an `Issue`. All fields optional — populate the most precise
 * level available (slot > component > token > none).
 */
export interface IssueLocation {
  /** `Component.name` when the issue scopes to a component. */
  componentName?: string
  /** `Slot.name` when the issue scopes to a slot within that component. */
  slotName?: string
  /** `TokenVariable.name` (dot-path) when the issue scopes to a token. */
  tokenName?: string
  /** Figma node ID at the most precise level available (slot > component > none). */
  figmaNodeId?: string
  /** Pre-built Figma deep link, e.g. `https://www.figma.com/file/<fileId>/?node-id=<encoded-nodeId>`. */
  figmaUrl?: string
}

/**
 * Convenience helper — returns an `Omit<Issue, 'source'>` so transforms can pass
 * the result directly to `ctx.report(...)` (the pipeline runner stamps
 * `source: 'transform'` automatically — Phase 3 C1).
 *
 * Per D2-11: three named functions (`warn`, `error`, `info`) — the documented
 * public surface (technical-spec line 312 inline comment). NO `severity` arg form.
 */
export function warn(message: string, location?: IssueLocation): Omit<Issue, 'source'> {
  return location ? { severity: 'warn', message, location } : { severity: 'warn', message }
}

export function error(message: string, location?: IssueLocation): Omit<Issue, 'source'> {
  return location ? { severity: 'error', message, location } : { severity: 'error', message }
}

export function info(message: string, location?: IssueLocation): Omit<Issue, 'source'> {
  return location ? { severity: 'info', message, location } : { severity: 'info', message }
}
