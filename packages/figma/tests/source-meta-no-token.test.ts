/**
 * Security regression — Threat T-08.1-token-leak (Plan 08.1-04 / RESEARCH.md
 * §12.2 T-1).
 *
 * After a `source: { file: 'rest', variables: 'rest' }` pull writes the three
 * artifacts to disk (`file.json`, `variables.json`, `source.meta.json`), the
 * SENTINEL value of `FIGMA_TOKEN` MUST NOT appear in ANY artifact's bytes.
 *
 * The threat model holds the auth token inside the `FigmaClient` closure;
 * `updateSourceMeta` writes provenance only (`{source, fetchedAt,
 * pluginVersion?}`); `writeArtifactToDisk` writes the validated REST response
 * body. None of those pathways should reach the token, so a regression here
 * means a writer was changed to leak the auth header by mistake.
 */
import type { SourceContext } from '@designspec/core'
import type { FigmaSourceOptions } from '../src/source.ts'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import * as path from 'node:path'
import process from 'node:process'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { figmaSource } from '../src/source.js'
import { silentLogger } from './helpers/silentLogger.js'

/**
 * RED-phase type-widening helper — see tests/source.test.ts for rationale.
 * Task 2 removes this when `source` is added to `FigmaSourceOptions`.
 */
interface D15FigmaSourceOptions {
  fileId: string
  token?: string
  baseUrl?: string
  source: { file: 'rest' | 'plugin', variables: 'rest' | 'plugin' }
  artifactsDir?: string
}
function figmaSourceD15(opts: D15FigmaSourceOptions): ReturnType<typeof figmaSource> {
  return figmaSource(opts as unknown as FigmaSourceOptions)
}

const SENTINEL_TOKEN = 'figd_SENTINELxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'

const POLYMORPHIC_BODY = {
  name: 'X',
  lastModified: 'x',
  version: 'v1',
  document: { id: '0:0', name: 'd', type: 'DOCUMENT', children: [] },
  components: {},
  componentSets: {},
  schemaVersion: 0,
  styles: {},
  meta: { variables: {}, variableCollections: {} },
}

function makeOkResponse(body: unknown = POLYMORPHIC_BODY): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

describe('security: FIGMA_TOKEN never persisted (T-1)', () => {
  let originalEnv: string | undefined
  let fetchMock: ReturnType<typeof vi.fn>
  let tmpDir: string
  let artifactsDir: string

  beforeEach(async () => {
    originalEnv = process.env.FIGMA_TOKEN
    process.env.FIGMA_TOKEN = SENTINEL_TOKEN
    tmpDir = mkdtempSync(path.join(tmpdir(), 'figma-no-token-'))
    artifactsDir = path.join(tmpDir, 'designspec', 'figma')

    fetchMock = vi.fn().mockImplementation(() => Promise.resolve(makeOkResponse()))
    vi.stubGlobal('fetch', fetchMock)

    const { logger } = silentLogger()
    const adapter = figmaSourceD15({
      fileId: 'test-file-id',
      source: { file: 'rest', variables: 'rest' },
    })
    await adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    rmSync(tmpDir, { recursive: true, force: true })
    if (originalEnv === undefined)
      delete process.env.FIGMA_TOKEN
    else
      process.env.FIGMA_TOKEN = originalEnv
  })

  it('source.meta.json does NOT contain SENTINEL token substring', () => {
    const p = path.join(artifactsDir, 'source.meta.json')
    expect(existsSync(p)).toBe(true)
    const content = readFileSync(p, 'utf8')
    expect(content).not.toContain(SENTINEL_TOKEN)
  })

  it('file.json does NOT contain SENTINEL token substring', () => {
    const p = path.join(artifactsDir, 'file.json')
    expect(existsSync(p)).toBe(true)
    const content = readFileSync(p, 'utf8')
    expect(content).not.toContain(SENTINEL_TOKEN)
  })

  it('variables.json does NOT contain SENTINEL token substring', () => {
    const p = path.join(artifactsDir, 'variables.json')
    expect(existsSync(p)).toBe(true)
    const content = readFileSync(p, 'utf8')
    expect(content).not.toContain(SENTINEL_TOKEN)
  })
})
