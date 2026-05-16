/**
 * Body composition (Phase 8 — D8-12 / D8-14 / D8-17 / D8-18 / D8-31;
 * Phase 08.5 — D8.5-04 / D8.5-11).
 *
 * Layout per ADR-0012 § Body shape (Phase 08.5 lean output):
 *
 *   # {Component.name}
 *
 *   <description verbatim, omitted if absent>
 *   <blank line if description present>
 *   <!-- designspec:reference:start -->
 *   ## Schematic
 *   ```xml
 *   <renderSchematic output>
 *   ```
 *   ## Variants               (omit if empty)
 *   <variants table>
 *   ### Non-default combinations  (omit if entries empty — D8-14)
 *   <bullets>
 *   ## Props                  (omit if empty)
 *   <props table>
 *   ## Slots                  (omit if empty)
 *   <slots table>
 *   ## Tokens                 (omit if empty — D8-18 grouped bullet list)
 *   **{Group}**
 *   - `{property}` → `{tokenName}`
 *   ...
 *   ## Notes                  (omit if empty — D8-17)
 *   - {note}
 *   <!-- designspec:reference:end -->
 *
 * Every body section emits an explicit `## H2` heading. Sections without
 * content are omitted entirely. Phase 08.5 D8.5-11 dropped the legacy
 * provenance body block — provenance now lives solely in the frontmatter
 * (`designspec.source` + `designspec.generator`).
 *
 * T-5-02 (description / notes contains literal delimiter): detected via a
 * substring scan; warn surfaced; rendering proceeds (PRESERVED from Phase 5).
 *
 * Existing-file round-trip via `spliceReference` (D5-08) is PRESERVED verbatim.
 *
 * Section separator: one blank line (`\n\n`) joins consecutive section blocks
 * inside the delimited region.
 */
import type { Issue, TokenReference } from '@designspec/core'
import type { SerializableComponent, SerializableIrSource } from '../frontmatter/stripForEmit.js'
import { warn } from '@designspec/core'
import {
  DELIMITER_END,
  DELIMITER_START,
  spliceReference,
} from './delimiter.js'
import { renderSchematic } from './schematic.js'
import {
  renderPropsTable,
  renderSlotsTable,
  renderVariantsTable,
} from './tables.js'
import { groupTokens } from './tokenGrouping.js'

/**
 * D8-18 / quick-260515-lzw — bullet template for a single TokenReference.
 *
 * Root bindings (no nodeName): `` - `{property}` → `{tokenName}` `` (existing format)
 * Descendant bindings: `` - `{property}` (`{nodeName}`) → `{tokenName}` `` (new)
 *
 * Used by BOTH the atomic-Component path (`renderTokensSection` → groupTokens)
 * and the variant-set per-cell path (`renderAxisLevel`). Single helper to
 * keep the two paths drift-free.
 */
function formatTokenBullet(r: TokenReference): string {
  return r.nodeName !== undefined
    ? `- \`${r.property}\` (\`${r.nodeName}\`) → \`${r.tokenName}\``
    : `- \`${r.property}\` → \`${r.tokenName}\``
}

export interface ComposeBodyInput {
  description?: string
  component: SerializableComponent
  /**
   * Phase 8 D8-19: the Source section needs the IR-level source block so it can
   * emit fileId, fileVersion, designspecVersion. SerializableIrSource carries
   * designspecVersion after Plan 04's strip-layer extension (D8-30).
   */
  source: SerializableIrSource
  /** Schema version emitted by the Source section bullet (D8-19). */
  schemaVersion: number
  existingFile?: string
}

export interface ComposeBodyResult {
  body: string
  issues: Array<Omit<Issue, 'source'>>
  refusedOverwrite: boolean
}

