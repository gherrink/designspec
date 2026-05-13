/**
 * End-to-end integration tests for ROADMAP success criteria #1, #2, #3, #4,
 * #6 PLUS the partial-failure scenario (Plan 07-07 Task 2).
 *
 * These tests are the FIRST place the CLI is exercised through the full
 * `init → pull → validate` loop with real `mdxEmitter` + `styleDictionaryEmitter`
 * reaching disk. Hermetic: every Figma response is read from a committed
 * JSON snapshot under `__fixtures__/`, never the live API (CON-testing-strategy).
 *
 * Each test uses `createTmpProject` (Task 1) for the isolated workspace,
 * `runCli` (Plan 01) for the in-process commander invocation, and the four
 * committed fixtures (`figma-snapshot.json`, `figma-snapshot-modified.json`,
 * `figma-snapshot-removed.json`, `figma-broken.json`) for the IR.
 *
 * ROADMAP coverage map:
 *   - criterion #1 (init && pull happy path)        → "init && pull happy path"
 *   - criterion #2 (determinism)                    → "determinism"
 *   - criterion #3 (localized diff + manifest)      → "localized diff"
 *   - criterion #4 (removal flow)                   → "removal flow"
 *   - criterion #6 (validate broken with --json)    → "validate broken"
 *   - REQ-cli-commands partial-failure (criterion 6) → "partial failure"
 */
import type { ChangeManifest } from '../src/manifest/schema.js'
import type { TmpProject } from './helpers/tmpProject.js'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { consoleLogger } from '@designspec/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { filterLogger } from '../src/log/filterLogger.js'
import { runCli } from './helpers/runCli.js'
import { createTmpProject } from './helpers/tmpProject.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

let project: TmpProject | undefined

afterEach(() => {
  project?.cleanup()
  project = undefined
})

function readManifest(dir: string): ChangeManifest {
  const text = fs.readFileSync(path.join(dir, '.designspec', 'last-pull.json'), 'utf8')
  return JSON.parse(text) as ChangeManifest
}

function listMdx(specsDir: string): string[] {
  if (!fs.existsSync(specsDir))
    return []
  return fs.readdirSync(specsDir).filter(f => f.endsWith('.mdx')).sort()
}

function readMdx(specsDir: string, name: string): string {
  return fs.readFileSync(path.join(specsDir, name), 'utf8')
}

