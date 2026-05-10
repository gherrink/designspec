/**
 * Tests for `loadConfig` (Plan 07-02, D7-09).
 *
 * TDD origin: written alongside the implementation (RED+GREEN combined per the
 * Plan 07-01 precedent — lefthook's pre-commit `tsc --noEmit` rejects RED-only
 * commits where the test file imports modules the codebase does not yet
 * export).
 *
 * Per Pitfall 7: `cwd` is passed explicitly into `loadConfig` rather than
 * read from `process.cwd()` — the tests construct a fresh `tmpDir` each
 * `beforeEach` so cwd cannot leak between cases.
 *
 * Per Pitfall 4: jiti's `node_modules` resolution walks up from the imported
 * file's path. For valid TS fixtures that `import { defineConfig } from
 * '@designspec/core'`, we **symlink** the fixture into `tmpDir` instead of
 * copying it — Node's NodeNext loader follows symlinks to their realpath,
 * which lives inside the workspace where `@designspec/core` resolves via
 * pnpm's symlinks.
 *
 * Per Pitfall 9 (jiti module cache): each test runs against a unique
 * `tmpDir`/path so the per-path cache is naturally fresh.
 */
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  ConfigLoadError,
  ConfigNotFoundError,
  ConfigValidationError,
} from '../errors/index.js'
import { loadConfig } from './loadConfig.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const FIXTURES_DIR = path.resolve(__dirname, '../../tests/fixtures/configs')

/**
 * Symlink a fixture file from `tests/fixtures/configs/` into `dest` under the
 * given filename. The symlink target is the workspace's real fixture path so
 * jiti's NodeNext-style resolution from the realpath finds `@designspec/core`
 * (Pitfall 4).
 *
 * Returns the absolute path to the symlink (which is the path `loadConfig`
 * will resolve to, NOT the realpath — `loadConfig` reports the symlink path).
 */
function symlinkFixture(name: string, destDir: string, destName = 'designspec.config.ts'): string {
  const target = path.join(FIXTURES_DIR, name)
  const link = path.join(destDir, destName)
  fs.symlinkSync(target, link)
  return link
}

let tmpDir: string

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'designspec-loadConfig-'))
  // Mark tmpDir as the git root so walk-up stops cleanly here (D7-09 step 1).
  fs.mkdirSync(path.join(tmpDir, '.git'))
})

afterEach(() => {
  if (tmpDir && fs.existsSync(tmpDir))
    fs.rmSync(tmpDir, { recursive: true, force: true })
})

