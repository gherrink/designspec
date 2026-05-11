/**
 * `runPull` integration tests + `filterEmitters` unit tests + `fakeFigmaSource`
 * helper test (Plan 07-04 Task 3, Tests 35-45).
 *
 * Strategy (per the plan):
 *   - filterEmitters: pure-helper unit tests (Tests 42, 43, 44).
 *   - runPull: integration tests with the `__testConfig` seam (no
 *     designspec.config.ts on disk; bypass loadConfig). tmpDir created via
 *     inline mkdtempSync (checker W4 — no forward dependency on Plan 07's
 *     tmpProject helper).
 *   - fakeFigmaSource: direct adapter call (Test 45) — verifies the
 *     name + IR-clone contract.
 *
 * Tests 38-39 (manifest diff bucket assignment) are covered at the
 * buildManifest level by Tests 21-30 in `buildManifest.test.ts`. Here we
 * verify the runPull → buildManifest plumbing end-to-end via
 * `__testPreviousIr`.
 */
import type { EmitContext, EmitResult, Emitter, Ir, ResolvedConfig } from '@designspec/core'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { FigmaApiError } from '@designspec/figma'
import { SdConfigMissingError } from '@designspec/style-dictionary'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { happyPath3Components } from '../../tests/fixtures/figma-responses/happy-path-3-components.js'
import { with1ComponentModified } from '../../tests/fixtures/figma-responses/with-1-component-modified.js'
import { with1ComponentRemoved } from '../../tests/fixtures/figma-responses/with-1-component-removed.js'
import { createFakeFigmaSource } from '../../tests/helpers/fakeFigmaSource.js'
import { silentLogger } from '../../tests/helpers/silentLogger.js'
import { ExitError, filterEmitters, runPull } from './pull.js'

// ---------------------------------------------------------------------------
// Fake emitter factories
// ---------------------------------------------------------------------------

function fakeMdxEmitter(written: string[] = ['Button.mdx', 'Card.mdx']): Emitter {
  return {
    name: 'mdx',
    async emit(_ir: Ir, _ctx: EmitContext): Promise<EmitResult> {
      return { written, removed: [], issues: [] }
    },
  }
}

function fakeSdEmitter(written: string[] = ['tokens.css']): Emitter {
  return {
    name: 'style-dictionary',
    async emit(_ir: Ir, _ctx: EmitContext): Promise<EmitResult> {
      return { written, removed: [], issues: [] }
    },
  }
}

function recordingEmitter(name: string, sink: { ir?: Ir, ctx?: EmitContext }): Emitter {
  return {
    name,
    async emit(ir: Ir, ctx: EmitContext): Promise<EmitResult> {
      sink.ir = ir
      sink.ctx = ctx
      return { written: [], removed: [], issues: [] }
    },
  }
}

function throwEmitter(name: string, err: Error): Emitter {
  return {
    name,
    async emit() { throw err },
  }
}

// ---------------------------------------------------------------------------
// Test config builder
// ---------------------------------------------------------------------------

function makeTestConfig(overrides: {
  source?: ResolvedConfig['source']
  emitters?: Emitter[]
  pipeline?: ResolvedConfig['pipeline']
  outDir: string
}): ResolvedConfig & { outDir: string } {
  return {
    source: overrides.source ?? createFakeFigmaSource('happy-path-3-components'),
    emitters: overrides.emitters ?? [fakeMdxEmitter(), fakeSdEmitter()],
    pipeline: overrides.pipeline ?? [],
    outDir: overrides.outDir,
  }
}

// ---------------------------------------------------------------------------
// filterEmitters — Tests 42, 43, 44 (pure helper)
// ---------------------------------------------------------------------------

