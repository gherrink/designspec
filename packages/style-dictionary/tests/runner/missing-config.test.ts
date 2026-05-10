/**
 * Tests for `styleDictionaryEmitter` missing-config throw path
 * (D6-14, ROADMAP success criterion #2).
 *
 * The emitter MUST throw `SdConfigMissingError` (not a soft Issue) when the
 * configured `sdConfig` path does not exist, so Phase 7's CLI can map the
 * typed error to exit code 7 (emitter) per `docs/technical-spec.md:419`.
 */
import * as os from 'node:os'
import * as path from 'node:path'

import { describe, expect, it } from 'vitest'

import { styleDictionaryEmitter } from '../../src/emitter.js'
import { SdConfigMissingError } from '../../src/runner/errors.js'
import { emptyIr } from '../fixtures/ir/empty-ir.js'
import { silentLogger } from '../helpers/silentLogger.js'

describe('styleDictionaryEmitter — missing config (D6-14, ROADMAP #2)', () => {
  // Unique per-process path; combined with Date.now to avoid any chance of
  // collision with leftover files from other test runs.
  const missing = path.join(os.tmpdir(), `sd-missing-${Date.now()}-${Math.random().toString(36).slice(2)}.cjs`)

  it('test 1 — emit() rejects with SdConfigMissingError on missing path', async () => {
    const emitter = styleDictionaryEmitter({ sdConfig: missing })
    const { logger } = silentLogger()
    await expect(emitter.emit(emptyIr, { log: logger, outDir: '/tmp', dryRun: false }))
      .rejects
      .toBeInstanceOf(SdConfigMissingError)
  })

  it('test 2 — error message contains absolute path', async () => {
    const emitter = styleDictionaryEmitter({ sdConfig: missing })
    const { logger } = silentLogger()
    await expect(emitter.emit(emptyIr, { log: logger, outDir: '/tmp', dryRun: false }))
      .rejects
      .toThrow(missing)
  })

  it('test 3 — error message contains designspec init hint', async () => {
    const emitter = styleDictionaryEmitter({ sdConfig: missing })
    const { logger } = silentLogger()
    await expect(emitter.emit(emptyIr, { log: logger, outDir: '/tmp', dryRun: false }))
      .rejects
      .toThrow(/designspec init/)
  })

  it('test 4 — error has code SD_CONFIG_NOT_FOUND and configPath fields', async () => {
    const emitter = styleDictionaryEmitter({ sdConfig: missing })
    const { logger } = silentLogger()
    try {
      await emitter.emit(emptyIr, { log: logger, outDir: '/tmp', dryRun: false })
      expect.fail('expected SdConfigMissingError')
    }
    catch (err) {
      expect(err).toBeInstanceOf(SdConfigMissingError)
      const e = err as SdConfigMissingError
      expect(e.code).toBe('SD_CONFIG_NOT_FOUND')
      expect(e.configPath).toBe(path.resolve(missing))
    }
  })
})
