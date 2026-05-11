import type { SourceContext } from '@designspec/core'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import * as path from 'node:path'
import process from 'node:process'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { figmaSource } from '../src/source.js'
import { VariablesFileNotFoundError } from '../src/variablesFile.js'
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

  beforeEach(() => {
    originalEnv = process.env.FIGMA_TOKEN
    fetchMock = buildFetchMock()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    if (originalEnv === undefined)
      delete process.env.FIGMA_TOKEN
    else
      process.env.FIGMA_TOKEN = originalEnv
  })

  it('test 1: returns SourceAdapter-shaped object with name: "figma"', () => {
    const adapter = figmaSource({ fileId: 'test', token: SENTINEL_TOKEN })
    expect(adapter.name).toBe('figma')
    expect(typeof adapter.pull).toBe('function')
  })

  it('test 2: throws when neither opts.token nor process.env.FIGMA_TOKEN is set', async () => {
    delete process.env.FIGMA_TOKEN
    const { logger } = silentLogger()
    const adapter = figmaSource({ fileId: 'test' })
    await expect(adapter.pull({ log: logger } as SourceContext)).rejects.toThrow(/FIGMA_TOKEN/)
  })

  it('test 3: reads token from process.env.FIGMA_TOKEN when opts.token unset; pull() makes exactly 2 REST calls (no /meta)', async () => {
    process.env.FIGMA_TOKEN = SENTINEL_TOKEN
    const { logger } = silentLogger()
    const adapter = figmaSource({ fileId: 'test' })
    const ir = await adapter.pull({ log: logger } as SourceContext)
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
    const adapter = figmaSource({ fileId: 'test' })
    await adapter.pull({ log: logger } as SourceContext)
    // The token must never appear in any captured message or meta payload.
    for (const entry of captured) {
      expect(JSON.stringify(entry).includes(SENTINEL_TOKEN)).toBe(false)
    }
  })

  it('test 5: opts.token overrides process.env.FIGMA_TOKEN', async () => {
    process.env.FIGMA_TOKEN = 'env-token-IGNORE'
    const { logger } = silentLogger()
    const adapter = figmaSource({ fileId: 'test', token: SENTINEL_TOKEN })
    await adapter.pull({ log: logger } as SourceContext)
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
    const adapter = figmaSource({ fileId: 'f', token: SENTINEL_TOKEN })
    const ir = await adapter.pull({ log: logger } as SourceContext)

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
    const adapter = figmaSource({ fileId: 'f', token: SENTINEL_TOKEN })
    await adapter.pull({ log: logger } as SourceContext)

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
    const adapter = figmaSource({ fileId: 'f', token: SENTINEL_TOKEN })
    await adapter.pull({ log: logger } as SourceContext)

    const lowWarns = captured.filter(c => c.severity === 'warn' && c.message.includes('rate-limit-type'))
    expect(lowWarns.length).toBe(0)
  })
})