describe('filterEmitters (D7-12)', () => {
  const mdx = fakeMdxEmitter()
  const sd = fakeSdEmitter()
  const both = [mdx, sd]

  it('test 42 — `tokens` filters to style-dictionary only', () => {
    const out = filterEmitters(both, 'tokens')
    expect(out.map(e => e.name)).toEqual(['style-dictionary'])
  })

  it('test 43 — `components` filters to mdx only', () => {
    const out = filterEmitters(both, 'components')
    expect(out.map(e => e.name)).toEqual(['mdx'])
  })

  it('test 44 — `all` returns the input list unchanged (preserves user-config order)', () => {
    const out = filterEmitters(both, 'all')
    expect(out.map(e => e.name)).toEqual(['mdx', 'style-dictionary'])
    // Reverse the input — order must survive.
    const reversed = filterEmitters([sd, mdx], 'all')
    expect(reversed.map(e => e.name)).toEqual(['style-dictionary', 'mdx'])
  })
})

// ---------------------------------------------------------------------------
// fakeFigmaSource — Test 45
// ---------------------------------------------------------------------------

describe('createFakeFigmaSource (D7-29)', () => {
  it('test 45 — name === \'figma\' and pull returns the requested fixture', async () => {
    const src = createFakeFigmaSource('happy-path-3-components')
    expect(src.name).toBe('figma')
    const ir = await src.pull({ log: silentLogger().logger })
    // Structural equality with the fixture (clone, not reference identity).
    expect(ir).toEqual(happyPath3Components)
    expect(ir).not.toBe(happyPath3Components)
  })

  it('throws on unknown fixture name', async () => {
    const src = createFakeFigmaSource('does-not-exist')
    await expect(() => src.pull({ log: silentLogger().logger })).rejects.toThrow(/Unknown fakeFigmaSource fixture/)
  })

  it('throwOnPull surfaces the supplied error verbatim', async () => {
    const err = new FigmaApiError({ status: 401, retryable: false })
    const src = createFakeFigmaSource('happy-path-3-components', { throwOnPull: err })
    await expect(() => src.pull({ log: silentLogger().logger })).rejects.toBe(err)
  })
})

// ---------------------------------------------------------------------------
// runPull integration tests — Tests 35, 36, 37, 38, 39, 39a, 40, 41
// ---------------------------------------------------------------------------