describe('e2e: init && pull happy path (criterion #1)', () => {
  it('init writes 3 files, then pull (against fixture-source) produces ≥3 component MDX + non-empty SD source', async () => {
    // bare + scaffoldSdConfig: false → tmpProject leaves the dir empty of
    // both config files so init can write its full 3-file set without
    // hitting the per-file overwrite refusal.
    project = createTmpProject({
      snapshotName: 'figma-snapshot.json',
      bare: true,
      scaffoldSdConfig: false,
    })

    // 1. designspec init — scaffolds the canonical 3 user-facing files.
    // Phase 8.1 D-27: vitest pipes stdin so init runs in non-TTY mode; the
    // new flow REQUIRES the three flags. quick-260513-l2q raised the
    // required set to a QUAD with `--file-id <id|url>` — pass a placeholder
    // id; the e2e config gets overwritten with the fixture template below
    // anyway, so the literal in the scaffolded config does not affect this
    // test's assertions.
    const initRes = await runCli([
      'init',
      '--source-for-file',
      'plugin',
      '--source-for-variables',
      'plugin',
      '--commit-artifacts',
      'no',
      '--file-id',
      'TEST_FILE_ID_PLACEHOLDER',
    ])
    expect(initRes.exitCode).toBe(0)
    expect(fs.existsSync(path.join(project.dir, 'designspec.config.ts'))).toBe(true)
    expect(fs.existsSync(path.join(project.dir, 'style-dictionary.config.cjs'))).toBe(true)
    expect(fs.existsSync(path.join(project.dir, 'AGENT.md'))).toBe(true)

    // The init-scaffolded designspec.config.ts wires figmaSource (live API).
    // For a hermetic e2e pull we overwrite it with the fixture-source template
    // (which reads TMP_PROJECT_SNAPSHOT and resolves to the fake adapter).
    const fixtureTemplate = fs.readFileSync(
      path.resolve(__dirname, '__fixtures__', 'designspec.config.template.ts'),
      'utf8',
    )
    fs.writeFileSync(path.join(project.dir, 'designspec.config.ts'), fixtureTemplate, 'utf8')

    // 2. designspec pull — runs source → pipeline → mdxEmitter + SD emitter.
    const pullRes = await runCli(['pull'])
    expect(pullRes.exitCode).toBe(0)

    // ≥3 component MDX files at outDir/specs (v0.7 layout: .designspec/specs/).
    const specsDir = path.join(project.dir, '.designspec', 'specs')
    const mdxFiles = listMdx(specsDir)
    expect(mdxFiles.length).toBeGreaterThanOrEqual(3)
    expect(mdxFiles).toContain('button.mdx')
    expect(mdxFiles).toContain('card.mdx')
    expect(mdxFiles).toContain('modal.mdx')

    // Non-empty SD source dir at .designspec/tokens/source (the new SD emitter
    // default — sibling subtree of specs/, structurally disjoint).
    const sdSourceDir = path.join(project.dir, '.designspec', 'tokens', 'source')
    expect(fs.existsSync(sdSourceDir)).toBe(true)
    // mapTokens writes one file per (collection, mode) pair; our fixture has
    // 1 collection × 1 mode → exactly 1 JSON file under <collection>/<mode>.json.
    const sdJsonFiles = fs.readdirSync(sdSourceDir, { recursive: true, withFileTypes: true })
      .filter(d => d.isFile() && d.name.endsWith('.json'))
    expect(sdJsonFiles.length).toBeGreaterThanOrEqual(1)

    // last-pull.json is written.
    expect(fs.existsSync(path.join(project.dir, '.designspec', 'last-pull.json'))).toBe(true)
    const manifest = readManifest(project.dir)
    expect(manifest.schemaVersion).toBe(1)
    // First run → all 3 components in `added`.
    expect(manifest.components.added.sort()).toEqual(['Button', 'Card', 'Modal'])
  })
})

describe('e2e: determinism (criterion #2)', () => {
  it('two consecutive pulls produce byte-identical files (and manifest excluding pulledAt)', async () => {
    project = createTmpProject({ snapshotName: 'figma-snapshot.json' })

    // First pull (baseline).
    const first = await runCli(['pull'])
    expect(first.exitCode).toBe(0)

    const specsDir = path.join(project.dir, '.designspec', 'specs')
    const sdDir = path.join(project.dir, '.designspec', 'tokens', 'source')

    const firstMdx: Record<string, string> = {}
    for (const f of listMdx(specsDir))
      firstMdx[f] = readMdx(specsDir, f)
    const firstSd: Record<string, string> = {}
    for (const dirent of fs.readdirSync(sdDir, { recursive: true, withFileTypes: true })) {
      if (dirent.isFile() && dirent.name.endsWith('.json')) {
        // Build the relative path under sdDir for keying. Vitest types report
        // `dirent.parentPath` since Node 20; fall back to `path` when absent.
        const parent = (dirent as fs.Dirent & { parentPath?: string }).parentPath ?? sdDir
        const rel = path.relative(sdDir, path.join(parent, dirent.name))
        firstSd[rel] = fs.readFileSync(path.join(parent, dirent.name), 'utf8')
      }
    }
    const firstManifest = readManifest(project.dir)

    // Second pull — same fixture, same env.
    const second = await runCli(['pull'])
    expect(second.exitCode).toBe(0)

    for (const [name, content] of Object.entries(firstMdx)) {
      expect(readMdx(specsDir, name)).toBe(content)
    }
    for (const [rel, content] of Object.entries(firstSd)) {
      expect(fs.readFileSync(path.join(sdDir, rel), 'utf8')).toBe(content)
    }

    // After determinism, second run produces no diff buckets — by design,
    // bucket lists DIFFER between runs (first = "everything added", second
    // = "nothing changed"). The byte-identity contract applies to MDX/SD
    // source files (asserted above), not to the manifest's bucket lists.
    const secondManifest = readManifest(project.dir)
    expect(secondManifest.components.added).toEqual([])
    expect(secondManifest.components.removed).toEqual([])
    expect(secondManifest.components.modified).toEqual([])
    expect(secondManifest.components.renamed).toEqual([])
    expect(secondManifest.tokens.added).toEqual([])
    expect(secondManifest.tokens.removed).toEqual([])
    expect(secondManifest.tokens.modified).toEqual([])
    expect(secondManifest.tokens.renamed).toEqual([])
    // pulledAt is the only timestamp; everything ELSE is deterministic.
    expect(secondManifest.schemaVersion).toBe(firstManifest.schemaVersion)
    expect(secondManifest.source).toEqual(firstManifest.source)
    expect(secondManifest.issues).toEqual(firstManifest.issues)
  })
})

