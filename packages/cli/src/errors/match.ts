/**
 * Cross-realm structural error matchers, shared between
 * `mapErrorToExitCode` (`exitCode.ts`) and `printErrorAndMap`
 * (`printError.ts`).
 *
 * Why a shared module?
 * --------------------
 * Pre-existing `exitCode.ts` carried these as file-private helpers. When
 * `printError.ts` arrived (quick-260511-mlv), copy-pasting the predicates
 * would create a drift risk: the user-visible stderr message and the
 * returned exit code would silently disagree if one side added a new
 * structural check the other forgot. Lifting them to a sibling module keeps
 * the discriminator surface single-sourced.
 *
 * Field-stability contract (CON-error-handling-stable-shapes, see
 * `exitCode.ts:36-39`): the public error-class fields used here
 * (`name`, `code`, `status`, `retryable`, `figmaMessage`) are committed
 * under semver from v1; renaming or repurposing them is a breaking change
 * that requires a major version bump.
 *
 * Each matcher catches the cross-realm case where the throw site and the
 * map site bind to *different* class identities — for example, when jiti
 * loads a user config inside an e2e test and produces an error from a
 * separately-cached module instance.
 */
import type {
  ArtifactFileIdMismatchError,
  ArtifactInvalidError,
  ArtifactNotFoundError,
  FigmaApiError,
  RestEntitlementGapError,
  SchemaVersionError,
} from '@designspec/figma'
import type { SdConfigMissingError } from '@designspec/style-dictionary'

export function isFigmaApiErrorShape(e: unknown): e is FigmaApiError {
  return e instanceof Error
    && e.name === 'FigmaApiError'
    && typeof (e as { status?: unknown }).status === 'number'
    && typeof (e as { retryable?: unknown }).retryable === 'boolean'
}

export function isSdConfigMissingErrorShape(e: unknown): e is SdConfigMissingError {
  return e instanceof Error
    && e.name === 'SdConfigMissingError'
    && (e as { code?: unknown }).code === 'SD_CONFIG_NOT_FOUND'
}

export function isConfigErrorShape(e: unknown): boolean {
  if (!(e instanceof Error))
    return false
  const code = (e as { code?: unknown }).code
  return code === 'CONFIG_NOT_FOUND' || code === 'CONFIG_LOAD_FAILED' || code === 'CONFIG_INVALID'
}

/**
 * Plan 08.1-08 D-22 cross-realm matchers for the 5 new artifact-related
 * error classes (`packages/figma/src/artifactErrors.ts`). Each matcher
 * discriminates by the stable `readonly code` literal + `name` field
 * committed under semver — the same field-stability contract as
 * `isFigmaApiErrorShape` above.
 *
 * Used by `mapErrorToExitCode` to assign exit codes when a user config (loaded
 * via jiti) produces an error from a separately-cached module graph and the
 * `instanceof` check against the CLI-side import would otherwise miss.
 */
export function isArtifactFileIdMismatchErrorShape(e: unknown): e is ArtifactFileIdMismatchError {
  return e instanceof Error
    && e.name === 'ArtifactFileIdMismatchError'
    && (e as { code?: unknown }).code === 'ARTIFACT_FILE_ID_MISMATCH'
}

export function isSchemaVersionErrorShape(e: unknown): e is SchemaVersionError {
  return e instanceof Error
    && e.name === 'SchemaVersionError'
    && (e as { code?: unknown }).code === 'SCHEMA_VERSION_MISMATCH'
}

export function isRestEntitlementGapErrorShape(e: unknown): e is RestEntitlementGapError {
  return e instanceof Error
    && e.name === 'RestEntitlementGapError'
    && (e as { code?: unknown }).code === 'REST_ENTITLEMENT_GAP'
}

export function isArtifactNotFoundErrorShape(e: unknown): e is ArtifactNotFoundError {
  return e instanceof Error
    && e.name === 'ArtifactNotFoundError'
    && (e as { code?: unknown }).code === 'ARTIFACT_NOT_FOUND'
}

export function isArtifactInvalidErrorShape(e: unknown): e is ArtifactInvalidError {
  return e instanceof Error
    && e.name === 'ArtifactInvalidError'
    && (e as { code?: unknown }).code === 'ARTIFACT_INVALID'
}
