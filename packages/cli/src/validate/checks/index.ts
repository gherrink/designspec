/**
 * `runChecks(ir)` — composer for validate-side hygiene checks.
 *
 * Order: `namingConvention` first, then `slotWithoutPreferredComponents`.
 * Each check stamps `source: 'validate'` on its Issues itself.
 *
 * Phase 7 WR-05 fix: each check runs under per-check error isolation. A
 * thrown error inside a single check (e.g. a future check that does
 * `ir.components[0].slots[0]` on a malformed IR with no components) is
 * captured as a `severity: 'error'` Issue — `validate` then continues to
 * the next check and surfaces the partial issue list. This mirrors the
 * partial-failure semantics applied to emitters in `runEmitters` and
 * keeps `validate` operating as a reporting tool: it surfaces what it
 * can find, it does NOT abort on the first hiccup.
 *
 * New checks plug in by adding another module under `./` and another
 * `safeCheck(...)` line below.
 */
import type { Ir, Issue } from '@designspec/core'
import { error } from '@designspec/core'
import { namingConvention } from './namingConvention.js'
import { slotWithoutPreferredComponents } from './slotWithoutPreferredComponents.js'

/**
 * Run a single check inside a try/catch. On throw, returns ONE
 * `severity: 'error'`, `source: 'validate'` Issue describing the failure;
 * the caller continues to the next check. Stack details from the thrown
 * value are NOT included (the message stays compact for stdout text mode);
 * a future `--debug` flag could surface them.
 */
function safeCheck(name: string, fn: (ir: Ir) => Issue[], ir: Ir): Issue[] {
  try {
    return fn(ir)
  }
  catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const partial = error(
      `validate check '${name}' threw: ${message}`,
      {},
    )
    return [{ ...partial, source: 'validate' }]
  }
}

export function runChecks(ir: Ir): Issue[] {
  return [
    ...safeCheck('namingConvention', namingConvention, ir),
    ...safeCheck('slotWithoutPreferredComponents', slotWithoutPreferredComponents, ir),
  ]
}