describe('e2e: localized diff (criterion #3)', () => {
  it('changing one component → only that component appears in components.modified; other MDX byte-identical', async () => {
    project = createTmpProject({ snapshotName: 'figma-snapshot.json' })

    // Baseline pull.
    const first = await runCli(['pull'])
    expect(first.exitCode).toBe(0)

    const specsDir = path.join(project.dir, '.designspec', 'specs')
    const baselineButton = readMdx(specsDir, 'button.mdx')
    const baselineCard = readMdx(specsDir, 'card.mdx')
    const baselineModal = readMdx(specsDir, 'modal.mdx')

    // Swap to the modified fixture and pull again.
    project.swapSnapshot('figma-snapshot-modified.json')
    const second = await runCli(['pull'])
    expect(second.exitCode).toBe(0)

    const manifest = readManifest(project.dir)
    expect(manifest.components.modified).toEqual(['Card'])
    expect(manifest.components.added).toEqual([])
    expect(manifest.components.removed).toEqual([])
    expect(manifest.components.renamed).toEqual([])

    // Card MDX changed; Button + Modal byte-identical.
    expect(readMdx(specsDir, 'card.mdx')).not.toBe(baselineCard)
    expect(readMdx(specsDir, 'button.mdx')).toBe(baselineButton)
    expect(readMdx(specsDir, 'modal.mdx')).toBe(baselineModal)
  })
})

describe('e2e: removal flow (criterion #4)', () => {
  it('removing one component → MDX file deleted AND component listed in components.removed', async () => {
    project = createTmpProject({ snapshotName: 'figma-snapshot.json' })

    // Baseline pull.
    const first = await runCli(['pull'])
    expect(first.exitCode).toBe(0)
    const specsDir = path.join(project.dir, '.designspec', 'specs')
    expect(listMdx(specsDir)).toContain('card.mdx')

    // Swap to the removed-Card fixture and pull again.
    project.swapSnapshot('figma-snapshot-removed.json')
    const second = await runCli(['pull'])
    expect(second.exitCode).toBe(0)

    const manifest = readManifest(project.dir)
    expect(manifest.components.removed).toEqual(['Card'])
    expect(manifest.components.added).toEqual([])
    expect(manifest.components.modified).toEqual([])
    expect(manifest.components.renamed).toEqual([])

    // Card MDX deleted; Button + Modal remain.
    const remaining = listMdx(specsDir)
    expect(remaining).not.toContain('card.mdx')
    expect(remaining).toContain('button.mdx')
    expect(remaining).toContain('modal.mdx')
  })
})

