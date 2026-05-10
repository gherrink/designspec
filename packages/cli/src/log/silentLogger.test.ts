/**
 * `silentLogger` (production) test (Plan 07-05 Task 2).
 *
 * Verifies the production no-op Logger returns undefined from every method
 * (matches the inner-logger contract used by `runValidate` when `--json`
 * is passed).
 */
import { describe, expect, it } from 'vitest'
import { silentLogger } from './silentLogger.js'

describe('silentLogger (production)', () => {
  it('returns a Logger whose methods do not throw and return undefined', () => {
    const log = silentLogger()
    expect(log.debug('x')).toBeUndefined()
    expect(log.info('x', { k: 'v' })).toBeUndefined()
    expect(log.warn('x')).toBeUndefined()
    expect(log.error('x')).toBeUndefined()
  })
})
