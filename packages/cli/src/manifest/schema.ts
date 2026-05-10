/**
 * Concrete `ChangeManifest` schema (Phase 7 Plan 04 — REPLACES the Plan 01
 * placeholder).
 *
 * Source of truth: `docs/technical-spec.md:511-545`. CON-change-manifest-schema
 * commits this shape under semver from v1; future schema changes require a
 * major version bump.
 *
 * Public surface (locked by `tests/public-surface.test.ts` — D7-30):
 *   - `ChangeManifest` (type)
 *   - `ChangeManifestComponentBuckets` (type)
 *   - `ChangeManifestTokenBuckets` (type)
 *
 * Plan 04 ALSO exports `MANIFEST_SCHEMA_VERSION` runtime constant for use by
 * `buildManifest`; that constant is internal-only, NOT part of the public
 * surface tuple.
 */
import type { Issue } from '@designspec/core'

/**
 * Schema version constant. Always `1` in v1.
 *
 * Future schema changes require a major version bump per
 * CON-change-manifest-schema. Kept as a typed const so a) `buildManifest`
 * stamps it without a magic number, and b) `ChangeManifest.schemaVersion`
 * narrows to the literal type at compile time.
 */
export const MANIFEST_SCHEMA_VERSION = 1 as const

export interface ChangeManifestComponentBuckets {
  /** Component names added since the previous run. */
  added: string[]
  /** Component names removed since the previous run. */
  removed: string[]
  /** Component renames as `{ from: oldName, to: newName }` pairs. */
  renamed: Array<{ from: string, to: string }>
  /** Component names whose content hash changed (renames excluded — see D7-24). */
  modified: string[]
}

export interface ChangeManifestTokenBuckets {
  added: string[]
  removed: string[]
  renamed: Array<{ from: string, to: string }>
  modified: string[]
}

export interface ChangeManifestSource {
  kind: 'figma'
  fileId: string
}

/**
 * `last-pull.json` schema (CON-change-manifest-schema, technical-spec lines
 * 511-545).
 *
 * Aggregation contract (REQ-change-manifest):
 *   - `issues` holds the Issue records collected from the source adapter,
 *     pipeline transforms, and emitters during the pull. Each Issue's
 *     `source` field is preserved verbatim — the manifest does NOT collapse
 *     or re-stamp it.
 *   - Component identity uses `Component.id` (Phase 4 D4-12 = stable Figma
 *     component key), NOT the name. Renames are detected as `{from, to}`,
 *     not as remove+add (PRD Resolved Decision #6).
 *   - Token identity uses `TokenVariable.id` similarly.
 */
export interface ChangeManifest {
  /** Always `1` in v1; future schema changes require a major version bump. */
  schemaVersion: typeof MANIFEST_SCHEMA_VERSION
  /** ISO timestamp at manifest write time. */
  pulledAt: string
  source: ChangeManifestSource
  components: ChangeManifestComponentBuckets
  tokens: ChangeManifestTokenBuckets
  /**
   * Issue records aggregated across source/transform/emitter/validate.
   * Each Issue's `source` field is preserved verbatim per REQ-change-manifest.
   */
  issues: Issue[]
}
