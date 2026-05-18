/**
 * Geometry projection renderer (Phase 08.6 — D8.6-08).
 *
 * `renderGeometryBlock(component): string` projects the per-variant geometry
 * deltas of a Component into a Markdown block. Three rendering modes:
 *   - REQ-5: single-axis projection table (exactly 1 axis drives variance)
 *   - REQ-6: multi-axis per-cell `### axis-tuple` fallback (>=2 axes vary)
 *   - REQ-7: literal/token/sentinel/enum value rendering
 *   - REQ-8: omit-empty — atomic with no meaningful style → ''
 *
 * Projection machinery reuse (D8.6-07): `cartesian` exported from
 * `compose.ts`; the no-info-axis predicate is RE-IMPLEMENTED locally so the
 * triple-set key uses the geometry data shape (`(property,
 * serializeStyleValue(value), nodeName)`) rather than the tokens shape
 * (`(property, tokenName, nodeName)`). Both encodings share the `\x00`
 * null-byte separator (Pattern E) and the cellKey `${name}=${value}` /
 * `.join(',')` shape verbatim — drift would silently break the projection.
 *
 * Variant-tree fallback (Pitfall 7): when `entries[cellKey].tree` is
 * undefined the cell inherits `component.tree` verbatim. Test 11 covers this
 * branch.
 *
 * Determinism (REQ-8 constraint): no `Date.now`, no random, no FS reads. All
 * `Map` / `Set` / `Array` iteration uses insertion order or explicit
 * `.sort()` (alpha by property name; declared `axis.values` order for
 * columns; alpha by nodeName for ties).
 */
import type { NodeStyle, TokenOrLiteral, TreeNode } from '@designspec/core'
import type { SerializableComponent } from '../frontmatter/stripForEmit.js'
import { cartesian } from './compose.js'

// ============================================================================
// Value serialization + rendering helpers (REQ-7)
// ============================================================================

/**
 * Stable serialization of a NodeStyle field value into a string key. Used
 * inside the triple-set encoding for the no-info-axis predicate.
 *
 * Form (typed prefixes — RESEARCH §5):
 *   undefined          → ''
 *   string             → 's:<value>'   (enums + 'fill'/'hug')
 *   { token: t }       → 't:<t>'
 *   { value: v }       → 'v:<String(v)>'
 */
function serializeStyleValue(v: TokenOrLiteral | 'fill' | 'hug' | string | undefined): string {
  if (v === undefined)
    return ''
  if (typeof v === 'string')
    return `s:${v}`
  if ('token' in v)
    return `t:${v.token}`
  return `v:${String(v.value)}`
}

/**
 * Render a NodeStyle field value as the rendered Markdown text (cell content
 * or bullet RHS).
 *
 *   string ('row' / 'center' / 'fill' / 'hug' / ...) → bare
 *   { token: t }                                     → bare `t` (no decoration)
 *   { value: n } (number)                            → `${n}px *(literal)*`
 *   { value: s } (string literal)                    → `${s} *(literal)*`
 */
function renderValueWithFlag(v: TokenOrLiteral | 'fill' | 'hug' | string): string {
  if (typeof v === 'string')
    return v
  if ('token' in v)
    return v.token
  if (typeof v.value === 'number')
    return `${v.value}px *(literal)*`
  return `${v.value} *(literal)*`
}

// ============================================================================
// NodeStyle decomposition (composite-key → per-edge logical properties)
// ============================================================================

/**
 * One "triple" of geometry data emitted by `collectGeometryTriples`. The
 * property name is the *logical* key (composite-decomposed, so
 * `padding.top → 'padding-top'`).
 */
interface GeometryTriple {
  property: string
  value: TokenOrLiteral | 'fill' | 'hug' | string
  nodeName: string
}

/**
 * Project a NodeStyle into 0-or-more per-property entries. Composite keys
 * (`padding`, `size`) decompose to per-edge logical properties.
 *
 * Order is alpha within the returned array (caller may resort later).
 */
