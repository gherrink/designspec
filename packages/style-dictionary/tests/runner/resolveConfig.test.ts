/**
 * Tests for `SdConfigMissingError` and `resolveConfig` (Plan 06-05, D6-14 + RESEARCH Pitfall 2).
 *
 * Phase 6 Wave 1 TDD — these tests are written BEFORE the implementation files exist (RED gate).
 * Once `errors.ts` and `resolveConfig.ts` ship, all 11 tests must turn GREEN.
 *
 * `__dirname` is constructed via `fileURLToPath(import.meta.url)` to remain ESM-safe.
 */
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { SdConfigMissingError } from '../../src/runner/errors.js'
import { resolveConfig } from '../../src/runner/resolveConfig.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const FIXTURE_DIR = path.resolve(__dirname, '../fixtures/sd-config')

describe('sdConfigMissingError (D6-14)', () => {
  it('test 1 — produces an Error instance with name, code, and configPath set from opts', () => {
    const err = new SdConfigMissingError({ configPath: '/abs/path.cjs' })

    expect(err).toBeInstanceOf(Error)
    expect(err.name).toBe('SdConfigMissingError')
    expect(err.code).toBe('SD_CONFIG_NOT_FOUND')
    expect(err.configPath).toBe('/abs/path.cjs')
  })

  it('test 2 — message contains the absolute config path verbatim', () => {
    const err = new SdConfigMissingError({ configPath: '/abs/path.cjs' })
    expect(err.message).toContain('/abs/path.cjs')
  })

  it('test 3 — message contains the `designspec init` recovery hint', () => {
    const err = new SdConfigMissingError({ configPath: '/abs/path.cjs' })
    expect(err.message).toContain('designspec init')
  })

  it('test 4 — extends Error (instanceof Error is true)', () => {
    const err = new SdConfigMissingError({ configPath: '/abs/path.cjs' })
    expect(err instanceof Error).toBe(true)
  })

  it('test 5 — instanceof SdConfigMissingError narrows to the typed class', () => {
    const err: unknown = new SdConfigMissingError({ configPath: '/abs/path.cjs' })
    expect(err instanceof SdConfigMissingError).toBe(true)
  })
})

describe('resolveConfig (D6-14 + RESEARCH Pitfall 2)', () => {
  let tmpDir: string

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-resolve-test-'))
  })

  afterEach(() => {
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it('test 6 — missing path rejects with SdConfigMissingError', async () => {
    const missing = path.join(os.tmpdir(), `sd-resolve-missing-${Date.now()}-${Math.random().toString(36).slice(2)}.cjs`)
    await expect(resolveConfig(missing)).rejects.toBeInstanceOf(SdConfigMissingError)
  })

  it('test 7 — missing-path error carries the resolved-absolute path on `.configPath`', async () => {
    // Pass a relative path to a non-existent file to verify path.resolve() runs before fs.access.
    const relMissing = path.join('.does-not-exist-dir', `missing-${Date.now()}.cjs`)
    const expectedAbs = path.resolve(relMissing)
    try {
      await resolveConfig(relMissing)
      expect.fail('resolveConfig should have thrown SdConfigMissingError')
    }
    catch (err) {
      expect(err).toBeInstanceOf(SdConfigMissingError)
      expect((err as SdConfigMissingError).configPath).toBe(expectedAbs)
    }
  })

  it('test 8 — `.cjs` returns the loaded module (Array for valid.cjs, Object for single-mode.cjs)', async () => {
    // valid.cjs — array-of-configs fixture (multi-mode SD pattern).
    const arrayFixture = path.join(FIXTURE_DIR, 'valid.cjs')
    const arrayResult = await resolveConfig(arrayFixture)

    expect(Array.isArray(arrayResult)).toBe(true)
    const arr = arrayResult as Array<{ usesDtcg: boolean }>
    expect(arr.length).toBe(2)
    expect(arr[0]!.usesDtcg).toBe(true)

    // single-mode.cjs — single-config fixture exercising the runner's Array.isArray() branching.
    const objectFixture = path.join(FIXTURE_DIR, 'single-mode.cjs')
    const objectResult = await resolveConfig(objectFixture)

    expect(Array.isArray(objectResult)).toBe(false)
    expect(typeof objectResult).toBe('object')
    expect((objectResult as { usesDtcg: boolean }).usesDtcg).toBe(true)
  })

  it('test 9 — `.json` path returns the absolute path STRING (passthrough — SD loads it)', async () => {
    const tmpFile = path.join(tmpDir, 'config.json')
    fs.writeFileSync(tmpFile, JSON.stringify({ usesDtcg: true }))

    const result = await resolveConfig(tmpFile)
    expect(typeof result).toBe('string')
    expect(result).toBe(path.resolve(tmpFile))
  })

  it('test 10 — relative path is resolved to absolute before fs.access (and loads correctly)', async () => {
    const absConfig = path.join(tmpDir, 'cfg.cjs')
    fs.writeFileSync(absConfig, 'module.exports = { usesDtcg: true }')

    const relConfig = path.relative(process.cwd(), absConfig)
    const result = await resolveConfig(relConfig)

    expect(typeof result).toBe('object')
    expect((result as { usesDtcg: boolean }).usesDtcg).toBe(true)
  })

  it('test 11 — same-process repeated `.cjs` loads return reference-equal cached module (RESEARCH Pitfall 7)', async () => {
    // Document the createRequire cache behavior. Tests that mutate fixtures must
    // clear `require.cache[absolutePath]` between iterations; this is a
    // documentation-of-behavior test, not a behavior change.
    const fixture = path.join(FIXTURE_DIR, 'single-mode.cjs')
    const first = await resolveConfig(fixture)
    const second = await resolveConfig(fixture)

    expect(first).toBe(second)
  })

  it('test 12 — `.CJS` (uppercase) extension is treated as `.cjs` (case-insensitive match — WR-04)', async () => {
    // Case-insensitive filesystems (APFS default, NTFS) allow `.CJS`; the
    // extension match must lowercase before comparing so SD's downstream
    // loader does not receive a `.CJS` it cannot parse.
    const tmpFile = path.join(tmpDir, 'config.CJS')
    fs.writeFileSync(tmpFile, 'module.exports = { usesDtcg: true, marker: \'uppercase\' }')

    const result = await resolveConfig(tmpFile)
    expect(typeof result).toBe('object')
    expect((result as { usesDtcg: boolean, marker: string }).usesDtcg).toBe(true)
    expect((result as { usesDtcg: boolean, marker: string }).marker).toBe('uppercase')
  })
})
