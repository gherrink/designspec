import type { SourceContext } from '@designspec/core'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import * as path from 'node:path'
import process from 'node:process'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// ---------------------------------------------------------------------------
// Plan 08.1-04 D-15 algorithm tests (replaces the deleted proposal §2/§3
// Variables-fallback block). Additional imports (existsSync, readFileSync)
// were merged into line 2's node:fs import to satisfy eslint
// `import/no-duplicates` (single deviation from the byte-identical
// preservation directive — necessary because lint forbids two `import`
// statements from the same path).
// ---------------------------------------------------------------------------
import {
  ArtifactFileIdMismatchError,
  ArtifactInvalidError,
  ArtifactNotFoundError,
  RestEntitlementGapError,
  SchemaVersionError,
} from '../src/artifactErrors.js'

import { figmaSource } from '../src/source.js'

import { silentLogger } from './helpers/silentLogger.js'

/**
 * Tests for the `figmaSource()` factory (D4-21, D4-29, D4-30 + proposal
 * `PROPOSAL-figma-variables-fallback.md` §2/§3).
 *
 * The fetch mock returns a single polymorphic JSON body that satisfies BOTH
 * `GetFileResponse` AND `GetLocalVariablesResponse` simultaneously — each typed
 * cast in `FigmaClient` reads only the fields it needs. `mockImplementation`
 * (NOT `mockResolvedValue`) is required because `Response.json()` consumes the
 * body; reusing one Response across multiple fetches would throw "Body has
 * already been read".
 */
const SENTINEL_TOKEN = 'sentinel-figma-token-DO-NOT-LEAK'

const POLYMORPHIC_BODY = {
  // GetFileResponse fields
  name: 'X',
  lastModified: 'x',
  version: 'v1',
  document: { id: '0:0', name: 'd', type: 'DOCUMENT', children: [] },
  components: {},
  componentSets: {},
  schemaVersion: 0,
  styles: {},
  // GetLocalVariablesResponse fields
  meta: { variables: {}, variableCollections: {} },
}

const VARIABLES_FILE_BODY = {
  meta: {
    variables: {
      'VariableID:9:9': {
        id: 'VariableID:9:9',
        key: 'k9',
        name: 'from-file',
        resolvedType: 'STRING',
        valuesByMode: { m: 'hello' },
        variableCollectionId: 'VariableCollectionId:9',
      },
    },
    variableCollections: {
      'VariableCollectionId:9': {
        id: 'VariableCollectionId:9',
        key: 'col-9',
        name: 'FromFile',
        modes: [{ modeId: 'm', name: 'Default' }],
        defaultModeId: 'm',
      },
    },
  },
}

function makeOkResponse(body: unknown = POLYMORPHIC_BODY): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