function decomposeNodeStyleToProperties(style: NodeStyle | undefined): Array<{ property: string, value: TokenOrLiteral | 'fill' | 'hug' | string }> {
  const out: Array<{ property: string, value: TokenOrLiteral | 'fill' | 'hug' | string }> = []
  if (style === undefined)
    return out
  if (style.flow !== undefined)
    out.push({ property: 'flow', value: style.flow })
  if (style.gap !== undefined)
    out.push({ property: 'gap', value: style.gap })
  if (style.padding !== undefined) {
    if (style.padding.top !== undefined)
      out.push({ property: 'padding-top', value: style.padding.top })
    if (style.padding.right !== undefined)
      out.push({ property: 'padding-right', value: style.padding.right })
    if (style.padding.bottom !== undefined)
      out.push({ property: 'padding-bottom', value: style.padding.bottom })
    if (style.padding.left !== undefined)
      out.push({ property: 'padding-left', value: style.padding.left })
  }
  if (style.align !== undefined)
    out.push({ property: 'align', value: style.align })
  if (style.justify !== undefined)
    out.push({ property: 'justify', value: style.justify })
  if (style.radius !== undefined)
    out.push({ property: 'radius', value: style.radius })
  if (style.borderWidth !== undefined)
    out.push({ property: 'border-width', value: style.borderWidth })
  if (style.size !== undefined) {
    if (style.size.width !== undefined)
      out.push({ property: 'size.width', value: style.size.width })
    if (style.size.height !== undefined)
      out.push({ property: 'size.height', value: style.size.height })
  }
  return out
}

// ============================================================================
// Tree DFS + triple collection
// ============================================================================

/**
 * Collect (property, value, nodeName) triples by DFS-ing a TreeNode.
 *
 * For each node carrying `style`, emit one triple per decomposed logical
 * property. Recurse into `element` children (the only kind that recurses;
 * `text`/`instance`/`slot` are leaves per IR types).
 */
function collectTriplesFromTree(node: TreeNode): GeometryTriple[] {
  const out: GeometryTriple[] = []
  for (const entry of decomposeNodeStyleToProperties(node.style)) {
    out.push({ property: entry.property, value: entry.value, nodeName: node.name })
  }
  if (node.kind === 'element') {
    for (const child of node.children) {
      for (const t of collectTriplesFromTree(child)) out.push(t)
    }
  }
  return out
}

/**
 * Resolve the tree for a given variant cellKey, falling back to
 * `component.tree` per Pitfall 7. For atomic components (`variants === null`)
 * the cellKey is irrelevant — always returns `component.tree`.
 */
function resolveCellTree(component: SerializableComponent, cellKey: string): TreeNode {
  if (component.variants === null)
    return component.tree
  // The strip-layer's `entries` carries `Partial<Component>` whose `tree`
  // field is REQUIRED on the full type but OPTIONAL once partial'd. We treat
  // an absent `tree` as the fallback signal.
  const entry = component.variants.entries[cellKey]
  const overrideTree = (entry as Partial<SerializableComponent> | undefined)?.tree
  return overrideTree ?? component.tree
}

// ============================================================================
// No-info-axis predicate (geometry-typed analog of compose.ts:computeNoInfoAxes)
// ============================================================================

/**
 * For each axis, decide whether it is *no-info* for geometry — i.e. for every
 * cartesian tuple of the OTHER axes' values, the geometry triple-set is
 * identical across all values of THIS axis.
 *
 * Triple-set key encoding (Pattern E): `${property}\x00${serializeStyleValue(value)}\x00${nodeName}`
 * — the `\x00` separator is shared with `compose.ts:257`. Drift would
 * silently make every axis look "no-info".
 *
 * cellKey reconstruction mirrors `renderAxisLevel`'s leaf-side encoding:
 * axes-index order, `${name}=${value}` segments joined by `,`. (See
 * `compose.ts:156`.)
 */