/**
 * D8-14 — "Non-default combinations" subsection (v1 placeholder rendering).
 * For each entry in VariantMatrix.entries, emit `` - `{key}` — sparse override
 * on {fields} `` where fields = `Object.keys(entries[key]).join(', ')`.
 * Returns the empty string when entries is empty (caller omits the subsection).
 *
 * quick-260515-h0l: entries whose ONLY field is `tokensUsed` are FILTERED OUT
 * — they surface via the nested `## Tokens` section, not the sparse-override
 * placeholder. Without this filter, every variant-set cell would balloon the
 * subsection (Pitfall 6 of RESEARCH.md).
 */
function renderNonDefaultCombinations(entries: Record<string, Partial<SerializableComponent>>): string {
  const keys = Object.keys(entries).filter((k) => {
    const fields = Object.keys(entries[k] ?? {})
    // Skip entries whose only override is tokensUsed — they surface via the
    // nested `## Tokens` section (quick-260515-h0l).
    return !(fields.length === 1 && fields[0] === 'tokensUsed')
  })
  if (keys.length === 0)
    return ''
  const lines = ['### Non-default combinations']
  for (const key of keys) {
    const fields = Object.keys(entries[key] ?? {}).join(', ')
    lines.push(`- \`${key}\` — sparse override on ${fields}`)
  }
  return lines.join('\n')
}

/**
 * quick-260515-h0l — render `## Tokens` body for a variant-set Component.
 *
 * Walks `variants.axes` outermost-to-innermost (cartesian product over
 * `axes[i].values`), reconstructs cellKey as `${axis.name}=${axis.value}`
 * joined by `,` (no spaces) in axes-index order, and looks up
 * `entries[cellKey]?.tokensUsed`. Cells absent from entries OR with empty
 * tokensUsed are SKIPPED — no empty leaf headings; whole subtrees with no
 * populated leaves are pruned too.
 *
 * Heading depth: axes[0] → `###` (level 3 — under the caller's `## Tokens`),
 * axes[1] → `####`, axes[2] → `#####`, etc. (`'#'.repeat(axisIdx + 3)`).
 *
 * Leaf bullets are ASCII-sorted by (property, tokenName) — matches stripForEmit
 * precedent (D5-10).
 *
 * Pitfall 2 (RESEARCH.md): cellKey reconstruction MUST encode the SAME format
 * as groupVariantsHelper's merge-side `.join(',')`. Drift → entries lookup
 * returns undefined → leaves silently empty.
 */
function renderAxisLevel(
  axes: NonNullable<SerializableComponent['variants']>['axes'],
  entries: NonNullable<SerializableComponent['variants']>['entries'],
  axisIdx: number,
  prefix: Array<[string, string]>,
): string {
  const blocks: string[] = []
  const axis = axes[axisIdx]!
  for (const value of axis.values) {
    const nextPrefix: Array<[string, string]> = [...prefix, [axis.name, value]]
    if (axisIdx === axes.length - 1) {
      // Leaf: build cellKey, look up entries, emit bullets if present.
      const cellKey = nextPrefix.map(([n, v]) => `${n}=${v}`).join(',')
      const cellTokens = entries[cellKey]?.tokensUsed ?? []
      if (cellTokens.length === 0)
        continue // skip absent / empty cells — no empty leaf headings
      const heading = `${'#'.repeat(axisIdx + 3)} ${axis.name}=${value}`
      // ASCII-strict (property, tokenName) tuple sort — matches stripForEmit.
      const sorted = [...cellTokens].sort((a, b) => {
        const pc = a.property < b.property ? -1 : a.property > b.property ? 1 : 0
        return pc !== 0 ? pc : a.tokenName < b.tokenName ? -1 : a.tokenName > b.tokenName ? 1 : 0
      })
      const bullets = sorted.map(formatTokenBullet).join('\n')
      blocks.push(`${heading}\n${bullets}`)
    }
    else {
      const inner = renderAxisLevel(axes, entries, axisIdx + 1, nextPrefix)
      if (inner.length === 0)
        continue // skip subtree if no leaves under it
      const heading = `${'#'.repeat(axisIdx + 3)} ${axis.name}=${value}`
      blocks.push(`${heading}\n\n${inner}`)
    }
  }
  return blocks.join('\n\n')
}

