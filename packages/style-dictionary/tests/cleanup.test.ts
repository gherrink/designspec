import type { Ir } from '@designspec/core'
/**
 * Integration test — `styleDictionaryEmitter` cleanup (D6-20 full directory
 * rewrite).
 *
 * `<sourceDir>` is documented as wholly emitter-owned. Each non-dryRun emit
 * runs `fs.rm(<sourceDir>, { recursive, force })` followed by
 * `fs.mkdir(<sourceDir>, { recursive })` so:
 *   - Stale files from a previous emit (collections no longer in the IR) are
 *     deleted.
 *   - User-parked files in `<sourceDir>` are deleted (the directory is NOT
 *     a place for user-authored content per D6-20 / T-06-06-01).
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
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-cleanup-test-'))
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

/** IR with TWO collections (color + spacing) — used to verify Run-1→Run-2 cleanup. */
function makeTwoCollectionIr(): Ir {
  return {
    source: { fileId: 'tc', fileName: 'TC', fileVersion: '1', pulledAt: '2026-05-10T00:00:00Z', designspecVersion: '0.1.0' },
    tokens: [
      ...multiModeTokens.tokens,
      {
        id: 'col-spacing',
        name: 'spacing',
        modes: [{ id: 'mode-default', name: 'Default' }],
        variables: [{ id: 'tok-sp', name: 'spacing.md', type: 'FLOAT', values: { 'mode-default': { kind: 'literal', value: 8 } } }],
      },
    ],
    components: [],
  } satisfies Ir
}

describe('styleDictionaryEmitter — cleanup (D6-20 full directory rewrite)', () => {
  it('test 1 — Run 1 (color+spacing) → Run 2 (color only) removes spacing/ files', async () => {
    const buildDir = path.join(tmpDir, 'dist')
    const sourceDir = path.join(tmpDir, 'source')
    const sdConfig = materializeConfig(buildDir)
    const emitter = styleDictionaryEmitter({ sdConfig, sourceDir })
    const { logger } = silentLogger()

    // Run 1: both collections.
    await emitter.emit(makeTwoCollectionIr(), { log: logger, outDir: tmpDir, dryRun: false })
    expect(fs.existsSync(path.join(sourceDir, 'spacing/Default.json'))).toBe(true)
    expect(fs.existsSync(path.join(sourceDir, 'color/Light.json'))).toBe(true)

    // Run 2: only color.
    await emitter.emit(multiModeTokens, { log: logger, outDir: tmpDir, dryRun: false })
    expect(fs.existsSync(path.join(sourceDir, 'spacing/Default.json'))).toBe(false)
    expect(fs.existsSync(path.join(sourceDir, 'color/Light.json'))).toBe(true)
  })

  it('test 2 — user-parked file in <sourceDir> IS deleted (directory wholly emitter-owned per D6-20)', async () => {
    const buildDir = path.join(tmpDir, 'dist')
    const sourceDir = path.join(tmpDir, 'source')
    fs.mkdirSync(sourceDir, { recursive: true })
    const userFile = path.join(sourceDir, 'my-notes.txt')
    fs.writeFileSync(userFile, 'I should be deleted by the cleanup step')

    const sdConfig = materializeConfig(buildDir)
    const emitter = styleDictionaryEmitter({ sdConfig, sourceDir })
    const { logger } = silentLogger()
    await emitter.emit(multiModeTokens, { log: logger, outDir: tmpDir, dryRun: false })
    expect(fs.existsSync(userFile)).toBe(false)
  })
})