function computeGeometryNoInfoAxes(component: SerializableComponent): Set<number> {
  if (component.variants === null)
    return new Set()
  const { axes } = component.variants
  const noInfo = new Set<number>()
  for (let a = 0; a < axes.length; a++) {
    // Single-value axes — trivially no-info but emitting a suppression note
    // for them is noise. Match compose.ts:231-232.
    if (axes[a]!.values.length < 2)
      continue
    const otherIdx = axes.map((_, i) => i).filter(i => i !== a)
    const otherValues = otherIdx.map(i => axes[i]!.values)
    const otherTuples = cartesian(otherValues)
    let allTuplesNoInfo = true
    for (const otherTuple of otherTuples) {
      const setsForA: Array<Set<string>> = []
      for (const vA of axes[a]!.values) {
        const segments: string[] = []
        let otherCursor = 0
        for (let i = 0; i < axes.length; i++) {
          const name = axes[i]!.name
          const value = i === a ? vA : otherTuple[otherCursor++]!
          segments.push(`${name}=${value}`)
        }
        const cellKey = segments.join(',')
        const tree = resolveCellTree(component, cellKey)
        const triples = collectTriplesFromTree(tree)
        const tripleSet = new Set<string>()
        for (const r of triples)
          tripleSet.add(`${r.property}\x00${serializeStyleValue(r.value)}\x00${r.nodeName}`)
        setsForA.push(tripleSet)
      }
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

// ============================================================================
// Suppression-note grammar (REQ-5 — Oxford-comma-free)
// ============================================================================

/**
 * Format the list of suppressed axes per the locked grammar (REQ-5):
 *   1 axis  → `\`<a>\``
 *   2 axes  → `\`<a>\` or \`<b>\``
 *   3+ axes → `\`<a>\`, \`<b>\` or \`<c>\``  (comma-separated, `or` before last, NO Oxford comma)
 *
 * Axis order matches `VariantMatrix.axes[*]` declared order.
 *
 * CR-02: axis names originate from Figma `componentPropertyDefinitions` and
 * are user-controlled. Backticks inside an axis name would otherwise break
 * the inline-code span and let downstream Markdown render. Escape backticks
 * before wrapping. The delimiter scan (`compose.ts`'s `containsDelimiter`)
 * still covers `<!--` / `-->` injection on variant axis names (see
 * `compose.ts:566-574` — `variantFieldsHit`); axis names rendered inside
 * `## Geometry` flow through the SAME `variants.axes[*].name` field that
 * the scan already inspects, so no additional scan call is needed.
 */
function formatSuppressedAxes(names: string[]): string {
  const escapeBacktick = (s: string): string => s.replace(/`/g, '\\`')
  const wrap = (n: string): string => `\`${escapeBacktick(n)}\``
  if (names.length === 0)
    return ''
  if (names.length === 1)
    return wrap(names[0]!)
  if (names.length === 2)
    return `${wrap(names[0]!)} or ${wrap(names[1]!)}`
  const head = names.slice(0, -1).map(wrap).join(', ')
  const last = wrap(names[names.length - 1]!)
  return `${head} or ${last}`
}

// ============================================================================
// Rendering — atomic / no-variance bullet list
// ============================================================================

/**
 * Render the geometry of a single tree as a flat bullet list (atomic
 * Component path OR variant-set with no axis variance). One bullet per
 * (property, nodeName) triple, alpha-sorted by (property, nodeName).
 *
 * Format mirrors the existing `## Tokens` per-cell bullet shape:
 *   `- \`<property>\` → \`<rendered-value>\``
 * (No nodeName disambiguation in v1 — the projection is by logical property;
 * nodeName surfaces only via the triple-set key for the no-info predicate.)
 */
function renderAtomicBulletList(triples: GeometryTriple[]): string {
  if (triples.length === 0)
    return ''
  // De-duplicate by (property) — the renderer collapses same-property
  // entries on different nodes when the value matches. For now keep one
  // bullet per unique (property, nodeName) tuple to preserve information.
  // Sort alpha by (property, nodeName).
  const sorted = [...triples].sort((a, b) => {
    if (a.property !== b.property)
      return a.property < b.property ? -1 : 1
    return a.nodeName < b.nodeName ? -1 : a.nodeName > b.nodeName ? 1 : 0
  })
  // Collapse duplicates with identical (property, serialized value) — emit
  // each unique combination once.
  const seen = new Set<string>()
  const bullets: string[] = []
  for (const t of sorted) {
    const key = `${t.property}\x00${serializeStyleValue(t.value)}`
    if (seen.has(key))
      continue
    seen.add(key)
    bullets.push(`- \`${t.property}\` → \`${renderValueWithFlag(t.value)}\``)
  }
  return bullets.join('\n')
}

// ============================================================================
// Rendering — single-axis projection table (REQ-5)
// ============================================================================

function renderSingleAxisTable(
  component: SerializableComponent,
  drivingAxisIdx: number,
  noInfoAxes: Set<number>,
): string {
  if (component.variants === null)
    return ''
  const { axes } = component.variants
  const drivingAxis = axes[drivingAxisIdx]!

  // Suppressed axis names in declared order (NOT alpha).
  const suppressedNames: string[] = []
  for (let i = 0; i < axes.length; i++) {
    if (noInfoAxes.has(i))
      suppressedNames.push(axes[i]!.name)
  }
  const note = suppressedNames.length > 0
    ? `*Geometry does not vary by ${formatSuppressedAxes(suppressedNames)}.*`
    : ''

  // Pick a canonical representative tuple for the suppressed axes (each one's
  // declared `.values[0]`) so we can sweep just the driving axis. The no-info
  // predicate guarantees this is representative.
  const canonicalSuppressed: string[] = axes.map((a, i) => noInfoAxes.has(i) ? a.values[0]! : '')

  // Collect, for each driving-axis value, the geometry triples in its cell.
  // Build the union of (property, nodeName) tuples across all cells.
  const propNodePairs = new Set<string>() // 'property\x00nodeName'
  const cellTriples = new Map<string, GeometryTriple[]>() // drivingValue → triples
  for (const dv of drivingAxis.values) {
    const segments: string[] = []
    for (let i = 0; i < axes.length; i++) {
      const value = i === drivingAxisIdx ? dv : canonicalSuppressed[i]!
      segments.push(`${axes[i]!.name}=${value}`)
    }
    const cellKey = segments.join(',')
    const tree = resolveCellTree(component, cellKey)
    const triples = collectTriplesFromTree(tree)
    cellTriples.set(dv, triples)
    for (const t of triples)
      propNodePairs.add(`${t.property}\x00${t.nodeName}`)
  }

  // Phase 08.6 / Plan 06 GREEN — REQ-8 empty-section suppression: when no
  // (property, nodeName) pair was collected across any driving-axis cell,
  // the projection has no data — suppress the suppression note too. See
  // parallel guard in `renderGeometryBlock` survivingAxes-zero branch.
  if (propNodePairs.size === 0)
    return ''

  // Sort row keys: alpha by property, then by nodeName.
  const rowKeys: Array<{ property: string, nodeName: string }> = []
  for (const k of propNodePairs) {
    const [property, nodeName] = k.split('\x00')
    rowKeys.push({ property: property!, nodeName: nodeName! })
  }
  rowKeys.sort((a, b) => {
    if (a.property !== b.property)
      return a.property < b.property ? -1 : 1
    return a.nodeName < b.nodeName ? -1 : a.nodeName > b.nodeName ? 1 : 0
  })

  // Header row: `| property | <axis>=<v1> | ... |`.
  const colHeaders = drivingAxis.values.map(v => `${drivingAxis.name}=${v}`)
  const header = `| property | ${colHeaders.join(' | ')} |`
  const sep = `| --- | ${drivingAxis.values.map(() => '---').join(' | ')} |`

  // Body rows.
  const lines: string[] = [header, sep]
  for (const rowKey of rowKeys) {
    const cells: string[] = []
    for (const dv of drivingAxis.values) {
      const triples = cellTriples.get(dv) ?? []
      const found = triples.find(t => t.property === rowKey.property && t.nodeName === rowKey.nodeName)
      cells.push(found !== undefined ? renderValueWithFlag(found.value) : '—')
    }
    lines.push(`| ${rowKey.property} | ${cells.join(' | ')} |`)
  }

  return note.length > 0
    ? `${note}\n\n${lines.join('\n')}`
    : lines.join('\n')
}

// ============================================================================
// Rendering — multi-axis per-cell fallback (REQ-6)
// ============================================================================

function renderMultiAxisFallback(
  component: SerializableComponent,
  noInfoAxes: Set<number>,
): string {
  if (component.variants === null)
    return ''
  const { axes } = component.variants

  // Build the cartesian product of all axes' values (suppressed axes
  // collapse to `.values[0]` — no-info predicate guarantees redundancy).
  const tuples = cartesian(axes.map((a, i) => noInfoAxes.has(i) ? [a.values[0]!] : a.values))

  // Identify the "default" cell — per REQ-6 the default cell is OMITTED.
  //
  // CR-01 fix: suppressed axes are collapsed to `values[0]` in the cartesian
  // product above, so `defaultCellKey` MUST pin suppressed axes to the same
  // `values[0]` rather than `a.default ?? a.values[0]`. Otherwise, when an
  // axis is suppressed AND has `default !== values[0]`, the produced cellKey
  // (which uses values[0] via the cartesian collapse) never matches the
  // default-cell predicate, and the "default" cell is rendered as if it were
  // a non-default cell. Non-suppressed axes still use `default ?? values[0]`
  // because their cartesian-product cells iterate every value.
  const defaultCellKey = axes
    .map((a, i) => noInfoAxes.has(i) ? `${a.name}=${a.values[0]}` : `${a.name}=${a.default ?? a.values[0]}`)
    .join(',')

  const blocks: string[] = []
  for (const tuple of tuples) {
    const segments: string[] = []
    for (let i = 0; i < axes.length; i++) {
      segments.push(`${axes[i]!.name}=${tuple[i]}`)
    }
    const cellKey = segments.join(',')
    if (cellKey === defaultCellKey)
      continue
    const tree = resolveCellTree(component, cellKey)
    const triples = collectTriplesFromTree(tree)
    if (triples.length === 0)
      continue
    const bullets = renderAtomicBulletList(triples)
    if (bullets.length === 0)
      continue
    blocks.push(`### ${cellKey}\n${bullets}`)
  }

  // Phase 08.6 / Plan 06 GREEN — REQ-8 empty-section suppression: when no
  // per-cell block has content, suppress the suppression note too. A bare
  // "Geometry does not vary by `X`." with no following data is misleading
  // — see the parallel guard in the `survivingAxes.length === 0` branch
  // above. Restores the plan-05 assumption that fixtures without geometry
  // render as ''.
  if (blocks.length === 0)
    return ''

  // Optional suppression note if any axes are no-info (declared order).
  const suppressedNames: string[] = []
  for (let i = 0; i < axes.length; i++) {
    if (noInfoAxes.has(i))
      suppressedNames.push(axes[i]!.name)
  }
  const note = suppressedNames.length > 0
    ? `*Geometry does not vary by ${formatSuppressedAxes(suppressedNames)}.*`
    : ''

  return note.length > 0
    ? `${note}\n\n${blocks.join('\n\n')}`
    : blocks.join('\n\n')
}

// ============================================================================
// Public entry point
// ============================================================================

/**
 * Render the `## Geometry` section body for a Component. Returns `''` when no
 * meaningful geometry exists (REQ-8 — caller suppresses the heading via the
 * existing omit-empty gate at compose.ts:460-461).
 *
 * Dispatch (REQ-5/6/7):
 *   1. Variants null → render component.tree as a flat bullet list.
 *   2. Variants present, computeGeometryNoInfoAxes suppresses ALL but ≤1 axis:
 *      - 0 surviving axes → flat bullet list of the default tree.
 *      - 1 surviving axis → single-axis projection table (REQ-5).
 *      - ≥2 surviving axes → per-cell fallback (REQ-6).
 */
export function renderGeometryBlock(component: SerializableComponent): string {
  if (component.variants === null) {
    // Atomic path.
    const triples = collectTriplesFromTree(component.tree)
    return renderAtomicBulletList(triples)
  }

  // Variant-set path.
  const noInfoAxes = computeGeometryNoInfoAxes(component)
  const survivingAxes = component.variants.axes
    .map((_, i) => i)
    .filter(i => !noInfoAxes.has(i))

  if (survivingAxes.length === 0) {
    // Either no axis varies geometry, or all axes have only one value. Render
    // the component.tree as a flat list — no headings, optional preceding
    // note for any explicitly-suppressed (multi-value) axes.
    const triples = collectTriplesFromTree(component.tree)
    const bullets = renderAtomicBulletList(triples)
    // Phase 08.6 / Plan 06 GREEN — REQ-8 empty-section suppression: when the
    // component carries no actual geometry (bullets empty), suppress the
    // suppression NOTE too. A bare "Geometry does not vary by `tone`." with
    // no following data is misleading — it implies there's geometry whose
    // axis we're suppressing, when in fact the component has no geometry IR
    // at all. Restore the plan-05 assumption that fixtures without geometry
    // data render as ''. Snapshots in `tests/render.test.ts` rely on this.
    if (bullets.length === 0)
      return ''
    const suppressedNames: string[] = []
    for (let i = 0; i < component.variants.axes.length; i++) {
      if (noInfoAxes.has(i))
        suppressedNames.push(component.variants.axes[i]!.name)
    }
    const note = suppressedNames.length > 0
      ? `*Geometry does not vary by ${formatSuppressedAxes(suppressedNames)}.*`
      : ''
    return note.length > 0
      ? `${note}\n\n${bullets}`
      : bullets
  }

  if (survivingAxes.length === 1) {
    return renderSingleAxisTable(component, survivingAxes[0]!, noInfoAxes)
  }

  // ≥2 surviving axes — per-cell fallback.
  return renderMultiAxisFallback(component, noInfoAxes)
}
