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
import { renderGeometryBlock } from './geometry.js'
import { renderSchematic } from './schematic.js'
import {
  renderPropsTable,
  renderSlotsTable,
  renderVariantsTable,
} from './tables.js'

/**
 * D8-18 / quick-260515-lzw — bullet template for a single TokenReference.
 *
 * Root bindings (no nodeName): `` - `{property}` → `{tokenName}` `` (existing format)
 * Descendant bindings: `` - `{property}` (`{nodeName}`) → `{tokenName}` `` (new)
 *
 * Used by BOTH the atomic-Component path (`renderTokensSection` flat list,
 * Phase 08.5 D8.5-06 / D8.5-15a) and the variant-set per-cell path
 * (`renderAxisLevel`). Single helper to keep the two paths drift-free.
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
 *
 * Phase 08.6 / CR-03: extend the filter to ALL trivial-only fields (currently
 * `tokensUsed` + `tree`). The Phase 08.6 BRANCH-A code in
 * `groupVariantsHelper` writes `entry.tree = c.tree` whenever style differs;
 * every variant cell with a style delta therefore carries `{ tokensUsed,
 * tree }`. Without the broader filter, every such cell would render a
 * spurious `- 'cellKey' — sparse override on tokensUsed, tree` bullet
 * (REVIEW CR-03). Both fields are NOT user-facing overrides — `tokensUsed`
 * surfaces via `## Tokens`, `tree` via `## Geometry` and the inline
 * schematic — so suppressing them here is the correct semantics.
 */
const TRIVIAL_OVERRIDE_FIELDS = new Set(['tokensUsed', 'tree'])

