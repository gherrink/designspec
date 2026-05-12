/**
 * Security regression — Threat T-08.1-fileid-confusion (Plan 08.1-04 / D-22 /
 * RESEARCH.md §12.2 T-4).
 *
 * If a pre-existing `source.meta.json` was produced for a different Figma
 * file (e.g. the user accidentally committed artifacts from a different
 * project), the pull MUST hard-error before any normalization runs. Silently
 * normalizing artifacts whose provenance disagrees with the configured
 * `fileId` would let a cross-file confusion silently flow into the IR.
 *
 * The disposition is `mitigate` (threat_model in PLAN.md): the cross-check
 * is `if (meta.fileId !== opts.fileId) throw ArtifactFileIdMismatchError`,
 * applied AFTER reading meta + BEFORE normalization.
 */
import type { SourceContext } from '@designspec/core'
import type { FigmaSourceOptions } from '../src/source.ts'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import * as path from 'node:path'
import process from 'node:process'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ArtifactFileIdMismatchError } from '../src/artifactErrors.js'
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

const SENTINEL_TOKEN = 'sentinel-figma-token-DO-NOT-LEAK'

const POLYMORPHIC_BODY = {
  name: 'X',
  lastModified: 'x',
  version: 'v1',
  document: { id: '0:0', name: 'd', type: 'DOCUMENT', children: [] },
  components: {},
  componentSets: {},
  schemaVersion: 0,
  styles: {},
}

const VARIABLES_BODY = {
  meta: { variables: {}, variableCollections: {} },
}

function makeMeta(fileId: string): unknown {
  return {
    designspecArtifactSchemaVersion: 1,
    fileId,
    artifacts: {
      file: { source: 'plugin', fetchedAt: '2024-01-01T00:00:00.000Z', pluginVersion: '0.6.0' },
      variables: { source: 'plugin', fetchedAt: '2024-01-01T00:00:00.000Z', pluginVersion: '0.6.0' },
    },
  }
}

function seed(artifactsDir: string, metaFileId: string): void {
  mkdirSync(artifactsDir, { recursive: true })
  writeFileSync(path.join(artifactsDir, 'file.json'), JSON.stringify(POLYMORPHIC_BODY), 'utf8')
  writeFileSync(path.join(artifactsDir, 'variables.json'), JSON.stringify(VARIABLES_BODY), 'utf8')
  writeFileSync(path.join(artifactsDir, 'source.meta.json'), JSON.stringify(makeMeta(metaFileId)), 'utf8')
}

describe('security: cross-file artifact swap prevention (T-4)', () => {
  let originalEnv: string | undefined
  let tmpDir: string
  let artifactsDir: string

  beforeEach(() => {
    originalEnv = process.env.FIGMA_TOKEN
    process.env.FIGMA_TOKEN = SENTINEL_TOKEN
    tmpDir = mkdtempSync(path.join(tmpdir(), 'figma-fileid-mm-'))
    artifactsDir = path.join(tmpDir, 'designspec', 'figma')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    rmSync(tmpDir, { recursive: true, force: true })
    if (originalEnv === undefined)
      delete process.env.FIGMA_TOKEN
    else
      process.env.FIGMA_TOKEN = originalEnv
  })

  it('throws ArtifactFileIdMismatchError when meta.fileId !== opts.fileId', async () => {
    seed(artifactsDir, 'WRONG_FILE_ID')

    const { logger } = silentLogger()
    const adapter = figmaSourceD15({
      fileId: 'MY_FILE_ID',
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
    expect(err.metaFileId).toBe('WRONG_FILE_ID')
    expect(err.configFileId).toBe('MY_FILE_ID')
    expect(err.metaPath).toBe(path.join(artifactsDir, 'source.meta.json'))
  })

  it('does NOT throw when meta.fileId === opts.fileId', async () => {
    seed(artifactsDir, 'MY_FILE_ID')

    const { logger } = silentLogger()
    const adapter = figmaSourceD15({
      fileId: 'MY_FILE_ID',
      source: { file: 'plugin', variables: 'plugin' },
    })
    // Must not throw an ArtifactFileIdMismatchError; the pull should complete
    // (the artifacts are valid + matching).
    await expect(adapter.pull({ log: logger, configDir: tmpDir } as SourceContext)).resolves.toBeDefined()
  })
})
