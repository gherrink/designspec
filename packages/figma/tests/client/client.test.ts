import type {
  GetLocalVariablesResponse,
} from '../../src/client/types.ts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FigmaApiError } from '../../src/client/errors.js'
import { FigmaClient } from '../../src/client/index.js'
import { loadFixture } from '../helpers/loadFixture.js'
import { silentLogger } from '../helpers/silentLogger.js'

const SENTINEL_TOKEN = 'sentinel-figma-token-DO-NOT-LEAK-via-logs'

describe('figmaClient (D4-03, D4-04)', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  let originalFetch: typeof globalThis.fetch | undefined

  beforeEach(() => {
    fetchMock = vi.fn()
    originalFetch = globalThis.fetch
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    if (originalFetch)
      globalThis.fetch = originalFetch
  })

  function ok(body: unknown): Response {
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
  }

  function status(code: number, body: unknown = {}): Response {
    return new Response(JSON.stringify(body), { status: code, headers: { 'content-type': 'application/json' } })
  }

  it('test 1: getFile() issues GET /v1/files/<id> with X-Figma-Token header; returns { data, rateLimitType?, planTier? }', async () => {
    fetchMock.mockResolvedValueOnce(ok({ name: 'Test', lastModified: 'x', version: 'v1', document: { id: '0:0', name: 'd', type: 'DOCUMENT', children: [] }, components: {}, componentSets: {}, schemaVersion: 0, styles: {} }))
    const { logger } = silentLogger()
    const client = new FigmaClient({ token: SENTINEL_TOKEN, logger })
    const res = await client.getFile('test-file-id')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]!
    expect(String(url)).toBe('https://api.figma.com/v1/files/test-file-id')
    const headers = new Headers((init as RequestInit | undefined)?.headers)
    expect(headers.get('X-Figma-Token')).toBe(SENTINEL_TOKEN)
    expect(res.data.name).toBe('Test')
    // No rate-limit / plan-tier headers in the response → undefined.
    expect(res.rateLimitType).toBeUndefined()
    expect(res.planTier).toBeUndefined()
  })

  it('test 3: getLocalVariables() hits /variables/local + returns fixture body unchanged', async () => {
    const fixture = loadFixture<GetLocalVariablesResponse>('variables/single-mode-collection.json')
    fetchMock.mockResolvedValueOnce(ok(fixture))
    const { logger } = silentLogger()
    const client = new FigmaClient({ token: SENTINEL_TOKEN, logger })
    const res = await client.getLocalVariables('test-file-id')
    expect(String(fetchMock.mock.calls[0]![0])).toBe('https://api.figma.com/v1/files/test-file-id/variables/local')
    expect(res).toEqual(fixture)
    // Verifies the typing does not narrow the response — full body round-trips.
    expect(Object.keys(res.meta.variables).length).toBeGreaterThan(0)
  })

  it('test 4: baseUrl override prepends to the path', async () => {
    fetchMock.mockResolvedValueOnce(ok({ name: 'X', lastModified: 'x', version: 'v1', document: { id: '0:0', name: 'd', type: 'DOCUMENT', children: [] }, components: {}, componentSets: {}, schemaVersion: 0, styles: {} }))
    const { logger } = silentLogger()
    const client = new FigmaClient({ token: SENTINEL_TOKEN, baseUrl: 'https://test.example/api', logger })
    await client.getFile('id')
    expect(String(fetchMock.mock.calls[0]![0])).toBe('https://test.example/api/v1/files/id')
  })

  it('test 4b (WR-02): fileId with slashes/special chars is encodeURIComponent-encoded into the URL path', async () => {
    fetchMock.mockResolvedValueOnce(ok({ name: 'X', lastModified: 'x', version: 'v1', document: { id: '0:0', name: 'd', type: 'DOCUMENT', children: [] }, components: {}, componentSets: {}, schemaVersion: 0, styles: {} }))
    const { logger } = silentLogger()
    const client = new FigmaClient({ token: SENTINEL_TOKEN, logger })
    await client.getFile('file/with/slashes')
    // `/` MUST be encoded to `%2F` so it cannot shift the request path.
    expect(String(fetchMock.mock.calls[0]![0])).toBe('https://api.figma.com/v1/files/file%2Fwith%2Fslashes')
  })

  it('test 4c (WR-02): fileId with `?` and `#` is encoded — no query/fragment leak', async () => {
    fetchMock.mockResolvedValueOnce(ok({ name: 'X', lastModified: 'x', version: 'v1', document: { id: '0:0', name: 'd', type: 'DOCUMENT', children: [] }, components: {}, componentSets: {}, schemaVersion: 0, styles: {} }))
    const { logger } = silentLogger()
    const client = new FigmaClient({ token: SENTINEL_TOKEN, logger })
    await client.getFile('a?b#c')
    expect(String(fetchMock.mock.calls[0]![0])).toBe('https://api.figma.com/v1/files/a%3Fb%23c')
  })

  it('test 4d (WR-02): getLocalVariables encodes fileId before suffixing /variables/local', async () => {
    fetchMock.mockResolvedValueOnce(ok({ status: 200, error: false, meta: { variables: {}, variableCollections: {} } }))
    const { logger } = silentLogger()
    const client = new FigmaClient({ token: SENTINEL_TOKEN, logger })
    await client.getLocalVariables('foo bar')
    // Whitespace MUST be encoded — fetch otherwise mangles silently.
    expect(String(fetchMock.mock.calls[0]![0])).toBe('https://api.figma.com/v1/files/foo%20bar/variables/local')
  })

  it('test 5: 401 response → FigmaApiError(status: 401, retryable: false)', async () => {
    fetchMock.mockResolvedValueOnce(status(401, { err: 'unauthorized' }))
    const { logger } = silentLogger()
    const client = new FigmaClient({ token: SENTINEL_TOKEN, logger })
    let caught: unknown = null
    try {
      await client.getFile('id')
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(FigmaApiError)
    expect((caught as FigmaApiError).status).toBe(401)
    expect((caught as FigmaApiError).retryable).toBe(false)
  })

  it('test 5b (WR-06): 2xx response with malformed JSON body → FigmaApiError(retryable: false), NOT raw SyntaxError', async () => {
    fetchMock.mockResolvedValueOnce(new Response('not json', { status: 200, headers: { 'content-type': 'application/json' } }))
    const { logger, captured } = silentLogger()
    const client = new FigmaClient({ token: SENTINEL_TOKEN, logger })
    let caught: unknown = null
    try {
      await client.getFile('id')
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(FigmaApiError)
    expect((caught as FigmaApiError).status).toBe(200)
    expect((caught as FigmaApiError).retryable).toBe(false)
    expect((caught as FigmaApiError).figmaMessage).toContain('2xx response body parse failed')
    // Defense in depth: token never appears in error.message, error fields, OR captured logs.
    const errSerialized = JSON.stringify(caught as FigmaApiError, Object.getOwnPropertyNames(caught as FigmaApiError))
    expect(errSerialized.includes(SENTINEL_TOKEN)).toBe(false)
    const logsSerialized = JSON.stringify(captured)
    expect(logsSerialized.includes(SENTINEL_TOKEN)).toBe(false)
  })

  it('test 5c (WR-01): fetch is invoked with an AbortSignal (signal object on init)', async () => {
    fetchMock.mockResolvedValueOnce(ok({ name: 'X', lastModified: 'x', version: 'v1', document: { id: '0:0', name: 'd', type: 'DOCUMENT', children: [] }, components: {}, componentSets: {}, schemaVersion: 0, styles: {} }))
    const { logger } = silentLogger()
    const client = new FigmaClient({ token: SENTINEL_TOKEN, logger })
    await client.getFile('id')
    const init = fetchMock.mock.calls[0]![1] as RequestInit
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('test 5d (WR-01): timeout fires → AbortError → FigmaApiError(status: 0, retryable: true, message includes timeoutMs)', async () => {
    // Force fetch to reject with an AbortError when the controller aborts.
    // We simulate a hung response by waiting for the signal then rejecting.
    fetchMock.mockImplementationOnce((_url: unknown, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        const sig = init?.signal as AbortSignal | undefined
        if (!sig)
          return reject(new Error('no signal passed'))
        sig.addEventListener('abort', () => {
          const err = new Error('aborted')
          err.name = 'AbortError'
          reject(err)
        })
      })
    })
    const { logger, captured } = silentLogger()
    // Use a tiny timeout so the test runs fast.
    const client = new FigmaClient({ token: SENTINEL_TOKEN, logger, timeoutMs: 10 })
    let caught: unknown = null
    try {
      await client.getFile('id')
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(FigmaApiError)
    const err = caught as FigmaApiError
    expect(err.status).toBe(0)
    expect(err.retryable).toBe(true)
    expect(err.figmaMessage).toContain('request timeout')
    expect(err.figmaMessage).toContain('10ms')
    // T-04-01: token never appears in error fields OR captured logs.
    const errSerialized = JSON.stringify(err, Object.getOwnPropertyNames(err))
    expect(errSerialized.includes(SENTINEL_TOKEN)).toBe(false)
    const logsSerialized = JSON.stringify(captured)
    expect(logsSerialized.includes(SENTINEL_TOKEN)).toBe(false)
  })

  it('test 6 (security — Logger.ts:13-16, D4-30): token NEVER lands in any log entry meta', async () => {
    fetchMock.mockResolvedValueOnce(ok({ name: 'X', lastModified: 'x', version: 'v1', document: { id: '0:0', name: 'd', type: 'DOCUMENT', children: [] }, components: {}, componentSets: {}, schemaVersion: 0, styles: {} }))
    const { logger, captured } = silentLogger()
    const client = new FigmaClient({ token: SENTINEL_TOKEN, logger })
    await client.getFile('id')
    // Every captured log entry's meta MUST NOT contain the token.
    for (const entry of captured) {
      const serialized = JSON.stringify(entry)
      expect(serialized.includes(SENTINEL_TOKEN)).toBe(false)
    }
    // Also verify NO log entry's message contains the token (defense in depth).
    for (const entry of captured) {
      expect(entry.message.includes(SENTINEL_TOKEN)).toBe(false)
    }
  })

  // Proposal §2: rate-limit-type / plan-tier / upgrade-link / Retry-After
  // headers ride through to FigmaApiError as structured fields AND surface in
  // the error message.

  function rateLimitedResponse(headers: Record<string, string>, body: unknown = {}): Response {
    return new Response(JSON.stringify(body), {
      status: 429,
      headers: { 'content-type': 'application/json', ...headers },
    })
  }

  it('proposal §2: 429 response with all four diagnostic headers — FigmaApiError carries them as fields + in message', async () => {
    // Retry-After: 396507 exceeds the 60s ceiling so retry() throws immediately
    // without any real setTimeout — keeps the test fast and deterministic.
    fetchMock.mockResolvedValueOnce(rateLimitedResponse({
      'Retry-After': '396507',
      'x-figma-rate-limit-type': 'low',
      'x-figma-plan-tier': 'org',
      'x-figma-upgrade-link': 'https://www.figma.com/files?api_paywall=true',
    }, { message: 'rate limited' }))
    const { logger, captured } = silentLogger()
    const client = new FigmaClient({ token: SENTINEL_TOKEN, logger })
    let caught: unknown = null
    try {
      await client.getFile('id')
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(FigmaApiError)
    const err = caught as FigmaApiError
    expect(err.status).toBe(429)
    expect(err.rateLimitType).toBe('low')
    expect(err.planTier).toBe('org')
    expect(err.upgradeLink).toBe('https://www.figma.com/files?api_paywall=true')
    expect(err.retryAfterSeconds).toBe(396507)
    // Message composition surfaces all four diagnostic bits.
    expect(err.message).toContain('rate-limit-type=low')
    expect(err.message).toContain('plan-tier=org')
    expect(err.message).toContain('retry-after=396507s')
    expect(err.message).toContain('https://www.figma.com/files?api_paywall=true')
    // Token-safety: serialize ALL own enumerable + non-enumerable props.
    const errSerialized = JSON.stringify(err, Object.getOwnPropertyNames(err))
    expect(errSerialized.includes(SENTINEL_TOKEN)).toBe(false)
    expect(JSON.stringify(captured).includes(SENTINEL_TOKEN)).toBe(false)
  })

  it('proposal §2: non-retryable 4xx (403) with diagnostic headers — fields populated, retryable: false', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ message: 'forbidden' }), {
      status: 403,
      headers: {
        'content-type': 'application/json',
        'x-figma-rate-limit-type': 'high',
        'x-figma-plan-tier': 'pro',
        'x-figma-upgrade-link': 'https://www.figma.com/upgrade',
      },
    }))
    const { logger, captured } = silentLogger()
    const client = new FigmaClient({ token: SENTINEL_TOKEN, logger })
    let caught: unknown = null
    try {
      await client.getFile('id')
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(FigmaApiError)
    const err = caught as FigmaApiError
    expect(err.status).toBe(403)
    expect(err.retryable).toBe(false)
    expect(err.rateLimitType).toBe('high')
    expect(err.planTier).toBe('pro')
    expect(err.upgradeLink).toBe('https://www.figma.com/upgrade')
    // No Retry-After header was sent for this 4xx, so retryAfterSeconds is undefined.
    expect(err.retryAfterSeconds).toBeUndefined()
    expect(err.message).toContain('rate-limit-type=high')
    expect(err.message).toContain('plan-tier=pro')
    expect(err.message).toContain('https://www.figma.com/upgrade')
    const errSerialized = JSON.stringify(err, Object.getOwnPropertyNames(err))
    expect(errSerialized.includes(SENTINEL_TOKEN)).toBe(false)
    expect(JSON.stringify(captured).includes(SENTINEL_TOKEN)).toBe(false)
  })
})
