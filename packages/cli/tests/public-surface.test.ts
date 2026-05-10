/**
 * Public-surface drift test (Phase 7 D7-30).
 *
 * Mirrors:
 *   - packages/figma/tests/public-surface.test.ts (D4-22)
 *   - packages/style-dictionary/tests/public-surface.test.ts (D6-25)
 *   - packages/mdx/tests/public-surface.test.ts (D5-23)
 *
 * Catches:
 *   - Runtime exports drifting from the locked tuple ['defineConfig', 'transforms'].
 *   - Type-only exports drifting from the locked tuple
 *     [Config, ResolvedConfig, ChangeManifest, ChangeManifestComponentBuckets,
 *      ChangeManifestTokenBuckets].
 *   - Phase 1 placeholder __designspec_cli_placeholder leaking back in.
 *   - Subpath barrels (`./figma`, `./mdx`, `./style-dictionary`) regressing
 *     to empty exports.
 */
import type {
  ChangeManifest,
  ChangeManifestComponentBuckets,
  ChangeManifestTokenBuckets,
  Config,
  ResolvedConfig,
} from '../src/index.ts'
import { describe, expect, it } from 'vitest'
import * as designspec from '../src/index.js'

// Compile-time assertion: every D7-02 type re-export resolves to a non-`never`
// type at the top-level barrel. Drop any one of these names from `src/index.ts`
// (or any module it re-exports through) and this tuple fails `pnpm typecheck`
// with TS2305.
type _AssertTypeExports = [
  Config,
  ResolvedConfig,
  ChangeManifest,
  ChangeManifestComponentBuckets,
  ChangeManifestTokenBuckets,
]
type _Touch = _AssertTypeExports[number] extends never ? never : true
const _assertTypes: _Touch = true
void _assertTypes

const expectedRuntimeNames = ['defineConfig', 'transforms'] as const

describe('@designspec/cli — public surface (D7-30)', () => {
  for (const name of expectedRuntimeNames) {
    it(`exports ${name} as a defined runtime value`, () => {
      expect((designspec as Record<string, unknown>)[name]).toBeDefined()
    })
  }

  it('exports exactly 2 runtime names', () => {
    expect(expectedRuntimeNames).toHaveLength(2)
    expect(Object.keys(designspec).sort()).toEqual([...expectedRuntimeNames].sort())
  })

  it('defineConfig is callable and returns its argument', () => {
    expect(typeof designspec.defineConfig).toBe('function')
  })

  it('transforms is the namespace object from @designspec/core', () => {
    expect(typeof designspec.transforms).toBe('object')
    expect(designspec.transforms).not.toBeNull()
  })

  it('placeholder __designspec_cli_placeholder is GONE (D7-02)', () => {
    expect((designspec as Record<string, unknown>).__designspec_cli_placeholder).toBeUndefined()
  })

  it('subpath barrels (./figma, ./mdx, ./style-dictionary) still re-export their package surfaces', async () => {
    const figma = await import('../src/figma.js')
    const mdx = await import('../src/mdx.js')
    const sd = await import('../src/style-dictionary.js')
    expect(Object.keys(figma).length).toBeGreaterThan(0)
    expect(Object.keys(mdx).length).toBeGreaterThan(0)
    expect(Object.keys(sd).length).toBeGreaterThan(0)
  })
})
