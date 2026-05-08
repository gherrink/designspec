import type { SourceContext } from '@designspec/core'
import process from 'node:process'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { figmaSource } from '../src/source.js'
import { silentLogger } from './helpers/silentLogger.js'

/**
 * Tests for the `figmaSource()` factory (D4-21, D4-29, D4-30).
 *
 * The fetch mock returns a single polymorphic JSON body that satisfies
 * `GetFileResponse`, `GetFileMetaResponse`, AND `GetLocalVariablesResponse`
 * simultaneously — each typed cast in `FigmaClient` reads only the fields it
 * needs. `mockImplementation` (NOT `mockResolvedValue`) is required because
 * `Response.json()` consumes the body; reusing one Response across three
 * fetches would throw "Body has already been read".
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
  // GetFileMetaResponse fields
  file: { name: 'X', lastModified: 'x', version: 'v1' },
  // GetLocalVariablesResponse fields
  meta: { variables: {}, variableCollections: {} },
}

function makeOkResponse(): Response {
  return new Response(JSON.stringify(POLYMORPHIC_BODY), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

describe('figmaSource() factory (D4-21)', () => {
  let originalEnv: string | undefined
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    originalEnv = process.env.FIGMA_TOKEN
    fetchMock = vi.fn().mockImplementation(() => Promise.resolve(makeOkResponse()))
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

  it('test 3: reads token from process.env.FIGMA_TOKEN when opts.token unset', async () => {
    process.env.FIGMA_TOKEN = SENTINEL_TOKEN
    const { logger } = silentLogger()
    const adapter = figmaSource({ fileId: 'test' })
    const ir = await adapter.pull({ log: logger } as SourceContext)
    // Verify all three endpoints were called with the env-token auth header.
    expect(fetchMock).toHaveBeenCalled()
    const headers = new Headers((fetchMock.mock.calls[0]![1] as RequestInit).headers)
    expect(headers.get('X-Figma-Token')).toBe(SENTINEL_TOKEN)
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
})