describe('figmaSource() Variables fallback (proposal §2/§3)', () => {
  let originalEnv: string | undefined
  let fetchMock: ReturnType<typeof vi.fn>
  let tmpDir: string

  beforeEach(() => {
    originalEnv = process.env.FIGMA_TOKEN
    process.env.FIGMA_TOKEN = SENTINEL_TOKEN
    tmpDir = mkdtempSync(path.join(tmpdir(), 'figma-source-fallback-'))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    rmSync(tmpDir, { recursive: true, force: true })
    if (originalEnv === undefined)
      delete process.env.FIGMA_TOKEN
    else
      process.env.FIGMA_TOKEN = originalEnv
  })

  it('explicit variablesFile (absolute path): loads file and skips REST variables call', async () => {
    fetchMock = buildFetchMock({
      variables: () => makeErrorResponse(403, { status: 403, message: 'must not be called' }),
    })
    vi.stubGlobal('fetch', fetchMock)
    const filePath = path.join(tmpDir, 'vars.json')
    writeFileSync(filePath, JSON.stringify(VARIABLES_FILE_BODY), 'utf8')

    const { logger } = silentLogger()
    const adapter = figmaSource({ fileId: 'test', variablesFile: filePath })
    const ir = await adapter.pull({ log: logger } as SourceContext)

    // Variables endpoint must NOT be called when the file path is used.
    expect(urlsCalled(fetchMock).some(u => u.includes('/variables/local'))).toBe(false)
    // The file's Variables should land in the IR's tokens (proves the file
    // body, not the REST mock, drove the normalizer).
    const tokenNames = ir.tokens.flatMap(c => c.variables.map(v => v.name))
    expect(tokenNames).toContain('from-file')
  })

  it('explicit variablesFile (relative): resolves against ctx.configDir', async () => {
    fetchMock = buildFetchMock({
      variables: () => makeErrorResponse(403, { status: 403, message: 'must not be called' }),
    })
    vi.stubGlobal('fetch', fetchMock)
    writeFileSync(path.join(tmpDir, 'rel.json'), JSON.stringify(VARIABLES_FILE_BODY), 'utf8')

    const { logger } = silentLogger()
    const adapter = figmaSource({ fileId: 'test', variablesFile: './rel.json' })
    const ir = await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)

    expect(urlsCalled(fetchMock).some(u => u.includes('/variables/local'))).toBe(false)
    const tokenNames = ir.tokens.flatMap(c => c.variables.map(v => v.name))
    expect(tokenNames).toContain('from-file')
  })

  it('explicit variablesFile that does not exist: throws (proposal §2 step 1 hard error)', async () => {
    fetchMock = buildFetchMock()
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSource({ fileId: 'test', variablesFile: path.join(tmpDir, 'missing.json') })
    await expect(adapter.pull({ log: logger } as SourceContext))
      .rejects
      .toThrow(VariablesFileNotFoundError)
    // Hard-error path must not silently fall through to REST.
    expect(urlsCalled(fetchMock).some(u => u.includes('/variables/local'))).toBe(false)
  })

  it('default path <configDir>/designspec/variables.json: loaded automatically, REST skipped', async () => {
    fetchMock = buildFetchMock({
      variables: () => makeErrorResponse(403, { status: 403, message: 'must not be called' }),
    })
    vi.stubGlobal('fetch', fetchMock)
    mkdirSync(path.join(tmpDir, 'designspec'), { recursive: true })
    writeFileSync(
      path.join(tmpDir, 'designspec', 'variables.json'),
      JSON.stringify(VARIABLES_FILE_BODY),
      'utf8',
    )

    const { logger } = silentLogger()
    const adapter = figmaSource({ fileId: 'test' })
    const ir = await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)

    expect(urlsCalled(fetchMock).some(u => u.includes('/variables/local'))).toBe(false)
    const tokenNames = ir.tokens.flatMap(c => c.variables.map(v => v.name))
    expect(tokenNames).toContain('from-file')
  })

  it('no fallback file + REST 403: emits warn Issue and continues with empty Variables', async () => {
    fetchMock = buildFetchMock({
      variables: () => makeErrorResponse(403, {
        status: 403,
        error: true,
        message: 'This endpoint requires the file_variables:read scope',
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const { logger, captured } = silentLogger()
    const adapter = figmaSource({ fileId: 'test' })
    const ir = await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)

    // Pipeline did NOT throw; tokens collection is empty (no Variables).
    expect(ir.tokens).toEqual([])

    // A single actionable warn-severity log was emitted with the server-
    // returned message embedded so the user understands the cause.
    const warns = captured.filter(c => c.severity === 'warn')
    expect(warns.length).toBeGreaterThanOrEqual(1)
    const combined = warns.map(w => w.message).join('\n')
    expect(combined).toContain('403')
    expect(combined).toContain('file_variables:read')
    expect(combined).toMatch(/empty Variables/i)
    expect(combined).toMatch(/designspec\/variables\.json/)
  })

  it('no fallback file + REST 402: also warn-soft (payment-gated tier)', async () => {
    fetchMock = buildFetchMock({
      variables: () => makeErrorResponse(402, { status: 402, message: 'payment required' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const { logger, captured } = silentLogger()
    const adapter = figmaSource({ fileId: 'test' })
    const ir = await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)

    expect(ir.tokens).toEqual([])
    const warns = captured.filter(c => c.severity === 'warn')
    expect(warns.some(w => w.message.includes('402'))).toBe(true)
  })

  it('no fallback file + REST 401: propagates (auth, not entitlement)', async () => {
    fetchMock = buildFetchMock({
      variables: () => makeErrorResponse(401, { status: 401, message: 'invalid token' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSource({ fileId: 'test' })
    await expect(adapter.pull({ log: logger, configDir: tmpDir } as SourceContext))
      .rejects
      .toThrow(/Figma API 401/)
  })

  it('no fallback file + REST 500: propagates (real outage, not entitlement)', async () => {
    fetchMock = buildFetchMock({
      variables: () => makeErrorResponse(500, { status: 500, message: 'boom' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSource({ fileId: 'test' })
    // retry will exhaust quickly with status 0/500 — final error surfaces.
    await expect(adapter.pull({ log: logger, configDir: tmpDir } as SourceContext))
      .rejects
      .toThrow(/Figma API/)
  })

  it('explicit variablesFile takes precedence over default path (file-wins)', async () => {
    fetchMock = buildFetchMock({
      variables: () => makeErrorResponse(403, { status: 403, message: 'must not be called' }),
    })
    vi.stubGlobal('fetch', fetchMock)
    // Default path exists...
    mkdirSync(path.join(tmpDir, 'designspec'), { recursive: true })
    writeFileSync(
      path.join(tmpDir, 'designspec', 'variables.json'),
      JSON.stringify({ meta: { variables: {}, variableCollections: {} } }),
      'utf8',
    )
    // ...but explicit path points elsewhere with real content.
    const explicit = path.join(tmpDir, 'explicit.json')
    writeFileSync(explicit, JSON.stringify(VARIABLES_FILE_BODY), 'utf8')

    const { logger } = silentLogger()
    const adapter = figmaSource({ fileId: 'test', variablesFile: explicit })
    const ir = await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)

    const tokenNames = ir.tokens.flatMap(c => c.variables.map(v => v.name))
    expect(tokenNames).toContain('from-file')
  })
})