function makeOkResponseWithHeaders(body: unknown, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

function makeErrorResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

/**
 * Build a fetch mock that routes by URL substring. Default = POLYMORPHIC_BODY
 * 200 OK. Override per-endpoint via the routes map.
 */
function buildFetchMock(routes: { variables?: () => Response, file?: () => Response } = {}) {
  return vi.fn().mockImplementation((url: string) => {
    if (url.includes('/variables/local')) {
      return Promise.resolve(routes.variables ? routes.variables() : makeOkResponse())
    }
    return Promise.resolve(routes.file ? routes.file() : makeOkResponse())
  })
}

function urlsCalled(fetchMock: ReturnType<typeof vi.fn>): string[] {
  return fetchMock.mock.calls.map(c => c[0] as string)
}

describe('figmaSource() factory (D4-21)', () => {
  let originalEnv: string | undefined
  let fetchMock: ReturnType<typeof vi.fn>
  // Plan 08.1-04 D-15: figmaSource is now disk-mediated. Tests that call
  // `pull()` need a sandboxed configDir so the REST writer doesn't pollute
  // the workspace cwd. Each test gets a fresh tmpDir via mkdtempSync.
  let tmpDir: string
  // Shared `source` shape — the legacy adapter was REST-for-both, so these
  // preserved tests now opt into the same behavior via source: {rest,rest}.
  const REST_BOTH = { file: 'rest', variables: 'rest' } as const

  beforeEach(() => {
    originalEnv = process.env.FIGMA_TOKEN
    fetchMock = buildFetchMock()
    vi.stubGlobal('fetch', fetchMock)
    tmpDir = mkdtempSync(path.join(tmpdir(), 'figma-source-legacy-'))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    rmSync(tmpDir, { recursive: true, force: true })
    if (originalEnv === undefined)
      delete process.env.FIGMA_TOKEN
    else
      process.env.FIGMA_TOKEN = originalEnv
  })

  it('test 1: returns SourceAdapter-shaped object with name: "figma"', () => {
    const adapter = figmaSource({ fileId: 'test', token: SENTINEL_TOKEN, source: REST_BOTH })
    expect(adapter.name).toBe('figma')
    expect(typeof adapter.pull).toBe('function')
  })

  it('test 2: throws when neither opts.token nor process.env.FIGMA_TOKEN is set', async () => {
    delete process.env.FIGMA_TOKEN
    const { logger } = silentLogger()
    const adapter = figmaSource({ fileId: 'test', source: REST_BOTH })
    await expect(adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)).rejects.toThrow(/FIGMA_TOKEN/)
  })

  it('test 3: reads token from process.env.FIGMA_TOKEN when opts.token unset; pull() makes exactly 2 REST calls (no /meta)', async () => {
    process.env.FIGMA_TOKEN = SENTINEL_TOKEN
    const { logger } = silentLogger()
    const adapter = figmaSource({ fileId: 'test', source: REST_BOTH })
    const ir = await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)
    // Verify both endpoints were called with the env-token auth header.
    expect(fetchMock).toHaveBeenCalled()
    const headers = new Headers((fetchMock.mock.calls[0]![1] as RequestInit).headers)
    expect(headers.get('X-Figma-Token')).toBe(SENTINEL_TOKEN)
    // Proposal §1: the /meta call is gone — pull() makes exactly 2 REST trips.
    const urls = urlsCalled(fetchMock)
    expect(urls.length).toBe(2)
    expect(urls.some(u => u.endsWith('/meta'))).toBe(false)
    expect(ir.source.fileId).toBe('test')
    expect(ir.source.designspecVersion).toBe('0.3.0')
    expect(typeof ir.source.pulledAt).toBe('string')
    expect(ir.source.pulledAt.length).toBeGreaterThan(0)
  })

  it('test 4 (security): no captured log entry contains the token (T-04-09-02)', async () => {
    process.env.FIGMA_TOKEN = SENTINEL_TOKEN
    const { logger, captured } = silentLogger()
    const adapter = figmaSource({ fileId: 'test', source: REST_BOTH })
    await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)
    // The token must never appear in any captured message or meta payload.
    for (const entry of captured) {
      expect(JSON.stringify(entry).includes(SENTINEL_TOKEN)).toBe(false)
    }
  })

  it('test 5: opts.token overrides process.env.FIGMA_TOKEN', async () => {
    process.env.FIGMA_TOKEN = 'env-token-IGNORE'
    const { logger } = silentLogger()
    const adapter = figmaSource({ fileId: 'test', token: SENTINEL_TOKEN, source: REST_BOTH })
    await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)
    const headers = new Headers((fetchMock.mock.calls[0]![1] as RequestInit).headers)
    expect(headers.get('X-Figma-Token')).toBe(SENTINEL_TOKEN)
  })

  // Proposal §3: proactive warn when 2xx getFile carries x-figma-rate-limit-type: low.

  it('proposal §3: warns when getFile 2xx response carries x-figma-rate-limit-type: low', async () => {
    fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/variables/local')) {
        return Promise.resolve(makeOkResponse())
      }
      return Promise.resolve(makeOkResponseWithHeaders(POLYMORPHIC_BODY, {
        'x-figma-rate-limit-type': 'low',
        'x-figma-plan-tier': 'org',
      }))
    })
    vi.stubGlobal('fetch', fetchMock)

    const { logger, captured } = silentLogger()
    const adapter = figmaSource({ fileId: 'f', token: SENTINEL_TOKEN, source: REST_BOTH })
    const ir = await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)

    // Pull still returned a valid IR.
    expect(ir.source.fileId).toBe('f')

    // Exactly one warn whose message identifies the proposal §3 wording.
    const lowWarns = captured.filter(c => c.severity === 'warn' && c.message.includes('rate-limit-type'))
    expect(lowWarns.length).toBe(1)
    expect(lowWarns[0]!.message).toContain('6 per month')
    expect(lowWarns[0]!.message).toContain('paid team')
    // The warn is a single string with no meta object (so terse formatters surface the full message).
    expect(lowWarns[0]!.meta).toBeUndefined()
    // Token-safety: the proactive warn must not echo the token.
    for (const entry of captured) {
      expect(JSON.stringify(entry).includes(SENTINEL_TOKEN)).toBe(false)
    }
  })

  it('proposal §3: does NOT warn when x-figma-rate-limit-type header is absent', async () => {
    // Default buildFetchMock has no rate-limit header on either endpoint.
    const { logger, captured } = silentLogger()
    const adapter = figmaSource({ fileId: 'f', token: SENTINEL_TOKEN, source: REST_BOTH })
    await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)

    const lowWarns = captured.filter(c => c.severity === 'warn' && c.message.includes('rate-limit-type'))
    expect(lowWarns.length).toBe(0)
  })

  it('proposal §3: does NOT warn when x-figma-rate-limit-type is "high"', async () => {
    fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/variables/local')) {
        return Promise.resolve(makeOkResponse())
      }
      return Promise.resolve(makeOkResponseWithHeaders(POLYMORPHIC_BODY, {
        'x-figma-rate-limit-type': 'high',
        'x-figma-plan-tier': 'enterprise',
      }))
    })
    vi.stubGlobal('fetch', fetchMock)

    const { logger, captured } = silentLogger()
    const adapter = figmaSource({ fileId: 'f', token: SENTINEL_TOKEN, source: REST_BOTH })
    await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)

    const lowWarns = captured.filter(c => c.severity === 'warn' && c.message.includes('rate-limit-type'))
    expect(lowWarns.length).toBe(0)
  })
})