/**
 * D8-18 — Tokens section as a series of group-headed bullet lists (ATOMIC path),
 * OR a nested-by-axis layout (VARIANT-SET path; quick-260515-h0l).
 *
 * Branching rule: variant-set Components with at least one populated
 * `entries[*].tokensUsed` render the nested layout. Everything else
 * (atomic Components, variant-set Components with all-empty per-cell entries)
 * renders through the legacy groupTokens() flat layout — preserving the
 * byte-identical single-button.mdx snapshot.
 *
 * Returns the section body WITHOUT the `## Tokens` heading — the caller
 * wraps with the heading.
 */
function renderTokensSection(component: SerializableComponent): string {
  const variants = component.variants
  const hasNestedEntries = variants !== null
    && variants.axes.length > 0
    && Object.values(variants.entries).some(e => (e.tokensUsed ?? []).length > 0)

  if (!hasNestedEntries) {
    // Atomic path (or variant-set with no populated entries) — UNCHANGED.
    // groupTokens() partitions by first-segment Color/Spacing/Typography/...
    const grouped = groupTokens(component.tokensUsed)
    const groups: string[] = []
    for (const [label, refs] of grouped) {
      const bullets = refs.map(formatTokenBullet).join('\n')
      groups.push(`**${label}**\n${bullets}`)
    }
    return groups.join('\n\n')
  }

  // Variant-set path (quick-260515-h0l): nested-by-axis.
  return renderAxisLevel(variants.axes, variants.entries, 0, [])
}

/**
 * D8-12 / D8.5-04 / D8.5-11 — Build the delimited reference block.
 *
 * Section order is FIXED:
 *
 *   Schematic → Variants → Props → Slots → Tokens → Notes
 *
 * `## Schematic` always renders (atomic components yield a single
 * self-closing root tag per D-30; composite components yield the walker
 * output per D-22..D-29). Every other section is omitted entirely when its
 * underlying IR field is empty (via the `.length > 0` / `!== null` guards
 * below). The legacy provenance body block is no longer emitted (Phase 08.5
 * D8.5-11) — provenance lives solely in the frontmatter (`designspec.source`
 * + `designspec.generator`).
 *
 * CON-mdx-stability-rules / Determinism Invariant: the linear push sequence
 * + IR pre-sort (stripForEmit) means two runs on the same IR produce
 * byte-identical output. The empty-section omission contract is part of the
 * byte-stability guarantee.
 *
 * Also threads renderSchematic's emitter-warns (WR-03 — degenerate axes /
 * empty-allowed instance-swap props) out to the caller so composeBody can
 * include them in its returned `issues` array.
 */
interface ReferenceBlockResult {
  block: string
  issues: Array<Omit<Issue, 'source'>>
}