describe('loadConfig (D7-09)', () => {
  it('test 1 — throws ConfigNotFoundError when no config file is found in cwd or any ancestor', async () => {
    // tmpDir has only `.git/` — the walk-up sees the git marker and stops.
    await expect(loadConfig({ cwd: tmpDir })).rejects.toBeInstanceOf(ConfigNotFoundError)
    try {
      await loadConfig({ cwd: tmpDir })
      expect.fail('expected ConfigNotFoundError')
    }
    catch (err) {
      expect(err).toBeInstanceOf(ConfigNotFoundError)
      expect((err as ConfigNotFoundError).searchedFrom).toBe(tmpDir)
    }
  })

  it('test 2 — finds designspec.config.ts at cwd (happy path)', async () => {
    const link = symlinkFixture('valid-minimal.config.ts', tmpDir)

    const result = await loadConfig({ cwd: tmpDir })

    expect(result.configPath).toBe(link)
    expect(result.configDir).toBe(tmpDir)
    expect(result.config.source.name).toBe('figma')
    expect(result.config.emitters).toHaveLength(1)
    expect(result.config.pipeline).toHaveLength(1)
  })

  it('test 3 — walks up from a sub-directory and finds the config in an ancestor', async () => {
    symlinkFixture('valid-minimal.config.ts', tmpDir)
    const sub = path.join(tmpDir, 'sub')
    fs.mkdirSync(sub)

    const result = await loadConfig({ cwd: sub })

    expect(result.configPath).toBe(path.join(tmpDir, 'designspec.config.ts'))
    expect(result.configDir).toBe(tmpDir)
  })

  it('test 4 — configOverride: absolute path that does not exist throws ConfigNotFoundError', async () => {
    const missingAbs = path.join(tmpDir, 'does-not-exist', 'cfg.ts')

    await expect(
      loadConfig({ cwd: tmpDir, configOverride: missingAbs }),
    ).rejects.toBeInstanceOf(ConfigNotFoundError)
  })

  it('test 5 — configOverride: relative path resolves against cwd (D7-09 step 1)', async () => {
    const subDir = path.join(tmpDir, 'rel')
    fs.mkdirSync(subDir)
    const link = symlinkFixture('valid-minimal.config.ts', subDir, 'cfg.ts')
    // Sanity check the symlink layout.
    expect(link).toBe(path.join(tmpDir, 'rel', 'cfg.ts'))

    const result = await loadConfig({ cwd: tmpDir, configOverride: 'rel/cfg.ts' })

    expect(result.configPath).toBe(path.resolve(tmpDir, 'rel/cfg.ts'))
    expect(result.configDir).toBe(path.join(tmpDir, 'rel'))
  })

  it('test 6 — jiti.import() rejection wraps in ConfigLoadError carrying configPath + cause', async () => {
    // Write a syntactically-malformed .ts file directly. jiti must fail to
    // parse it; the underlying parser error becomes `cause`.
    const badPath = path.join(tmpDir, 'designspec.config.ts')
    fs.writeFileSync(badPath, 'export default { /* unterminated', 'utf8')

    await expect(loadConfig({ cwd: tmpDir })).rejects.toBeInstanceOf(ConfigLoadError)
    try {
      await loadConfig({ cwd: tmpDir })
      expect.fail('expected ConfigLoadError')
    }
    catch (err) {
      expect(err).toBeInstanceOf(ConfigLoadError)
      expect((err as ConfigLoadError).configPath).toBe(badPath)
      expect((err as ConfigLoadError).cause).toBeDefined()
    }
  })

  it('test 7 — validateConfig throw wraps in ConfigValidationError with configPath set and Invalid Config: cause', async () => {
    // Symlink the deliberately-malformed (missing `source`) fixture.
    const link = symlinkFixture('invalid-missing-source.config.ts', tmpDir)

    await expect(loadConfig({ cwd: tmpDir })).rejects.toBeInstanceOf(ConfigValidationError)
    try {
      await loadConfig({ cwd: tmpDir })
      expect.fail('expected ConfigValidationError')
    }
    catch (err) {
      expect(err).toBeInstanceOf(ConfigValidationError)
      expect((err as ConfigValidationError).configPath).toBe(link)
      // Pitfall 1: validateConfig throws plain Error('Invalid Config: …') —
      // NEVER a ZodError. The cause carries the prettified report.
      expect((err as ConfigValidationError).cause).toBeInstanceOf(Error)
      expect((err as ConfigValidationError).cause.message).toMatch(/^Invalid Config:/)
    }
  })

  it('test 8 — extension priority: .ts wins over .js when both exist at the same level', async () => {
    // Symlink the valid .ts fixture; write a .js sibling that would import a
    // bogus module if loaded. If `.js` were picked, loadConfig would throw
    // ConfigLoadError; instead it should return the .ts result successfully.
    const tsLink = symlinkFixture('valid-minimal.config.ts', tmpDir, 'designspec.config.ts')
    fs.writeFileSync(
      path.join(tmpDir, 'designspec.config.js'),
      'import "module-that-must-not-be-loaded"\nexport default null',
      'utf8',
    )

    const result = await loadConfig({ cwd: tmpDir })

    expect(result.configPath).toBe(tsLink)
    expect(result.configPath.endsWith('.ts')).toBe(true)
  })

  it('test 9 — relative outDir resolves to absolute against configDir (D2-15 invariant)', async () => {
    symlinkFixture('with-relative-outDir.config.ts', tmpDir)

    const { config, configDir } = await loadConfig({ cwd: tmpDir })

    expect(path.isAbsolute(config.outDir)).toBe(true)
    expect(config.outDir).toBe(path.resolve(configDir, 'specs'))
  })

  it('test 10 — missing outDir defaults to configDir (absolute)', async () => {
    symlinkFixture('valid-minimal.config.ts', tmpDir)

    const { config, configDir } = await loadConfig({ cwd: tmpDir })

    expect(path.isAbsolute(config.outDir)).toBe(true)
    expect(config.outDir).toBe(configDir)
  })

  it('test 11 — absolute outDir is preserved unchanged', async () => {
    // Write an inline config with an absolute outDir. Jiti's resolution from
    // tmpDir won't find @designspec/core, so we use a self-contained literal
    // that does not import anything.
    const absOutDir = path.join(tmpDir, '.git', 'absolute-out') // absolute, real path
    const inlineConfig = `
      const fakeIr = { source: { fileId: 'x', fileName: 'x', fileVersion: '1', pulledAt: '2026-05-10T00:00:00.000Z', designspecVersion: '0.0.0' }, tokens: [], components: [] }
      export default {
        source: { name: 'figma', async pull() { return fakeIr } },
        emitters: [{ name: 'mdx', async emit() { return { written: [], removed: [], issues: [] } } }],
        pipeline: [],
        outDir: ${JSON.stringify(absOutDir)},
      }
    `
    fs.writeFileSync(path.join(tmpDir, 'designspec.config.ts'), inlineConfig, 'utf8')

    const { config } = await loadConfig({ cwd: tmpDir })

    expect(config.outDir).toBe(absOutDir)
  })

  it('test 12 — walk-up stops at the .git directory marker and does not escape into ancestors', async () => {
    // Layout:
    //   tmpDir/                       ← outer git root (created in beforeEach)
    //   tmpDir/designspec.config.ts   ← outer config — MUST NOT be reached
    //   tmpDir/inner/.git/            ← inner git root (project boundary)
    //   tmpDir/inner/sub/             ← cwd
    // Walk-up from `tmpDir/inner/sub` must stop at `tmpDir/inner` (its .git
    // marker) WITHOUT ascending to find `tmpDir/designspec.config.ts`.
    symlinkFixture('valid-minimal.config.ts', tmpDir)
    const inner = path.join(tmpDir, 'inner')
    fs.mkdirSync(path.join(inner, '.git'), { recursive: true })
    const innerSub = path.join(inner, 'sub')
    fs.mkdirSync(innerSub)

    await expect(loadConfig({ cwd: innerSub })).rejects.toBeInstanceOf(ConfigNotFoundError)
    try {
      await loadConfig({ cwd: innerSub })
      expect.fail('expected ConfigNotFoundError')
    }
    catch (err) {
      expect(err).toBeInstanceOf(ConfigNotFoundError)
      expect((err as ConfigNotFoundError).searchedFrom).toBe(innerSub)
    }
  })
})
