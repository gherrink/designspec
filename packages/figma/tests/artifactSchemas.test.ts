// Phase 8.1 Plan 02 — RED gate.
//
// Tests for `packages/figma/src/artifactSchemas.ts` (zod/mini schemas for the
// three on-disk artifacts: file.json, variables.json, source.meta.json).
//
// These tests intentionally fail at this point: the implementation file is a
// scaffolding stub from Plan 08.1-01 (export {}). The named exports
// (fileArtifactSchema, variablesArtifactSchema, sourceMetaSchema) do not yet
// exist; importing them yields `undefined`, so `.parse(...)` calls throw a
// TypeError, which Vitest reports as a failing test. Task 2 makes them pass.
//
// Test groups mirror VALIDATION.md per-task "Zod accepts/rejects/forward-compat":
//   describe('fileArtifactSchema')       — 4 cases
//   describe('variablesArtifactSchema')  — 4 cases
//   describe('sourceMetaSchema')         — 6 cases
// 14 it() bodies total.

import { describe, expect, it } from 'vitest'
import {
  fileArtifactSchema,
  sourceMetaSchema,
  variablesArtifactSchema,
} from '../src/artifactSchemas.js'

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const VALID_FILE_BODY = {
  name: 'Design System',
  lastModified: '2026-05-12T00:00:00Z',
  version: '1234567890',
  role: 'owner',
  editorType: 'figma',
  thumbnailUrl: 'https://figma-alpha.s3.amazonaws.com/thumbnails/abc.png',
  document: { id: '0:0', name: 'Document', type: 'DOCUMENT', children: [] },
  components: {},
  componentSets: {},
  styles: {},
  schemaVersion: 0,
}

const VALID_VARIABLES_BODY = {
  status: 200,
  error: false,
  meta: {
    variables: {
      'VariableID:1:1': {
        id: 'VariableID:1:1',
        name: 'color/brand',
        resolvedType: 'COLOR',
      },
    },
    variableCollections: {
      'VariableCollectionId:1:1': {
        id: 'VariableCollectionId:1:1',
        name: 'tokens',
      },
    },
  },
}

const VALID_SOURCE_META = {
  designspecArtifactSchemaVersion: 1,
  fileId: 'ABC123XYZ',
  artifacts: {
    file: {
      source: 'rest' as const,
      fetchedAt: '2026-05-12T00:00:00Z',
    },
  },
}

// Tiny helper: capture the issues array from a thrown ZodError without
// asserting on the constructor's class identity (the schema-level type the
// user sees is `ZodError`; zod/mini emits the same shape).
function getIssues(fn: () => unknown): Array<{ path: PropertyKey[], message: string }> {
  try {
    fn()
  }
  catch (e) {
    // zod errors expose `.issues`; we read it loosely to keep the test simple.
    const issues = (e as { issues?: unknown }).issues
    if (Array.isArray(issues))
      return issues as Array<{ path: PropertyKey[], message: string }>
  }
  return []
}

// ---------------------------------------------------------------------------
// fileArtifactSchema
// ---------------------------------------------------------------------------

describe('fileArtifactSchema', () => {
  it('parses a minimal valid GET /v1/files response body', () => {
    const result = fileArtifactSchema.parse(VALID_FILE_BODY)
    expect(result).toMatchObject({
      name: 'Design System',
      lastModified: '2026-05-12T00:00:00Z',
      version: '1234567890',
    })
  })

  it('throws ZodError when `name` is missing (path includes `name`)', () => {
    const { name: _name, ...withoutName } = VALID_FILE_BODY
    expect(() => fileArtifactSchema.parse(withoutName)).toThrow()
    const issues = getIssues(() => fileArtifactSchema.parse(withoutName))
    expect(issues.some(i => i.path.join('.') === 'name')).toBe(true)
  })

  it('throws ZodError when `lastModified` is a number instead of a string', () => {
    const bad = { ...VALID_FILE_BODY, lastModified: 12345 }
    expect(() => fileArtifactSchema.parse(bad)).toThrow()
    const issues = getIssues(() => fileArtifactSchema.parse(bad))
    expect(issues.some(i => i.path.join('.') === 'lastModified')).toBe(true)
  })

  it('preserves unknown top-level fields (forward-compat per Pitfall 1)', () => {
    const future = { ...VALID_FILE_BODY, futureFigmaField: 'hello' }
    const result = fileArtifactSchema.parse(future) as Record<string, unknown>
    expect(result.futureFigmaField).toBe('hello')
  })
})

// ---------------------------------------------------------------------------
// variablesArtifactSchema
// ---------------------------------------------------------------------------

