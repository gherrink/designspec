/**
 * `createTmpProject` — temp-dir scaffolder for Plan 07-07 e2e tests
 * (D7-29, RESEARCH Pitfalls 4 + 7).
 *
 * Creates a writable temp directory with:
 *   - a `designspec.config.ts` (template or override) wired to a fake source
 *     that reads a committed Figma JSON snapshot (Pitfall 4 — hermetic; no
 *     live Figma API calls)
 *   - `node_modules/designspec` and `node_modules/@designspec/{core,figma,
 *     mdx,style-dictionary}` symlinks to the workspace's package dirs so jiti
 *     can resolve `import { defineConfig } from 'designspec'` in the user
 *     config (Pitfall 4 mitigation)
 *   - `process.env.TMP_PROJECT_SNAPSHOT` set to the absolute snapshot path —
 *     read by the fixture template at SourceAdapter `pull()` time
 *   - `.git/` marker so `loadConfig`'s walk-up boundary stops here
 *   - optional stub `style-dictionary.config.cjs` (so the SD emitter does NOT
 *     throw `SdConfigMissingError` during e2e tests that don't override it)
 *
 * Side effect: `process.chdir(dir)` is set so `loadConfig` walks up from the
 * temp dir AND so `init`'s `process.cwd()` resolves to the temp dir.
 *
 * Per Pitfall 7: tests MUST call `cleanup()` in `afterEach` to restore cwd
 * and unset the env var. Cleanup is best-effort (Windows may hold file
 * handles); the test runner tolerates leftover dirs in `os.tmpdir()`.
 */
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

/** packages/cli/tests/__fixtures__/ */
const FIXTURES_DIR = path.resolve(__dirname, '../__fixtures__')
/** packages/cli/ — the workspace's `designspec` package source root. */
const CLI_PACKAGE_DIR = path.resolve(__dirname, '../..')
/** packages/ — sibling @designspec/* package dirs live here. */
const PACKAGES_DIR = path.resolve(CLI_PACKAGE_DIR, '..')
/** packages/cli/tests/__fixtures__/designspec.config.template.ts */
const CONFIG_TEMPLATE_PATH = path.join(FIXTURES_DIR, 'designspec.config.template.ts')

export interface TmpProjectOptions {
  /**
   * Filename inside `__fixtures__/` (e.g. `'figma-snapshot.json'`). The
   * absolute path is exposed via `TMP_PROJECT_SNAPSHOT` so the fixture
   * config template can read it at SourceAdapter `pull()` time.
   */
  snapshotName: string
  /**
   * Optional override for the `designspec.config.ts` content. When set,
   * this string is written verbatim to `<dir>/designspec.config.ts`.
   * When undefined, the fixture template at `__fixtures__/designspec.config.template.ts`
   * is copied.
   */
  configContent?: string
  /**
   * When `true`, NO `designspec.config.ts` is written. Use this for tests
   * that exercise `runCli(['init'])` — init refuses to overwrite existing
   * files and tests need a clean slate. The caller can write a config
   * after `runCli(['init'])` returns.
   */
  bare?: boolean
  /**
   * When `false`, NO `style-dictionary.config.cjs` stub is written. Use this
   * when the test wants the SD emitter to fail with `SdConfigMissingError`
   * (e.g. partial-failure scenario). Default `true` — write a minimal stub.
   */
  scaffoldSdConfig?: boolean
}

export interface TmpProject {
  /** Absolute path to the temp directory (mkdtempSync result). */
  dir: string
  /** `process.cwd()` at the time `createTmpProject` was called. */
  origCwd: string
  /** Absolute path to the snapshot JSON inside `__fixtures__/`. */
  snapshotPath: string
  /**
   * Updates `process.env.TMP_PROJECT_SNAPSHOT` to a different snapshot file.
   * Used by Tests 3 and 4 to swap fixtures between two consecutive `pull`s.
   * Returns the absolute path of the new snapshot.
   */
  swapSnapshot: (newSnapshotName: string) => string
  /**
   * Restores cwd, unsets the env var, and removes the temp dir.
   * Idempotent — safe to call from `afterEach` even if the test threw.
   */
  cleanup: () => void
}

