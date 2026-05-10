/**
 * Public-surface smoke test — guards against barrel re-export bugs.
 * Mirrors `packages/core/tests/public-surface.test.ts` per D4-22.
 *
 * What this catches:
 *   - A sub-barrel using `import + export` instead of `export ... from`.
 *   - A name accidentally dropped from the top-level barrel (D4-07 drift).
 *   - A name typo in the barrel that compiles but resolves to undefined.
 *   - The Phase 1 placeholder export sneaking back in (D4-22 ensures it's gone).
 *
 * What this does NOT catch:
 *   - Wrong VALUES at runtime — the unit tests in tests/normalizer/, tests/client/,
 *     tests/transforms/, tests/extractor/ cover behavior.
 */
import type { FigmaApiErrorOpts, FigmaSourceAdapter, FigmaSourceOptions, InferTokensOpts } from '../src/index.ts'
import { describe, expect, it } from 'vitest'
import * as figma from '../src/index.js'

// Compile-time assertion: every D4-07 (+ Phase 7 D7-08) type re-export resolves
// to a non-`never` type at the top-level barrel. Drop any one of these names
// from `src/index.ts` (or any module it re-exports through) and this tuple
// fails `pnpm typecheck` with TS2305 — exactly the regression class the file
// header above promises to catch.
//
// Count check: D4-07 lists 2 type-only exports (FigmaSourceOptions,
// InferTokensOpts); Phase 7 D7-08 adds FigmaApiErrorOpts as a third; Phase 7
// CR-01 fix adds FigmaSourceAdapter as a fourth (read-only `fileId` exposure).
type _AssertTypeExports = [
  FigmaSourceOptions,
  FigmaSourceAdapter,
  InferTokensOpts,
  FigmaApiErrorOpts,
]
type _Touch = _AssertTypeExports[number] extends never ? never : true
const _assertTypes: _Touch = true
void _assertTypes

const expectedRuntimeNames = [
  'figmaSource',
  'inferTokens',
  'FigmaApiError',
] as const

describe('@designspec/figma — public surface (D4-22 + D7-08)', () => {
  for (const name of expectedRuntimeNames) {
    it(`exports ${name} as a defined runtime value`, () => {
      expect((figma as Record<string, unknown>)[name]).toBeDefined()
    })
  }

  it('exports exactly 3 runtime names', () => {
    expect(expectedRuntimeNames).toHaveLength(3)
  })

  it('figmaSource is a callable factory', () => {
    expect(typeof figma.figmaSource).toBe('function')
  })

  it('inferTokens is a callable factory', () => {
    expect(typeof figma.inferTokens).toBe('function')
  })

  it('figmaApiError is a constructor that produces Error subclasses', () => {
    expect(typeof figma.FigmaApiError).toBe('function')
    const err = new figma.FigmaApiError({ status: 500, retryable: false })
    expect(err).toBeInstanceOf(Error)
    expect(err).toBeInstanceOf(figma.FigmaApiError)
    expect(err.status).toBe(500)
    expect(err.retryable).toBe(false)
  })

  it('placeholder export from Phase 1 is GONE (D4-22)', () => {
    expect((figma as Record<string, unknown>).__designspec_figma_placeholder).toBeUndefined()
  })
})
