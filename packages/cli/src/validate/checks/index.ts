/**
 * `runChecks(ir)` — composer for validate-side hygiene checks.
 *
 * Order: `namingConvention` first, then `slotWithoutPreferredComponents`.
 * Each check stamps `source: 'validate'` on its Issues itself (so the
 * composer is a pure concatenation).
 *
 * New checks plug in here by adding another module under `./` and
 * concatenating its result into the spread. The composer is intentionally
 * trivial — no try/catch, no parallelism — because each check is a pure
 * synchronous walk over the IR (matches Phase 3 transform contract).
 */
import type { Ir, Issue } from '@designspec/core'
import { namingConvention } from './namingConvention.js'
import { slotWithoutPreferredComponents } from './slotWithoutPreferredComponents.js'

export function runChecks(ir: Ir): Issue[] {
  return [
    ...namingConvention(ir),
    ...slotWithoutPreferredComponents(ir),
  ]
}
