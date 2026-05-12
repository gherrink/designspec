// Phase 8.1 Plan 03 — RED gate.
//
// Tests for `packages/figma/src/artifactIO.ts` (atomic disk-IO contract for
// the three on-disk artifacts authored by Plan 02's Zod schemas) and
// `packages/figma/src/artifactErrors.ts` (five typed error classes shared by
// the disk reader + REST writer + plan 04 source.ts).
//
// These tests intentionally fail at this point: `artifactIO.ts` and
// `artifactErrors.ts` do not yet exist. Importing the named exports from
// them yields module-not-found errors (TS / Vitest), so vitest reports
// `FAIL` and the RED gate is satisfied. Task 2 makes them pass.
//
// Test groups mirror VALIDATION.md per-task "behavior" enumeration:
//   describe('readArtifactFromDisk')         — 4 cases
//   describe('writeArtifactToDisk (atomic)') — 4 cases
//   describe('updateSourceMeta')             — 4 cases
//   describe('checkArtifactSchemaVersion')   — 3 cases
//   describe('checkPluginVersion')           — 3 cases
// 18 it() bodies total.

import { mkdtempSync, rmSync } from 'node:fs'
import * as fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  ArtifactFileIdMismatchError,
  ArtifactInvalidError,
  ArtifactNotFoundError,
  SchemaVersionError,
} from '../src/artifactErrors.js'
import {
  checkArtifactSchemaVersion,
  checkPluginVersion,
  readArtifactFromDisk,
  updateSourceMeta,
  writeArtifactToDisk,
} from '../src/artifactIO.js'
import {
  sourceMetaSchema,
  variablesArtifactSchema,
} from '../src/artifactSchemas.js'

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const VALID_VARIABLES_BODY = {
  status: 200,
  error: false,
  meta: {
    variables: {
      'VariableID:1:1': {
        id: 'VariableID:1:1',
        name: 'color/brand',
        resolvedType: 'COLOR',
        valuesByMode: { 'mode-1': { r: 1, g: 0, b: 0, a: 1 } },
        variableCollectionId: 'VariableCollectionId:1',
      },
    },
    variableCollections: {
      'VariableCollectionId:1': {
        id: 'VariableCollectionId:1',
        name: 'Brand',
        modes: [{ modeId: 'mode-1', name: 'Default' }],
        defaultModeId: 'mode-1',
      },
    },
  },
}

// ---------------------------------------------------------------------------
// describe('readArtifactFromDisk') — 4 cases
// ---------------------------------------------------------------------------

