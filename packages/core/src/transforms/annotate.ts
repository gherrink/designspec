import type { Transform } from '../pipeline/types.ts'
import { info } from '../interfaces/issue.js'
import { mapComponents } from '../ir/helpers.js'

/**
 * Options for `annotate`.
 *
 * Per D3-23, D3-24:
 * - `components` is keyed by `Component.name`.
 * - `description` overrides `Component.description` (which is the verbatim Figma description per technical-spec line 185).
 * - `slotHints` is `Record<slotName, hintString>`. Each entry renders into a new
 *   `Component.notes[]` entry formatted exactly `"<slotName>: <hint>"`.
 *
 * Per D3-26: `annotate` does NOT operate on tokens in v1.
 */
export interface AnnotateOpts {
  components: Record<string, { description?: string, slotHints?: Record<string, string> }>
}

/**
 * Augment components by name — override description and/or append formatted
 * slot-hint strings to `Component.notes[]`.
 *
 * Per D3-23: existing notes are preserved; new entries are APPENDED (not prepended).
 * Deduplication by exact-match string. Run-twice with same opts produces same result.
 *
 * Per D3-24: routes slot-hints through the existing `Component.notes[]` channel.
 * Does NOT add new IR fields — the IR shape is locked under semver from v1 (D2-21).
 *
 * Per D3-25: keys that do NOT match any `Component.name` in the IR emit a single
 * `info` Issue per unmatched key:
 *   `"annotate: no component matched name '<name>'"`
 *
 * Per D3-27: uses `mapComponents` (preserves the tokens branch by reference) and
 * the `info` helper (never an Issue literal).
 */
export function annotate(opts: AnnotateOpts): Transform {
  return (ir, ctx) => {
    const matched = new Set<string>()

    const next = mapComponents(ir, (c) => {
      const ann = opts.components[c.name]
      if (!ann)
        return c
      matched.add(c.name)

      // Apply description override (D3-23).
      const newDescription = ann.description !== undefined ? ann.description : c.description

      // Render slotHints into note strings (D3-23 format).
      const newNoteStrings = ann.slotHints
        ? Object.entries(ann.slotHints).map(([slotName, hint]) => `${slotName}: ${hint}`)
        : []

      // Append new notes; dedupe by exact-match string (D3-23 default).
      let nextNotes = c.notes
      if (newNoteStrings.length > 0) {
        const seen = new Set(c.notes)
        const additions: string[] = []
        for (const n of newNoteStrings) {
          if (!seen.has(n)) {
            seen.add(n)
            additions.push(n)
          }
        }
        if (additions.length > 0)
          nextNotes = [...c.notes, ...additions]
      }

      // If nothing changed for this component, return it as-is.
      const descriptionChanged = newDescription !== c.description
      const notesChanged = nextNotes !== c.notes
      if (!descriptionChanged && !notesChanged)
        return c

      return {
        ...c,
        ...(descriptionChanged ? { description: newDescription } : {}),
        ...(notesChanged ? { notes: nextNotes } : {}),
      }
    })

    // Report unmatched annotation keys (D3-25). Sort for deterministic order.
    const unmatched = Object.keys(opts.components).filter(k => !matched.has(k)).sort()
    for (const key of unmatched) {
      ctx.report(info(`annotate: no component matched name '${key}'`))
    }

    return next
  }
}
