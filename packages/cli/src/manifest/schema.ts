/**
 * Placeholder type-only schema for the change manifest (Phase 7 D7-30).
 *
 * Plan 07-01 ships these as type-only stubs so the public-surface drift test
 * for `@designspec/cli` (D7-30) can lock the export tuple now. The CONCRETE
 * schema — Zod validators, branded types, runtime serializer/parser — lands
 * in Plan 07-04 per `docs/technical-spec.md:511-545`.
 *
 * The shape mirrors what 07-04 will validate:
 *   - bucket diff lists for components and tokens
 *   - schemaVersion: 1 (semver-locked output schema)
 *   - source kind discriminator (only 'figma' in v1)
 *   - issues stream from the pull pipeline
 */
import type { Issue } from '@designspec/core'

export interface ChangeManifestComponentBuckets {
  added: string[]
  removed: string[]
  renamed: Array<{ from: string, to: string }>
  modified: string[]
}

export interface ChangeManifestTokenBuckets {
  added: string[]
  removed: string[]
  renamed: Array<{ from: string, to: string }>
  modified: string[]
}

export interface ChangeManifest {
  schemaVersion: 1
  pulledAt: string
  source: { kind: 'figma', fileId: string }
  components: ChangeManifestComponentBuckets
  tokens: ChangeManifestTokenBuckets
  issues: Issue[]
}
