/**
 * Integration test — `styleDictionaryEmitter` determinism (D6-12).
 *
 * Two `emit()` runs against the SAME IR MUST produce byte-identical SD source
 * JSON files (`Buffer.equals` comparison). SD's CSS output is NOT byte-compared
 * because SD's own pipeline emits a comment header containing a build timestamp
 * — that's downstream of Phase 6's responsibility.
 *
 * ESM-safe `__dirname` reconstruction (this repo is `type: module`).
 */
// ── ESM-safe __dirname prelude (MUST be the FIRST imports of this file).
import { Buffer } from 'node:buffer'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { styleDictionaryEmitter } from '../src/emitter.js'
import { mapTokens } from '../src/source-builder/mapTokens.js'
import { stripForEmit } from '../src/source-builder/strip.js'
import { multiModeTokens } from './fixtures/ir/multi-mode-tokens.js'
import { silentLogger } from './helpers/silentLogger.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

let tmp1: string
let tmp2: string

beforeEach(() => {
  tmp1 = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-det-1-'))
  tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-det-2-'))
})
afterEach(() => {
  fs.rmSync(tmp1, { recursive: true, force: true })
  fs.rmSync(tmp2, { recursive: true, force: true })
})

function materializeConfig(into: string, buildDir: string, sourceDir: string): string {
  const cjs = fs.readFileSync(path.resolve(__dirname, 'fixtures/sd-config/valid.cjs'), 'utf8')
  const out = path.join(into, 'cfg.cjs')
  fs.writeFileSync(out, cjs.replace(/__SOURCE_DIR__/g, sourceDir).replace(/__BUILD_DIR__/g, buildDir))
  return out
}

describe('styleDictionaryEmitter — determinism (D6-12)', () => {
  it('test 1 — mapTokens() byte-identical across two calls on same input', () => {
    const stripped = stripForEmit(multiModeTokens)
    const r1 = mapTokens(stripped)
    const r2 = mapTokens(stripped)
    expect(r1.files.length).toBe(r2.files.length)
    for (let i = 0; i < r1.files.length; i++) {
      const a = JSON.stringify(r1.files[i]!.content, null, 2)
      const b = JSON.stringify(r2.files[i]!.content, null, 2)
      expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true)
    }
  })

  it('test 2 — emit() into two separate temp dirs produces byte-identical source JSON files', async () => {
    const sourceDir1 = path.join(tmp1, 'source')
    const sourceDir2 = path.join(tmp2, 'source')
    const sdConfig1 = materializeConfig(tmp1, path.join(tmp1, 'dist'), sourceDir1)
    const sdConfig2 = materializeConfig(tmp2, path.join(tmp2, 'dist'), sourceDir2)
    const e1 = styleDictionaryEmitter({ sdConfig: sdConfig1, sourceDir: sourceDir1 })
    const e2 = styleDictionaryEmitter({ sdConfig: sdConfig2, sourceDir: sourceDir2 })
    const { logger: l1 } = silentLogger()
    const { logger: l2 } = silentLogger()
    await e1.emit(multiModeTokens, { log: l1, outDir: tmp1, dryRun: false })
    await e2.emit(multiModeTokens, { log: l2, outDir: tmp2, dryRun: false })

    for (const rel of ['color/Light.json', 'color/Dark.json']) {
      const buf1 = fs.readFileSync(path.join(sourceDir1, rel))
      const buf2 = fs.readFileSync(path.join(sourceDir2, rel))
      expect(buf1.equals(buf2)).toBe(true)
    }
  })
})
