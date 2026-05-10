/**
 * Unit tests for `mapErrorToExitCode` (D7-20).
 *
 * Verifies the priority hierarchy specified in CON-error-handling +
 * `docs/technical-spec.md:412-421`:
 *
 *   priority 2 — auth         (FigmaApiError 401/403)
 *   priority 3 — figma-api    (FigmaApiError other status)
 *   priority 4 — rate-limit   (FigmaApiError 429 retryable=false / "rate limit exhausted")
 *   priority 5 — config       (CLI-local Config* errors)
 *   priority 6 — IR/transform (entry.kind === 'pipeline' marker; Plan 04 stamps it)
 *   priority 7 — emitter      (SdConfigMissingError | error-severity Issue)
 *   priority 1 — generic      (everything else)
 *   priority 0 — success      (no errors and no error-severity Issues)
 *
 * Phase 7 D7-30 + Phase 4 D4-22 / Phase 6 D6-25: this test asserts on the
 * runtime classes ConfigNotFoundError / ConfigLoadError / ConfigValidationError
 * (CLI-local) plus FigmaApiError / SdConfigMissingError (publicly re-exported
 * from `@designspec/figma` and `@designspec/style-dictionary` respectively, so
 * the CLI mapper's `instanceof` checks bind to the SAME class identity that
 * downstream user code constructs).
 */
import type { Issue } from '@designspec/core'
import { FigmaApiError } from '@designspec/figma'
import { SdConfigMissingError } from '@designspec/style-dictionary'
import { describe, expect, it } from 'vitest'

import { mapErrorToExitCode } from './exitCode.js'
import { ConfigLoadError, ConfigNotFoundError, ConfigValidationError } from './index.js'

describe('mapErrorToExitCode', () => {
  it('returns 0 (success) for empty errors and empty issues', () => {
    expect(mapErrorToExitCode([], [])).toBe(0)
  })

  it('returns 2 (auth) for FigmaApiError 401', () => {
    const err = new FigmaApiError({ status: 401, retryable: false, figmaMessage: 'Unauthorized' })
    expect(mapErrorToExitCode([{ error: err }], [])).toBe(2)
  })

  it('returns 2 (auth) for FigmaApiError 403', () => {
    const err = new FigmaApiError({ status: 403, retryable: false, figmaMessage: 'Forbidden' })
    expect(mapErrorToExitCode([{ error: err }], [])).toBe(2)
  })

  it('returns 3 (figma-api) for FigmaApiError 500', () => {
    const err = new FigmaApiError({ status: 500, retryable: false, figmaMessage: 'Internal Server Error' })
    expect(mapErrorToExitCode([{ error: err }], [])).toBe(3)
  })

  it('returns 4 (rate-limit) for FigmaApiError 429 retryable=false', () => {
    const err = new FigmaApiError({ status: 429, retryable: false, figmaMessage: 'rate limit exhausted after 3 retries' })
    expect(mapErrorToExitCode([{ error: err }], [])).toBe(4)
  })

  it('returns 3 (figma-api) for FigmaApiError 429 retryable=true', () => {
    // 429 with retryable=true means a transient first failure that DID NOT exhaust retries.
    // It should not normally reach the mapper (the FigmaClient would have retried), but if
    // it does we treat it as a generic Figma API error, NOT rate-limit (Phase 4 D4-05).
    const err = new FigmaApiError({ status: 429, retryable: true })
    expect(mapErrorToExitCode([{ error: err }], [])).toBe(3)
  })

  it('returns 5 (config) for ConfigNotFoundError', () => {
    const err = new ConfigNotFoundError('/x/y')
    expect(mapErrorToExitCode([{ error: err }], [])).toBe(5)
  })

  it('returns 5 (config) for ConfigLoadError', () => {
    const err = new ConfigLoadError('/x/y', new Error('parse fail'))
    expect(mapErrorToExitCode([{ error: err }], [])).toBe(5)
  })

  it('returns 5 (config) for ConfigValidationError', () => {
    const err = new ConfigValidationError('/x/y', new Error('Invalid Config: …'))
    expect(mapErrorToExitCode([{ error: err }], [])).toBe(5)
  })

  it('returns 7 (emitter) for SdConfigMissingError', () => {
    const err = new SdConfigMissingError({ configPath: '/x/sd.cjs' })
    expect(mapErrorToExitCode([{ error: err }], [])).toBe(7)
  })

  it('returns 7 (emitter) for error-severity Issue with empty errors', () => {
    const issue: Issue = { severity: 'error', source: 'emitter', message: 'x' }
    expect(mapErrorToExitCode([], [issue])).toBe(7)
  })

  it('returns 0 (success) when allIssues only contains warn-severity', () => {
    const issue: Issue = { severity: 'warn', source: 'emitter', message: 'y' }
    expect(mapErrorToExitCode([], [issue])).toBe(0)
  })

  it('returns 1 (generic) for an unrecognized Error', () => {
    expect(mapErrorToExitCode([{ error: new Error('boom') }], [])).toBe(1)
  })

  it('returns 2 (auth) when FigmaApiError(401) AND SdConfigMissingError both present (max-priority: auth wins)', () => {
    const auth = new FigmaApiError({ status: 401, retryable: false })
    const sd = new SdConfigMissingError({ configPath: '/x/sd.cjs' })
    expect(mapErrorToExitCode([{ error: auth }, { error: sd }], [])).toBe(2)
  })

  it('returns 5 (config) when ConfigValidationError AND SdConfigMissingError both present (config 5 < emitter 7)', () => {
    const cfg = new ConfigValidationError('/x/y', new Error('Invalid Config: missing source'))
    const sd = new SdConfigMissingError({ configPath: '/x/sd.cjs' })
    expect(mapErrorToExitCode([{ error: cfg }, { error: sd }], [])).toBe(5)
  })

  it('discriminates ConfigValidationError via instanceof (single class identity across workspace per D1-04)', () => {
    const err = new ConfigValidationError('/x/y', new Error('Invalid Config'))
    expect(err).toBeInstanceOf(ConfigValidationError)
    expect(err).toBeInstanceOf(Error)
  })
})

