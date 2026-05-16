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
  /*
   * D8.5-14 whitespace lock — DO NOT DRIFT.
   *
   * Locked at Wave 5 fixture-snapshot time (Phase 08.5 Plan 05, RED test 16
   * exact-string assertion). The Props-table output shape is:
   *
   *   (a) Sub-bullet shape: `- allowed: a, b` — literal hyphen, space, the
   *       word `allowed`, colon, single space, comma-space (`, `) separator
   *       between allowedComponents items. No leading indent. No trailing
   *       whitespace.
   *
   *   (b) Blank-line padding: one blank line BEFORE and AFTER each
   *       sub-bullet. Provided automatically by the `blocks.join('\n\n')`
   *       inter-block separator: each `block` (sub-table OR sub-bullet) is
   *       its own string with no trailing newline, and they are joined with
   *       `\n\n` (one blank line between any two blocks).
   *
   *   (c) Fresh `| name | kind | default |` / `| --- | --- | --- |` header
   *       for every sub-table after a sub-bullet break. Each sub-table block
   *       prepends HEADER before its row group via the `flush()` helper.
   *
   *   (d) Trailing newline: the final return adds exactly ONE `\n` after the
   *       last block (single trailing newline to match the variants/slots
   *       table convention at line 61 and line 114).
   */
  const HEADER = '| name | kind | default |\n| --- | --- | --- |'
  const blocks: string[] = []
  let currentRows: string[] = []
  const flush = (): void => {
    if (currentRows.length === 0)
      return
    blocks.push([HEADER, ...currentRows].join('\n'))
    currentRows = []
  }
  for (const p of props) {
    // D8.5-16 Cosmetic-B — strict triple-conjunction; skip uninformative
    // instanceSwap rows. Phase 08.4 INSTANCE_SWAP-resolved defaults
    // (D8.4-08) and rows with non-empty allowedComponents are NOT skipped.
    if (p.kind === 'instanceSwap' && p.allowedComponents.length === 0 && p.default === undefined)
      continue
    // D8.5-07 / D8.5-13: #nodeId stripped from rendered body; IR retains suffix
    // (Determinism Invariant #8 — idempotent on already-bare names; IR JSON
    // sidecar still carries the suffix for downstream tooling).
    //
    // Phase 08.5 REVIEW WR-01: regex tightened from `/#.*$/` to
    // `/#\d+:\d+$/` to mirror the Figma-side `sanitizeSlotName` contract
    // (packages/figma/src/normalizer/names.ts:23). Strict trailing
    // `#<digits>:<digits>` only — mid-string `#` tokens (e.g. `tag#hot`,
    // `Header#1`) are PRESERVED. The previous greedy regex would have
    // silently truncated content after any `#`, losing designer-authored
    // information for prop names that legitimately carry a `#`.
    const bareName = p.name.replace(/#\d+:\d+$/, '')
    let defaultCell: string
    if (p.kind === 'boolean') {
      defaultCell = String(p.default)
    }
    else if (p.kind === 'text') {
      // D8.5-16 Cosmetic-A — trimEnd BEFORE escapeCell. Strips trailing
      // whitespace like `"3.150€ "` → `"3.150€"` on text-prop default cells.
      defaultCell = escapeCell((p.default ?? '').trimEnd())
    }
    else {
      // instanceSwap — D8.4-08 mirrors the variants-table conditional
      // (line 56): emit the resolved component name when the IR carries
      // `Prop.instanceSwap.default`; else fall back to em-dash. Cosmetic-B
      // has already filtered the (no default, no allowedComponents) case.
      defaultCell = p.default !== undefined ? escapeCell(p.default) : EM_DASH
    }
    currentRows.push(`| ${escapeCell(bareName)} | ${p.kind} | ${defaultCell} |`)
    // D8.5-14 interleaved sub-bullet — break the table after this row,
    // emit `- allowed: foo, bar` on its own line, then resume with a fresh
    // HEADER on the next iteration that pushes into currentRows.
    if (p.kind === 'instanceSwap' && p.allowedComponents.length > 0) {
      flush()
      blocks.push(`- allowed: ${p.allowedComponents.join(', ')}`)
    }
  }
  flush()
  // Cosmetic-B may filter every row out (e.g. a Prop[] of uninformative
  // instanceSwap rows). Return '' to match the props.length === 0 short
  // circuit; otherwise the unconditional trailing newline would leak a
  // bare `\n` into the body composer and produce a stray blank line.
  if (blocks.length === 0)
    return ''
  return `${blocks.join('\n\n')}\n`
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