describe('e2e: validate broken (criterion #6)', () => {
  it('runCli([validate, --json]) on a broken fixture → parseable { issues: Issue[] } with hygiene warns', async () => {
    project = createTmpProject({ snapshotName: 'figma-broken.json' })

    const res = await runCli(['validate', '--json'])
    // Broken fixture has only WARN-severity issues (naming + slot-without-preferred);
    // exit 0 per validate's exit policy (warns are non-blocking).
    expect(res.exitCode).toBe(0)

    const parsed = JSON.parse(res.stdout) as { issues: Array<{ severity: string, source: string, message: string }> }
    expect(Array.isArray(parsed.issues)).toBe(true)
    expect(parsed.issues.length).toBeGreaterThanOrEqual(2)

    // Every issue from this broken fixture is a validate-side hygiene check
    // (naming or slot-without-preferred). No transform/source/emitter issues
    // because the IR is structurally valid — only convention-violating.
    expect(parsed.issues.every(i => i.source === 'validate')).toBe(true)
    expect(parsed.issues.every(i => i.severity === 'warn')).toBe(true)

    // At least one of each hygiene check fires.
    const hasNamingIssue = parsed.issues.some(i =>
      /PascalCase|dot\.path/.test(i.message),
    )
    const hasSlotIssue = parsed.issues.some(i =>
      /preferredComponents/.test(i.message),
    )
    expect(hasNamingIssue).toBe(true)
    expect(hasSlotIssue).toBe(true)
  })
})

describe('e2e: partial failure', () => {
  it('sD config missing → exit 7, MDX still produced, manifest still written with issues', async () => {
    // Custom config: SD emitter points at a non-existent .cjs config so
    // resolveConfig throws SdConfigMissingError. mdxEmitter still runs.
    const customConfig = `// Custom partial-failure fixture config.
import type { Ir, SourceAdapter } from '@designspec/core'
import * as fs from 'node:fs'
import process from 'node:process'
import { defineConfig } from 'designspec'
import { mdxEmitter } from 'designspec/mdx'
import { styleDictionaryEmitter } from 'designspec/style-dictionary'

const fixtureSource: SourceAdapter = {
  name: 'figma',
  async pull() {
    const snapshotPath = process.env.TMP_PROJECT_SNAPSHOT
    if (!snapshotPath) throw new Error('TMP_PROJECT_SNAPSHOT not set')
    return JSON.parse(fs.readFileSync(snapshotPath, 'utf8')) as Ir
  },
}

export default defineConfig({
  source: fixtureSource,
  pipeline: [],
  emitters: [
    mdxEmitter({}),
    styleDictionaryEmitter({
      sdConfig: './missing.cjs',
    }),
  ],
  outDir: './.designspec',
})
`
    project = createTmpProject({
      snapshotName: 'figma-snapshot.json',
      configContent: customConfig,
      scaffoldSdConfig: false,
    })

    const res = await runCli(['pull'])
    // SD throws SdConfigMissingError → mapped to exit 7 (emitter).
    expect(res.exitCode).toBe(7)

    // MDX emitter ran successfully — files exist under v0.7 specs/ subdir.
    const specsDir = path.join(project.dir, '.designspec', 'specs')
    const mdxFiles = listMdx(specsDir)
    expect(mdxFiles).toContain('button.mdx')
    expect(mdxFiles).toContain('card.mdx')
    expect(mdxFiles).toContain('modal.mdx')

    // Manifest is the change record, not the build output → still written
    // even when an emitter failed (Plan 04 D7-19 + REQ-change-manifest).
    expect(fs.existsSync(path.join(project.dir, '.designspec', 'last-pull.json'))).toBe(true)
  })
})

/**
 * Regression tests for quick-260511-mlv: verbose mode + clear error
 * messages. The wrapper-level assertions (Tests A/B/C) exercise the
 * filterLogger path directly because the fixture-source bypasses the real
 * Figma client (which is where `logger.debug('GET path', { attempt })`
 * lives). Tests D and E run through the full CLI surface — runCli +
 * createTmpProject — and assert on the user-visible stderr + exit code.
 */
