// @designspec/figma/artifact-schemas — Phase 8.1 sub-export.
//
// Three schemas validating the on-disk source artifact contract:
//   - fileArtifactSchema       → <artifactsDir>/file.json
//   - variablesArtifactSchema  → <artifactsDir>/variables.json
//   - sourceMetaSchema         → <artifactsDir>/source.meta.json
//
// They are the single source of truth used in three places:
//   1. REST writer in @designspec/figma — validates the Figma API response
//      shape before disk-write (Plan 04).
//   2. @designspec/figma-plugin — validates the extracted shape before
//      postMessage / browser download (Plan 06).
//   3. Disk reader in @designspec/figma — validates the artifact on load
//      before normalization (Plan 03).
//
// Why `zod/mini` (D-08): bundle thrift. Full `zod` is ~5.36 KB min+gz; the
// `zod/mini` runtime in this module is ~1.88 KB. The plugin IIFE bundles the
// schemas at build time, so this matters; the REST writer in Node-land
// inherits the same dependency for DRY.
//
// Why `z.looseObject` (Pitfall 1, threat T-08.1-schema-drift): Figma adds
// fields to REST responses without warning. With a strict object, every
// additive Figma change would break the pipeline. Loose-object semantics
// require the named fields, pass unknown keys through, and let the
// normalizer take ownership of deeper validation (mirrors the rationale in
// the now-retired `variablesFile.ts:14` Zod-free validator).
//
// Why deep fields are `z.unknown()`: `document`, `components`, `styles`,
// and the inner Variable/VariableCollection objects vary across the Figma
// API surface; field-level validation is the normalizer's job. We assert
// only the outer envelope here.
//
// Cross-field `pluginVersion` constraint (D-21, threat T-08.1-plugin-
// version-drift): when an artifact provenance block carries `source:
// 'plugin'`, `pluginVersion` MUST be a non-empty string. Enforced via
// `z.superRefine` on the outer `sourceMetaSchema` (not a per-block check)
// because the path for the issue must include the offending block's name
// (`artifacts.file.pluginVersion` or `artifacts.variables.pluginVersion`)
// so Plan 03's load-time error message can name-and-shame correctly.

import * as z from 'zod/mini'

// ---------------------------------------------------------------------------
// fileArtifactSchema — Figma GET /v1/files/:id response envelope.
// Mirrors the public REST shape; deep nodes live in `document`, `components`,
// etc. as opaque `unknown` for the normalizer to type-narrow on access.
// ---------------------------------------------------------------------------

export const fileArtifactSchema = z.looseObject({
  name: z.string(),
  lastModified: z.string(),
  version: z.string(),
  role: z.optional(z.string()),
  editorType: z.optional(z.string()),
  thumbnailUrl: z.optional(z.string()),
  document: z.unknown(),
  components: z.unknown(),
  componentSets: z.optional(z.unknown()),
  styles: z.unknown(),
  schemaVersion: z.optional(z.number()),
})

export type FileArtifact = z.infer<typeof fileArtifactSchema>

// ---------------------------------------------------------------------------
// variablesArtifactSchema — Figma GET /v1/files/:id/variables/local envelope.
// `status`/`error` are present on REST-sourced artifacts (synthesized by the
// REST writer in the pattern of the existing variablesFile.ts:102-106
// envelope); plugin-sourced artifacts MAY omit them.
// ---------------------------------------------------------------------------

export const variablesArtifactSchema = z.looseObject({
  status: z.optional(z.number()),
  error: z.optional(z.boolean()),
  meta: z.looseObject({
    variables: z.record(z.string(), z.unknown()),
    variableCollections: z.record(z.string(), z.unknown()),
  }),
})

export type VariablesArtifact = z.infer<typeof variablesArtifactSchema>

// ---------------------------------------------------------------------------
// sourceMetaSchema — <artifactsDir>/source.meta.json — per-artifact
// provenance. Both `file` and `variables` blocks have an identical shape;
// extracted into `artifactProvenanceSchema` for symmetry.
// ---------------------------------------------------------------------------

const artifactProvenanceSchema = z.looseObject({
  source: z.enum(['rest', 'plugin']),
  fetchedAt: z.string(),
  pluginVersion: z.optional(z.string()),
})

const sourceMetaBaseSchema = z.looseObject({
  designspecArtifactSchemaVersion: z.number(),
  fileId: z.string(),
  artifacts: z.looseObject({
    file: z.optional(artifactProvenanceSchema),
    variables: z.optional(artifactProvenanceSchema),
  }),
})

// Cross-field constraint: `pluginVersion` REQUIRED (non-empty string) when
// `source === 'plugin'`. Applied via `superRefine` so we can scope the issue
// to the exact path that's missing (`artifacts.file.pluginVersion` or
// `artifacts.variables.pluginVersion`) — Plan 03 reads `.path` to render the
// error message.
export const sourceMetaSchema = sourceMetaBaseSchema.check(
  z.superRefine((val, ctx) => {
    interface Provenance { source: 'rest' | 'plugin', pluginVersion?: unknown }
    const artifacts = (val as { artifacts: { file?: Provenance, variables?: Provenance } }).artifacts
    for (const key of ['file', 'variables'] as const) {
      const block = artifacts[key]
      if (!block)
        continue
      if (block.source !== 'plugin')
        continue
      const v = block.pluginVersion
      if (typeof v !== 'string' || v.length === 0) {
        ctx.addIssue({
          code: 'custom',
          message: `pluginVersion is required when artifacts.${key}.source === 'plugin'`,
          path: ['artifacts', key, 'pluginVersion'],
        })
      }
    }
  }),
)

export type SourceMeta = z.infer<typeof sourceMetaSchema>
