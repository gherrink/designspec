import { describe, expect, it, vi } from 'vitest'
import { consoleLogger } from '../../src/interfaces/logger.js'

describe('consoleLogger — D2-13 reference impl + RESEARCH.md Open Q2 (two-arg form)', () => {
  it('debug routes to console.debug with two-arg meta when meta is provided', () => {
    const spy = vi.spyOn(console, 'debug').mockImplementation(() => {})
    consoleLogger.debug('msg', { foo: 1 })
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledWith('msg', { foo: 1 })
    spy.mockRestore()
  })

  it('debug omits the second arg entirely when meta is undefined', () => {
    const spy = vi.spyOn(console, 'debug').mockImplementation(() => {})
    consoleLogger.debug('msg')
    expect(spy).toHaveBeenCalledTimes(1)
    // Exactly one positional argument — `console.debug('msg')`, NOT
    // `console.debug('msg', undefined)`. Verifies the if/else branch in
    // logger.ts that gates the second argument.
    expect(spy.mock.calls[0]).toEqual(['msg'])
    spy.mockRestore()
  })

  it('info routes to console.info', () => {
    const spy = vi.spyOn(console, 'info').mockImplementation(() => {})
    consoleLogger.info('hi', { x: 'y' })
    expect(spy).toHaveBeenCalledWith('hi', { x: 'y' })
    spy.mockRestore()
  })

  it('warn routes to console.warn (and NOT to console.error)', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    consoleLogger.warn('careful')
    expect(warnSpy).toHaveBeenCalledWith('careful')
    expect(errorSpy).not.toHaveBeenCalled()
    warnSpy.mockRestore()
    errorSpy.mockRestore()
  })

  it('error routes to console.error', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    consoleLogger.error('bad', { code: 5 })
    expect(spy).toHaveBeenCalledWith('bad', { code: 5 })
    spy.mockRestore()
  })

  it('forwards meta verbatim (no JSON stringification)', () => {
    const spy = vi.spyOn(console, 'info').mockImplementation(() => {})
    const meta = { nested: { value: 42 }, array: [1, 2, 3] }
    consoleLogger.info('msg', meta)
    // The spy receives the same object reference — no stringification.
    expect(spy.mock.calls[0]?.[1]).toBe(meta)
    spy.mockRestore()
  })
})