describe('readArtifactFromDisk', () => {
  let dir: string

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'figma-artifact-io-'))
  })
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('returns the parsed body when file exists and Zod validates', async () => {
    const p = path.join(dir, 'variables.json')
    await fs.writeFile(p, JSON.stringify(VALID_VARIABLES_BODY), 'utf8')
    const result = await readArtifactFromDisk(p, variablesArtifactSchema)
    expect(result.meta.variables['VariableID:1:1']).toBeDefined()
    expect(result.meta.variableCollections['VariableCollectionId:1']).toBeDefined()
  })

  it('throws ArtifactNotFoundError on ENOENT with non-empty migration hint mentioning path', async () => {
    const p = path.join(dir, 'missing.json')
    let caught: unknown
    try {
      await readArtifactFromDisk(p, variablesArtifactSchema)
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(ArtifactNotFoundError)
    const err = caught as ArtifactNotFoundError
    expect(err.code).toBe('ARTIFACT_NOT_FOUND')
    expect(typeof err.migrationHint).toBe('string')
    expect(err.migrationHint.length).toBeGreaterThan(0)
    expect(err.migrationHint).toContain(p)
  })

  it('throws ArtifactInvalidError on JSON parse failure', async () => {
    const p = path.join(dir, 'bad.json')
    await fs.writeFile(p, '{ not json', 'utf8')
    let caught: unknown
    try {
      await readArtifactFromDisk(p, variablesArtifactSchema)
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(ArtifactInvalidError)
    const err = caught as ArtifactInvalidError
    expect(err.code).toBe('ARTIFACT_INVALID')
    expect(err.reason).toMatch(/json-parse/i)
  })

  it('throws ArtifactInvalidError on Zod validation failure (missing meta field)', async () => {
    const p = path.join(dir, 'bad-shape.json')
    // Missing `meta` field → variablesArtifactSchema.parse() throws.
    await fs.writeFile(p, JSON.stringify({ status: 200, error: false }), 'utf8')
    let caught: unknown
    try {
      await readArtifactFromDisk(p, variablesArtifactSchema)
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(ArtifactInvalidError)
    const err = caught as ArtifactInvalidError
    expect(err.code).toBe('ARTIFACT_INVALID')
    expect(err.reason).toMatch(/schema-validation|Zod|issues/)
  })
})

// ---------------------------------------------------------------------------
// describe('writeArtifactToDisk (atomic)') — 4 cases
// ---------------------------------------------------------------------------

describe('writeArtifactToDisk (atomic)', () => {
  let dir: string

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'figma-artifact-io-'))
  })
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('writes a file at the expected path with pretty-printed JSON + trailing newline', async () => {
    const p = path.join(dir, 'file.json')
    await writeArtifactToDisk(p, { hello: 'world' })
    const raw = await fs.readFile(p, 'utf8')
    expect(raw).toBe(`${JSON.stringify({ hello: 'world' }, null, 2)}\n`)
  })

  it('removes the temp file after a successful write', async () => {
    const p = path.join(dir, 'file.json')
    await writeArtifactToDisk(p, { hello: 'world' })
    const tmpFiles = (await fs.readdir(dir)).filter(f => f.endsWith('.tmp'))
    expect(tmpFiles).toHaveLength(0)
  })

  it('creates the target directory recursively via mkdir -p', async () => {
    const p = path.join(dir, 'deeply', 'nested', 'dir', 'file.json')
    await writeArtifactToDisk(p, { hello: 'world' })
    const raw = await fs.readFile(p, 'utf8')
    expect(JSON.parse(raw)).toEqual({ hello: 'world' })
  })

  it.skipIf(process.platform === 'win32')('cleans up tmp on rename error and rethrows', async () => {
    const targetDir = path.join(dir, 'readonly')
    await fs.mkdir(targetDir)
    // Create the destination file first so we can chmod the dir; the dir
    // chmod 0o500 (read+execute, no write) prevents the rename target from
    // being created/renamed-over.
    await fs.chmod(targetDir, 0o500)
    const target = path.join(targetDir, 'file.json')
    try {
      await expect(writeArtifactToDisk(target, { hello: 'world' })).rejects.toThrow()
    }
    finally {
      // Restore mode so afterEach can rm the tree.
      await fs.chmod(targetDir, 0o700)
    }
    const tmpFiles = (await fs.readdir(targetDir)).filter(f => f.endsWith('.tmp'))
    expect(tmpFiles).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// describe('updateSourceMeta') — 4 cases
// ---------------------------------------------------------------------------

describe('updateSourceMeta', () => {
  let dir: string

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'figma-artifact-io-'))
  })
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('first call creates source.meta.json with the skeleton + the new block', async () => {
    const fileId = 'FILE_ID_AAA'
    await updateSourceMeta(
      dir,
      'file',
      { source: 'rest', fetchedAt: '2026-05-12T00:00:00Z' },
      fileId,
    )
    const metaPath = path.join(dir, 'source.meta.json')
    const raw = await fs.readFile(metaPath, 'utf8')
    const meta = sourceMetaSchema.parse(JSON.parse(raw))
    expect(meta.designspecArtifactSchemaVersion).toBe(1)
    expect(meta.fileId).toBe(fileId)
    expect(meta.artifacts.file).toEqual({
      source: 'rest',
      fetchedAt: '2026-05-12T00:00:00Z',
    })
    expect(meta.artifacts.variables).toBeUndefined()
  })

  it('second call (different artifact) preserves the first artifact block verbatim', async () => {
    const fileId = 'FILE_ID_BBB'
    await updateSourceMeta(
      dir,
      'file',
      { source: 'rest', fetchedAt: '2026-05-12T00:00:00Z' },
      fileId,
    )
    await updateSourceMeta(
      dir,
      'variables',
      { source: 'plugin', fetchedAt: '2026-05-12T01:00:00Z', pluginVersion: '0.6.0' },
      fileId,
    )
    const metaPath = path.join(dir, 'source.meta.json')
    const raw = await fs.readFile(metaPath, 'utf8')
    const meta = sourceMetaSchema.parse(JSON.parse(raw))
    // First block preserved verbatim.
    expect(meta.artifacts.file).toEqual({
      source: 'rest',
      fetchedAt: '2026-05-12T00:00:00Z',
    })
    // Second block written.
    expect(meta.artifacts.variables).toEqual({
      source: 'plugin',
      fetchedAt: '2026-05-12T01:00:00Z',
      pluginVersion: '0.6.0',
    })
  })

  it('throws ArtifactFileIdMismatchError when existing meta has different fileId', async () => {
    const fileIdA = 'FILE_ID_AAA'
    const fileIdB = 'FILE_ID_BBB'
    await updateSourceMeta(
      dir,
      'file',
      { source: 'rest', fetchedAt: '2026-05-12T00:00:00Z' },
      fileIdA,
    )
    let caught: unknown
    try {
      await updateSourceMeta(
        dir,
        'variables',
        { source: 'rest', fetchedAt: '2026-05-12T01:00:00Z' },
        fileIdB,
      )
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(ArtifactFileIdMismatchError)
    const err = caught as ArtifactFileIdMismatchError
    expect(err.code).toBe('ARTIFACT_FILE_ID_MISMATCH')
    expect(err.metaFileId).toBe(fileIdA)
    expect(err.configFileId).toBe(fileIdB)
  })

  it('re-writing same artifact replaces the block; sibling block preserved', async () => {
    const fileId = 'FILE_ID_CCC'
    // Seed both blocks.
    await updateSourceMeta(
      dir,
      'file',
      { source: 'rest', fetchedAt: '2026-05-12T00:00:00Z' },
      fileId,
    )
    await updateSourceMeta(
      dir,
      'variables',
      { source: 'plugin', fetchedAt: '2026-05-12T01:00:00Z', pluginVersion: '0.6.0' },
      fileId,
    )
    // Re-write the 'file' block (replace, not deep-merge inside).
    await updateSourceMeta(
      dir,
      'file',
      { source: 'plugin', fetchedAt: '2026-05-12T02:00:00Z', pluginVersion: '0.7.0' },
      fileId,
    )
    const metaPath = path.join(dir, 'source.meta.json')
    const raw = await fs.readFile(metaPath, 'utf8')
    const meta = sourceMetaSchema.parse(JSON.parse(raw))
    // 'file' is the new block — fully replaced (no leftover `source: 'rest'`).
    expect(meta.artifacts.file).toEqual({
      source: 'plugin',
      fetchedAt: '2026-05-12T02:00:00Z',
      pluginVersion: '0.7.0',
    })
    // Sibling 'variables' preserved.
    expect(meta.artifacts.variables).toEqual({
      source: 'plugin',
      fetchedAt: '2026-05-12T01:00:00Z',
      pluginVersion: '0.6.0',
    })
  })

  // CR-04 regression: a corrupt (e.g. hand-edited, truncated) source.meta.json
  // must surface as ArtifactInvalidError so the CLI's mapErrorToExitCode
  // routes it to the typed exit-6 (disk-IO/invalid-artifact) path. Pre-fix,
  // JSON.parse threw a SyntaxError with no .code field; the read-block's
  // `code !== 'ENOENT'` check let it propagate raw → exit 1 (generic),
  // breaking the typed-error contract for CI scripts.
  it('cR-04: throws ArtifactInvalidError when existing source.meta.json is not valid JSON', async () => {
    const metaPath = path.join(dir, 'source.meta.json')
    await fs.writeFile(metaPath, '{not-json', 'utf8')
    let caught: unknown
    try {
      await updateSourceMeta(
        dir,
        'file',
        { source: 'rest', fetchedAt: '2026-05-12T00:00:00Z' },
        'FILE_ID_DDD',
      )
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(ArtifactInvalidError)
    const err = caught as ArtifactInvalidError
    expect(err.code).toBe('ARTIFACT_INVALID')
    expect(err.path).toBe(metaPath)
    expect(err.reason).toMatch(/json-parse failed/)
  })

  // WR-03 regression: an existing source.meta.json with a missing or
  // empty fileId must surface as ArtifactInvalidError, NOT a
  // ArtifactFileIdMismatchError with "produced for file 'undefined'"
  // (broken stringification, operator-hostile).
  it('wR-03: throws ArtifactInvalidError when existing source.meta.json has no fileId', async () => {
    const metaPath = path.join(dir, 'source.meta.json')
    await fs.writeFile(
      metaPath,
      JSON.stringify({ designspecArtifactSchemaVersion: 1, artifacts: {} }),
      'utf8',
    )
    let caught: unknown
    try {
      await updateSourceMeta(
        dir,
        'file',
        { source: 'rest', fetchedAt: '2026-05-12T00:00:00Z' },
        'FILE_ID_EEE',
      )
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(ArtifactInvalidError)
    const err = caught as ArtifactInvalidError
    expect(err.code).toBe('ARTIFACT_INVALID')
    expect(err.path).toBe(metaPath)
    expect(err.reason).toMatch(/missing or empty fileId/)
  })
})

// ---------------------------------------------------------------------------
// describe('checkArtifactSchemaVersion') — 3 cases
// ---------------------------------------------------------------------------

describe('checkArtifactSchemaVersion', () => {
  it('passes silently when stored major matches expected', () => {
    expect(() => checkArtifactSchemaVersion(1, 1)).not.toThrow()
  })

  it('passes when stored is 1.5 and expected is 1 (permissive-minor)', () => {
    expect(() => checkArtifactSchemaVersion(1.5, 1)).not.toThrow()
  })

  it('throws SchemaVersionError when stored is 2 and expected is 1 with kind="artifact"', () => {
    let caught: unknown
    try {
      checkArtifactSchemaVersion(2, 1)
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(SchemaVersionError)
    const err = caught as SchemaVersionError
    expect(err.code).toBe('SCHEMA_VERSION_MISMATCH')
    expect(err.kind).toBe('artifact')
    expect(err.expectedMajor).toBe(1)
    expect(err.actualMajor).toBe(2)
  })
})

// ---------------------------------------------------------------------------
// describe('checkPluginVersion') — 3 cases
// ---------------------------------------------------------------------------

describe('checkPluginVersion', () => {
  it('passes when stored is "0.6.0" and supported major is 0', () => {
    expect(() => checkPluginVersion('0.6.0', 0)).not.toThrow()
  })

  it('throws SchemaVersionError when stored is "1.2.3" and supported major is 0 with kind="plugin"', () => {
    let caught: unknown
    try {
      checkPluginVersion('1.2.3', 0)
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(SchemaVersionError)
    const err = caught as SchemaVersionError
    expect(err.code).toBe('SCHEMA_VERSION_MISMATCH')
    expect(err.kind).toBe('plugin')
    expect(err.expectedMajor).toBe(0)
    expect(err.actualMajor).toBe(1)
  })

  it('throws SchemaVersionError when stored is not a semver (e.g. "abc")', () => {
    let caught: unknown
    try {
      checkPluginVersion('abc', 0)
    }
    catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(SchemaVersionError)
    const err = caught as SchemaVersionError
    expect(err.code).toBe('SCHEMA_VERSION_MISMATCH')
    expect(err.kind).toBe('plugin')
  })
})
