/**
 * Unit tests for `runChecks` — covers the per-check error isolation
 * (Phase 7 WR-05 fix) added so a single buggy check no longer crashes
 * the entire `validate` command.
 *
 * The composer wraps each check in `safeCheck(name, fn, ir)`. On throw,
 * the wrapper returns one `severity: 'error'`, `source: 'validate'` Issue
 * naming the offending check; the composer continues to the next check.
 * `validate` then reports the partial issue list to the user.
 */
import type { Ir, Issue } from '@designspec/core'
import { describe, expect, it, vi } from 'vitest'
import { runChecks } from './index.js'
import * as namingMod from './namingConvention.js'
import * as slotMod from './slotWithoutPreferredComponents.js'

function emptyIr(): Ir {
  return {
    source: {
      kind: 'figma',
      fileId: 'F-TEST',
      pulledAt: '2026-01-01T00:00:00.000Z',
      designspecVersion: '0.6.0',
    } as unknown as Ir['source'],
    components: [],
    tokens: [],
  } as Ir
}

describe('runChecks — per-check error isolation (WR-05 fix)', () => {
  it('returns empty Issue[] when both checks succeed and IR is empty', () => {
    const issues = runChecks(emptyIr())
    expect(issues).toEqual([])
  })

  it('captures a thrown Error from namingConvention as a single error-severity Issue and still runs the next check', () => {
    const spy = vi.spyOn(namingMod, 'namingConvention').mockImplementation(() => {
      throw new Error('TypeError: cannot read property foo of undefined')
    })
    try {
      const issues: Issue[] = runChecks(emptyIr())
      // Exactly one Issue from the failed namingConvention; zero from
      // slotWithoutPreferredComponents (empty IR is well-formed for it).
      const failures = issues.filter(i => i.message.includes('validate check'))
      expect(failures).toHaveLength(1)
      const f = failures[0]!
      expect(f.severity).toBe('error')
      expect(f.source).toBe('validate')
      expect(f.message).toContain('namingConvention')
      expect(f.message).toContain('cannot read property foo')
    }
    finally {
      spy.mockRestore()
    }
  })

  it('captures a non-Error throw from a check (string) without crashing the composer', () => {
    const spy = vi.spyOn(slotMod, 'slotWithoutPreferredComponents').mockImplementation(() => {
      // The safeCheck wrapper coerces non-Error throws to strings via
      // String(err); this verifies that branch.
      // eslint-disable-next-line no-throw-literal
      throw 'bare string'
    })
    try {
      const issues = runChecks(emptyIr())
      const failures = issues.filter(i => i.message.includes('validate check'))
      expect(failures).toHaveLength(1)
      expect(failures[0]!.message).toContain('slotWithoutPreferredComponents')
      expect(failures[0]!.message).toContain('bare string')
    }
    finally {
      spy.mockRestore()
    }
  })

  it('continues to the next check when an earlier one throws (BOTH failures captured)', () => {
    const spyA = vi.spyOn(namingMod, 'namingConvention').mockImplementation(() => {
      throw new Error('A failed')
    })
    const spyB = vi.spyOn(slotMod, 'slotWithoutPreferredComponents').mockImplementation(() => {
      throw new Error('B failed')
    })
    try {
      const issues = runChecks(emptyIr())
      expect(issues).toHaveLength(2)
      expect(issues[0]!.message).toContain('namingConvention')
      expect(issues[1]!.message).toContain('slotWithoutPreferredComponents')
      // Both stamped error/validate per the safeCheck contract.
      for (const i of issues) {
        expect(i.severity).toBe('error')
        expect(i.source).toBe('validate')
      }
    }
    finally {
      spyA.mockRestore()
      spyB.mockRestore()
    }
  })
})
