/**
 * Round-trip integration test (D6-23 / ROADMAP success criterion #3).
 *
 * Feeds the multi-mode-tokens IR through emit() using a TEMP-MATERIALIZED
 * version of defaultSdConfig (paths rewritten to a tmp dir). Asserts SD
 * produces non-empty tokens.light.css + tokens.dark.css with the expected
 * --color-* custom properties scoped under :root and [data-theme="dark"].
 *
 * The trick: defaultSdConfig has hard-coded relative paths
 * ('.designspec/tokens/source/**\/Light.json' and buildPath:
 * '.designspec/tokens/dist/'). Tests materialize a .cjs config in a temp dir
 * with those paths rewritten to absolute temp-dir paths so we don't pollute
 * the repo.
 */
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defaultSdConfig } from '../src/defaultSdConfig.js'
import { styleDictionaryEmitter } from '../src/emitter.js'
import { multiModeTokens } from './fixtures/ir/multi-mode-tokens.js'
import { silentLogger } from './helpers/silentLogger.js'

let tmpDir: string

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-round-trip-'))
})
afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

/**
 * Materialize defaultSdConfig into a .cjs file with paths rewritten to point
 * at the temp dir. We rebuild the array structurally rather than string-
 * replacing the .ts source because defaultSdConfig is a TS const — we
 * serialize it as JSON, then wrap with `module.exports =`.
 *
 * The `as const` annotation on defaultSdConfig produces readonly literal
 * types. The cast to a writable shape is intentional and bounded — the
 * cloned object is a fresh structure, not a mutation of the exported const.
 */
function materializeDefaultConfig(buildDir: string, sourceDir: string): string {
  const arr = (defaultSdConfig as unknown as Array<{
    usesDtcg: boolean
    log: { warnings: string, verbosity: string }
    source: string[]
    platforms: Record<string, {
      transformGroup: string
      buildPath: string
      files: Array<{ destination: string, format: string, options: { outputReferences: boolean, selector: string } }>
    }>
  }>).map(cfg => ({
    ...cfg,
    // Rewrite glob paths from 'tokens/source/**/<Mode>.json' to absolute.
    // v0.7: source globs now include the `.designspec/` prefix; rewrite the
    // full `.designspec/tokens/source` substring (not just `tokens/source`).
    source: cfg.source.map(s => s.replace('.designspec/tokens/source', sourceDir)),
    platforms: Object.fromEntries(
      Object.entries(cfg.platforms).map(([name, p]) => [name, {
        ...p,
        buildPath: buildDir + path.sep,
      }]),
    ),
  }))

  const cjs = `module.exports = ${JSON.stringify(arr, null, 2)}\n`
  const out = path.join(tmpDir, 'cfg.cjs')
  fs.writeFileSync(out, cjs)
  return out
}

describe('round-trip (D6-23 / ROADMAP #3)', () => {
  it('multi-mode IR + defaultSdConfig → tokens.light.css + tokens.dark.css with correct selectors and custom properties', async () => {
    const buildDir = path.join(tmpDir, 'dist')
    const sourceDir = path.join(tmpDir, 'source')
    const sdConfig = materializeDefaultConfig(buildDir, sourceDir)

    const emitter = styleDictionaryEmitter({ sdConfig, sourceDir })
    const { logger } = silentLogger()
    const result = await emitter.emit(multiModeTokens, { log: logger, outDir: tmpDir, dryRun: false })

    // No errors during emit
    const errors = result.issues.filter(i => i.severity === 'error')
    expect(errors).toEqual([])

    // Both CSS files exist on disk
    const lightCssPath = path.join(buildDir, 'tokens.light.css')
    const darkCssPath = path.join(buildDir, 'tokens.dark.css')
    expect(fs.existsSync(lightCssPath)).toBe(true)
    expect(fs.existsSync(darkCssPath)).toBe(true)

    // Both CSS files appear in EmitResult.written
    expect(result.written.some(p => p.endsWith('tokens.light.css'))).toBe(true)
    expect(result.written.some(p => p.endsWith('tokens.dark.css'))).toBe(true)

    const lightCss = fs.readFileSync(lightCssPath, 'utf8')
    const darkCss = fs.readFileSync(darkCssPath, 'utf8')

    // Light: :root selector + #ffffff bg-primary
    expect(lightCss).toMatch(/:root\s*\{/)
    expect(lightCss).toMatch(/--color-bg-primary:\s*#ffffff/)
    // surface aliases bg-primary → outputReferences: true makes this var(...)
    expect(lightCss).toMatch(/--color-surface:\s*var\(--color-bg-primary\)/)

    // Dark: [data-theme="dark"] selector + #111111 bg-primary
    expect(darkCss).toMatch(/\[data-theme="dark"\]\s*\{/)
    expect(darkCss).toMatch(/--color-bg-primary:\s*#111111/)
    expect(darkCss).toMatch(/--color-surface:\s*var\(--color-bg-primary\)/)
  })
})