/**
 * Co-occurrence matrix (Plan 07-06 Task 2) — extends Plan 01's 16 cases with
 * 6 explicit multi-error scenarios. The shipping mapper math says
 * "max-priority wins" (lowest non-generic number), but Plan 01 only
 * cross-checked it for ONE pair (auth+emitter → 2). This block enumerates
 * the rest of the priority lattice so a future regression that swaps
 * `Math.min` for `Math.max` in `mapErrorToExitCode` is caught immediately.
 *
 * Test 22 covers the issue-severity escalation channel: a generic-only
 * `errors[]` plus an `error`-severity Issue must produce exit 7. Without
 * this case, the issue branch is reachable only when an emitter ALSO
 * threw — masking the contract for emitter-side `EmitResult.issues`
 * reporting (Phase 6 D6-13).
 */
describe('mapErrorToExitCode — co-occurrence', () => {
  // Shared error fixtures (mirror Plan 01's per-test construction so the
  // co-occurrence reasoning is readable in isolation).
  const figmaApi401 = new FigmaApiError({ status: 401, retryable: false, figmaMessage: 'Unauthorized' })
  const figmaApi500 = new FigmaApiError({ status: 500, retryable: false, figmaMessage: 'Server Error' })
  const figmaApi429RateLimit = new FigmaApiError({
    status: 429,
    retryable: false,
    figmaMessage: 'rate limit exhausted after 3 retries',
  })
  const configValidation = new ConfigValidationError('/x/y', new Error('Invalid Config: missing source'))
  const sdMissing = new SdConfigMissingError({ configPath: '/x/sd.cjs' })
  const pipelineErr = new Error('pipeline boom')
  const genericError = new Error('something else')

  it('test 17 — auth + emitter → 2 (auth wins; 2 < 7)', () => {
    expect(mapErrorToExitCode([{ error: figmaApi401 }, { error: sdMissing }], [])).toBe(2)
  })

  it('test 18 — config + emitter → 5 (config wins; 5 < 7)', () => {
    expect(mapErrorToExitCode([{ error: configValidation }, { error: sdMissing }], [])).toBe(5)
  })

  it('test 19 — figma-api + config → 3 (figma-api wins; 3 < 5)', () => {
    expect(mapErrorToExitCode([{ error: configValidation }, { error: figmaApi500 }], [])).toBe(3)
  })

  it('test 20 — ir/transform + emitter → 6 (ir wins; 6 < 7)', () => {
    expect(
      mapErrorToExitCode(
        [{ error: pipelineErr, kind: 'pipeline' }, { error: sdMissing }],
        [],
      ),
    ).toBe(6)
  })

  it('test 21 — rate-limit + config → 4 (rate-limit wins; 4 < 5)', () => {
    expect(mapErrorToExitCode([{ error: figmaApi429RateLimit }, { error: configValidation }], [])).toBe(4)
  })

  it('test 22 — generic-only errors[] + error-severity issue → 7 (issue branch escalates from 1 to 7)', () => {
    const code = mapErrorToExitCode(
      [{ error: genericError }],
      [{ severity: 'error', source: 'emitter', message: 'x' }],
    )
    expect(code).toBe(7)
  })
})