function renderReferenceBlock(input: ComposeBodyInput): ReferenceBlockResult {
  const { component } = input
  const sections: string[] = []
  const issues: Array<Omit<Issue, 'source'>> = []

  // ## Schematic — always renders (atomic components yield a single
  // self-closing root tag per D-30; composite components yield the tree
  // walker output per D-22..D-29). D-31: composition is no longer a
  // parameter — the walker reads `component.tree` directly.
  const schematic = renderSchematic(component)
  sections.push(`## Schematic\n\n\`\`\`xml\n${schematic.xml}\`\`\``)
  for (const i of schematic.issues) issues.push(i)

  // ## Variants (+ optional `### Non-default combinations`)
  if (component.variants !== null && component.variants.axes.length > 0) {
    const variantsTable = renderVariantsTable(component.variants)
    let variantsSection = `## Variants\n\n${variantsTable.trimEnd()}`
    const nonDefault = renderNonDefaultCombinations(component.variants.entries)
    if (nonDefault.length > 0)
      variantsSection += `\n\n${nonDefault}`
    sections.push(variantsSection)
  }

  // ## Props
  if (component.props.length > 0) {
    sections.push(`## Props\n\n${renderPropsTable(component.props).trimEnd()}`)
  }

  // ## Slots
  if (component.slots.length > 0) {
    sections.push(`## Slots\n\n${renderSlotsTable(component.slots).trimEnd()}`)
  }

  // ## Tokens — grouped bullet list (D8-18) for atomic Components, OR
  // nested-by-axis layout for variant-set Components with populated
  // entries[*].tokensUsed (quick-260515-h0l). Defensive omit-rule: render
  // when EITHER the top-level union has tokens OR any entries cell carries
  // tokens — for variant-set Components after the merge, the two cannot
  // disagree on non-emptiness, but the guard protects future code.
  const hasEntryTokens = component.variants !== null
    && Object.values(component.variants.entries).some(e => (e.tokensUsed ?? []).length > 0)
  if (component.tokensUsed.length > 0 || hasEntryTokens) {
    sections.push(`## Tokens\n\n${renderTokensSection(component)}`)
  }

  // ## Notes (D8-17) — bullets per note in transform-author order.
  if (component.notes.length > 0) {
    const notes = component.notes.map(n => `- ${n}`).join('\n')
    sections.push(`## Notes\n\n${notes}`)
  }

  // D8.5-11 — legacy provenance body block REMOVED. The Figma file id /
  // version, the node id, and `Generated by designspec v<version>` are now
  // in the frontmatter (`designspec.source` block + `designspec.generator`
  // key emitted by `render.ts:buildFrontmatterValue` per D8.5-09 / D8.5-10).
  // The legacy provenance-bullet renderer module and its helper are deleted
  // (no remaining consumers).

  // Delimited region: blank line after start, blank line before end (ADR-0008
  // body example lines 104-161). Sections separated by one blank line.
  return {
    block: `${DELIMITER_START}\n\n${sections.join('\n\n')}\n\n${DELIMITER_END}`,
    issues,
  }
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

  // T-5-02 extended: notes[] entries rendered verbatim inside the delimited region.
  for (const note of input.component.notes) {
    if (note.includes(DELIMITER_START) || note.includes(DELIMITER_END)) {
      issues.push(warn(
        `component note contains reserved delimiter; rendering may misparse on re-run`,
        { componentName: input.component.name },
      ))
      break // one warn per component is sufficient
    }
  }

  // WR-04: extend the T-5-02 substring scan to every other user-controllable
  // string that compose.ts / schematic.ts / tables.ts render verbatim inside
  // the delimited region. Originally the scan only covered description +
  // notes; that left slot names / descriptions, variant axis names / values,
  // prop names / text-prop defaults, instance-swap allowedComponents, token
  // property / tokenName strings, and composition leaf names uncovered. A
  // user-controllable string containing the literal delimiter substring in
  // any of those fields would land inside the delimited region and corrupt
  // the splice on re-emit.
  //
  // The check is one-warn-per-field-class (slot / variant / prop / token /
  // composition). The user wants enough breadcrumbs to fix the Figma source,
  // not a flood of duplicate issues.
  const c = input.component
  const containsDelimiter = (s: string): boolean =>
    s.includes(DELIMITER_START) || s.includes(DELIMITER_END)

  const slotFieldsHit = c.slots.some(s =>
    containsDelimiter(s.name)
    || (s.description !== undefined && containsDelimiter(s.description))
    || s.preferredComponents.some(containsDelimiter),
  )
  if (slotFieldsHit) {
    issues.push(warn(
      `component slot name / description / preferredComponents contains reserved delimiter; rendering may misparse on re-run`,
      { componentName: c.name },
    ))
  }

  const variantFieldsHit = c.variants !== null && c.variants.axes.some(axis =>
    containsDelimiter(axis.name) || axis.values.some(containsDelimiter),
  )
  if (variantFieldsHit) {
    issues.push(warn(
      `component variant axis name / value contains reserved delimiter; rendering may misparse on re-run`,
      { componentName: c.name },
    ))
  }

  const propFieldsHit = c.props.some((p) => {
    if (containsDelimiter(p.name))
      return true
    if (p.kind === 'text' && p.default !== undefined && containsDelimiter(p.default))
      return true
    // D8.4-08 — instanceSwap.default is a NEW user-controllable string surface
    // inside the delimited region (rendered in the Props-table `default` cell
    // per tables.ts:78). A delimiter inside the resolved component name would
    // otherwise corrupt the splice on re-emit.
    if (p.kind === 'instanceSwap' && p.default !== undefined && containsDelimiter(p.default))
      return true
    if (p.kind === 'instanceSwap' && p.allowedComponents.some(containsDelimiter))
      return true
    return false
  })
  if (propFieldsHit) {
    issues.push(warn(
      `component prop name / default / allowedComponents contains reserved delimiter; rendering may misparse on re-run`,
      { componentName: c.name },
    ))
  }

  // quick-260515-h0l: extend the scan to walk variants.entries[*].tokensUsed.
  // Per-cell entries are a NEW token-bearing site introduced by per-cell
  // token tracking — a delimiter inside an entries cell would otherwise land
  // inside the delimited region and corrupt the splice on re-emit (Pitfall 4
  // of RESEARCH.md).
  //
  // quick-260515-lzw: extend scan to nodeName — NEW user-controllable string
  // field that lands inside the delimited region (parenthesized inside the
  // bullet template via `formatTokenBullet`). Same one-warn-per-class shape.
  const tokenFieldsHit = c.tokensUsed.some(t =>
    containsDelimiter(t.property)
    || containsDelimiter(t.tokenName)
    || containsDelimiter(t.nodeName ?? ''),
  ) || (
    c.variants !== null && Object.values(c.variants.entries).some(e =>
      (e.tokensUsed ?? []).some(t =>
        containsDelimiter(t.property)
        || containsDelimiter(t.tokenName)
        || containsDelimiter(t.nodeName ?? ''),
      ),
    )
  )
  if (tokenFieldsHit) {
    issues.push(warn(
      `component tokensUsed property / tokenName contains reserved delimiter; rendering may misparse on re-run`,
      { componentName: c.name },
    ))
  }

  // D-32 (Plan 04): composition is no longer a field on SerializableComponent
  // — it's derived at render.ts emit time from `component.tree`'s InstanceNode
  // entries. The WR-04 composition-leaf delimiter scan is removed accordingly;
  // the corresponding user-controllable string surface is now the per-node
  // InstanceNode.componentName (a normalized Component.name), which is already
  // sanitized at extract time per D-09 / normalizeComponentName.

  const referenceBlock = renderReferenceBlock(input)
  // WR-03: surface schematic emitter-warns to the caller.
  for (const i of referenceBlock.issues) issues.push(i)

  // No existing file: emit the full body template.
  if (input.existingFile === undefined) {
    // CR-01 / WR-02 — ADR-0008 § Body shape (lines 99-104) requires the body
    // to start with `# {Component.name}` H1 heading followed by the optional
    // verbatim description, followed by the delimited reference block.
    // Trailing whitespace in the description is normalised so a Figma
    // description with a trailing `\n` does not produce 3+ consecutive
    // blank lines (WR-02 — byte-identical determinism contract).
    const heading = `# ${input.component.name}\n\n`
    const description = input.description !== undefined
      ? `${input.description.replace(/\s+$/, '')}\n\n`
      : ''
    return {
      body: `${heading}${description}${referenceBlock.block}`,
      issues,
      refusedOverwrite: false,
    }
  }

  // Existing file: round-trip via spliceReference (D5-08 — PRESERVED).
  const splice = spliceReference(input.existingFile, referenceBlock.block, input.component.name)
  for (const i of splice.issues) issues.push(i)

  if (splice.result === null) {
    // Refuse-to-overwrite: caller MUST NOT write.
    return { body: input.existingFile, issues, refusedOverwrite: true }
  }

  return { body: splice.result, issues, refusedOverwrite: false }
}
