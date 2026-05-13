/**
 * Plan 08.1-06 Task 3 — Integration: dist/ artifacts produced + well-formed.
 *
 * Four assertions covering:
 *   1. dist/code.js exists with a reasonable minimum size (sanity guard
 *      against the build script emitting an empty file on a silent error).
 *   2. dist/ui.html is self-contained — inline `<script>` block present,
 *      NO external `<script src=` reference (D-02 Pitfall 5).
 *   3. dist/manifest.json parses; A7-corrected `networkAccess.allowedDomains:
 *      ["none"]`; `reasoning` truthy; `documentAccess: 'dynamic-page'`.
 *   4. dist/code.js is IIFE format — no top-level `import`/`export` lines
 *      (esbuild `bundle:true + format:'iife'` guarantees this; this test
 *      catches build-config regressions where someone flips the format).
 *
 * The build script (scripts/build.mjs) MUST have run before these tests.
 * `pnpm -F @designspec/figma-plugin test` does not chain the build —
 * package.json's `test` script runs vitest only. CI and local dev MUST
 * `pnpm build` first (Pitfall 8: test-build-orchestration).
 */

import { readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const HERE = dirname(fileURLToPath(import.meta.url))
const DIST = join(HERE, '..', 'dist')

describe('plugin-build — dist/ artifacts (D-02, D-04, D-29-A7)', () => {
  it('emits dist/code.js with size > 100 bytes', () => {
    const stats = statSync(join(DIST, 'code.js'))
    expect(stats.isFile()).toBe(true)
    expect(stats.size).toBeGreaterThan(100)
  })

  it('emits dist/ui.html self-contained (inline script, no external src)', () => {
    const html = readFileSync(join(DIST, 'ui.html'), 'utf8')
    expect(html).toMatch(/<script>[\s\S]*<\/script>/)
    expect(html).not.toMatch(/<script\s+src=/i)
  })

  it('emits dist/manifest.json with allowedDomains:["none"] + reasoning + documentAccess:dynamic-page (D-29 + A7)', () => {
    const raw = readFileSync(join(DIST, 'manifest.json'), 'utf8')
    const manifest = JSON.parse(raw) as {
      networkAccess: { allowedDomains: string[], reasoning?: string }
      documentAccess: string
      main: string
      ui: string
    }
    expect(manifest.networkAccess.allowedDomains).toEqual(['none'])
    expect(manifest.networkAccess.reasoning).toBeTruthy()
    expect(manifest.documentAccess).toBe('dynamic-page')
    // Paths MUST be dist-relative (no `dist/` prefix) so the manifest is
    // importable from `dist/` directly and the folder is self-contained.
    expect(manifest.main).toBe('code.js')
    expect(manifest.ui).toBe('ui.html')
  })

  it('emits dist/code.js as an IIFE (no top-level import/export)', () => {
    const code = readFileSync(join(DIST, 'code.js'), 'utf8')
    expect(code).not.toMatch(/^\s*(import|export)\s/m)
  })
})
