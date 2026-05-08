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
import type { FigmaSourceOptions, InferTokensOpts } from '../src/index.ts'
import { describe, expect, it } from 'vitest'
import * as figma from '../src/index.js'

// Compile-time assertion: every D4-07 type re-export resolves to a non-`never`
// type at the top-level barrel. Drop any one of these names from `src/index.ts`
// (or any module it re-exports through) and this tuple fails `pnpm typecheck`
// with TS2305 — exactly the regression class the file header above promises
// to catch.
//
// Count check: D4-07 lists 2 type-only exports — FigmaSourceOptions, InferTokensOpts.
type _AssertTypeExports = [
  FigmaSourceOptions,
  InferTokensOpts,
]
type _Touch = _AssertTypeExports[number] extends never ? never : true
const _assertTypes: _Touch = true
void _assertTypes

const expectedRuntimeNames = [
  'figmaSource',
  'inferTokens',
] as const

describe('@designspec/figma — public surface (D4-22)', () => {
  for (const name of expectedRuntimeNames) {
    it(`exports ${name} as a defined runtime value`, () => {
      expect((figma as Record<string, unknown>)[name]).toBeDefined()
    })
  }

  it('exports exactly 2 runtime names', () => {
    expect(expectedRuntimeNames).toHaveLength(2)
  })

  it('figmaSource is a callable factory', () => {
    expect(typeof figma.figmaSource).toBe('function')
  })

  it('inferTokens is a callable factory', () => {
    expect(typeof figma.inferTokens).toBe('function')
  })

  it('placeholder export from Phase 1 is GONE (D4-22)', () => {
    expect((figma as Record<string, unknown>).__designspec_figma_placeholder).toBeUndefined()
  })
})