function renderNonDefaultCombinations(entries: Record<string, Partial<SerializableComponent>>): string {
  const keys = Object.keys(entries).filter((k) => {
    const fields = Object.keys(entries[k] ?? {})
    // Skip entries whose fields are ALL trivial (tokensUsed / tree) — they
    // surface via the nested `## Tokens` / `## Geometry` sections (CR-03,
    // quick-260515-h0l). An empty-fields entry is vacuously "all trivial"
    // (Array.prototype.every returns true on []) and is also filtered out,
    // which is correct — we never want an empty-override bullet.
    return !fields.every(f => TRIVIAL_OVERRIDE_FIELDS.has(f))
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
 * Cartesian product helper — pure of inputs, deterministic order
 * (matches input order). Returns an empty product `[[]]` for an empty input
 * (so callers using a single outer loop work for the "no other axes" case).
 * Project-internal — inline-fine per RESEARCH "Don't Hand-Roll" exception
 * (single 7-line helper, no scope creep).
 */
export function cartesian<T>(xs: readonly (readonly T[])[]): T[][] {
  let acc: T[][] = [[]]
  for (const list of xs) {
    const next: T[][] = []
    for (const prefix of acc) {
      for (const v of list) next.push([...prefix, v])
    }
    acc = next
  }
  return acc
}

/**
 * D8.5-03 / D8.5-15b — compute the set of no-info axes.
 *
 * Axis `a` is *no-info* iff for every cartesian tuple of the OTHER axes'
 * values, the set of `(property, tokenName, nodeName ?? '')` triples is
 * identical across all values of axis `a`. Equality is **set equality on
 * stable string-keyed triples** — NOT deep-object equality (Anti-pattern
 * Avoidance, RESEARCH §3).
 *
 * Triple key encoding: `${property}\x00${tokenName}\x00${nodeName ?? ''}` —
 * null-byte separator is JS-safe (strings allow `\x00`; no externalization).
 *
 * cellKey reconstruction mirrors `renderAxisLevel`'s leaf-side `.join(',')`
 * encoding (axes-index order, `${axis.name}=${value}`). Drift between the
 * predicate's encoding and the renderer's would silently make every axis
 * look "no-info" (entries lookup always returning `undefined`).
 *
 * Purity (D-53): no Date.now, no random, no FS. Iteration order is insertion
 * order for Set / Map — safe.
 */
function computeNoInfoAxes(
  axes: NonNullable<SerializableComponent['variants']>['axes'],
  entries: NonNullable<SerializableComponent['variants']>['entries'],
): Set<number> {
  const noInfo = new Set<number>()
  for (let a = 0; a < axes.length; a++) {
    // Single-value axes are trivially "identical across all values" by the
    // strict predicate but suppressing them hides the axis from the heading
    // hierarchy entirely — there's no information GAIN from a suppression
    // note when there was no informational STRUCTURE to compress. Skip.
    // This also preserves byte-stability of the single-state fixtures in
    // the existing test suite (quick-260515-lzw test 25 et al.).
    if (axes[a]!.values.length < 2)
      continue
    const otherIdx = axes.map((_, i) => i).filter(i => i !== a)
    const otherValues = otherIdx.map(i => axes[i]!.values)
    // Cartesian of OTHER axes' values; empty when axes.length === 1 → [[]].
    const otherTuples = cartesian(otherValues)
    let allTuplesNoInfo = true
    for (const otherTuple of otherTuples) {
      // For this combination of OTHER axes' values, build the triple-set for
      // every value of axis a. Set equality (NOT deep-object) on stable
      // string keys.
      const setsForA: Array<Set<string>> = []
      for (const vA of axes[a]!.values) {
        // Reconstruct cellKey by mirroring renderAxisLevel:161's encoding
        // — axes-index order, `${name}=${value}` segments joined by `,`.
        const segments: string[] = []
        let otherCursor = 0
        for (let i = 0; i < axes.length; i++) {
          const name = axes[i]!.name
          const value = i === a ? vA : otherTuple[otherCursor++]!
          segments.push(`${name}=${value}`)
        }
        const cellKey = segments.join(',')
        const refs = entries[cellKey]?.tokensUsed ?? []
        const tripleSet = new Set<string>()
        for (const r of refs)
          tripleSet.add(`${r.property}\x00${r.tokenName}\x00${r.nodeName ?? ''}`)
        setsForA.push(tripleSet)
      }
      // Set equality across all values of axis a.
      const first = setsForA[0]!
      const equal = setsForA.every((s) => {
        if (s.size !== first.size)
          return false
        for (const k of s) {
          if (!first.has(k))
            return false
        }
        return true
      })
      if (!equal) {
        allTuplesNoInfo = false
        break
      }
    }
    if (allTuplesNoInfo)
      noInfo.add(a)
  }
  return noInfo
}

/**
 * D8.5-15b — build a synthesised entries map keyed by SURVIVING axes only.
 *
 * For each surviving cellKey (cartesian of surviving axes' values), pick a
 * canonical value of every suppressed axis (the first declared value,
 * `axes[i].values[0]`) — by the no-info predicate, the triple-set is
 * identical across all values of every suppressed axis, so any
 * representative tuple yields the same tokensUsed.
 *
 * The synthesised map is then consumed by `renderAxisLevel` driven by the
 * surviving axes alone; the renderer remains unchanged.
 */
function buildSurvivingEntries(
  axes: NonNullable<SerializableComponent['variants']>['axes'],
  entries: NonNullable<SerializableComponent['variants']>['entries'],
  noInfoAxes: Set<number>,
): NonNullable<SerializableComponent['variants']>['entries'] {
  const survivingAxes = axes.filter((_, i) => !noInfoAxes.has(i))
  if (survivingAxes.length === 0)
    return {}
  const survivingValueLists = survivingAxes.map(a => a.values)
  const tuples = cartesian(survivingValueLists)
  const out: NonNullable<SerializableComponent['variants']>['entries'] = {}
  for (const tuple of tuples) {
    // Reconstruct the FULL cellKey by interleaving each suppressed axis's
    // canonical first value at its original axis-index position. Build the
    // SURVIVING cellKey (consumed by renderAxisLevel) in survivingAxes-index
    // order.
    const fullSegments: string[] = []
    let tupleCursor = 0
    const survivingSegments: string[] = []
    for (let i = 0; i < axes.length; i++) {
      const name = axes[i]!.name
      if (noInfoAxes.has(i)) {
        // Pick the first declared value as the canonical representative.
        fullSegments.push(`${name}=${axes[i]!.values[0]}`)
      }
      else {
        const value = tuple[tupleCursor++]!
        fullSegments.push(`${name}=${value}`)
        survivingSegments.push(`${name}=${value}`)
      }
    }
    const fullKey = fullSegments.join(',')
    const survivingKey = survivingSegments.join(',')
    const cellTokens = entries[fullKey]?.tokensUsed
    if (cellTokens !== undefined && cellTokens.length > 0)
      out[survivingKey] = { tokensUsed: cellTokens }
  }
  return out
}

/**
 * D8-18 / Phase 08.5 D8.5-06 / D8.5-15a / D8.5-15b — Tokens section.
 *
 * Two paths:
 *  - **Atomic / variant-less (or variant-set with empty per-cell entries):**
 *    flat bullet list ordered by stripForEmit's three-tuple pre-sort
 *    `(property, tokenName, nodeName ?? '')`. No first-segment group headers
 *    — the legacy bucketing module has been deleted.
 *  - **Variant-set with populated per-cell entries (quick-260515-h0l):**
 *    nested-by-axis layout via `renderAxisLevel`, preceded by a pre-pass that
 *    filters out *no-info* axes (D8.5-03 / D8.5-15b) and emits
 *    `*Tokens do not vary by \`A\`.*` once per suppressed axis BEFORE the
 *    surviving headings, in axis-index order (Determinism Invariant #5).
 *    When ALL axes are no-info, output degenerates to per-axis notes + flat
 *    top-level token list (no headings).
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
    // D8.5-06 / D8.5-15a — flat list; consumes stripForEmit's pre-sort verbatim
    // (three-tuple `(property, tokenName, nodeName ?? '')`).
    return component.tokensUsed.map(formatTokenBullet).join('\n')
  }

  // Variant-set path — D8.5-03 / D8.5-15b no-info-axis suppression.
  // computeNoInfoAxes uses set equality on (property, tokenName, nodeName ?? '')
  // triples — NOT deep-object equality (Anti-pattern Avoidance).
  const noInfoAxes = computeNoInfoAxes(variants.axes, variants.entries)
  // Notes BEFORE headings, axis-index order (Determinism Invariant #5).
  const noInfoNotes: string[] = []
  for (let i = 0; i < variants.axes.length; i++) {
    if (noInfoAxes.has(i))
      noInfoNotes.push(`*Tokens do not vary by \`${variants.axes[i]!.name}\`.*`)
  }
  const notesBlock = noInfoNotes.join('\n')

  const survivingAxes = variants.axes.filter((_, i) => !noInfoAxes.has(i))
  if (survivingAxes.length === 0) {
    // Degenerate case (all-axes-no-info): notes + flat top-level token list.
    const bullets = component.tokensUsed.map(formatTokenBullet).join('\n')
    return bullets.length > 0 ? `${notesBlock}\n\n${bullets}` : notesBlock
  }

  const survivingEntries = buildSurvivingEntries(
    variants.axes,
    variants.entries,
    noInfoAxes,
  )
  const nested = renderAxisLevel(survivingAxes, survivingEntries, 0, [])
  if (noInfoNotes.length === 0)
    return nested
  return `${notesBlock}\n\n${nested}`
}

/**
 * D8-12 / D8.5-04 / D8.5-11 / D8.6-08 — Build the delimited reference block.
 *
 * Section order is FIXED:
 *
 *   Schematic → Variants → Props → Slots → Geometry → Tokens → Notes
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
  // CR-01 (Phase 08.5 REVIEW): renderPropsTable is the single source of truth
  // for emptiness. When every prop in component.props is filtered by the
  // Cosmetic-B suppression rule (instanceSwap with empty allowedComponents and
  // no default — tables.ts:105), renderPropsTable returns '' even though the
  // IR-side array is non-empty. Gating on the raw array length here would push
  // a `## Props\n\n` header with no body and violate the byte-stability
  // contract (CON-mdx-stability-rules) — an IR with
  // `[{ kind: 'instanceSwap', allowedComponents: [] }]` would produce a
  // different body than an IR with `props: []`. Gate on the renderer's output
  // instead.
  if (component.props.length > 0) {
    const propsTable = renderPropsTable(component.props).trimEnd()
    if (propsTable.length > 0)
      sections.push(`## Props\n\n${propsTable}`)
  }

  // ## Slots
  if (component.slots.length > 0) {
    sections.push(`## Slots\n\n${renderSlotsTable(component.slots).trimEnd()}`)
  }

  // ## Geometry (Phase 08.6 / D8.6-08) — per-axis projection table OR
  // per-cell fallback, both gated by the meaning-filter result. Empty section
  // omitted (ADR-0012). Mirrors the Slots / Tokens omit-empty pattern
  // (Pattern D) — gate on the renderer's output, not raw IR-array length.
  const geometryBlock = renderGeometryBlock(component)
  if (geometryBlock.length > 0) {
    sections.push(`## Geometry\n\n${geometryBlock}`)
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
    // Phase 08.5 REVIEW WR-03: an empty-string description (`''`) is treated
    // as MISSING. The previous predicate (`!== undefined`) would fire on `''`
    // and emit `'' + '\n\n'` → a stray double-newline run between the H1 and
    // the delimiter (so the body became `# Name\n\n\n\n<!-- … -->` instead of
    // `# Name\n\n<!-- … -->`), violating the "exactly two blank lines after
    // the H1" byte-stability invariant. After trimming trailing whitespace,
    // if nothing is left, suppress the description block entirely so
    // `description: ''` is byte-identical to `description: undefined`.
    const trimmedDescription = input.description?.replace(/\s+$/, '') ?? ''
    const description = trimmedDescription.length > 0
      ? `${trimmedDescription}\n\n`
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