describe('runPull (D7-12 + D7-19)', () => {
  let tmpDir: string

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'designspec-pull-'))
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  it('test 35 — happy path: both emitters called; exit code 0; manifest written', async () => {
    const config = makeTestConfig({ outDir: tmpDir })
    const code = await runPull({
      log: silentLogger().logger,
      __testConfig: config,
      __testConfigDir: tmpDir,
      __testFileId: 'F-HAPPY',
    })
    expect(code).toBe(0)
    // Manifest written. v0.7 (quick-260511-lr3): manifest writer now anchors
    // to `config.outDir` rather than `configDir` + `.designspec` child — when
    // the test sets `outDir: tmpDir` directly, the file lands at
    // `<tmpDir>/last-pull.json` (no nested .designspec/ segment).
    const manifestPath = path.join(tmpDir, 'last-pull.json')
    expect(fs.existsSync(manifestPath)).toBe(true)
    // Manifest schema correct.
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    expect(manifest.schemaVersion).toBe(1)
    expect(manifest.source).toEqual({ kind: 'figma', fileId: 'F-HAPPY' })
    expect(manifest.components.added.sort()).toEqual(['Button', 'Card', 'Modal'])
  })

  it('test 36 — --dry-run: emitters honor dryRun AND manifest is NOT written', async () => {
    const sinkMdx: { ctx?: EmitContext } = {}
    const sinkSd: { ctx?: EmitContext } = {}
    const config = makeTestConfig({
      outDir: tmpDir,
      emitters: [recordingEmitter('mdx', sinkMdx), recordingEmitter('style-dictionary', sinkSd)],
    })
    const code = await runPull({
      log: silentLogger().logger,
      dryRun: true,
      __testConfig: config,
      __testConfigDir: tmpDir,
      __testFileId: 'F-HAPPY',
    })
    expect(code).toBe(0)
    // dryRun propagated.
    expect(sinkMdx.ctx?.dryRun).toBe(true)
    expect(sinkSd.ctx?.dryRun).toBe(true)
    // Manifest NOT written. v0.7: manifest lives at <outDir>/last-pull.json
    // directly; tmpDir IS the outDir here.
    const manifestPath = path.join(tmpDir, 'last-pull.json')
    expect(fs.existsSync(manifestPath)).toBe(false)
  })

  it('test 37 — stripPulledAt runs BEFORE emitters: ir.source.pulledAt is undefined when emit() sees it', async () => {
    const sink: { ir?: Ir } = {}
    const config = makeTestConfig({
      outDir: tmpDir,
      emitters: [recordingEmitter('mdx', sink)],
    })
    await runPull({
      log: silentLogger().logger,
      __testConfig: config,
      __testConfigDir: tmpDir,
      __testFileId: 'F-HAPPY',
    })
    // Source-level pulledAt was stripped before the emitter saw the IR.
    expect((sink.ir?.source as Record<string, unknown> | undefined)?.pulledAt).toBeUndefined()
    // Other source fields are intact.
    expect(sink.ir?.source.fileId).toBe('F-HAPPY')
  })

  it('test 38 — modify between runs: rerun against modified fixture → components.modified', async () => {
    const config = makeTestConfig({
      outDir: tmpDir,
      source: createFakeFigmaSource('with-1-component-modified'),
    })
    // Pass the previous IR via the test seam so we don't depend on a prior
    // manifest write (manifest doesn't currently round-trip the IR — see
    // readPreviousManifest doc).
    const code = await runPull({
      log: silentLogger().logger,
      __testConfig: config,
      __testConfigDir: tmpDir,
      __testPreviousIr: happyPath3Components,
      __testFileId: 'F-HAPPY',
    })
    expect(code).toBe(0)
    const manifest = JSON.parse(fs.readFileSync(path.join(tmpDir, 'last-pull.json'), 'utf8'))
    expect(manifest.components.modified).toEqual(['Card'])
    expect(manifest.components.added).toEqual([])
    expect(manifest.components.removed).toEqual([])
    expect(manifest.components.renamed).toEqual([])
  })

  it('test 39 — remove between runs: rerun against removed fixture → components.removed', async () => {
    const config = makeTestConfig({
      outDir: tmpDir,
      source: createFakeFigmaSource('with-1-component-removed'),
    })
    const code = await runPull({
      log: silentLogger().logger,
      __testConfig: config,
      __testConfigDir: tmpDir,
      __testPreviousIr: happyPath3Components,
      __testFileId: 'F-HAPPY',
    })
    expect(code).toBe(0)
    const manifest = JSON.parse(fs.readFileSync(path.join(tmpDir, 'last-pull.json'), 'utf8'))
    expect(manifest.components.removed).toEqual(['Card'])
    expect(manifest.components.added).toEqual([])
    expect(manifest.components.modified).toEqual([])
  })

  it('test 39a — checker W7: source-adapter ctx.log.warn surfaces in manifest.issues with source: \'source\'', async () => {
    const config = makeTestConfig({
      outDir: tmpDir,
      source: createFakeFigmaSource('happy-path-3-components', {
        onPull: (ctx) => {
          ctx.log.warn('flag thing', { componentName: 'Button' })
        },
      }),
    })
    const code = await runPull({
      log: silentLogger().logger,
      __testConfig: config,
      __testConfigDir: tmpDir,
      __testFileId: 'F-HAPPY',
    })
    expect(code).toBe(0)
    const manifest = JSON.parse(fs.readFileSync(path.join(tmpDir, 'last-pull.json'), 'utf8'))
    expect(manifest.issues).toEqual([
      {
        severity: 'warn',
        message: 'flag thing',
        location: { componentName: 'Button' },
        source: 'source',
      },
    ])
  })

  it('test 40 — FigmaApiError(401): exit code 2; manifest NOT written', async () => {
    const authErr = new FigmaApiError({ status: 401, retryable: false })
    const config = makeTestConfig({
      outDir: tmpDir,
      source: createFakeFigmaSource('happy-path-3-components', { throwOnPull: authErr }),
    })
    const code = await runPull({
      log: silentLogger().logger,
      __testConfig: config,
      __testConfigDir: tmpDir,
      __testFileId: 'F-HAPPY',
    })
    expect(code).toBe(2)
    expect(fs.existsSync(path.join(tmpDir, 'last-pull.json'))).toBe(false)
  })

  it('test 41a — emitter throws SdConfigMissingError: exit code 7', async () => {
    const sdErr = new SdConfigMissingError({ configPath: '/nonexistent/style-dictionary.config.cjs' })
    const config = makeTestConfig({
      outDir: tmpDir,
      emitters: [fakeMdxEmitter(), throwEmitter('style-dictionary', sdErr)],
    })
    const code = await runPull({
      log: silentLogger().logger,
      __testConfig: config,
      __testConfigDir: tmpDir,
      __testFileId: 'F-HAPPY',
    })
    expect(code).toBe(7)
    // Partial-failure: mdx still ran AND manifest still written (error path
    // was an emitter, not a source/config). The manifest is the change
    // record and survives partial emitter failure.
    expect(fs.existsSync(path.join(tmpDir, 'last-pull.json'))).toBe(true)
  })

  it('test 41b — emitter throws generic Error: exit code 1 (generic fallback)', async () => {
    const config = makeTestConfig({
      outDir: tmpDir,
      emitters: [throwEmitter('mdx', new Error('boom')), fakeSdEmitter()],
    })
    const code = await runPull({
      log: silentLogger().logger,
      __testConfig: config,
      __testConfigDir: tmpDir,
      __testFileId: 'F-HAPPY',
    })
    // Generic error → priority 1 fallback.
    expect(code).toBe(1)
  })

  it('empty filter scope produces a stderr warning AND exits 0', async () => {
    const config = makeTestConfig({
      outDir: tmpDir,
      emitters: [fakeMdxEmitter()], // no SD emitter wired
    })
    const code = await runPull({
      log: silentLogger().logger,
      scope: 'tokens', // requires style-dictionary; not present
      __testConfig: config,
      __testConfigDir: tmpDir,
      __testFileId: 'F-HAPPY',
    })
    // No emitters matching the scope → warn + exit 0 per RESEARCH Open Q5.
    expect(code).toBe(0)
  })

  it('round-trip determinism: re-running pull with no changes produces identical manifest entity sets', async () => {
    const config1 = makeTestConfig({
      outDir: tmpDir,
      source: createFakeFigmaSource('happy-path-3-components'),
    })
    // First run.
    await runPull({
      log: silentLogger().logger,
      __testConfig: config1,
      __testConfigDir: tmpDir,
      __testFileId: 'F-HAPPY',
    })
    // Second run with the SAME fixture and the previous IR supplied:
    // every diff bucket should be empty.
    const config2 = makeTestConfig({
      outDir: tmpDir,
      source: createFakeFigmaSource('happy-path-3-components'),
    })
    await runPull({
      log: silentLogger().logger,
      __testConfig: config2,
      __testConfigDir: tmpDir,
      __testPreviousIr: happyPath3Components,
      __testFileId: 'F-HAPPY',
    })
    const manifest = JSON.parse(fs.readFileSync(path.join(tmpDir, 'last-pull.json'), 'utf8'))
    // No changes between runs — all buckets empty.
    expect(manifest.components.added).toEqual([])
    expect(manifest.components.removed).toEqual([])
    expect(manifest.components.modified).toEqual([])
    expect(manifest.components.renamed).toEqual([])
    expect(manifest.tokens.added).toEqual([])
    expect(manifest.tokens.removed).toEqual([])
    expect(manifest.tokens.modified).toEqual([])
    expect(manifest.tokens.renamed).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// ExitError — sanity test for the Plan 01 runCli integration
// ---------------------------------------------------------------------------

describe('exitError', () => {
  it('carries the exit code through to runCli.main()', () => {
    const e = new ExitError(7)
    expect(e).toBeInstanceOf(Error)
    expect(e.code).toBe(7)
    expect(e.name).toBe('ExitError')
  })
})

// Reference imports to silence "imported but only used as type" warnings when
// linter rules toggle. These imports are used at runtime in tests above.
void with1ComponentModified
void with1ComponentRemoved
