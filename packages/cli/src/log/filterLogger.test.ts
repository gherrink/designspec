/**
 * `filterLogger` unit tests (quick-260511-mlv Task 1).
 *
 * Verifies the production-source level-filter helper:
 *   - `verbose: false` (or omitted) drops `.debug` calls.
 *   - `verbose: true` forwards `.debug` verbatim.
 *   - `.info`, `.warn`, `.error` ALWAYS forward verbatim (regardless of
 *     verbose).
 *   - Meta is forwarded byte-equal for the non-debug levels.
 *   - The factory returns a FRESH object on every call (matches the
 *     `silentLogger.ts` pattern; defensive against shared-singleton
 *     mutation).
 */
import type { Logger } from '@designspec/core'
import { describe, expect, it } from 'vitest'
import { filterLogger } from './filterLogger.js'

type CapturedCall = ['debug' | 'info' | 'warn' | 'error', string, Record<string, unknown> | undefined]

function makeRecorder(): { inner: Logger, captured: CapturedCall[] } {
  const captured: CapturedCall[] = []
  const inner: Logger = {
    debug(message, meta) {
      captured.push(['debug', message, meta])
    },
    info(message, meta) {
      captured.push(['info', message, meta])
    },
    warn(message, meta) {
      captured.push(['warn', message, meta])
    },
    error(message, meta) {
      captured.push(['error', message, meta])
    },
  }
  return { inner, captured }
}

describe('filterLogger', () => {
  it('test 1 — verbose:false drops .debug; forwards info/warn/error verbatim', () => {
    const { inner, captured } = makeRecorder()
    const log = filterLogger(inner, { verbose: false })

    log.debug('GET /v1/files/x', { attempt: 0 })
    log.info('Fetching figma', { fileId: 'abc' })
    log.warn('rate limit type=low', { rateLimitType: 'low' })
    log.error('boom', { code: 'X' })

    expect(captured).toEqual([
      ['info', 'Fetching figma', { fileId: 'abc' }],
      ['warn', 'rate limit type=low', { rateLimitType: 'low' }],
      ['error', 'boom', { code: 'X' }],
    ])
  })

  it('test 2 — verbose:true forwards .debug verbatim (meta included)', () => {
    const { inner, captured } = makeRecorder()
    const log = filterLogger(inner, { verbose: true })

    log.debug('GET /v1/files/x', { attempt: 0 })

    expect(captured).toEqual([
      ['debug', 'GET /v1/files/x', { attempt: 0 }],
    ])
  })

  it('test 3 — default (no verbose key) behaves like verbose:false: debug dropped', () => {
    const { inner, captured } = makeRecorder()
    const log = filterLogger(inner, {})

    log.debug('GET /v1/files/x', { attempt: 0 })
    log.info('happy')

    expect(captured).toEqual([
      ['info', 'happy', undefined],
    ])
  })

  it('test 4 — returns a fresh object on each call (no shared mutable state)', () => {
    const { inner } = makeRecorder()
    const a = filterLogger(inner, {})
    const b = filterLogger(inner, {})
    expect(a).not.toBe(b)
    // The methods themselves can be different too — but at minimum the
    // wrapper object identity must differ so callers can't accidentally
    // share state.
  })

  it('test 5 — meta is forwarded verbatim for non-debug levels in both modes', () => {
    const meta = { fileId: 'x', nested: { foo: 'bar' } }
    for (const verbose of [false, true]) {
      const { inner, captured } = makeRecorder()
      const log = filterLogger(inner, { verbose })
      log.info('msg', meta)
      log.warn('msg', meta)
      log.error('msg', meta)
      // The same object reference is forwarded — strictly equal, not just
      // structurally equal.
      expect(captured).toHaveLength(3)
      expect(captured[0]?.[2]).toBe(meta)
      expect(captured[1]?.[2]).toBe(meta)
      expect(captured[2]?.[2]).toBe(meta)
    }
  })
})