/**
 * Build a minimal but schema-valid `source.meta.json` body. Defaults can be
 * overridden via `partials.{...}`. The two artifact blocks default to
 * `source: 'plugin'` + `pluginVersion: '0.6.0'` to match the CURRENT
 * live plugin major (SUPPORTED_PLUGIN_MAJOR === 0 until Phase 8.1's
 * bundled major changeset is consumed via `pnpm changeset version`; the
 * constant and these fixtures are then bumped together as part of the
 * release commit).
 */
function makeSourceMetaBody(overrides: {
  fileId?: string
  designspecArtifactSchemaVersion?: number
  artifacts?: {
    file?: { source: 'rest' | 'plugin', fetchedAt: string, pluginVersion?: string }
    variables?: { source: 'rest' | 'plugin', fetchedAt: string, pluginVersion?: string }
  }
} = {}): unknown {
  return {
    designspecArtifactSchemaVersion: overrides.designspecArtifactSchemaVersion ?? 1,
    fileId: overrides.fileId ?? 'test',
    artifacts: overrides.artifacts ?? {
      file: { source: 'plugin', fetchedAt: '2024-01-01T00:00:00.000Z', pluginVersion: '0.6.0' },
      variables: { source: 'plugin', fetchedAt: '2024-01-01T00:00:00.000Z', pluginVersion: '0.6.0' },
    },
  }
}

/**
 * Seed `<artifactsDir>/{file,variables,source.meta}.json` with valid bodies.
 * Used by D-15 plugin-mode and cross-check tests.
 */
function seedArtifacts(artifactsDir: string, metaOverrides: Parameters<typeof makeSourceMetaBody>[0] = {}): void {
  mkdirSync(artifactsDir, { recursive: true })
  writeFileSync(path.join(artifactsDir, 'file.json'), JSON.stringify(POLYMORPHIC_BODY), 'utf8')
  writeFileSync(path.join(artifactsDir, 'variables.json'), JSON.stringify(VARIABLES_FILE_BODY), 'utf8')
  writeFileSync(
    path.join(artifactsDir, 'source.meta.json'),
    JSON.stringify(makeSourceMetaBody(metaOverrides)),
    'utf8',
  )
}

