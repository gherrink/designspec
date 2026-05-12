/**
 * `mapErrorToExitCode` (D7-20) — collapses a heterogeneous error+issue list
 * into a single numeric exit code.
 *
 * Per `docs/technical-spec.md:412-421` + CON-error-handling, the CLI uses a
 * fixed exit-code table so CI scripts can branch on category without parsing
 * stderr text. When multiple categories co-occur, the **highest urgency**
 * (lowest non-generic number) wins:
 *
 *   priority 2 — auth         (FigmaApiError 401/403)
 *   priority 3 — figma-api    (FigmaApiError other status, RestEntitlementGapError 402/403)
 *   priority 4 — rate-limit   (FigmaApiError 429 retryable=false / "rate limit exhausted")
 *   priority 5 — config       (ConfigNotFoundError | ConfigLoadError | ConfigValidationError;
 *                              Plan 08.1-08: ArtifactFileIdMismatchError | SchemaVersionError |
 *                              ArtifactNotFoundError | ArtifactInvalidError — all four indicate
 *                              an artifact ↔ config mismatch surfaced at the disk-IO boundary)
 *   priority 6 — IR/transform (entry.kind === 'pipeline' marker; Plan 04 stamps it)
 *   priority 7 — emitter      (SdConfigMissingError | error-severity Issue from `allIssues`)
 *   priority 1 — generic      (everything else — fallback only)
 *   priority 0 — success      (no errors and no error-severity Issues)
 *
 * Discrimination uses a TWO-TIER STRATEGY:
 *
 *   1. Primary: `instanceof` against the CLASS IDENTITY shared across the
 *      workspace (D1-04 fixed-versioning). Production callers — bin shim,
 *      production CLI invocations — bind to a single module-graph class
 *      identity.
 *   2. Secondary: structural duck-typing on stable observable fields
 *      (`error.name`, `error.code`, `error.status`, `error.retryable`). This
 *      catches cross-realm scenarios where the throw site and the map site
 *      bind to *different* class identities — for example, when jiti loads a
 *      user config inside an e2e test and produces an error from a separately-
 *      cached module instance. Plan 07-07's e2e test surfaced this in the
 *      partial-failure case: SdConfigMissingError thrown via the
 *      jiti-resolved emitter failed `instanceof` against the test-runtime's
 *      mapper-side import. The structural fallback closes the gap without
 *      compromising the primary `instanceof` path for production callers.
 *
 *   Field-stability contract (CON-error-handling-stable-shapes): the public
 *   error-class fields used here (`name`, `code`, `status`, `retryable`,
 *   `figmaMessage`) are committed under semver from v1; renaming or repurpos-
 *   ing them is a breaking change that requires a major version bump.
 */
import type { Issue } from '@designspec/core'
import {
  ArtifactFileIdMismatchError,
  ArtifactInvalidError,
  ArtifactNotFoundError,
  FigmaApiError,
  RestEntitlementGapError,
  SchemaVersionError,
} from '@designspec/figma'
import { SdConfigMissingError } from '@designspec/style-dictionary'

import { ConfigLoadError, ConfigNotFoundError, ConfigValidationError } from './index.js'
import {
  isArtifactFileIdMismatchErrorShape,
  isArtifactInvalidErrorShape,
  isArtifactNotFoundErrorShape,
  isConfigErrorShape,
  isFigmaApiErrorShape,
  isRestEntitlementGapErrorShape,
  isSchemaVersionErrorShape,
  isSdConfigMissingErrorShape,
} from './match.js'

/**
 * Cross-realm structural matchers (`isFigmaApiErrorShape`,
 * `isSdConfigMissingErrorShape`, `isConfigErrorShape`) live in `./match.ts`
 * so `printError.ts` (quick-260511-mlv) can reuse the SAME predicates and
 * the user-visible stderr message can never disagree with the returned exit
 * code. See `match.ts` for the field-stability contract.
 */

export interface ErrorEntry {
  /** Optional emitter name when the error came out of an emitter (Phase 6 contract). */
  emitter?: string
  /** The thrown value. Typed as unknown because `catch` clauses receive unknown. */
  error: unknown
  /**
   * Discriminator stamped by callers that ran inside the pipeline runner. When
   * present, generic Errors map to exit 6 (IR/transform). Plan 04 sets this
   * for pipeline failures; Wave 0 ships the branch unreachable.
   */
  kind?: 'pipeline'
}

