/**
 * Integration test — `styleDictionaryEmitter` dryRun (D6-19).
 *
 * When `ctx.dryRun === true`:
 *   - NO files are written to disk.
 *   - NO SD invocation runs.
 *   - `EmitResult.written` IS populated with planned absolute paths (both
 *     source JSON paths AND SD CSS paths derived from the resolved config).
 *   - Issues are still emitted (e.g. orphaned aliases, collisions).
 *
 * ESM-safe `__dirname` reconstruction (this repo is `type: module`).
 */
// ── ESM-safe __dirname prelude (MUST be the FIRST imports of this file).
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { styleDictionaryEmitter } from '../src/emitter.js'
import { multiModeTokens } from './fixtures/ir/multi-mode-tokens.js'
import { silentLogger } from './helpers/silentLogger.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

let tmpDir: string

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-dryrun-test-'))
})
afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

function materializeConfig(buildDir: string): string {
  const sourceDir = path.join(tmpDir, 'source')
  const cjs = fs.readFileSync(path.resolve(__dirname, 'fixtures/sd-config/valid.cjs'), 'utf8')
  const out = path.join(tmpDir, 'cfg.cjs')
  fs.writeFileSync(out, cjs.replace(/__SOURCE_DIR__/g, sourceDir).replace(/__BUILD_DIR__/g, buildDir))
  return out
}

describe('styleDictionaryEmitter — dryRun (D6-19)', () => {
  it('test 1 — dryRun: no FS writes, no SD invocation, but written[] populated with planned paths', async () => {
    const buildDir = path.join(tmpDir, 'dist')
    const sourceDir = path.join(tmpDir, 'source')
    const sdConfig = materializeConfig(buildDir)
    const emitter = styleDictionaryEmitter({ sdConfig, sourceDir })
    const { logger } = silentLogger()
    const result = await emitter.emit(multiModeTokens, { log: logger, outDir: tmpDir, dryRun: true })

    expect(result.written.length).toBeGreaterThan(0)
    for (const p of result.written) {
      expect(path.isAbsolute(p)).toBe(true)
      // Nothing actually exists on disk under any of the planned paths.
      expect(fs.existsSync(p)).toBe(false)
    }
    // sourceDir itself was NOT created (no fs.mkdir on dryRun).
    expect(fs.existsSync(sourceDir)).toBe(false)
  })

  it('test 2 — dryRun: planned written[] includes both source JSON paths AND SD CSS paths', async () => {
    const buildDir = path.join(tmpDir, 'dist')
    const sourceDir = path.join(tmpDir, 'source')
    const sdConfig = materializeConfig(buildDir)
    const emitter = styleDictionaryEmitter({ sdConfig, sourceDir })
    const { logger } = silentLogger()
    const result = await emitter.emit(multiModeTokens, { log: logger, outDir: tmpDir, dryRun: true })

    expect(result.written.some(p => p.endsWith(path.join('color', 'Light.json')))).toBe(true)
    expect(result.written.some(p => p.endsWith(path.join('color', 'Dark.json')))).toBe(true)
    expect(result.written.some(p => p.endsWith('tokens.light.css'))).toBe(true)
    expect(result.written.some(p => p.endsWith('tokens.dark.css'))).toBe(true)
  })

  it('test 3 — dryRun: Issues are still emitted (e.g. orphaned alias)', async () => {
    const { orphanedAlias } = await import('./fixtures/ir/orphaned-alias.js')
    const sdConfig = materializeConfig(path.join(tmpDir, 'dist'))
    const emitter = styleDictionaryEmitter({ sdConfig, sourceDir: path.join(tmpDir, 'source') })
    const { logger } = silentLogger()
    const result = await emitter.emit(orphanedAlias, { log: logger, outDir: tmpDir, dryRun: true })
    const orphanIssues = result.issues.filter(i => i.message.includes('unknown variable id'))
    expect(orphanIssues.length).toBeGreaterThanOrEqual(1)
  })
})
