/**
 * `stripPulledAt(ir)` — removes `source.pulledAt` from the IR before emitters
 * see it (Phase 7 Plan 04, REQ-non-functional/determinism).
 *
 * Per `packages/core/src/ir/types.ts:25-29`:
 * > pulledAt: ISO timestamp recording when the pull happened. Consumed by the
 * > change manifest only — emitters MUST strip it before writing.
 *
 * The Figma source adapter (Phase 4) stamps `source.pulledAt` so the change
 * manifest can record "when did this run happen?". The CLI is the trust
 * boundary that enforces the "emitters MUST strip" half — without this guard,
 * a misbehaved emitter could include the timestamp and break determinism.
 *
 * Pure function — does NOT mutate input. Returns a shallow clone with
 * `source.pulledAt` removed.
 *
 * Defensive against synthetic test inputs where `source` is missing or the
 * runtime shape diverges from the canonical `Ir` (e.g. `{ ...ir, source:
 * undefined }`): returns the IR unchanged in that case rather than throwing.
 */
import type { Ir } from '@designspec/core'

export function stripPulledAt(ir: Ir): Ir {
  // Defensive: synthetic test inputs may omit `source` even though canonical Ir
  // requires it. Treating it as a no-op here keeps the function total.
  const source = (ir as { source?: unknown }).source
  if (source === undefined || source === null || typeof source !== 'object')
    return ir
  const { pulledAt: _pulledAt, ...sourceRest } = source as Record<string, unknown>
  return { ...ir, source: sourceRest as unknown as Ir['source'] }
}