export function mapErrorToExitCode(errors: readonly ErrorEntry[], allIssues: readonly Issue[]): number {
  const candidates: number[] = []

  for (const entry of errors) {
    const e = entry.error

    // Plan 08.1-08 D-22 — RestEntitlementGapError (REST 402/403 on Variables
    // endpoint) is a figma-api-family error. Mapped to priority 3 (figma-api)
    // alongside generic FigmaApiError 5xx. Discriminate BEFORE FigmaApiError
    // because RestEntitlementGapError is its own class (not a subclass of
    // FigmaApiError) — falling into the FigmaApiError branch would miss the
    // mapping. Cross-realm structural fallback via
    // `isRestEntitlementGapErrorShape`.
    if (e instanceof RestEntitlementGapError || isRestEntitlementGapErrorShape(e)) {
      candidates.push(3)
    }
    else if (e instanceof FigmaApiError || isFigmaApiErrorShape(e)) {
      const status = (e as { status: number }).status
      const retryable = (e as { retryable: boolean }).retryable
      const figmaMessage = (e as { figmaMessage?: string }).figmaMessage
      // Auth (401/403) is the highest urgency — fix the token before anything else.
      if (status === 401 || status === 403) {
        candidates.push(2)
      }
      // 429 with retryable=false means retries were exhausted (or 60s ceiling hit).
      // The retry layer reports `figmaMessage` containing "rate limit exhausted"
      // for that path; either signal means rate-limit (4).
      else if (status === 429 && retryable === false) {
        candidates.push(4)
      }
      else if (figmaMessage?.includes('rate limit exhausted')) {
        candidates.push(4)
      }
      // Everything else from FigmaApiError (5xx, transient 429, network errors) → figma-api (3).
      else {
        candidates.push(3)
      }
    }
    else if (
      e instanceof ConfigNotFoundError
      || e instanceof ConfigLoadError
      || e instanceof ConfigValidationError
      || isConfigErrorShape(e)
      // Plan 08.1-08 D-22 — the four artifact errors below indicate a
      // misconfiguration (fileId points to the wrong file, schema version
      // mismatch, plugin-export missing, or corrupted artifact) — all map
      // to priority-5 config per RESEARCH §6.5. Cross-realm structural
      // fallbacks catch jiti-loaded config + separately-cached module-graph
      // scenarios (mirrors `isFigmaApiErrorShape` rationale).
      || e instanceof ArtifactFileIdMismatchError
      || e instanceof SchemaVersionError
      || e instanceof ArtifactNotFoundError
      || e instanceof ArtifactInvalidError
      || isArtifactFileIdMismatchErrorShape(e)
      || isSchemaVersionErrorShape(e)
      || isArtifactNotFoundErrorShape(e)
      || isArtifactInvalidErrorShape(e)
    ) {
      candidates.push(5)
    }
    else if (e instanceof SdConfigMissingError || isSdConfigMissingErrorShape(e)) {
      candidates.push(7)
    }
    else if (entry.kind === 'pipeline') {
      // Plan 04 stamps `kind: 'pipeline'` for runPipeline rejections / transform throws.
      candidates.push(6)
    }
    else if (e instanceof Error && e.message.startsWith('Invalid Config:')) {
      // Safety net for direct validateConfig throws that bypass ConfigValidationError
      // wrapping (Wave 0 has no config loader yet; Plan 02 wires the wrap).
      candidates.push(5)
    }
    else {
      candidates.push(1)
    }
  }

  // Per-source escalation for `severity: 'error'` Issues (Phase 7 WR-01 fix).
  //
  // Pre-fix policy escalated EVERY error-severity Issue to exit 7 (emitter),
  // regardless of `Issue.source`. That collapsed source-adapter errors,
  // transform errors, and validate-hygiene errors into the emitter category —
  // and crucially gave `pull` and `validate` divergent exit codes for the
  // SAME source-adapter `ctx.log.error(...)` call (pull → 7, validate → 6).
  //
  // Post-fix mapping (CON-error-handling categories):
  //   - Issue.source === 'source'    → 3 (figma-api / source-side)
  //   - Issue.source === 'transform' → 6 (IR/transform)
  //   - Issue.source === 'validate'  → 6 (IR/transform — validate hygiene
  //     finding indicates a structural problem with the IR after transforms)
  //   - Issue.source === 'emitter'   → 7 (emitter — Phase 6 D6-13 explicit
  //     contract)
  //
  // Both `pull` and `validate` now route their aggregated Issues through
  // this mapper; same condition → same exit code regardless of command.
  for (const issue of allIssues) {
    if (issue.severity !== 'error')
      continue
    switch (issue.source) {
      case 'source':
        candidates.push(3)
        break
      case 'transform':
      case 'validate':
        candidates.push(6)
        break
      case 'emitter':
      default:
        candidates.push(7)
        break
    }
  }

  if (candidates.length === 0) {
    return 0
  }

  // Max-priority: lowest non-generic number wins. Generic (1) is the fallback —
  // only returned when nothing more specific is in the list.
  const nonGeneric = candidates.filter(c => c !== 1)
  if (nonGeneric.length > 0) {
    return Math.min(...nonGeneric)
  }
  return 1
}
