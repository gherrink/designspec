/**
 * Smoke test (Wave 0 form per D5-03).
 *
 * Phase 1 shipped a placeholder constant (`__designspec_mdx_placeholder`) that
 * this file used to assert against. Phase 5 / Plan 05 ships `mdxEmitter()` and
 * Plan 05 Task 3 replaces THIS FILE with the real shape assertion:
 *   `expect(mdxEmitter({}).name).toBe('mdx')`.
 *
 * Until then, this Wave 0 form keeps the mdx test project exit-code-0 and
 * asserts the import-from-source path is wired (so Wave 1+ TDD plans can
 * `import { ... } from '../src/...'` without a fresh `vitest` configuration
 * regression).
 *
 * Pattern: mirrors packages/figma/tests/smoke.test.ts (the wave-0 form figma
 * used between its scaffold plan and Plan 04-10 barrel rewrite).
 */
import { describe, expect, it } from 'vitest'
import { __designspec_mdx_placeholder } from '../src/index.js'

describe('@designspec/mdx smoke (Wave 0 — D5-03 bridge)', () => {
  it('placeholder still imports — Plan 05 Task 3 replaces this file with the real mdxEmitter() shape assertion', () => {
    expect(__designspec_mdx_placeholder).toBe('phase-1-scaffold')
  })
})
