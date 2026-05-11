/**
 * `printErrorAndMap` unit tests (quick-260511-mlv Task 1).
 *
 * One test per exit-code category from `mapErrorToExitCode`:
 *   - 2 auth (FigmaApiError 401/403)
 *   - 4 rate-limit (FigmaApiError 429 retryable=false)
 *   - 3 figma-api (other FigmaApiError)
 *   - 5 config (ConfigNotFoundError / ConfigLoadError / ConfigValidationError)
 *   - 6 pipeline (entry.kind === 'pipeline')
 *   - 7 emitter (SdConfigMissingError)
 *   - 1 generic
 *   - 0 success (err === undefined)
 * Plus a cross-realm structural-shape FigmaApiError test (mirrors the
 * two-tier discriminator parity in `exitCode.ts`).
 */
import type { Buffer } from 'node:buffer'
import process from 'node:process'
import { FigmaApiError } from '@designspec/figma'
import { SdConfigMissingError } from '@designspec/style-dictionary'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConfigLoadError, ConfigNotFoundError, ConfigValidationError } from './index.js'
import { printErrorAndMap } from './printError.js'

function captureStderr(): { restore: () => void, output: () => string } {
  const chunks: string[] = []
  const spy = vi.spyOn(process.stderr, 'write').mockImplementation((chunk: unknown) => {
    chunks.push(typeof chunk === 'string' ? chunk : (chunk as Buffer).toString('utf8'))
    return true
  })
  return {
    restore: () => spy.mockRestore(),
    output: () => chunks.join(''),
  }
}

describe('printErrorAndMap', () => {
  let cap: { restore: () => void, output: () => string }

  beforeEach(() => {
    cap = captureStderr()
  })

  afterEach(() => {
    cap.restore()
  })

  it('test 1 — FigmaApiError(401) → 2; stderr names FIGMA_TOKEN and file_read scope', () => {
    const err = new FigmaApiError({ status: 401, retryable: false, figmaMessage: 'Unauthorized' })
    const code = printErrorAndMap(err, {})
    expect(code).toBe(2)
    const out = cap.output()
    expect(out).toMatch(/Figma rejected the API token \(401/)
    expect(out).toMatch(/FIGMA_TOKEN/)
    expect(out).toMatch(/file_read/)
    // Single line + trailing newline.
    expect(out.endsWith('\n')).toBe(true)
  })

  it('test 2 — FigmaApiError(403) → 2; same auth wording', () => {
    const err = new FigmaApiError({ status: 403, retryable: false, figmaMessage: 'Forbidden' })
    const code = printErrorAndMap(err, {})
    expect(code).toBe(2)
    expect(cap.output()).toMatch(/Figma rejected the API token \(403/)
    expect(cap.output()).toMatch(/FIGMA_TOKEN/)
    expect(cap.output()).toMatch(/file_read/)
  })

  it('test 3 — FigmaApiError(429, retryable:false) → 4; rate-limit wording', () => {
    const err = new FigmaApiError({ status: 429, retryable: false, figmaMessage: 'rate limit exhausted after 3 retries' })
    const code = printErrorAndMap(err, {})
    expect(code).toBe(4)
    expect(cap.output()).toMatch(/rate limit exhausted/i)
  })

  it('test 4 — FigmaApiError(500, retryable:true, figmaMessage) → 3; surfaces figmaMessage', () => {
    const err = new FigmaApiError({ status: 500, retryable: true, figmaMessage: 'boom' })
    const code = printErrorAndMap(err, {})
    expect(code).toBe(3)
    expect(cap.output()).toMatch(/Figma API request failed/)
    expect(cap.output()).toMatch(/boom/)
  })

  it('test 5 — ConfigNotFoundError → 5; stderr names path + designspec init', () => {
    const err = new ConfigNotFoundError('/tmp/x')
    const code = printErrorAndMap(err, {})
    expect(code).toBe(5)
    expect(cap.output()).toMatch(/No designspec\.config/)
    expect(cap.output()).toMatch(/\/tmp\/x/)
    expect(cap.output()).toMatch(/designspec init/)
  })

  it('test 6 — ConfigLoadError → 5; stderr names path + cause message', () => {
    const err = new ConfigLoadError('/tmp/c.ts', new Error('parse fail'))
    const code = printErrorAndMap(err, {})
    expect(code).toBe(5)
    expect(cap.output()).toMatch(/Failed to load \/tmp\/c\.ts/)
    expect(cap.output()).toMatch(/parse fail/)
  })

  it('test 7 — ConfigValidationError → 5; stderr names path + cause message', () => {
    const err = new ConfigValidationError('/tmp/c.ts', new Error('Invalid Config: missing source'))
    const code = printErrorAndMap(err, {})
    expect(code).toBe(5)
    expect(cap.output()).toMatch(/Invalid config at \/tmp\/c\.ts/)
    expect(cap.output()).toMatch(/missing source/)
  })

  it('test 8 — kind:pipeline generic error → 6; stderr says Pipeline transform failed', () => {
    const err = new Error('transform threw')
    const code = printErrorAndMap(err, { kind: 'pipeline' })
    expect(code).toBe(6)
    expect(cap.output()).toMatch(/Pipeline transform failed/)
    expect(cap.output()).toMatch(/transform threw/)
  })

  it('test 9 — SdConfigMissingError → 7; stderr names searched path + scaffold hint', () => {
    const err = new SdConfigMissingError({ configPath: '/tmp/x' })
    const code = printErrorAndMap(err, {})
    expect(code).toBe(7)
    expect(cap.output()).toMatch(/Style Dictionary config not found/)
    expect(cap.output()).toMatch(/\/tmp\/x/)
  })

  it('test 10 — generic Error → 1; stderr surfaces err.message verbatim', () => {
    const code = printErrorAndMap(new Error('something else'), {})
    expect(code).toBe(1)
    expect(cap.output()).toMatch(/error: something else/)
  })

  it('test 11 — structural-shape FigmaApiError (not instanceof) → same as Test 1', () => {
    // Cross-realm parity: a plain object carrying the documented public
    // fields MUST be classified identically to a real `instanceof FigmaApiError`.
    const err = Object.assign(new Error('Figma API 401: Unauthorized'), {
      name: 'FigmaApiError',
      status: 401,
      retryable: false,
    })
    const code = printErrorAndMap(err, {})
    expect(code).toBe(2)
    expect(cap.output()).toMatch(/Figma rejected the API token \(401/)
    expect(cap.output()).toMatch(/FIGMA_TOKEN/)
    expect(cap.output()).toMatch(/file_read/)
  })

  it('test 12 — printErrorAndMap(undefined, {}) → 0; stderr is empty', () => {
    const code = printErrorAndMap(undefined, {})
    expect(code).toBe(0)
    expect(cap.output()).toBe('')
  })
})
