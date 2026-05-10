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
 *   priority 3 — figma-api    (FigmaApiError other status)
 *   priority 4 — rate-limit   (FigmaApiError 429 retryable=false / "rate limit exhausted")
 *   priority 5 — config       (ConfigNotFoundError | ConfigLoadError | ConfigValidationError)
 *   priority 6 — IR/transform (entry.kind === 'pipeline' marker; Plan 04 stamps it)
 *   priority 7 — emitter      (SdConfigMissingError | error-severity Issue from `allIssues`)
 *   priority 1 — generic      (everything else — fallback only)
 *   priority 0 — success      (no errors and no error-severity Issues)
 *
 * Discrimination is by `instanceof` against the CLASS IDENTITY shared across
 * the workspace (D1-04 fixed-versioning). The cross-package error classes
 * (FigmaApiError, SdConfigMissingError) are publicly exported from their
 * source packages so the THROW site and this MAP site bind to the same
 * constructor.
 */
import type { Issue } from '@designspec/core'
import { FigmaApiError } from '@designspec/figma'
import { SdConfigMissingError } from '@designspec/style-dictionary'

import { ConfigLoadError, ConfigNotFoundError, ConfigValidationError } from './index.js'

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

    if (e instanceof FigmaApiError) {
      // Auth (401/403) is the highest urgency — fix the token before anything else.
      if (e.status === 401 || e.status === 403) {
        candidates.push(2)
      }
      // 429 with retryable=false means retries were exhausted (or 60s ceiling hit).
      // The retry layer reports `figmaMessage` containing "rate limit exhausted"
      // for that path; either signal means rate-limit (4).
      else if (e.status === 429 && e.retryable === false) {
        candidates.push(4)
      }
      else if (e.figmaMessage?.includes('rate limit exhausted')) {
        candidates.push(4)
      }
      // Everything else from FigmaApiError (5xx, transient 429, network errors) → figma-api (3).
      else {
        candidates.push(3)
      }
    }
    else if (e instanceof ConfigNotFoundError || e instanceof ConfigLoadError || e instanceof ConfigValidationError) {
      candidates.push(5)
    }
    else if (e instanceof SdConfigMissingError) {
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

  // Phase 6 D6-13: emitters report errors via the Issue stream rather than throwing.
  // Any `severity: 'error'` Issue at all → exit 7.
  if (allIssues.some(i => i.severity === 'error')) {
    candidates.push(7)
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
