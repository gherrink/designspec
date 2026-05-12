/**
 * Typed error classes for the @designspec/figma disk-IO contract (Plan 08.1-03).
 *
 * Five classes shared by the REST writer (Plan 04 source.ts), the disk
 * reader (artifactIO.ts), and the CLI exit-code mapper (Plan 08). Each
 * commits to a `readonly code` literal (CON-error-handling-stable-shapes)
 * + structured fields under semver — the CLI's mapErrorToExitCode
 * discriminates `instanceof` across the package boundary, so the class
 * identity is part of the public surface (re-exported from src/index.ts).
 *
 * Error message wording is the user-facing contract:
 *   - ArtifactNotFoundError.message includes the migrationHint verbatim
 *     so the CLI / test harness can assert on the multi-line hint.
 *   - ArtifactFileIdMismatchError.message follows RESEARCH.md §6.5 sample.
 *   - SchemaVersionError.message identifies the kind (artifact|plugin) so
 *     the user knows whether to re-run `designspec pull` or to re-run the
 *     plugin.
 *
 * NO auth tokens, REST request bodies, or env-var values appear in any
 * field or message (Logger.ts:13-16 / D4-30 redaction discipline).
 */

export class ArtifactNotFoundError extends Error {
  readonly code = 'ARTIFACT_NOT_FOUND' as const
  readonly artifact: 'file' | 'variables' | 'source.meta'
  readonly path: string
  readonly migrationHint: string

  constructor(
    artifact: 'file' | 'variables' | 'source.meta',
    artifactPath: string,
    migrationHint: string,
  ) {
    super(migrationHint)
    this.name = 'ArtifactNotFoundError'
    this.artifact = artifact
    this.path = artifactPath
    this.migrationHint = migrationHint
  }
}

export class ArtifactInvalidError extends Error {
  readonly code = 'ARTIFACT_INVALID' as const
  readonly path: string
  readonly reason: string

  constructor(artifactPath: string, reason: string) {
    super(`Figma artifact invalid (${artifactPath}): ${reason}`)
    this.name = 'ArtifactInvalidError'
    this.path = artifactPath
    this.reason = reason
  }
}

export class ArtifactFileIdMismatchError extends Error {
  readonly code = 'ARTIFACT_FILE_ID_MISMATCH' as const
  readonly metaFileId: string
  readonly configFileId: string
  readonly metaPath: string

  constructor(metaFileId: string, configFileId: string, metaPath: string) {
    super(
      `Figma artifact fileId mismatch: ${metaPath} was produced for file '${metaFileId}', `
      + `but your designspec.config.ts requests file '${configFileId}'. `
      + `This usually means you committed artifacts from a different Figma file. `
      + `To fix: delete the artifacts directory and re-run \`designspec pull\`, `
      + `or set the correct fileId in designspec.config.ts.`,
    )
    this.name = 'ArtifactFileIdMismatchError'
    this.metaFileId = metaFileId
    this.configFileId = configFileId
    this.metaPath = metaPath
  }
}

export class SchemaVersionError extends Error {
  readonly code = 'SCHEMA_VERSION_MISMATCH' as const
  readonly expectedMajor: number
  readonly actualMajor: number
  readonly kind: 'artifact' | 'plugin'

  constructor(
    expectedMajor: number,
    actualMajor: number,
    kind: 'artifact' | 'plugin',
    message?: string,
  ) {
    super(
      message
      ?? (kind === 'artifact'
        ? `Artifact schema version mismatch: stored major ${actualMajor}, this CLI supports major ${expectedMajor}. Re-run \`designspec pull\` to regenerate artifacts.`
        : `Plugin version mismatch: artifact written by plugin major v${actualMajor}, this CLI accepts major v${expectedMajor}. Re-run the Figma plugin to regenerate the artifact.`),
    )
    this.name = 'SchemaVersionError'
    this.expectedMajor = expectedMajor
    this.actualMajor = actualMajor
    this.kind = kind
  }
}

export class RestEntitlementGapError extends Error {
  readonly code = 'REST_ENTITLEMENT_GAP' as const
  readonly status: 402 | 403
  readonly figmaMessage?: string

  constructor(status: 402 | 403, figmaMessage?: string) {
    super(
      `Figma Variables endpoint returned ${status}${figmaMessage ? `: ${figmaMessage}` : ''}. `
      + `On Pro / Free / Education plans this scope is unavailable. `
      + `To fix: set source.variables: 'plugin' in designspec.config.ts, `
      + `run the Figma plugin, and place variables.json at <artifactsDir>/variables.json.`,
    )
    this.name = 'RestEntitlementGapError'
    this.status = status
    this.figmaMessage = figmaMessage
  }
}

/**
 * Build the migration-hint string for an absent artifact (RESEARCH.md §10.5
 * template, adapted to a concrete path). Exported as a function so the disk
 * reader can construct identical hints for the two consumer paths (file +
 * variables) and so unit tests can lock the exact wording (Plan 04 tests
 * assert against this string).
 *
 * The first line is the literal absolute path so a grep-on-error workflow
 * (operator copy/paste from terminal) lands on the missing file.
 */
export function buildArtifactMissingHint(
  artifact: 'file' | 'variables' | 'source.meta',
  artifactPath: string,
): string {
  // WR-02: `source.meta` is NOT a user-configurable source field — it
  // is a provenance sidecar emitted alongside file.json or variables.json
  // by both the REST writer and the plugin. The original template ("...
  // source.${artifact}: 'plugin'...") interpolated to the nonsense
  // `source.source.meta: 'plugin'` and pointed users at a non-existent
  // "Export source.meta" button. Special-case it with a sidecar-aware
  // hint.
  if (artifact === 'source.meta') {
    return (
      `Figma artifact missing: ${artifactPath}\n`
      + `\n`
      + `source.meta.json is a provenance sidecar emitted alongside `
      + `file.json / variables.json by both the REST writer and the `
      + `designspec Figma plugin. It is not a separately-configurable `
      + `source. To fix:\n`
      + `  1. Re-run \`designspec pull\` (REST mode) — the REST writer `
      + `regenerates source.meta.json automatically.\n`
      + `  2. Or, if you sourced your artifacts via the Figma plugin: `
      + `re-run the plugin and ensure you keep ALL three downloaded `
      + `JSON files (file.json, variables.json, source.meta.json) `
      + `together under <artifactsDir>.\n`
    )
  }
  return (
    `Figma artifact missing: ${artifactPath}\n`
    + `\n`
    + `This artifact is required because your designspec.config.ts has `
    + `source.${artifact}: 'plugin'. To fix:\n`
    + `  1. Run the designspec Figma plugin (Plugins → Development → designspec — Export).\n`
    + `  2. Choose "Export ${artifact}" or "Export everything".\n`
    + `  3. Save the downloaded JSON to ${artifactPath}.\n`
    + `  4. Re-run \`designspec pull\`.\n`
    + `\n`
    + `Alternatively, change source.${artifact} to 'rest' in designspec.config.ts to `
    + `fetch via the Figma REST API (requires Enterprise plan for variables).`
  )
}