function symlinkDir(target: string, link: string): void {
  // Junction is the right type for absolute Windows symlinks targeting dirs;
  // 'dir' is the right type on POSIX. Per Node's docs, `'junction'` is the
  // safe cross-platform choice for absolute targets.
  const linkType = process.platform === 'win32' ? 'junction' : 'dir'
  fs.symlinkSync(target, link, linkType)
}

/**
 * Minimal SD config stub written by default. An empty array is a VALID SD
 * config (no platforms = no output) — exercises the SD emitter's
 * full pipeline (resolveConfig → mapTokens → fs.rm/mkdir/writeFile → invoke
 * with empty config) without requiring a real platform setup.
 */
const STUB_SD_CONFIG_CJS = `module.exports = []\n`

export function createTmpProject(opts: TmpProjectOptions): TmpProject {
  const origCwd = process.cwd()

  // mkdtempSync with realpath so symlinks resolve correctly on macOS
  // (os.tmpdir() returns /var/folders/... which is itself a symlink to
  // /private/var/folders/...; jiti's resolution following the realpath
  // would otherwise miss the node_modules we install).
  const rawDir = fs.mkdtempSync(path.join(os.tmpdir(), 'designspec-e2e-'))
  const dir = fs.realpathSync(rawDir)

  // .git marker so loadConfig's walk-up boundary stops here (Plan 07-02
  // Test 12 verifies this contract).
  fs.mkdirSync(path.join(dir, '.git'))

  // Resolve and verify the snapshot exists upfront — better to fail at
  // tmpProject construction than at SourceAdapter.pull() time.
  const snapshotPath = path.join(FIXTURES_DIR, opts.snapshotName)
  if (!fs.existsSync(snapshotPath)) {
    throw new Error(`createTmpProject: snapshot not found at ${snapshotPath}`)
  }

  // Write designspec.config.ts unless `bare: true`.
  if (!opts.bare) {
    const configContent = opts.configContent
      ?? fs.readFileSync(CONFIG_TEMPLATE_PATH, 'utf8')
    fs.writeFileSync(path.join(dir, 'designspec.config.ts'), configContent, 'utf8')
  }

  // Stub style-dictionary.config.cjs unless explicitly disabled.
  if (opts.scaffoldSdConfig !== false) {
    fs.writeFileSync(
      path.join(dir, 'style-dictionary.config.cjs'),
      STUB_SD_CONFIG_CJS,
      'utf8',
    )
  }

  // Symlink the workspace's `designspec` (CLI) and the four `@designspec/*`
  // packages into <dir>/node_modules so jiti can resolve them from inside
  // the temp project. Pitfall 4 mitigation.
  const nmDir = path.join(dir, 'node_modules')
  fs.mkdirSync(nmDir)
  symlinkDir(CLI_PACKAGE_DIR, path.join(nmDir, 'designspec'))

  const designspecScopeDir = path.join(nmDir, '@designspec')
  fs.mkdirSync(designspecScopeDir)
  for (const pkgName of ['core', 'figma', 'mdx', 'style-dictionary']) {
    symlinkDir(
      path.join(PACKAGES_DIR, pkgName),
      path.join(designspecScopeDir, pkgName),
    )
  }

  // Set env var for the fixture template's SourceAdapter.pull() to read.
  process.env.TMP_PROJECT_SNAPSHOT = snapshotPath

  // chdir so loadConfig walks up from the temp dir AND init/runPull see
  // process.cwd() === dir. Pitfall 7 mitigation: cleanup() restores.
  process.chdir(dir)

  let cleanedUp = false

  return {
    dir,
    origCwd,
    snapshotPath,
    swapSnapshot(newSnapshotName: string): string {
      const newPath = path.join(FIXTURES_DIR, newSnapshotName)
      if (!fs.existsSync(newPath)) {
        throw new Error(`swapSnapshot: snapshot not found at ${newPath}`)
      }
      process.env.TMP_PROJECT_SNAPSHOT = newPath
      return newPath
    },
    cleanup: () => {
      if (cleanedUp)
        return
      cleanedUp = true
      try {
        process.chdir(origCwd)
      }
      catch {
        // origCwd may have been removed by another test; fall back to
        // the workspace root so subsequent tests have a valid cwd.
        process.chdir(PACKAGES_DIR)
      }
      delete process.env.TMP_PROJECT_SNAPSHOT
      try {
        fs.rmSync(dir, { recursive: true, force: true })
      }
      catch {
        // best-effort cleanup; Windows may hold file handles
      }
    },
  }
}
