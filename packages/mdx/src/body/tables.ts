/**
 * Table renderers for the MDX body's delimited reference block (D8-12 / D8-13 / D8-15).
 *
 * Phase 8 (ADR-0008) column shapes:
 *
 *   Variants (D8-13) — 3-column:
 *     | axis | values | default |
 *     `default` cell emits the value or `—` (em-dash U+2014) when `axes[i].default`
 *     is absent.
 *
 *   Props (D8-15) — 4-column:
 *     | name | kind | default | allowed |
 *     `default` shows the value for `boolean` / `text` kinds, or the resolved
 *     component name for `instanceSwap` when set (D8.4-08), else `—`.
 *     `allowed` shows comma-joined `allowedComponents` for `instanceSwap`, or `—` otherwise.
 *
 *   Slots (D8-15) — 4-column:
 *     | name | preferred | default content | description |
 *     `preferred` is comma-joined `preferredComponents` or `—`.
 *     `default content` is `yes` / `no` from `hasDefaultContent`.
 *     `description` is the slot description or `—`.
 *
 * Tokens are NOT a table in Phase 8 (per D8-18); compose.ts renders tokens as
 * a flat bullet list (Phase 08.5 D8.5-06 / D8.5-15a — the legacy first-segment
 * grouping module was removed). The legacy tokens-table renderer was removed
 * earlier in Phase 8.
 *
 * Each renderer returns a Markdown table block (header + separator + rows + trailing
 * newline) when its input is non-empty, OR the empty string when input is empty/null.
 * compose.ts wraps non-empty blocks with their `## H2` heading; empty blocks are
 * never reached (compose checks the input shape before calling).
 *
 * Pipe escaping: any `|` inside a cell is escaped as `\|` (preserved from Phase 5
 * — Test 12 mitigation).
 *
 * Sorting is done UPSTREAM by `stripForEmit` (props by name, slots by name); these
 * renderers do not re-sort.
 */
import type { Prop, VariantMatrix } from '@designspec/core'
import type { SerializableSlot } from '../frontmatter/stripForEmit.js'

/** Em-dash placeholder for missing-value cells (D8-13 / D8-15). */
const EM_DASH = '—'

function escapeCell(s: string | undefined): string {
  return s === undefined ? '' : s.replaceAll('|', '\\|')
}

export function renderVariantsTable(variants: VariantMatrix | null): string {
  if (!variants || variants.axes.length === 0)
    return ''
  const lines = [
    '| axis | values | default |',
    '| --- | --- | --- |',
  ]
  for (const a of variants.axes) {
    const values = a.values.map(v => escapeCell(v)).join(', ')
    const defaultCell = a.default !== undefined ? escapeCell(a.default) : EM_DASH
    lines.push(`| ${escapeCell(a.name)} | ${values} | ${defaultCell} |`)
  }
  return `${lines.join('\n')}\n`
}

export function renderPropsTable(props: Prop[]): string {
  if (props.length === 0)
    return ''
  const lines = ['| name | kind | default | allowed |', '| --- | --- | --- | --- |']
  for (const p of props) {
    let defaultCell: string
    let allowedCell: string
    if (p.kind === 'boolean') {
      defaultCell = String(p.default)
      allowedCell = EM_DASH
    }
    else if (p.kind === 'text') {
      defaultCell = escapeCell(p.default ?? '')
      allowedCell = EM_DASH
    }
    else {
      // instanceSwap — D8.4-08 mirrors the variants-table conditional
      // (line 56): emit the resolved component name when the IR carries
      // `Prop.instanceSwap.default`; else fall back to em-dash.
      defaultCell = p.default !== undefined ? escapeCell(p.default) : EM_DASH
      allowedCell = p.allowedComponents.length > 0
        ? p.allowedComponents.map(c => escapeCell(c)).join(', ')
        : EM_DASH
    }
    // D8.5-07 / D8.5-13: #nodeId stripped from rendered body; IR retains suffix
    // (Determinism Invariant #8 — idempotent on already-bare names; IR JSON
    // sidecar still carries the suffix for downstream tooling).
    const bareName = p.name.replace(/#.*$/, '')
    lines.push(`| ${escapeCell(bareName)} | ${p.kind} | ${defaultCell} | ${allowedCell} |`)
  }
  return `${lines.join('\n')}\n`
}

export function renderSlotsTable(slots: SerializableSlot[]): string {
  if (slots.length === 0)
    return ''
  const lines = [
    '| name | preferred | default content | description |',
    '| --- | --- | --- | --- |',
  ]
  for (const s of slots) {
    const preferred = s.preferredComponents.length > 0
      ? s.preferredComponents.map(c => escapeCell(c)).join(', ')
      : EM_DASH
    const defaultContent = s.hasDefaultContent ? 'yes' : 'no'
    const description = s.description !== undefined && s.description !== ''
      ? escapeCell(s.description)
      : EM_DASH
    lines.push(`| ${escapeCell(s.name)} | ${preferred} | ${defaultContent} | ${description} |`)
  }
  return `${lines.join('\n')}\n`
}