describe('e2e: verbose + clear error messages (260511-mlv)', () => {
  it('test A — designspec pull at default level produces no GET /v1/files chatter on stderr', async () => {
    project = createTmpProject({ snapshotName: 'figma-snapshot.json' })

    const res = await runCli(['pull'])
    expect(res.exitCode).toBe(0)
    // The fake source does not call the real Figma client, but assert
    // anyway that the CLI default level does not surface a GET-attempt
    // line on stderr. Together with the wrapper-level test below, this
    // pins both ends of the contract.
    expect(res.stderr).not.toMatch(/GET \/v1\/files/)

    // Wrapper-level test: spy on console.debug and confirm that calling
    // .debug on a filterLogger(consoleLogger, { verbose: false }) does
    // NOT reach console.debug.
    const spy = vi.spyOn(console, 'debug').mockImplementation(() => {})
    try {
      const log = filterLogger(consoleLogger, { verbose: false })
      log.debug('GET /v1/files/x', { attempt: 0 })
      expect(spy).not.toHaveBeenCalled()
    }
    finally {
      spy.mockRestore()
    }
  })

  it('test B — designspec validate at default level produces no GET /v1/files chatter on stderr', async () => {
    project = createTmpProject({ snapshotName: 'figma-snapshot.json' })

    const res = await runCli(['validate'])
    expect(res.exitCode).toBe(0)
    expect(res.stderr).not.toMatch(/GET \/v1\/files/)
  })

  it('test C — --verbose restores debug stream (console.debug receives GET /v1/files lines)', () => {
    // Pure wrapper-level test: with verbose:true the filterLogger does NOT
    // drop debug calls. Task 1 proved per-level branching; this test pins
    // the verbose end of the contract in the e2e file so the regression
    // shows up next to the related no-noise assertions.
    const spy = vi.spyOn(console, 'debug').mockImplementation(() => {})
    try {
      const log = filterLogger(consoleLogger, { verbose: true })
      log.debug('GET /v1/files/x', { attempt: 0 })
      expect(spy).toHaveBeenCalledTimes(1)
      expect(spy).toHaveBeenCalledWith('GET /v1/files/x', { attempt: 0 })
    }
    finally {
      spy.mockRestore()
    }
  })

  it('test D — pull against auth-throwing source → exit 2 + clear stderr error', async () => {
    // Inline throwing-source config: the SourceAdapter.pull throws a real
    // FigmaApiError(401) at runtime, exactly as the production figma
    // client would on an invalid token. The exit-code mapper + the
    // structural matcher in printErrorAndMap classify this as auth (2).
    const throwingConfig = `import type { SourceAdapter } from '@designspec/core'
import { defineConfig } from 'designspec'
import { FigmaApiError } from '@designspec/figma'

const throwingSource: SourceAdapter = {
  name: 'figma',
  async pull() {
    throw new FigmaApiError({ status: 401, retryable: false, figmaMessage: 'Unauthorized' })
  },
}

export default defineConfig({
  source: throwingSource,
  pipeline: [],
  emitters: [],
  outDir: './.designspec',
})
`
    project = createTmpProject({
      snapshotName: 'figma-snapshot.json',
      configContent: throwingConfig,
      scaffoldSdConfig: false,
    })

    const res = await runCli(['pull'])
    expect(res.exitCode).toBe(2)
    expect(res.stderr).toMatch(/error: Figma rejected the API token \(401/)
    expect(res.stderr).toMatch(/FIGMA_TOKEN/)
    expect(res.stderr).toMatch(/file_read/)
  })

  it('test E — validate from a project with no designspec.config → exit 5 + clear stderr error', async () => {
    // bare:true leaves the tmp project without any designspec.config.*.
    // loadConfig's walk-up boundary stops at the .git marker inside the
    // tmp dir, so ConfigNotFoundError fires with the tmp-dir path.
    project = createTmpProject({
      snapshotName: 'figma-snapshot.json',
      bare: true,
      scaffoldSdConfig: false,
    })

    const res = await runCli(['validate'])
    expect(res.exitCode).toBe(5)
    expect(res.stderr).toMatch(/error: No designspec\.config/)
    expect(res.stderr).toMatch(/designspec init/)
  })
})
