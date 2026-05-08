/**
 * Table renderers for the MDX body's delimited reference block (D5-07).
 *
 * NOTE: D5-07 / SC2 reference "the `## Reference` section" — this is the
 * CONCEPTUAL delimited block (between `<!-- designspec:reference:start -->`
 * and `<!-- designspec:reference:end -->`), NOT a literal `## Reference`
 * Markdown heading. Tables here are concatenated by composeBody; no header
 * is prepended.
 *
 * Each renderer returns a complete Markdown table block (header + separator
 * + rows + trailing newline) when its input is non-empty, OR the empty string
 * when input is empty/null. composeBody concatenates non-empty blocks; empty
 * blocks contribute nothing — that's the "skip empty tables" rule (D5-07).
 *
 * Pipe escaping: any `|` inside a cell is escaped as `\|` so a single value
 * cannot split into multiple columns (Test 12 mitigation).
 */
import type { Prop, TokenReference, VariantMatrix } from '@designspec/core'
import type { SerializableSlot } from '../frontmatter/stripForEmit.js'

function escapeCell(s: string | undefined): string {
  return s === undefined ? '' : s.replaceAll('|', '\\|')
}

export function renderVariantsTable(variants: VariantMatrix | null): string {
  if (!variants || variants.axes.length === 0)
    return ''
  const lines = [
    '| Axis | Values |',
    '| --- | --- |',
    ...variants.axes.map(a => `| ${escapeCell(a.name)} | ${a.values.map(v => escapeCell(v)).join(', ')} |`),
  ]
  return `${lines.join('\n')}\n`
}

export function renderPropsTable(props: Prop[]): string {
  if (props.length === 0)
    return ''
  const lines = ['| Name | Kind | Default / Allowed |', '| --- | --- | --- |']
  for (const p of props) {
    let trailing = ''
    if (p.kind === 'boolean')
      trailing = String(p.default)
    else if (p.kind === 'text')
      trailing = p.default ?? ''
    else if (p.kind === 'instanceSwap')
      trailing = p.allowedComponents.map(c => escapeCell(c)).join(', ')
    lines.push(`| ${escapeCell(p.name)} | ${p.kind} | ${escapeCell(trailing)} |`)
  }
  return `${lines.join('\n')}\n`
}

export function renderSlotsTable(slots: SerializableSlot[]): string {
  if (slots.length === 0)
    return ''
  const lines = ['| Name | Description | Preferred | Default content? |', '| --- | --- | --- | --- |']
  for (const s of slots) {
    lines.push(
      `| ${escapeCell(s.name)} | ${escapeCell(s.description)} | ${s.preferredComponents.map(c => escapeCell(c)).join(', ')} | ${s.hasDefaultContent ? 'yes' : 'no'} |`,
    )
  }
  return `${lines.join('\n')}\n`
}

export function renderTokensTable(tokensUsed: TokenReference[]): string {
  if (tokensUsed.length === 0)
    return ''
  const lines = ['| Property | Token |', '| --- | --- |']
  for (const t of tokensUsed) lines.push(`| ${escapeCell(t.property)} | ${escapeCell(t.tokenName)} |`)
  return `${lines.join('\n')}\n`
}
