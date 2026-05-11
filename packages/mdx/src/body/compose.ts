/**
 * Body composition (D5-07).
 *
 * SPEC INTERPRETATION (D5-07): The spec mentions a conceptual "reference section"
 * delimited by the HTML comment markers. This is NOT a literal Markdown heading
 * in the output — no heading is emitted. The delimiter pair IS the section boundary.
 *
 * Layout:
 *   <description verbatim, omitted if absent>
 *   <blank line if description present>
 *   <!-- designspec:reference:start -->
 *   <variants table (omit if empty)>
 *   <props table (omit if empty)>
 *   <slots table (omit if empty)>
 *   <tokens table (omit if empty)>
 *   <blank line + Notes section (omit if notes empty)>
 *   <!-- designspec:reference:end -->
 *
 * When `existingFile` is provided AND contains delimiters: spliceReference()
 * preserves user prose outside the markers (D5-08). When `existingFile` is
 * provided but lacks an end delimiter: refusedOverwrite = true, warn surfaced.
 *
 * T-5-02 (Tampering — description contains literal delimiter): detected here
 * via a substring scan; warn surfaced; rendering proceeds (defensive — the
 * regex round-trip on the next run may misparse, but we choose to flag rather
 * than silently strip).
 */
import type { Issue } from '@designspec/core'
import type { SerializableComponent } from '../frontmatter/stripForEmit.js'
import { warn } from '@designspec/core'
import {
  DELIMITER_END,
  DELIMITER_START,
  spliceReference,
} from './delimiter.js'
import {
  renderPropsTable,
  renderSlotsTable,
  renderVariantsTable,
} from './tables.js'

export interface ComposeBodyInput {
  description?: string
  component: SerializableComponent
  existingFile?: string
}

export interface ComposeBodyResult {
  body: string
  issues: Array<Omit<Issue, 'source'>>
  refusedOverwrite: boolean
}

function renderReferenceBlock(component: SerializableComponent): string {
  // NOTE: No section heading emitted — the delimiter pair IS the section boundary
  // (per D5-07 spec interpretation). Only DELIMITER_START/END + tables + Notes.
  const parts: string[] = [DELIMITER_START]
  // Phase 8 transitional: renderTokensTable removed (D8-18). Tokens are now
  // rendered as a grouped bullet list by Task 2's compose.ts rewrite (D8-31).
  // For Task 1, drop tokens from the table list so the file typechecks; the
  // single-button test 11 / 12 snapshots are pre-existing failures that will
  // turn green once Task 4 regenerates the goldens.
  const tables = [
    renderVariantsTable(component.variants),
    renderPropsTable(component.props),
    renderSlotsTable(component.slots),
  ].filter(t => t.length > 0)
  if (tables.length > 0)
    parts.push(tables.join('\n'))
  if (component.notes.length > 0) {
    const notesLines = ['## Notes', ...component.notes.map(n => `- ${n}`)]
    parts.push(notesLines.join('\n'))
  }
  parts.push(DELIMITER_END)
  return parts.join('\n')
}

export function composeBody(input: ComposeBodyInput): ComposeBodyResult {
  const issues: Array<Omit<Issue, 'source'>> = []

  // T-5-02: description contains literal delimiter → warn (proceed).
  if (
    input.description !== undefined
    && (input.description.includes(DELIMITER_START) || input.description.includes(DELIMITER_END))
  ) {
    issues.push(warn(
      `component description contains reserved delimiter; rendering may misparse on re-run`,
      { componentName: input.component.name },
    ))
  }

  // T-5-02 extended: notes[] entries are also rendered verbatim inside the
  // delimited region, so a note containing a delimiter literal causes the same
  // misparse on re-run that the description check guards against (WR-03).
  for (const note of input.component.notes) {
    if (note.includes(DELIMITER_START) || note.includes(DELIMITER_END)) {
      issues.push(warn(
        `component note contains reserved delimiter; rendering may misparse on re-run`,
        { componentName: input.component.name },
      ))
      break // one warn per component is sufficient
    }
  }

  const referenceBlock = renderReferenceBlock(input.component)

  // No existing file: emit the full body template.
  if (input.existingFile === undefined) {
    const description = input.description !== undefined ? `${input.description}\n\n` : ''
    return {
      body: `${description}${referenceBlock}`,
      issues,
      refusedOverwrite: false,
    }
  }

  // Existing file: round-trip via spliceReference.
  const splice = spliceReference(input.existingFile, referenceBlock, input.component.name)
  for (const i of splice.issues) issues.push(i)

  if (splice.result === null) {
    // Refuse-to-overwrite: caller MUST NOT write. body left as the existing file
    // (caller checks refusedOverwrite first; body fallback is defensive).
    return { body: input.existingFile, issues, refusedOverwrite: true }
  }

  return { body: splice.result, issues, refusedOverwrite: false }
}
