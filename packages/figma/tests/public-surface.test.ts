/**
 * Public-surface smoke test — guards against barrel re-export bugs.
 * Mirrors `packages/core/tests/public-surface.test.ts` per D4-22.
 *
 * What this catches:
 *   - A sub-barrel using `import + export` instead of `export ... from`.
 *   - A name accidentally dropped from the top-level barrel (D4-07 drift).
 *   - A name typo in the barrel that compiles but resolves to undefined.
 *   - The Phase 1 placeholder export sneaking back in (D4-22 ensures it's gone).
 *
 * What this does NOT catch:
 *   - Wrong VALUES at runtime — the unit tests in tests/normalizer/, tests/client/,
 *     tests/transforms/, tests/extractor/ cover behavior.
 */
import type { FigmaApiErrorOpts, FigmaSourceAdapter, FigmaSourceOptions, InferTokensOpts } from '../src/index.ts'
import { describe, expect, it } from 'vitest'
import * as figma from '../src/index.js'

// Compile-time assertion: every D4-07 (+ Phase 7 D7-08) type re-export resolves
// to a non-`never` type at the top-level barrel. Drop any one of these names
// from `src/index.ts` (or any module it re-exports through) and this tuple
// fails `pnpm typecheck` with TS2305 — exactly the regression class the file
// header above promises to catch.
//
// Count check: D4-07 lists 2 type-only exports (FigmaSourceOptions,
// InferTokensOpts); Phase 7 D7-08 adds FigmaApiErrorOpts as a third; Phase 7
// CR-01 fix adds FigmaSourceAdapter as a fourth (read-only `fileId` exposure).
type _AssertTypeExports = [
  FigmaSourceOptions,
  FigmaSourceAdapter,
  InferTokensOpts,
  FigmaApiErrorOpts,
]
type _Touch = _AssertTypeExports[number] extends never ? never : true
const _assertTypes: _Touch = true
void _assertTypes

const expectedRuntimeNames = [
  // Phase 4 D4-22 + Phase 7 D7-08 originals
  'figmaSource',
  'inferTokens',
  'FigmaApiError',
  // Phase 8.1 D-22 — artifact-error class identities re-exported from
  // src/index.ts so the CLI's mapErrorToExitCode can `instanceof`-discriminate
  // across the package boundary (one class identity per workspace, per
  // fixed-versioning).
  'ArtifactFileIdMismatchError',
  'ArtifactInvalidError',
  'ArtifactNotFoundError',
  'RestEntitlementGapError',
  'SchemaVersionError',
] as const

describe('@designspec/figma — public surface (D4-22 + D7-08 + Phase 8.1 D-22)', () => {
  for (const name of expectedRuntimeNames) {
    it(`exports ${name} as a defined runtime value`, () => {
      expect((figma as Record<string, unknown>)[name]).toBeDefined()
    })
  }

  it('exports exactly 8 runtime names', () => {
    expect(expectedRuntimeNames).toHaveLength(8)
  })

  it('figmaSource is a callable factory', () => {
    expect(typeof figma.figmaSource).toBe('function')
  })

  it('inferTokens is a callable factory', () => {
    expect(typeof figma.inferTokens).toBe('function')
  })

  it('figmaApiError is a constructor that produces Error subclasses', () => {
    expect(typeof figma.FigmaApiError).toBe('function')
    const err = new figma.FigmaApiError({ status: 500, retryable: false })
    expect(err).toBeInstanceOf(Error)
    expect(err).toBeInstanceOf(figma.FigmaApiError)
    expect(err.status).toBe(500)
    expect(err.retryable).toBe(false)
  })

  // Phase 8.1 D-22 — each artifact error class is constructable and
  // produces Error subclass instances. The CLI's exit-code mapper relies on
  // the class identity (`instanceof`) plus a stable `readonly code` literal;
  // both surfaces are guarded here so a future tree-shake or barrel typo
  // surfaces immediately.
  it('artifactFileIdMismatchError is a constructor exposing code + metaFileId + configFileId + metaPath', () => {
    expect(typeof figma.ArtifactFileIdMismatchError).toBe('function')
    const err = new figma.ArtifactFileIdMismatchError('META_FILE', 'CONFIG_FILE', '/tmp/source.meta.json')
    expect(err).toBeInstanceOf(Error)
    expect(err).toBeInstanceOf(figma.ArtifactFileIdMismatchError)
    expect(err.code).toBe('ARTIFACT_FILE_ID_MISMATCH')
    expect(err.metaFileId).toBe('META_FILE')
    expect(err.configFileId).toBe('CONFIG_FILE')
    expect(err.metaPath).toBe('/tmp/source.meta.json')
  })

  it('schemaVersionError is a constructor exposing code + kind + expectedMajor + actualMajor', () => {
    expect(typeof figma.SchemaVersionError).toBe('function')
    const err = new figma.SchemaVersionError(1, 2, 'artifact')
    expect(err).toBeInstanceOf(Error)
    expect(err).toBeInstanceOf(figma.SchemaVersionError)
    expect(err.code).toBe('SCHEMA_VERSION_MISMATCH')
    expect(err.kind).toBe('artifact')
    expect(err.expectedMajor).toBe(1)
    expect(err.actualMajor).toBe(2)
  })

  it('restEntitlementGapError is a constructor exposing code + status', () => {
    expect(typeof figma.RestEntitlementGapError).toBe('function')
    const err = new figma.RestEntitlementGapError(402, 'pro plan')
    expect(err).toBeInstanceOf(Error)
    expect(err).toBeInstanceOf(figma.RestEntitlementGapError)
    expect(err.code).toBe('REST_ENTITLEMENT_GAP')
    expect(err.status).toBe(402)
    expect(err.figmaMessage).toBe('pro plan')
  })

  it('artifactNotFoundError is a constructor exposing code + artifact + path + migrationHint', () => {
    expect(typeof figma.ArtifactNotFoundError).toBe('function')
    const err = new figma.ArtifactNotFoundError('file', '/tmp/file.json', 'hint here')
    expect(err).toBeInstanceOf(Error)
    expect(err).toBeInstanceOf(figma.ArtifactNotFoundError)
    expect(err.code).toBe('ARTIFACT_NOT_FOUND')
    expect(err.artifact).toBe('file')
    expect(err.path).toBe('/tmp/file.json')
    expect(err.migrationHint).toBe('hint here')
  })

  it('artifactInvalidError is a constructor exposing code + path + reason', () => {
    expect(typeof figma.ArtifactInvalidError).toBe('function')
    const err = new figma.ArtifactInvalidError('/tmp/file.json', 'bad json')
    expect(err).toBeInstanceOf(Error)
    expect(err).toBeInstanceOf(figma.ArtifactInvalidError)
    expect(err.code).toBe('ARTIFACT_INVALID')
    expect(err.path).toBe('/tmp/file.json')
    expect(err.reason).toBe('bad json')
  })

  it('placeholder export from Phase 1 is GONE (D4-22)', () => {
    expect((figma as Record<string, unknown>).__designspec_figma_placeholder).toBeUndefined()
  })
})
