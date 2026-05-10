/**
 * `textFormatter` tests (Plan 07-05 Task 2, Tests 18-23).
 *
 * Tests 18-21: `formatIssueText` shape + location bracket + figmaUrl arrow.
 * Tests 22-23: `formatIssuesText` empty-input + canonical-order grouping.
 */
import type { Issue } from '@designspec/core'
import { describe, expect, it } from 'vitest'
import { formatIssuesText, formatIssueText } from './textFormatter.js'

describe('formatIssueText (D7-16 step 9)', () => {
  it('test 18 — warn issue without location: \'WARN: <message>\'', () => {
    const issue: Issue = { severity: 'warn', message: 'something off', source: 'validate' }
    expect(formatIssueText(issue)).toBe('WARN: something off')
  })

  it('test 19 — error with componentName: \'ERROR: <msg> [Button]\'', () => {
    const issue: Issue = {
      severity: 'error',
      message: 'broke',
      source: 'transform',
      location: { componentName: 'Button' },
    }
    expect(formatIssueText(issue)).toBe('ERROR: broke [Button]')
  })

  it('test 20 — info with componentName + slotName: \'INFO: <msg> [Button.children]\'', () => {
    const issue: Issue = {
      severity: 'info',
      message: 'fyi',
      source: 'validate',
      location: { componentName: 'Button', slotName: 'children' },
    }
    expect(formatIssueText(issue)).toBe('INFO: fyi [Button.children]')
  })

  it('test 21 — warn with figmaUrl ends with \' → <url>\'', () => {
    const issue: Issue = {
      severity: 'warn',
      message: 'check this',
      source: 'validate',
      location: {
        componentName: 'Card',
        figmaNodeId: '1:2',
        figmaUrl: 'https://www.figma.com/file/F1/?node-id=1%3A2',
      },
    }
    const text = formatIssueText(issue)
    expect(text.endsWith(' → https://www.figma.com/file/F1/?node-id=1%3A2')).toBe(true)
    expect(text).toBe('WARN: check this [Card] → https://www.figma.com/file/F1/?node-id=1%3A2')
  })
})

describe('formatIssuesText (canonical order — Pitfall 12)', () => {
  it('test 22 — empty array → empty string', () => {
    expect(formatIssuesText([])).toBe('')
  })

  it('test 23 — issues across source/transform/validate: headers in canonical order source → transform → validate', () => {
    const issues: Issue[] = [
      { severity: 'warn', message: 'b', source: 'transform' },
      { severity: 'warn', message: 'c', source: 'validate' },
      { severity: 'warn', message: 'a', source: 'source' },
    ]
    const out = formatIssuesText(issues)
    // All three headers present.
    expect(out).toContain('== source ==')
    expect(out).toContain('== transform ==')
    expect(out).toContain('== validate ==')
    // Canonical order — `source` BEFORE `transform` BEFORE `validate`.
    const idxSource = out.indexOf('== source ==')
    const idxTransform = out.indexOf('== transform ==')
    const idxValidate = out.indexOf('== validate ==')
    expect(idxSource).toBeLessThan(idxTransform)
    expect(idxTransform).toBeLessThan(idxValidate)
    // Each issue's message rendered.
    expect(out).toContain('WARN: a')
    expect(out).toContain('WARN: b')
    expect(out).toContain('WARN: c')
  })
})
