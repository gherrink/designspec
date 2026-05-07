import type { EmitResult, Issue, IssueLocation } from '../../src/interfaces/index.js'
import { describe, expect, it } from 'vitest'
import { error, info, warn } from '../../src/interfaces/issue.js'

describe('issue helpers — D2-11 contract', () => {
  it('warn returns { severity, message } when location is omitted', () => {
    expect(warn('a problem')).toEqual({ severity: 'warn', message: 'a problem' })
  })

  it('error returns the location when supplied', () => {
    const loc: IssueLocation = { componentName: 'Button' }
    expect(error('boom', loc)).toEqual({ severity: 'error', message: 'boom', location: loc })
  })

  it('info returns { severity, message }', () => {
    expect(info('hi')).toEqual({ severity: 'info', message: 'hi' })
  })

  it('helpers do NOT include a source field (Phase 3 runner stamps it)', () => {
    expect(warn('x')).not.toHaveProperty('source')
    expect(error('x')).not.toHaveProperty('source')
    expect(info('x')).not.toHaveProperty('source')
  })

  it('cross-subsystem identity — Issue value satisfies EmitResult.issues[number] and TransformContext.report arg shape', () => {
    // The same Issue value flows through every consumer surface (B4 acceptance).
    const issue: Issue = { ...warn('x'), source: 'emitter' }

    // Compile-time slot in EmitResult.issues — if Issue's shape ever drifts
    // away from EmitResult.issues[number], this assignment fails to compile.
    const emit: EmitResult = { written: [], removed: [], issues: [issue] }
    expect(emit.issues[0]).toBe(issue)

    // The same shape, minus source, satisfies TransformContext.report's arg type.
    // (The `Omit<Issue, 'source'>` shape is what `warn(...)` returns directly.)
    const reportArg: Omit<Issue, 'source'> = warn('y', { componentName: 'X' })
    expect(reportArg.severity).toBe('warn')
    expect(reportArg.message).toBe('y')
  })
})
