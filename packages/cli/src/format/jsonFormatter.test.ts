/**
 * `jsonFormatter` tests (Plan 07-05 Task 2, Tests 24-26).
 *
 * Tests verify the `{ issues: Issue[] }` shape, round-trip equality, and
 * the trailing-newline convention.
 */
import type { Issue } from '@designspec/core'
import { describe, expect, it } from 'vitest'
import { formatIssuesJson } from './jsonFormatter.js'

describe('formatIssuesJson (D7-16 step 8)', () => {
  it('test 24 — empty array: \'{\\n  "issues": []\\n}\\n\'', () => {
    expect(formatIssuesJson([])).toBe('{\n  "issues": []\n}\n')
  })

  it('test 25 — single issue round-trips deep-equal', () => {
    const issue: Issue = {
      severity: 'warn',
      message: 'naming convention',
      source: 'validate',
      location: { componentName: 'badName', figmaNodeId: '1:1' },
    }
    const out = formatIssuesJson([issue])
    const parsed = JSON.parse(out) as { issues: Issue[] }
    expect(parsed.issues).toHaveLength(1)
    expect(parsed.issues[0]).toEqual(issue)
  })

  it('test 26 — output ends with a trailing newline', () => {
    const issue: Issue = { severity: 'info', message: 'hi', source: 'source' }
    const out = formatIssuesJson([issue])
    expect(out.endsWith('\n')).toBe(true)
  })
})
