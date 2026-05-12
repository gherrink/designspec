// RED-gate placeholder for Plan 08.1-03 Task 1.
//
// Why types-without-runtime: this repo runs `pnpm -r typecheck` as a
// pre-commit hook (lefthook). A true RED commit (missing module) would be
// blocked there with TS2305 missing-export errors. We satisfy typecheck by
// declaring the five error class shapes with body fields here; the
// constructors do NOT initialize the runtime fields so the 18 RED-gate
// tests in tests/artifactIO.test.ts fail at runtime (instanceof checks
// fail because nothing is thrown). Task 2 (GREEN) replaces this file
// wholesale with the real error-class implementations per RESEARCH.md
// §6.5 / Pattern 16.

export class ArtifactNotFoundError extends Error {
  readonly code = 'ARTIFACT_NOT_FOUND' as const
  readonly artifact: 'file' | 'variables' | 'source.meta' = 'file'
  readonly path: string = ''
  readonly migrationHint: string = ''
}

export class ArtifactInvalidError extends Error {
  readonly code = 'ARTIFACT_INVALID' as const
  readonly path: string = ''
  readonly reason: string = ''
}

export class ArtifactFileIdMismatchError extends Error {
  readonly code = 'ARTIFACT_FILE_ID_MISMATCH' as const
  readonly metaFileId: string = ''
  readonly configFileId: string = ''
  readonly metaPath: string = ''
}

export class SchemaVersionError extends Error {
  readonly code = 'SCHEMA_VERSION_MISMATCH' as const
  readonly expectedMajor: number = 0
  readonly actualMajor: number = 0
  readonly kind: 'artifact' | 'plugin' = 'artifact'
}

export class RestEntitlementGapError extends Error {
  readonly code = 'REST_ENTITLEMENT_GAP' as const
  readonly status: 402 | 403 = 402
  readonly figmaMessage?: string
}
