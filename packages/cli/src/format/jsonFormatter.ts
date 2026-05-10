/**
 * JSON formatter for `validate --json` (Plan 07-05 D7-16 step 8 +
 * REQ-validate-hygiene).
 *
 * Emits `{ "issues": Issue[] }` with 2-space indent and a trailing newline
 * (project convention; matches the change manifest writer in Plan 04).
 *
 * Round-tripping is preserved by passing `Issue[]` straight through
 * `JSON.stringify`; the `Issue` shape (CON-issue-shape) is the public
 * contract the CLI commits to under semver.
 */
import type { Issue } from '@designspec/core'

export function formatIssuesJson(issues: Issue[]): string {
  return `${JSON.stringify({ issues }, null, 2)}\n`
}
