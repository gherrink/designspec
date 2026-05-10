/**
 * `LoggerWithCapture` unit tests (Plan 07-04 Task 3, Tests 31a-31g).
 *
 * Verifies forwarding semantics and capture-shape per D7-17:
 *   - debug is forwarded but NOT captured
 *   - info/warn/error are forwarded AND captured as Omit<Issue, 'source'>
 *   - meta is coerced to IssueLocation via the whitelist; arbitrary meta
 *     fields do NOT leak into the captured record
 *   - Multiple calls accumulate in order
 */
import { describe, expect, it } from 'vitest'
import { silentLogger } from '../../tests/helpers/silentLogger.js'
import { LoggerWithCapture } from './loggerCapture.js'

describe('loggerWithCapture (D7-17)', () => {
  it('test 31a — debug is forwarded but NOT captured', () => {
    const inner = silentLogger()
    const wrapper = new LoggerWithCapture(inner.logger)
    wrapper.debug('chatty')
    expect(inner.captured).toHaveLength(1)
    expect(inner.captured[0]?.severity).toBe('debug')
    // Captured into the OUTER buffer? No — debug is excluded.
    expect(wrapper.captured).toHaveLength(0)
  })

  it('test 31b — info forwards AND pushes one record { severity: info, message }', () => {
    const inner = silentLogger()
    const wrapper = new LoggerWithCapture(inner.logger)
    wrapper.info('hello')
    expect(inner.captured).toHaveLength(1)
    expect(wrapper.captured).toHaveLength(1)
    expect(wrapper.captured[0]).toEqual({ severity: 'info', message: 'hello' })
  })

  it('test 31c — warn with valid IssueLocation meta captures location', () => {
    const inner = silentLogger()
    const wrapper = new LoggerWithCapture(inner.logger)
    wrapper.warn('msg', { componentName: 'Button', figmaNodeId: '1:1' })
    expect(wrapper.captured).toHaveLength(1)
    expect(wrapper.captured[0]).toEqual({
      severity: 'warn',
      message: 'msg',
      location: { componentName: 'Button', figmaNodeId: '1:1' },
    })
  })

  it('test 31d — error with tokenName meta captures location.tokenName', () => {
    const inner = silentLogger()
    const wrapper = new LoggerWithCapture(inner.logger)
    wrapper.error('msg', { tokenName: 'color.primary' })
    expect(wrapper.captured[0]).toEqual({
      severity: 'error',
      message: 'msg',
      location: { tokenName: 'color.primary' },
    })
  })

  it('test 31e — extra meta fields beyond the whitelist are stripped', () => {
    const inner = silentLogger()
    const wrapper = new LoggerWithCapture(inner.logger)
    wrapper.warn('msg', {
      componentName: 'A',
      // Whitelisted — passes through.
      slotName: 'children',
      // Not whitelisted — must NOT leak.
      extraDebugInfo: 'sensitive',
      figmaUrl: 'https://example.com',
      authToken: 'secret-leakage',
    })
    expect(wrapper.captured[0]).toEqual({
      severity: 'warn',
      message: 'msg',
      location: { componentName: 'A', slotName: 'children' },
    })
    // Defense-in-depth assertion (Logger.ts:13-16 + D4-30 + D7-17): the
    // captured record contains no trace of the non-whitelisted fields.
    const serialized = JSON.stringify(wrapper.captured[0])
    expect(serialized).not.toContain('extraDebugInfo')
    expect(serialized).not.toContain('sensitive')
    expect(serialized).not.toContain('authToken')
    expect(serialized).not.toContain('secret-leakage')
    expect(serialized).not.toContain('figmaUrl')
  })

  it('test 31f — undefined or location-empty meta produces no location field', () => {
    const inner = silentLogger()
    const wrapper = new LoggerWithCapture(inner.logger)
    wrapper.info('a')
    wrapper.info('b', { unrelated: 'value' })
    expect(wrapper.captured).toHaveLength(2)
    expect(wrapper.captured[0]).toEqual({ severity: 'info', message: 'a' })
    expect(wrapper.captured[1]).toEqual({ severity: 'info', message: 'b' })
    expect('location' in wrapper.captured[0]!).toBe(false)
    expect('location' in wrapper.captured[1]!).toBe(false)
  })

  it('test 31g — multiple calls accumulate in order', () => {
    const inner = silentLogger()
    const wrapper = new LoggerWithCapture(inner.logger)
    wrapper.warn('a')
    wrapper.error('b')
    wrapper.info('c')
    expect(wrapper.captured).toHaveLength(3)
    expect(wrapper.captured[0]?.severity).toBe('warn')
    expect(wrapper.captured[0]?.message).toBe('a')
    expect(wrapper.captured[1]?.severity).toBe('error')
    expect(wrapper.captured[1]?.message).toBe('b')
    expect(wrapper.captured[2]?.severity).toBe('info')
    expect(wrapper.captured[2]?.message).toBe('c')
  })
})