describe('variablesArtifactSchema', () => {
  it('parses VALID_VARIABLES_BODY', () => {
    const result = variablesArtifactSchema.parse(VALID_VARIABLES_BODY)
    expect(result).toMatchObject({
      meta: {
        variables: { 'VariableID:1:1': { name: 'color/brand' } },
        variableCollections: { 'VariableCollectionId:1:1': { name: 'tokens' } },
      },
    })
  })

  it('throws ZodError when `meta.variables` is an array instead of a Record', () => {
    const bad = { meta: { variables: [], variableCollections: {} } }
    expect(() => variablesArtifactSchema.parse(bad)).toThrow()
    const issues = getIssues(() => variablesArtifactSchema.parse(bad))
    expect(issues.some(i => i.path.join('.').startsWith('meta.variables'))).toBe(true)
  })

  it('throws ZodError when top-level `meta` is missing', () => {
    const bad = { status: 200 }
    expect(() => variablesArtifactSchema.parse(bad)).toThrow()
    const issues = getIssues(() => variablesArtifactSchema.parse(bad))
    expect(issues.some(i => i.path.join('.') === 'meta')).toBe(true)
  })

  it('passes loose-object semantics through to inner Record values', () => {
    // meta.variables['ID'] carries unknown keys; record value is z.unknown(),
    // so any shape under each variable id parses cleanly.
    const withUnknownInnerKeys = {
      meta: {
        variables: { 'VariableID:1:1': { surpriseKey: 'lorem', name: 'x' } },
        variableCollections: {},
      },
    }
    const result = variablesArtifactSchema.parse(withUnknownInnerKeys) as {
      meta: { variables: Record<string, { surpriseKey?: string }> }
    }
    expect(result.meta.variables['VariableID:1:1']?.surpriseKey).toBe('lorem')
  })
})

// ---------------------------------------------------------------------------
// sourceMetaSchema
// ---------------------------------------------------------------------------

describe('sourceMetaSchema', () => {
  it('parses a minimal valid meta', () => {
    const result = sourceMetaSchema.parse(VALID_SOURCE_META)
    expect(result).toMatchObject({
      designspecArtifactSchemaVersion: 1,
      fileId: 'ABC123XYZ',
      artifacts: { file: { source: 'rest' } },
    })
  })

  it('throws when `designspecArtifactSchemaVersion` is missing', () => {
    const { designspecArtifactSchemaVersion: _v, ...bad } = VALID_SOURCE_META
    expect(() => sourceMetaSchema.parse(bad)).toThrow()
    const issues = getIssues(() => sourceMetaSchema.parse(bad))
    expect(
      issues.some(i => i.path.join('.') === 'designspecArtifactSchemaVersion'),
    ).toBe(true)
  })

  it('throws when `artifacts.variables.source` is `auto` (not in enum)', () => {
    const bad = {
      ...VALID_SOURCE_META,
      artifacts: {
        variables: { source: 'auto', fetchedAt: '2026-05-12T00:00:00Z' },
      },
    }
    expect(() => sourceMetaSchema.parse(bad)).toThrow()
    const issues = getIssues(() => sourceMetaSchema.parse(bad))
    expect(
      issues.some(i => i.path.join('.') === 'artifacts.variables.source'),
    ).toBe(true)
  })

  it('throws when source==="plugin" but pluginVersion is missing', () => {
    const bad = {
      ...VALID_SOURCE_META,
      artifacts: {
        file: { source: 'plugin', fetchedAt: '2026-05-12T00:00:00Z' },
      },
    }
    expect(() => sourceMetaSchema.parse(bad)).toThrow()
    const issues = getIssues(() => sourceMetaSchema.parse(bad))
    // Cross-field refine: the issue path MUST identify the missing
    // pluginVersion so callers (Plan 03's load-time check) can surface a
    // useful error.
    expect(
      issues.some(i => i.path.join('.').includes('pluginVersion')),
    ).toBe(true)
  })

  it('parses when source==="plugin" AND pluginVersion is set', () => {
    const ok = {
      ...VALID_SOURCE_META,
      artifacts: {
        file: {
          source: 'plugin' as const,
          fetchedAt: '2026-05-12T00:00:00Z',
          pluginVersion: '0.6.0',
        },
      },
    }
    const result = sourceMetaSchema.parse(ok) as {
      artifacts: { file?: { pluginVersion?: string } }
    }
    expect(result.artifacts.file?.pluginVersion).toBe('0.6.0')
  })

  it('preserves unknown top-level fields (forward-compat)', () => {
    const future = { ...VALID_SOURCE_META, futureMetaField: 'hello' }
    const result = sourceMetaSchema.parse(future) as Record<string, unknown>
    expect(result.futureMetaField).toBe('hello')
  })
})
