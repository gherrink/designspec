import type { Logger } from '@designspec/core'
import { describe, expect, it, vi } from 'vitest'
import { FigmaApiError } from '../../src/client/errors.js'
import { retry } from '../../src/client/retry.js'
import { silentLogger } from '../helpers/silentLogger.js'

const SENTINEL_TOKEN = 'sentinel-figma-token-DO-NOT-LEAK'

describe('retry — 429 + 5xx + 4xx semantics (D4-02)', () => {
  it('test 1: succeeds on first 2xx without retrying', async () => {
    let attempts = 0
    const result = await retry<string>(async (_attempt: number) => {
      attempts++
      return { status: 200, result: 'ok' }
    })
    expect(result).toBe('ok')
    expect(attempts).toBe(1)
  })

  it('test 2: 429 with Retry-After: 2 → waits ~2000ms then retries', async () => {
    vi.useFakeTimers()
    let attempts = 0
    const promise = retry<string>(async () => {
      attempts++
      if (attempts === 1)
        return { status: 429, retryAfter: '2' }
      return { status: 200, result: 'ok' }
    })
    await vi.advanceTimersByTimeAsync(2_500)
    const result = await promise
    expect(result).toBe('ok')
    expect(attempts).toBe(2)
    vi.useRealTimers()
  })

  it('test 3: 429 without Retry-After → exp-backoff with full jitter (D4-02 bounds)', async () => {
    vi.useFakeTimers()
    let attempts = 0
    const promise = retry<string>(async () => {
      attempts++
      if (attempts === 1)
        return { status: 429 }
      return { status: 200, result: 'ok' }
    })
    // First-attempt jitter: 0 <= wait <= min(8000, 500 * 2^0) = 500ms
    await vi.advanceTimersByTimeAsync(550)
    const result = await promise
    expect(result).toBe('ok')
    expect(attempts).toBe(2)
    vi.useRealTimers()
  })

  it('test 4: 429 with Retry-After: 120 (>60s ceiling) → throws immediately', async () => {
    let attempts = 0
    await expect(retry<string>(async () => {
      attempts++
      return { status: 429, retryAfter: '120' }
    })).rejects.toThrow(FigmaApiError)
    expect(attempts).toBe(1) // no retry; ceiling exceeded
  })

  it('test 5: 429 exhausted (3 retries all 429) → throws FigmaApiError retryable: false', async () => {
    vi.useFakeTimers()
    let attempts = 0
    const promise = retry<string>(async () => {
      attempts++
      return { status: 429 }
    })
    // Catch the rejection eagerly so the awaited timer-advance does not see an
    // unhandled rejection between microtask flushes.
    let caught: unknown = null
    promise.catch((e: unknown) => {
      caught = e
    })
    // Each retry has up-to-cap jitter; advance generously past all of them.
    await vi.advanceTimersByTimeAsync(40_000)
    // Drain the microtask queue so the catch handler runs before assertions.
    await Promise.resolve()
    expect(caught).toBeInstanceOf(FigmaApiError)
    expect((caught as FigmaApiError).retryable).toBe(false)
    expect((caught as FigmaApiError).status).toBe(429)
    expect(attempts).toBeGreaterThanOrEqual(4) // initial + 3 retries
    vi.useRealTimers()
  })

  it('test 6: 5xx (503) → ONE retry → succeeds on 2nd attempt', async () => {
    vi.useFakeTimers()
    let attempts = 0
    const promise = retry<string>(async () => {
      attempts++
      if (attempts === 1)
        return { status: 503 }
      return { status: 200, result: 'ok' }
    })
    await vi.advanceTimersByTimeAsync(550)
    const result = await promise
    expect(result).toBe('ok')
    expect(attempts).toBe(2)
    vi.useRealTimers()
  })

  it('test 7: 5xx repeated → throws FigmaApiError after the single retry', async () => {
    vi.useFakeTimers()
    let attempts = 0
    const promise = retry<string>(async () => {
      attempts++
      return { status: 503 }
    })
    let caught: unknown = null
    promise.catch((e: unknown) => {
      caught = e
    })
    await vi.advanceTimersByTimeAsync(2_000)
    await Promise.resolve()
    expect(caught).toBeInstanceOf(FigmaApiError)
    expect((caught as FigmaApiError).status).toBe(503)
    expect(attempts).toBe(2) // initial + one 5xx retry
    vi.useRealTimers()
  })

  it('test 8: 401 (non-429 4xx) → throws FigmaApiError IMMEDIATELY, no retry', async () => {
    let attempts = 0
    await expect(retry<string>(async () => {
      attempts++
      return { status: 401, retryAfter: undefined }
    })).rejects.toThrow(FigmaApiError)
    expect(attempts).toBe(1)
  })

  it('test 9a (WR-07): Retry-After "120abc" → trailing garbage rejected; falls through to exp-backoff (NOT 120s)', async () => {
    vi.useFakeTimers()
    let attempts = 0
    const promise = retry<string>(async () => {
      attempts++
      if (attempts === 1)
        return { status: 429, retryAfter: '120abc' }
      return { status: 200, result: 'ok' }
    })
    let caught: unknown = null
    promise.catch((e: unknown) => {
      caught = e
    })
    // If the parser had accepted 120, the helper would either throw
    // (>60s ceiling) on attempt 1 OR sleep 120s. With strict parsing it must
    // fall through to exp-backoff (≤500ms on attempt 0). Advance just past
    // the backoff window and confirm we resolved on attempt 2 — NOT thrown.
    await vi.advanceTimersByTimeAsync(550)
    const result = await promise
    expect(caught).toBeNull()
    expect(result).toBe('ok')
    expect(attempts).toBe(2)
    vi.useRealTimers()
  })

  it('test 9b (WR-07): Retry-After "12.5" → non-integer rejected; falls through to exp-backoff', async () => {
    vi.useFakeTimers()
    let attempts = 0
    const promise = retry<string>(async () => {
      attempts++
      if (attempts === 1)
        return { status: 429, retryAfter: '12.5' }
      return { status: 200, result: 'ok' }
    })
    let caught: unknown = null
    promise.catch((e: unknown) => {
      caught = e
    })
    await vi.advanceTimersByTimeAsync(550)
    const result = await promise
    expect(caught).toBeNull()
    expect(result).toBe('ok')
    expect(attempts).toBe(2)
    vi.useRealTimers()
  })

  it('test 9c (WR-07): Retry-After "NaN" → string-NaN rejected; falls through to exp-backoff', async () => {
    vi.useFakeTimers()
    let attempts = 0
    const promise = retry<string>(async () => {
      attempts++
      if (attempts === 1)
        return { status: 429, retryAfter: 'NaN' }
      return { status: 200, result: 'ok' }
    })
    let caught: unknown = null
    promise.catch((e: unknown) => {
      caught = e
    })
    await vi.advanceTimersByTimeAsync(550)
    const result = await promise
    expect(caught).toBeNull()
    expect(result).toBe('ok')
    expect(attempts).toBe(2)
    vi.useRealTimers()
  })

  it('test 9d (WR-07): Retry-After "  3  " → whitespace tolerated; honored as 3s', async () => {
    vi.useFakeTimers()
    let attempts = 0
    const promise = retry<string>(async () => {
      attempts++
      if (attempts === 1)
        return { status: 429, retryAfter: '  3  ' }
      return { status: 200, result: 'ok' }
    })
    await vi.advanceTimersByTimeAsync(3_500)
    const result = await promise
    expect(result).toBe('ok')
    expect(attempts).toBe(2)
    vi.useRealTimers()
  })

  it('test 10 (security): error never includes the token (D4-30, Logger.ts:13-16)', async () => {
    const cap = silentLogger()
    const logger: Logger = cap.logger
    let caught: unknown = null
    try {
      await retry<string>(async () => ({ status: 401 }), { logger })
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(FigmaApiError)
    // Serialize ALL own properties (incl. non-enumerable like `message`/`stack`).
    const err = caught as FigmaApiError
    const serialized = JSON.stringify(err, Object.getOwnPropertyNames(err))
    expect(serialized.includes(SENTINEL_TOKEN)).toBe(false)
    // Cross-check captured logs do not contain the sentinel.
    const logsJson = JSON.stringify(cap.captured)
    expect(logsJson.includes(SENTINEL_TOKEN)).toBe(false)
  })
})