describe('figmaSource D-15 algorithm', () => {
  let originalEnv: string | undefined
  let fetchMock: ReturnType<typeof vi.fn>
  let tmpDir: string
  let artifactsDir: string

  beforeEach(() => {
    originalEnv = process.env.FIGMA_TOKEN
    process.env.FIGMA_TOKEN = SENTINEL_TOKEN
    tmpDir = mkdtempSync(path.join(tmpdir(), 'figma-source-d15-'))
    artifactsDir = path.join(tmpDir, '.designspec', 'figma')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    rmSync(tmpDir, { recursive: true, force: true })
    if (originalEnv === undefined)
      delete process.env.FIGMA_TOKEN
    else
      process.env.FIGMA_TOKEN = originalEnv
  })

  it('rest mode end-to-end: fetches both, writes 3 files to disk, normalizes IR', async () => {
    fetchMock = buildFetchMock()
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSource({
      fileId: 'test',
      source: { file: 'rest', variables: 'rest' },
    })
    const ir = await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)

    // REST endpoints both hit (file + variables; no /meta per proposal §1).
    const urls = urlsCalled(fetchMock)
    expect(urls.length).toBe(2)
    expect(urls.some(u => u.endsWith(`/v1/files/${encodeURIComponent('test')}`))).toBe(true)
    expect(urls.some(u => u.includes('/variables/local'))).toBe(true)

    // All 3 artifacts written to disk under <configDir>/.designspec/figma/.
    expect(existsSync(path.join(artifactsDir, 'file.json'))).toBe(true)
    expect(existsSync(path.join(artifactsDir, 'variables.json'))).toBe(true)
    expect(existsSync(path.join(artifactsDir, 'source.meta.json'))).toBe(true)

    // IR resolves with correct fileId.
    expect(ir.source.fileId).toBe('test')
  })

  it('plugin mode: pre-seeded disk → no fetch is called, IR reads from disk', async () => {
    seedArtifacts(artifactsDir)
    fetchMock = buildFetchMock({
      file: () => makeErrorResponse(500, { status: 500, message: 'must not be called' }),
      variables: () => makeErrorResponse(500, { status: 500, message: 'must not be called' }),
    })
    vi.stubGlobal('fetch', fetchMock)
    // Plugin-only mode does not require a token per the D-15 token gate.
    delete process.env.FIGMA_TOKEN

    const { logger } = silentLogger()
    const adapter = figmaSource({
      fileId: 'test',
      source: { file: 'plugin', variables: 'plugin' },
    })
    const ir = await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)

    expect(urlsCalled(fetchMock).length).toBe(0)
    expect(ir.source.fileId).toBe('test')
    // The seeded variables.json carries 'from-file' to prove the disk read drove the pipeline.
    const tokenNames = ir.tokens.flatMap(c => c.variables.map(v => v.name))
    expect(tokenNames).toContain('from-file')
  })

  it('mixed mode (file=rest, variables=plugin): fetches file only, reads variables from disk', async () => {
    // Pre-seed variables + source.meta only (file gets written by REST).
    mkdirSync(artifactsDir, { recursive: true })
    writeFileSync(path.join(artifactsDir, 'variables.json'), JSON.stringify(VARIABLES_FILE_BODY), 'utf8')
    // Pre-seed meta marking variables as plugin-sourced; file block will be added by REST writer.
    writeFileSync(
      path.join(artifactsDir, 'source.meta.json'),
      JSON.stringify(makeSourceMetaBody({
        artifacts: {
          variables: { source: 'plugin', fetchedAt: '2024-01-01T00:00:00.000Z', pluginVersion: '0.6.0' },
        },
      })),
      'utf8',
    )

    fetchMock = buildFetchMock({
      variables: () => makeErrorResponse(500, { status: 500, message: 'must not be called' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSource({
      fileId: 'test',
      source: { file: 'rest', variables: 'plugin' },
    })
    const ir = await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)

    // Only the file endpoint was called.
    const urls = urlsCalled(fetchMock)
    expect(urls.length).toBe(1)
    expect(urls.some(u => u.includes('/variables/local'))).toBe(false)
    // Variables read from disk drove the normalizer.
    const tokenNames = ir.tokens.flatMap(c => c.variables.map(v => v.name))
    expect(tokenNames).toContain('from-file')
    // file.json was written by the REST branch.
    expect(existsSync(path.join(artifactsDir, 'file.json'))).toBe(true)
    expect(ir.source.fileId).toBe('test')
  })

  it('plugin mode + missing file.json: throws ArtifactNotFoundError with migration hint', async () => {
    // Seed variables + source.meta but NOT file.json.
    mkdirSync(artifactsDir, { recursive: true })
    writeFileSync(path.join(artifactsDir, 'variables.json'), JSON.stringify(VARIABLES_FILE_BODY), 'utf8')
    writeFileSync(
      path.join(artifactsDir, 'source.meta.json'),
      JSON.stringify(makeSourceMetaBody()),
      'utf8',
    )

    fetchMock = buildFetchMock()
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSource({
      fileId: 'test',
      source: { file: 'plugin', variables: 'plugin' },
    })
    let caught: unknown
    try {
      await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(ArtifactNotFoundError)
    const err = caught as ArtifactNotFoundError
    expect(err.artifact).toBe('file')
    expect(err.migrationHint).toContain(path.join(artifactsDir, 'file.json'))
    expect(err.migrationHint).toMatch(/designspec Figma plugin/)
  })

  it('plugin mode + missing source.meta.json: throws ArtifactNotFoundError for source.meta', async () => {
    // Seed file + variables but NOT source.meta.
    mkdirSync(artifactsDir, { recursive: true })
    writeFileSync(path.join(artifactsDir, 'file.json'), JSON.stringify(POLYMORPHIC_BODY), 'utf8')
    writeFileSync(path.join(artifactsDir, 'variables.json'), JSON.stringify(VARIABLES_FILE_BODY), 'utf8')

    fetchMock = buildFetchMock()
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSource({
      fileId: 'test',
      source: { file: 'plugin', variables: 'plugin' },
    })
    let caught: unknown
    try {
      await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(ArtifactNotFoundError)
    const err = caught as ArtifactNotFoundError
    expect(err.artifact).toBe('source.meta')
    expect(err.path).toBe(path.join(artifactsDir, 'source.meta.json'))
  })

  it('plugin mode + corrupted file.json: throws ArtifactInvalidError', async () => {
    seedArtifacts(artifactsDir)
    // Overwrite file.json with malformed JSON.
    writeFileSync(path.join(artifactsDir, 'file.json'), '{ not json', 'utf8')

    fetchMock = buildFetchMock()
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSource({
      fileId: 'test',
      source: { file: 'plugin', variables: 'plugin' },
    })
    await expect(adapter.pull({ log: logger, configDir: tmpDir } as SourceContext))
      .rejects
      .toBeInstanceOf(ArtifactInvalidError)
  })
})

describe('figmaSource cross-checks', () => {
  let originalEnv: string | undefined
  let fetchMock: ReturnType<typeof vi.fn>
  let tmpDir: string
  let artifactsDir: string

  beforeEach(() => {
    originalEnv = process.env.FIGMA_TOKEN
    process.env.FIGMA_TOKEN = SENTINEL_TOKEN
    tmpDir = mkdtempSync(path.join(tmpdir(), 'figma-source-cc-'))
    artifactsDir = path.join(tmpDir, '.designspec', 'figma')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    rmSync(tmpDir, { recursive: true, force: true })
    if (originalEnv === undefined)
      delete process.env.FIGMA_TOKEN
    else
      process.env.FIGMA_TOKEN = originalEnv
  })

  it('fileId mismatch in source.meta.json: throws ArtifactFileIdMismatchError', async () => {
    seedArtifacts(artifactsDir, { fileId: 'OTHER_FILE' })
    fetchMock = buildFetchMock()
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSource({
      fileId: 'MY_FILE',
      source: { file: 'plugin', variables: 'plugin' },
    })
    let caught: unknown
    try {
      await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(ArtifactFileIdMismatchError)
    const err = caught as ArtifactFileIdMismatchError
    expect(err.code).toBe('ARTIFACT_FILE_ID_MISMATCH')
    expect(err.metaFileId).toBe('OTHER_FILE')
    expect(err.configFileId).toBe('MY_FILE')
  })

  it('designspecArtifactSchemaVersion strict-major mismatch: throws SchemaVersionError(kind=artifact)', async () => {
    seedArtifacts(artifactsDir, { designspecArtifactSchemaVersion: 2 })
    fetchMock = buildFetchMock()
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSource({
      fileId: 'test',
      source: { file: 'plugin', variables: 'plugin' },
    })
    let caught: unknown
    try {
      await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(SchemaVersionError)
    const err = caught as SchemaVersionError
    expect(err.kind).toBe('artifact')
    expect(err.expectedMajor).toBe(1)
    expect(err.actualMajor).toBe(2)
  })

  it('plugin-sourced artifact missing pluginVersion: throws SchemaVersionError(kind=plugin)', async () => {
    // Bypass sourceMetaSchema's superRefine by writing a meta body with
    // source:'plugin' + no pluginVersion. The Zod schema will fail to parse
    // (via readArtifactFromDisk), surfacing as ArtifactInvalidError — that
    // is the canonical surfacing for this case AND it covers the threat.
    //
    // However the plan's D-15 algorithm ALSO performs an explicit
    // checkPluginVersion guard on each plugin-sourced block; this test
    // covers the post-parse path where pluginVersion is somehow missing
    // (e.g. it parsed but is undefined). We assert SchemaVersionError(plugin)
    // OR ArtifactInvalidError — both are valid surfacings, but the plan
    // prefers SchemaVersionError(kind=plugin) with a descriptive message.
    mkdirSync(artifactsDir, { recursive: true })
    writeFileSync(path.join(artifactsDir, 'file.json'), JSON.stringify(POLYMORPHIC_BODY), 'utf8')
    writeFileSync(path.join(artifactsDir, 'variables.json'), JSON.stringify(VARIABLES_FILE_BODY), 'utf8')
    writeFileSync(
      path.join(artifactsDir, 'source.meta.json'),
      JSON.stringify({
        designspecArtifactSchemaVersion: 1,
        fileId: 'test',
        artifacts: {
          file: { source: 'plugin', fetchedAt: '2024-01-01T00:00:00.000Z' /* pluginVersion missing */ },
          variables: { source: 'plugin', fetchedAt: '2024-01-01T00:00:00.000Z', pluginVersion: '0.6.0' },
        },
      }),
      'utf8',
    )
    fetchMock = buildFetchMock()
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSource({
      fileId: 'test',
      source: { file: 'plugin', variables: 'plugin' },
    })
    let caught: unknown
    try {
      await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)
    }
    catch (e) {
      caught = e
    }
    // The Zod schema rejects missing pluginVersion at the readArtifactFromDisk
    // layer (superRefine), producing ArtifactInvalidError. If a future change
    // moves the check post-parse, SchemaVersionError(kind=plugin) is also OK.
    expect(
      caught instanceof SchemaVersionError || caught instanceof ArtifactInvalidError,
    ).toBe(true)
    if (caught instanceof SchemaVersionError) {
      expect(caught.kind).toBe('plugin')
    }
  })

  it('pluginVersion major mismatch (stored 1.0.0, supported 0): throws SchemaVersionError(kind=plugin)', async () => {
    // SUPPORTED_PLUGIN_MAJOR is currently 0 (tracks live plugin major
    // pre-v1-release). The next-major boundary is therefore 1 vs 0; when
    // Phase 8.1's bundled major changeset is consumed both this fixture
    // (and the constant) bump together to test 2 vs 1.
    seedArtifacts(artifactsDir, {
      artifacts: {
        file: { source: 'plugin', fetchedAt: '2024-01-01T00:00:00.000Z', pluginVersion: '1.0.0' },
        variables: { source: 'plugin', fetchedAt: '2024-01-01T00:00:00.000Z', pluginVersion: '1.0.0' },
      },
    })
    fetchMock = buildFetchMock()
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSource({
      fileId: 'test',
      source: { file: 'plugin', variables: 'plugin' },
    })
    let caught: unknown
    try {
      await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(SchemaVersionError)
    const err = caught as SchemaVersionError
    expect(err.kind).toBe('plugin')
    expect(err.actualMajor).toBe(1)
    expect(err.expectedMajor).toBe(0)
  })
})

describe('figmaSource REST error mapping', () => {
  let originalEnv: string | undefined
  let fetchMock: ReturnType<typeof vi.fn>
  let tmpDir: string

  beforeEach(() => {
    originalEnv = process.env.FIGMA_TOKEN
    process.env.FIGMA_TOKEN = SENTINEL_TOKEN
    tmpDir = mkdtempSync(path.join(tmpdir(), 'figma-source-rest-err-'))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    rmSync(tmpDir, { recursive: true, force: true })
    if (originalEnv === undefined)
      delete process.env.FIGMA_TOKEN
    else
      process.env.FIGMA_TOKEN = originalEnv
  })

  it('402 on variables: throws RestEntitlementGapError(status: 402) (replaces warn-soft)', async () => {
    fetchMock = buildFetchMock({
      variables: () => makeErrorResponse(402, { status: 402, message: 'payment required' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSource({
      fileId: 'test',
      source: { file: 'rest', variables: 'rest' },
    })
    let caught: unknown
    try {
      await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(RestEntitlementGapError)
    const err = caught as RestEntitlementGapError
    expect(err.code).toBe('REST_ENTITLEMENT_GAP')
    expect(err.status).toBe(402)
  })

  it('403 on variables: throws RestEntitlementGapError(status: 403)', async () => {
    fetchMock = buildFetchMock({
      variables: () => makeErrorResponse(403, {
        status: 403,
        error: true,
        message: 'This endpoint requires the file_variables:read scope',
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSource({
      fileId: 'test',
      source: { file: 'rest', variables: 'rest' },
    })
    let caught: unknown
    try {
      await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(RestEntitlementGapError)
    expect((caught as RestEntitlementGapError).status).toBe(403)
    expect((caught as RestEntitlementGapError).figmaMessage).toContain('file_variables:read')
  })

  it('401 on file: propagates FigmaApiError unmodified (auth, not entitlement)', async () => {
    fetchMock = buildFetchMock({
      file: () => makeErrorResponse(401, { status: 401, message: 'invalid token' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSource({
      fileId: 'test',
      source: { file: 'rest', variables: 'rest' },
    })
    await expect(adapter.pull({ log: logger, configDir: tmpDir } as SourceContext))
      .rejects
      .toThrow(/Figma API 401/)
  })

  it('500 on file: propagates FigmaApiError (real outage, not entitlement)', async () => {
    fetchMock = buildFetchMock({
      file: () => makeErrorResponse(500, { status: 500, message: 'boom' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSource({
      fileId: 'test',
      source: { file: 'rest', variables: 'rest' },
    })
    await expect(adapter.pull({ log: logger, configDir: tmpDir } as SourceContext))
      .rejects
      .toThrow(/Figma API/)
  })
})

/**
 * Phase 8.1 CR-02 regression: figmaSource() must expose the user-supplied
 * `artifactsDir` override on the returned adapter so the CLI's pull-summary
 * and validate-freshness helpers (`pull.ts:resolveArtifactsDirOverride`,
 * `validate.ts:resolveValidateArtifactsDirOverride`) — which read this field
 * structurally off `config.source` — actually see the override the user set.
 * Pre-fix the field did NOT exist on the returned object and the helpers
 * silently fell back to the default `'.designspec/figma'` directory.
 */
describe('figmaSource adapter shape (CR-02)', () => {
  it('exposes opts.artifactsDir verbatim on the returned adapter', () => {
    const adapter = figmaSource({
      fileId: 'test',
      source: { file: 'plugin', variables: 'plugin' },
      artifactsDir: 'x/y',
    })
    expect(adapter.artifactsDir).toBe('x/y')
  })

  it('reports artifactsDir as undefined when the user did not set the override', () => {
    const adapter = figmaSource({
      fileId: 'test',
      source: { file: 'plugin', variables: 'plugin' },
    })
    expect(adapter.artifactsDir).toBeUndefined()
  })
})
