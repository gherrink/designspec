/**
 * Public-surface smoke test — guards against barrel re-export bugs.
 * Mirrors `packages/figma/tests/public-surface.test.ts` per D5-23.
 *
 * What this catches:
 *   - A sub-barrel using `import + export` instead of `export ... from`.
 *   - A name accidentally dropped from the top-level barrel (D5-02 drift).
 *   - A name typo in the barrel that compiles but resolves to undefined.
 *   - The Phase 1 placeholder export sneaking back in (D5-23 ensures it's gone).
 *
 * What this does NOT catch:
 *   - Wrong VALUES at runtime — the unit + integration tests under tests/
 *     cover behavior (writer, cleanup, dryrun, roundtrip, determinism, etc.).
 */
import type { MdxEmitterOptions } from '../src/index.ts'
import { describe, expect, it } from 'vitest'
import * as mdx from '../src/index.js'

// Compile-time assertion: every D5-02 type re-export resolves to a non-`never`
// type at the top-level barrel. Drop `MdxEmitterOptions` from `src/index.ts`
// (or any module it re-exports through) and this tuple fails `pnpm typecheck`
// with TS2305 — exactly the regression class the file header above promises
// to catch.
//
// Count check: D5-02 lists 1 type-only export — MdxEmitterOptions.
type _AssertTypeExports = [MdxEmitterOptions]
type _Touch = _AssertTypeExports[number] extends never ? never : true
const _assertTypes: _Touch = true
void _assertTypes

const expectedRuntimeNames = [
  'mdxEmitter',
] as const

describe('@designspec/mdx — public surface (D5-23)', () => {
  for (const name of expectedRuntimeNames) {
    it(`exports ${name} as a defined runtime value`, () => {
      expect((mdx as Record<string, unknown>)[name]).toBeDefined()
    })
  }

  it('exports exactly 1 runtime name', () => {
    expect(expectedRuntimeNames).toHaveLength(1)
    expect(Object.keys(mdx)).toHaveLength(1)
  })

  it('mdxEmitter is a callable factory', () => {
    expect(typeof mdx.mdxEmitter).toBe('function')
  })

  it('mdxEmitter() returns an Emitter-shaped object with name: "mdx"', () => {
    const emitter = mdx.mdxEmitter({})
    expect(emitter.name).toBe('mdx')
    expect(typeof emitter.emit).toBe('function')
  })

  it('placeholder export from Phase 1 is GONE (D5-03)', () => {
    expect((mdx as Record<string, unknown>).__designspec_mdx_placeholder).toBeUndefined()
  })

  it('parseBody helper is NOT exported (D8.5-17, test-only)', () => {
    // The Phase 08.5 round-trip parser helper lives at tests/helpers/parse-body.ts
    // and MUST NOT leak through src/index.ts. The toHaveLength(1) count check
    // above is the primary lock; this assertion guards against the specific
    // test-only-name leak and surfaces a clearer failure message if drift occurs.
    expect((mdx as Record<string, unknown>).parseBody).toBeUndefined()
  })
})
