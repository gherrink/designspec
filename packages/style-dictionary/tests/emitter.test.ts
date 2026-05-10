import type { Ir } from '@designspec/core'
/**
 * Tests for `styleDictionaryEmitter` (D6-17) — full emit-flow integration.
 *
 * Covers:
 *   - Factory shape (Emitter contract).
 *   - Full pipeline: source JSON write + SD CSS invocation.
 *   - Absolute paths in `EmitResult.written`.
 *   - Issue source-tagging (`source: 'emitter'`).
 *   - Empty-IR skip (no SD invocation, empty result).
 *   - Layout-collision: colliding collections excluded from written[], 2 error
 *     Issues raised.
 *
 * ESM-safe `__dirname` + `createRequire` prelude (this repo is `type:
 * module`). Pattern matches `packages/figma/tests/helpers/loadFixture.ts:14-18`
 * and `packages/style-dictionary/tests/runner/resolveConfig.test.ts:12-18`.
 */
// ── ESM-safe __dirname + require prelude (MUST be the FIRST imports of this file).
import * as fs from 'node:fs'
import { createRequire } from 'node:module'
import * as os from 'node:os'
import * as path from 'node:path'

import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { styleDictionaryEmitter } from '../src/emitter.js'
import { emptyIr } from './fixtures/ir/empty-ir.js'
import { multiModeTokens } from './fixtures/ir/multi-mode-tokens.js'
import { silentLogger } from './helpers/silentLogger.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)

let tmpDir: string

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-emitter-test-'))
})
afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

/** Materialize valid.cjs into tmpDir with placeholders rewritten to temp paths. */
function materializeArrayConfig(buildDir: string): string {
  const sourceDir = path.join(tmpDir, 'source')
  const cjsTemplate = fs.readFileSync(
    path.resolve(__dirname, 'fixtures/sd-config/valid.cjs'),
    'utf8',
  )
  const rewritten = cjsTemplate
    .replace(/__SOURCE_DIR__/g, sourceDir)
    .replace(/__BUILD_DIR__/g, buildDir)
  const out = path.join(tmpDir, 'cfg.cjs')
  fs.writeFileSync(out, rewritten)
  // RESEARCH Pitfall 7: invalidate require cache so a second test sees fresh content.
  // ESM-safe form: cache invalidation goes through `createRequire` from
  // `import.meta.url`; the CommonJS `__file` global is not available in ESM.
  try {
    delete require.cache[require.resolve(out)]
  }
  catch {
    // Cache key may not exist yet on first call — non-fatal.
  }
  return out
}

describe('styleDictionaryEmitter (D6-17)', () => {
  it('test 1 — factory returns Emitter-shaped object', () => {
    const emitter = styleDictionaryEmitter({ sdConfig: '/tmp/whatever.cjs' })
    expect(emitter.name).toBe('style-dictionary')
    expect(typeof emitter.emit).toBe('function')
  })

  it('test 2 — full emit flow writes source JSON + SD CSS', async () => {
    const buildDir = path.join(tmpDir, 'dist')
    const sdConfig = materializeArrayConfig(buildDir)
    const sourceDir = path.join(tmpDir, 'source')
    const emitter = styleDictionaryEmitter({ sdConfig, sourceDir })
    const { logger } = silentLogger()
    const result = await emitter.emit(multiModeTokens, { log: logger, outDir: tmpDir, dryRun: false })

    expect(result.written.some(p => p.endsWith(path.join('color', 'Light.json')))).toBe(true)
    expect(result.written.some(p => p.endsWith(path.join('color', 'Dark.json')))).toBe(true)
    expect(result.written.some(p => p.endsWith('tokens.light.css'))).toBe(true)
    expect(result.written.some(p => p.endsWith('tokens.dark.css'))).toBe(true)
  })

  it('test 3 — written paths are absolute', async () => {
    const buildDir = path.join(tmpDir, 'dist')
    const sdConfig = materializeArrayConfig(buildDir)
    const sourceDir = path.join(tmpDir, 'source')
    const emitter = styleDictionaryEmitter({ sdConfig, sourceDir })
    const { logger } = silentLogger()
    const result = await emitter.emit(multiModeTokens, { log: logger, outDir: tmpDir, dryRun: false })
    for (const p of result.written) {
      expect(path.isAbsolute(p)).toBe(true)
    }
  })

  it('test 4 — every Issue carries source: emitter', async () => {
    // Use orphanedAlias fixture — guaranteed to produce at least one Issue.
    const { orphanedAlias } = await import('./fixtures/ir/orphaned-alias.js')
    const buildDir = path.join(tmpDir, 'dist')
    const sdConfig = materializeArrayConfig(buildDir)
    const emitter = styleDictionaryEmitter({ sdConfig, sourceDir: path.join(tmpDir, 'source') })
    const { logger } = silentLogger()
    const result = await emitter.emit(orphanedAlias, { log: logger, outDir: tmpDir, dryRun: false })
    const orphanIssues = result.issues.filter(i => i.message.includes('unknown variable id'))
    expect(orphanIssues.length).toBeGreaterThanOrEqual(1)
    for (const i of orphanIssues) {
      expect(i.source).toBe('emitter')
    }
  })

  it('test 5 — empty IR: no SD invocation, no files', async () => {
    const sdConfig = materializeArrayConfig(path.join(tmpDir, 'dist'))
    const sourceDir = path.join(tmpDir, 'source')
    const emitter = styleDictionaryEmitter({ sdConfig, sourceDir })
    const { logger } = silentLogger()
    const result = await emitter.emit(emptyIr, { log: logger, outDir: tmpDir, dryRun: false })
    expect(result.written).toEqual([])
    expect(result.removed).toEqual([])
    expect(result.issues).toEqual([])
    // sourceDir was created (cleanup ran) but is empty.
    expect(fs.existsSync(sourceDir)).toBe(true)
    expect(fs.readdirSync(sourceDir)).toEqual([])
  })

  it('test 6 — layout collision: both colliding collections excluded from written[], 2 error Issues', async () => {
    // Synthesize an IR where two collections sanitize to the same name
    // ('Color' and 'Color_' both sanitize to 'Color').
    const collidingIr: Ir = {
      source: { fileId: 'x', fileName: 'X', fileVersion: '1', pulledAt: '2026-05-10T00:00:00Z', designspecVersion: '0.1.0' },
      tokens: [
        { id: 'col-a', name: 'Color', modes: [{ id: 'm1', name: 'Default' }], variables: [] },
        { id: 'col-b', name: 'Color_', modes: [{ id: 'm2', name: 'Default' }], variables: [] },
      ],
      components: [],
    }
    const sdConfig = materializeArrayConfig(path.join(tmpDir, 'dist'))
    const emitter = styleDictionaryEmitter({ sdConfig, sourceDir: path.join(tmpDir, 'source') })
    const { logger } = silentLogger()
    const result = await emitter.emit(collidingIr, { log: logger, outDir: tmpDir, dryRun: false })
    const collisionIssues = result.issues.filter(i => i.message.includes('produce sanitized name'))
    expect(collisionIssues).toHaveLength(2)
    for (const issue of collisionIssues) {
      expect(issue.source).toBe('emitter')
    }
    // Neither collection in written[].
    expect(result.written.some(p => p.includes(`${path.sep}Color${path.sep}`))).toBe(false)
  })
})
