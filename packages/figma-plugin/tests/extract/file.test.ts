import type { ExtractFileInput } from '../../src/extract/file.js'
/**
 * Plan 08.1-05 Task 2 (RED) — fixture-driven tests for extractFile.
 *
 * Per D-32: extractFile is a thin passthrough that composes a fileArtifactSchema-
 * shaped envelope (mirror of Figma REST GET /v1/files/:id). Heavy lifting
 * (document walk, components extraction, styles aggregation) happens at the
 * call site (Plan 06's code.ts); this test only verifies envelope conformance.
 *
 * RED gate: imports a not-yet-existent module at `../../src/extract/file.js`.
 */
import { describe, expect, it } from 'vitest'
import { extractFile } from '../../src/extract/file.js'
import { loadFixture } from '../helpers/loadFixture.js'

describe('extractFile (Plan 08.1-05 / D-32 pure function)', () => {
  it('f1 — happy path: maps a single-page file fixture to the FileArtifact-shaped envelope', () => {
    const input = loadFixture<ExtractFileInput>('raw/file-single-page.json')
    const expected = loadFixture<unknown>('expected/file-single-page.expected.json')
    expect(extractFile(input)).toEqual(expected)
  })

  it('f2 — envelope conformance: returns name, lastModified, version, document, components, styles', () => {
    const input = loadFixture<ExtractFileInput>('raw/file-single-page.json')
    const result = extractFile(input) as Record<string, unknown>
    // Required by fileArtifactSchema (Plan 02): name, lastModified, version, document, components, styles
    expect(result.name).toBe('Test Doc')
    expect(typeof result.lastModified).toBe('string')
    expect(typeof result.version).toBe('string')
    expect(result.document).toBeDefined()
    expect(result.components).toBeDefined()
    expect(result.styles).toBeDefined()
  })

  it('f3 — required-field guard: throws TypeError when a required field is missing', () => {
    const valid = loadFixture<ExtractFileInput>('raw/file-single-page.json')
    // Omit each required field one at a time and verify the guard fires.
    for (const required of ['name', 'lastModified', 'version', 'document', 'components', 'styles'] as const) {
      const broken = { ...valid } as Partial<ExtractFileInput>
      delete broken[required]
      expect(() => extractFile(broken as ExtractFileInput)).toThrow(TypeError)
    }
  })
})
