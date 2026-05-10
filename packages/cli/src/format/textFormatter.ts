/**
 * Text formatter for `validate` (Plan 07-05 D7-16 step 9 + RESEARCH Pitfall 12).
 *
 * Two exports:
 *   - `formatIssueText(issue)` — single-line representation:
 *     `<SEVERITY>: <message>` then optional ` [<location>]`,
 *     then optional ` → <figmaUrl>` when set.
 *   - `formatIssuesText(issues)` — groups by `source` in CANONICAL ORDER:
 *     `'source' → 'transform' → 'emitter' → 'validate'` (Pitfall 12 — keeps
 *     upstream issues at the top so users fix root causes first).
 *
 * Empty groups are skipped. Empty input → empty string.
 *
 * Rationale for the SEVERITY uppercase prefix: Figma's CLI tooling and most
 * design-tool ecosystems use uppercase severity tags; matches the broader
 * conventions in `chalk`-coloured CLI output (D7-26 colours these later).
 */
import type { Issue } from '@designspec/core'

const SEVERITY_LABEL: Record<Issue['severity'], string> = {
  info: 'INFO',
  warn: 'WARN',
  error: 'ERROR',
}

/**
 * Canonical source ordering — matches RESEARCH Pitfall 12.
 *
 * The order is `source > transform > emitter > validate` because root-cause
 * issues at the source-adapter layer typically explain everything downstream.
 * `validate`-specific issues come last because they're additive hygiene
 * suggestions, NOT failures users must fix to unblock a pull.
 */
const SOURCE_ORDER: Issue['source'][] = ['source', 'transform', 'emitter', 'validate']

export function formatIssueText(issue: Issue): string {
  const parts: string[] = [`${SEVERITY_LABEL[issue.severity]}: ${issue.message}`]
  const loc = issue.location
  if (loc) {
    const fragments: string[] = []
    if (loc.componentName)
      fragments.push(loc.componentName)
    if (loc.slotName)
      fragments.push(loc.slotName)
    if (loc.tokenName)
      fragments.push(loc.tokenName)
    if (fragments.length > 0)
      parts.push(`[${fragments.join('.')}]`)
    if (loc.figmaUrl)
      parts.push(`→ ${loc.figmaUrl}`)
  }
  return parts.join(' ')
}

/**
 * Format an `Issue[]` grouped by `source` per the canonical order.
 *
 * Layout (newline-separated, NO trailing newline):
 *
 *     == source ==
 *     <issue line>
 *     <issue line>
 *
 *     == transform ==
 *     <issue line>
 *
 *     == validate ==
 *     <issue line>
 *
 * Empty input → empty string. Empty groups are silently omitted.
 */
export function formatIssuesText(issues: Issue[]): string {
  if (issues.length === 0)
    return ''
  const lines: string[] = []
  for (const src of SOURCE_ORDER) {
    const group = issues.filter(i => i.source === src)
    if (group.length === 0)
      continue
    lines.push(`== ${src} ==`)
    for (const issue of group)
      lines.push(formatIssueText(issue))
    // Blank separator between groups; trimmed off the end below.
    lines.push('')
  }
  // Drop the trailing blank line for clean formatting.
  while (lines.length > 0 && lines[lines.length - 1] === '')
    lines.pop()
  return lines.join('\n')
}
