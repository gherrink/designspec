/**
 * Tree-collapse normalizer pass — Phase 08.2 / ADR-0010 D10-05 implementation.
 *
 * Pure function (D-12 / D-53): same inputs → same outputs; no FS / time / env /
 * logging / `Date.now()` / `process.env`. Issues are returned via the result
 * object; the call site (`normalizer/index.ts` step 6.5) stamps `source` and
 * routes via `routeIssue` (D-50, D-49 — no `console.*` here).
 *
 * Pipeline placement: `defaultNormalizer` step 6.5, AFTER `groupVariantsHelper`
 * + `applyAxisDefaults` and BEFORE final IR assembly (D-12). The sequencing
 * matters because the variant-union node-set view (D-13) is only available on
 * the post-grouping merged Component.
 *
 * Algorithm (D-14 / D-15):
 *   1. Resolve user options against D-16 defaults via `resolveTreeOptions`.
 *   2. Build the variant-union "meaningful node id" set across the merged
 *      Component's default tree + every entry in `variants.entries[*].tree`
 *      (D-13). Any node id meaningful in ANY variant survives collapse in ALL.
 *   3. Recursively visit every TreeNode (DFS post-order on children):
 *        - non-element kinds (text/instance/slot) are leaves — kept as-is.
 *        - element nodes recurse FIRST (so children-collapse decisions are
 *          available before the parent decides), then apply the D-14
 *          collapsibility predicate.
 *   4. The root is NEVER collapsed (D-15) — even if eligible.
 *
 * Veto-only `shouldKeep` (D-14): predicate returning `true` forces keep;
 * returning `false` defers to declarative rules. The predicate is consulted
 * AFTER the declarative rules say "collapse" — it is the user's escape-hatch
 * to PREVENT a collapse, never to force one.
 */

import type {
  Component,
  ElementNode,
  Issue,
  NodeStyle,
  TokenOrLiteral,
  TreeNode,
  TreeNormalizerOptions,
} from '@designspec/core'
import { warn } from '@designspec/core'

// ============================================================================
// Resolved options (D-16)
// ============================================================================

/**
 * Internal — NOT exported. Mirrors `TreeNormalizerOptions` with all four knobs
 * resolved to concrete defaults per D-16. The `shouldKeep` predicate stays
 * optional because `undefined` is its semantically meaningful default
 * ("no veto opinion").
 */
interface ResolvedTreeOptions {
  collapseSingleChildWrappers: boolean
  keepNamedFrames: boolean
  minMeaningfulStyles: number
  shouldKeep?: (node: unknown, ctx: { componentName: string }) => boolean
}

/**
 * Resolve user-supplied options against the D-16 defaults. Pure function.
 *
 * Defaults:
 *   - `collapseSingleChildWrappers`: `true`
 *   - `keepNamedFrames`: `true`
 *   - `minMeaningfulStyles`: `1`
 *   - `shouldKeep`: `undefined` (no predicate)
 */
export function resolveTreeOptions(
  opts: TreeNormalizerOptions | undefined,
): ResolvedTreeOptions {
  return {
    collapseSingleChildWrappers: opts?.collapseSingleChildWrappers ?? true,
    keepNamedFrames: opts?.keepNamedFrames ?? true,
    minMeaningfulStyles: opts?.minMeaningfulStyles ?? 1,
    shouldKeep: opts?.shouldKeep,
  }
}

// ============================================================================
// FIGMA_LAYOUT_DEFAULTS — meaning filter (D-17)
// ============================================================================

/**
 * Per-Figma-property documented defaults for the NodeStyle meaning filter
 * (D-17 / ADR-0010 D10-06 — "default values are not noise — they are silence").
 *
 * Source: `figma/rest-api-spec/openapi/openapi.yaml lines 3216-3300` (auto-layout
 * properties) plus lines 3476-3479 (cornerRadius). Verified against the
 * upstream OpenAPI spec on 2026-05-15 (commit reachable via the figma/rest-api-spec
 * repository's `main` branch).
 *
 * The meaning filter compares each `NodeStyle` key's effective value (resolved
 * with `?? <default>`) against this table. Keys whose effective value matches
 * the default are DROPPED from emission — what remains is "meaningful" style.
 *
 * Empirical entries (NOT in the OpenAPI spec):
 *   - `layoutSizingHorizontal` / `layoutSizingVertical` default to `'FIXED'` per
 *     Assumption A3 (RESEARCH § Assumptions Log). The OpenAPI spec doesn't
 *     publish these defaults; the `figma.createFrame()` developer-docs
 *     description and observed behavior confirm `'FIXED'` is the new-frame
 *     default. If smoketest reverify (D-41) surfaces incorrect `width=`/`height=`
 *     attributes, revisit — candidates are `'FILL'` or `undefined`-equivalent.
 */
const FIGMA_LAYOUT_DEFAULTS = {
  layoutMode: 'NONE',
  itemSpacing: 0,
  paddingLeft: 0,
  paddingRight: 0,
  paddingTop: 0,
  paddingBottom: 0,
  primaryAxisAlignItems: 'MIN',
  counterAxisAlignItems: 'MIN',
  primaryAxisSizingMode: 'AUTO',
  counterAxisSizingMode: 'AUTO',
  // Empirical default per Assumption A3 (NOT documented in OpenAPI):
  layoutSizingHorizontal: 'FIXED',
  layoutSizingVertical: 'FIXED',
  cornerRadius: 0,
  // strokeWeight: filter-side default is 0 — producer (Plan 03 buildNodeStyle)
  // gates on strokes.length > 0 before emitting, so the meaning filter only
  // needs to drop the literal-0 case (RESEARCH §6 Pitfall 3 — departs from
  // Figma's documented strokeWeight default of 1; designer-intent literal `1`
  // with strokes present is preserved per Phase 08.6 SPEC REQ-3).
  strokeWeight: 0,
  layoutWrap: 'NO_WRAP',
} as const

// ============================================================================
// Auto-name detection (D-11 / D-14)
// ============================================================================

/**
 * Auto-generated Figma element-name regex per D-11. Matches the unmodified
 * default names Figma assigns to fresh frames/groups/shapes (e.g. `Frame 12`,
 * `Group 3`, `Rectangle 47`).
 *
 * Re-declared locally (NOT imported from Plan 02's `extractor/tree.ts`) to keep
 * this collapse-pass module self-contained — the meaning-filter concern is
 * separate from extraction. If a smoketest fixture surfaces a missed pattern
 * (e.g. localized auto-names like `Cadre 1` in French Figma), append to the
 * alternation per D-11's "defer expansion until a real failure case appears".
 */
const AUTO_NAME_RE
  = /^(?:Frame|Group|Rectangle|Ellipse|Line|Vector|Star|Polygon|Slice|Boolean Operation)\s+\d+$/

/** Returns true iff the name matches the D-11 auto-generated alternation. */
function isAutoGeneratedName(name: string): boolean {
  return AUTO_NAME_RE.test(name)
}

// ============================================================================
// Meaning filter (D-17) — applies FIGMA_LAYOUT_DEFAULTS
// ============================================================================

/**
 * True iff a `TokenOrLiteral` is a plain numeric or string literal that equals
 * the supplied default. Implements the "absent === default" rule per Pitfall 2:
 * the meaning filter MUST NOT distinguish "field omitted" from "field set to
 * the documented default" — absent values map to the default and thus equal
 * the default by definition. Token-bound values (`{ token: '...' }`) are ALWAYS
 * meaningful (the user explicitly bound them) and thus never match a default.
 */
function tokenOrLiteralEqualsDefault(
  v: TokenOrLiteral | undefined,
  defaultValue: number | string,
): boolean {
  if (v === undefined)
    return true // absent === default per Pitfall 2
  if ('token' in v)
    return false // token-bound is always meaningful
  return v.value === defaultValue
}

/**
 * Apply the D-17 meaning filter to a `NodeStyle`. Returns a NEW NodeStyle with
 * default-equal keys removed. If every key reduces to the default, returns
 * `undefined` (the empty NodeStyle is itself silence).
 *
 * Key-by-key behavior (mapping to FIGMA_LAYOUT_DEFAULTS):
 *   - `flow` ↔ `layoutMode`: `'NONE'`/`'GRID'`-derived flow is `undefined`;
 *     anything else is meaningful.
 *   - `gap` ↔ `itemSpacing` (default `0`): literal `0` drops; literal `8` keeps;
 *     `{ token }` always keeps.
 *   - `padding.{top,right,bottom,left}` ↔ `paddingTop|Right|Bottom|Left`
 *     (default `0`): per-edge filter; if every edge reduces to default, drop
 *     the whole `padding` key.
 *   - `align` ↔ `counterAxisAlignItems` (default `'MIN'`): `'start'` drops
 *     (start IS the figma default); other values keep.
 *   - `justify` ↔ `primaryAxisAlignItems` (default `'MIN'`): same pattern.
 *   - `radius` ↔ `cornerRadius` (default `0`): literal `0` drops.
 *   - `borderWidth` ↔ `strokeWeight` (filter-side default `0`; Phase 08.6 /
 *     SPEC REQ-3): literal `0` drops; `{ value: 1+ }` preserved (designer
 *     intent — producer gates `strokes.length > 0` upstream); `{ token }`
 *     always meaningful.
 *   - `size.{width,height}` ↔ `layoutSizingHorizontal|Vertical` (default
 *     `'FIXED'` per Assumption A3): empirical filter; per-axis check.
 */
function applyMeaningFilter(style: NodeStyle | undefined): NodeStyle | undefined {
  if (style === undefined)
    return undefined

  const result: NodeStyle = {}

  // flow: any defined value is meaningful (flow IS derived from layoutMode;
  // when flow is set, the source layoutMode was not 'NONE').
  if (style.flow !== undefined) {
    result.flow = style.flow
  }

  // gap: literal 0 is the default; { token } always meaningful.
  if (!tokenOrLiteralEqualsDefault(style.gap, FIGMA_LAYOUT_DEFAULTS.itemSpacing)) {
    result.gap = style.gap as TokenOrLiteral
  }

  // padding: per-edge meaning filter; if every edge is default, drop entirely.
  if (style.padding !== undefined) {
    const filteredPadding: NonNullable<NodeStyle['padding']> = {}
    let hasMeaningfulEdge = false
    if (!tokenOrLiteralEqualsDefault(style.padding.top, FIGMA_LAYOUT_DEFAULTS.paddingTop)) {
      filteredPadding.top = style.padding.top as TokenOrLiteral
      hasMeaningfulEdge = true
    }
    if (!tokenOrLiteralEqualsDefault(style.padding.right, FIGMA_LAYOUT_DEFAULTS.paddingRight)) {
      filteredPadding.right = style.padding.right as TokenOrLiteral
      hasMeaningfulEdge = true
    }
    if (!tokenOrLiteralEqualsDefault(style.padding.bottom, FIGMA_LAYOUT_DEFAULTS.paddingBottom)) {
      filteredPadding.bottom = style.padding.bottom as TokenOrLiteral
      hasMeaningfulEdge = true
    }
    if (!tokenOrLiteralEqualsDefault(style.padding.left, FIGMA_LAYOUT_DEFAULTS.paddingLeft)) {
      filteredPadding.left = style.padding.left as TokenOrLiteral
      hasMeaningfulEdge = true
    }
    if (hasMeaningfulEdge)
      result.padding = filteredPadding
  }

  // align: 'start' maps to figma's 'MIN' default — drop. Other values keep.
  if (style.align !== undefined && style.align !== 'start') {
    result.align = style.align
  }

  // justify: 'start' maps to figma's 'MIN' default — drop. Other values keep.
  if (style.justify !== undefined && style.justify !== 'start') {
    result.justify = style.justify
  }

  // radius: literal 0 is default; { token } always meaningful.
  if (!tokenOrLiteralEqualsDefault(style.radius, FIGMA_LAYOUT_DEFAULTS.cornerRadius)) {
    result.radius = style.radius as TokenOrLiteral
  }

  // borderWidth (Phase 08.6 / SPEC REQ-3): literal 0 is default (or strokes
  // absent → producer skipped emission upstream); { value: 1+ } with strokes
  // present is preserved per SPEC REQ-3 (designer intent — departs from D-17
  // default-equals-silence because Figma's documented strokeWeight default is
  // 1, not 0; the producer-side strokes-gate handles that case by never
  // emitting borderWidth for strokes-less nodes); { token } always meaningful.
  if (!tokenOrLiteralEqualsDefault(style.borderWidth, FIGMA_LAYOUT_DEFAULTS.strokeWeight)) {
    result.borderWidth = style.borderWidth as TokenOrLiteral
  }

  // size: per-axis filter against empirical 'FIXED' default (Assumption A3).
  // 'fill' / 'hug' / { token } / { value } are all meaningful when present and
  // not equal to the empirical default. We treat absence as default.
  if (style.size !== undefined) {
    const filteredSize: NonNullable<NodeStyle['size']> = {}
    let hasMeaningfulAxis = false
    if (style.size.width !== undefined && !sizeAxisEqualsFixed(style.size.width)) {
      filteredSize.width = style.size.width
      hasMeaningfulAxis = true
    }
    if (style.size.height !== undefined && !sizeAxisEqualsFixed(style.size.height)) {
      filteredSize.height = style.size.height
      hasMeaningfulAxis = true
    }
    if (hasMeaningfulAxis)
      result.size = filteredSize
  }

  // If every key reduced to default, return undefined (empty === silence).
  return Object.keys(result).length === 0 ? undefined : result
}

/**
 * Per-axis size meaning check (Assumption A3): the empirical Figma default is
 * `'FIXED'`. Literal `'fill'` / `'hug'` are explicit user choices (meaningful);
 * `{ token }` and `{ value }` literals are also meaningful — they describe a
 * concrete intent. Effectively: any defined size axis is meaningful unless it
 * is `undefined` (handled by the caller).
 */
function sizeAxisEqualsFixed(_axis: TokenOrLiteral | 'fill' | 'hug'): boolean {
  // Per A3 the empirical default is 'FIXED'. The IR has no representation for
  // 'FIXED' (Figma omits the value when sizing is fixed) — any present `width`
  // or `height` is by definition NOT 'FIXED'. So any defined axis is meaningful.
  return false
}

/**
 * Count of meaningful style keys post-meaning-filter. Composite keys
 * (`padding`, `size`) count as 1 per parent key (not per edge/axis).
 */
function countMeaningfulStyles(style: NodeStyle | undefined): number {
  if (style === undefined)
    return 0
  return Object.keys(style).length
}

// ============================================================================
// Variant-union (D-13)
// ============================================================================

/**
 * Build the union of "meaningful node ids" across the merged Component's
 * default tree AND every per-variant tree in `variants.entries[*].tree`.
 *
 * "Meaningful" mirrors the inverse of D-14's collapsibility:
 *   - non-element kinds (text/instance/slot) are ALWAYS meaningful.
 *   - element kinds are meaningful when they have tokens, OR meaningful
 *     style (post-meaning-filter), OR more than one child.
 *
 * The set is consulted by `isCollapsibleElement`: a node id present in this
 * set is NEVER collapsed in ANY variant — even if it would otherwise be
 * eligible in this variant's view. This eliminates the phantom structural
 * diff (D-13) where a wrapper that's load-bearing in variant A but empty in
 * variant B would otherwise collapse in B and force a structural-diff Issue.
 *
 * Per D-33 / ADR-0010 D10-07, per-variant trees in `variants.entries` are
 * typically NOT populated yet (Plan 04 detects structural diffs and emits a
 * `warn` Issue). Until then, the "union" is trivially `{component.tree}`. The
 * implementation walks any per-variant override trees that DO exist so this
 * code stays forward-compatible with ADR-0011 (per-variant tree diffs).
 *
 * Iteration order: `component.tree` first, then `variants.entries` keys in
 * sorted ASCII order — guarantees byte-stable union construction across runs
 * regardless of figma extractor entry order. (Set iteration order is insertion
 * order per ECMA-262 §24.1.)
 */
function buildVariantUnionMeaningfulIds(
  component: Component,
  options: ResolvedTreeOptions,
): Set<string> {
  const meaningful = new Set<string>()

  visitForUnion(component.tree, meaningful, options)

  if (component.variants !== null && component.variants.entries) {
    const cellKeys = Object.keys(component.variants.entries).sort()
    for (const cellKey of cellKeys) {
      const cellOverride = component.variants.entries[cellKey]
      const cellTree = cellOverride?.tree
      if (cellTree !== undefined) {
        visitForUnion(cellTree, meaningful, options)
      }
    }
  }

  return meaningful
}

/**
 * Internal recursion helper for `buildVariantUnionMeaningfulIds`. Walks every
 * descendant; for any node deemed "meaningful in some variant," adds its id.
 *
 * "Meaningful" mirrors D-14's INVERSE: a node is meaningful (and thus kept in
 * the union) when it would NOT be collapsible — has tokens, meets the
 * `minMeaningfulStyles` floor, has multiple children, or is a non-element kind.
 * The union must use the SAME floor as the collapse predicate so the union
 * view stays consistent with what `isCollapsibleElement` would decide.
 */
function visitForUnion(
  node: TreeNode,
  meaningful: Set<string>,
  options: ResolvedTreeOptions,
): void {
  if (node.kind !== 'element') {
    // text / instance / slot are always meaningful.
    meaningful.add(node.id)
    return
  }
  // Element: meaningful if it has tokens, meets the meaningful-style floor,
  // or has more than one child.
  const hasTokens = node.tokens !== undefined && node.tokens.length > 0
  const meaningfulStyleCount = countMeaningfulStyles(applyMeaningFilter(node.style))
  const meetsStyleFloor = meaningfulStyleCount >= options.minMeaningfulStyles
  const hasMultipleChildren = node.children.length > 1
  if (hasTokens || meetsStyleFloor || hasMultipleChildren) {
    meaningful.add(node.id)
  }
  // Always recurse to surface meaningful descendants (their ids may collide
  // with element ids in other variants).
  for (const child of node.children) {
    visitForUnion(child, meaningful, options)
  }
}

// ============================================================================
// Collapsibility predicate (D-14)
// ============================================================================

/**
 * D-14 collapsibility predicate. ALL of the following must hold:
 *   - `node.kind === 'element'` (text/instance/slot are never collapsible)
 *   - `node.children.length <= 1`
 *   - no tokens attached (`tokens === undefined || tokens.length === 0`)
 *   - `NodeStyle` is empty after the D-17 meaning filter (count <
 *     `options.minMeaningfulStyles`)
 *   - `isAutoGeneratedName(node.name)` — when `keepNamedFrames` is true (the
 *     default), designer-named frames stay
 *   - `unionMeaningfulIds.has(node.id) === false` — the variant-union rule
 *     (D-13) prevents a wrapper meaningful in any variant from collapsing
 *   - `shouldKeep` predicate did NOT return `true` (veto-only per D-14)
 *
 * The `isRoot` parameter is consulted by the caller (`collapseNode`) — root
 * elements are NEVER collapsed (D-15) regardless of this predicate's return.
 */
function isCollapsibleElement(
  node: ElementNode,
  options: ResolvedTreeOptions,
  unionMeaningfulIds: Set<string>,
  componentName: string,
): boolean {
  if (!options.collapseSingleChildWrappers)
    return false

  if (node.children.length > 1)
    return false

  if (node.tokens !== undefined && node.tokens.length > 0)
    return false

  const filtered = applyMeaningFilter(node.style)
  if (countMeaningfulStyles(filtered) >= options.minMeaningfulStyles)
    return false

  // keepNamedFrames: when true (default), designer-named frames are kept.
  // The auto-name regex distinguishes "Figma-default" names from user-edited
  // ones. When keepNamedFrames is false, even named frames are eligible.
  if (options.keepNamedFrames && !isAutoGeneratedName(node.name))
    return false

  // Variant-union veto (D-13): meaningful in some variant => keep in all.
  if (unionMeaningfulIds.has(node.id))
    return false

  // shouldKeep is veto-only (D-14): true forces keep; false defers to declarative.
  if (options.shouldKeep !== undefined) {
    const vetoed = options.shouldKeep(node, { componentName })
    if (vetoed === true)
      return false
  }

  return true
}

// ============================================================================
// Recursive transform
// ============================================================================

/**
 * Recursive collapse transform — returns the rewritten node, or `null` when
 * the node is a zero-child collapsible element (D-15: removed entirely).
 *
 * Recursion is post-order on element children: rewrite children FIRST so the
 * parent's collapsibility decision sees the post-collapse child set.
 *
 * Collapse semantics (D-15):
 *   - 1 child + collapsible → return the child (child takes parent's slot).
 *   - 0 children + collapsible → return `null` (parent's `.children.filter` drops it).
 *   - otherwise → return a NEW ElementNode (input is NOT mutated per D-53).
 */
function collapseNode(
  node: TreeNode,
  isRoot: boolean,
  options: ResolvedTreeOptions,
  unionMeaningfulIds: Set<string>,
  componentName: string,
): TreeNode | null {
  // Non-element kinds: leaves; pass through unchanged.
  if (node.kind !== 'element')
    return node

  // Recurse into children first (post-order).
  const newChildren: TreeNode[] = []
  for (const child of node.children) {
    const collapsed = collapseNode(child, false, options, unionMeaningfulIds, componentName)
    if (collapsed !== null)
      newChildren.push(collapsed)
  }

  // Build the candidate post-recursion node.
  const candidate: ElementNode = {
    ...node,
    children: newChildren,
  }

  // Apply D-14 predicate against the candidate (which carries the post-recursion
  // child count).
  if (!isCollapsibleElement(candidate, options, unionMeaningfulIds, componentName))
    return candidate

  // Collapsible: per D-15, 1-child → replace with child; 0-child → remove.
  // EXCEPTION: the root node of a Component is NEVER REMOVED (D-15: "the tree
  // always has a root"). When root has 1 child, replacing root with the child
  // preserves the invariant — the child becomes the new root. When root has
  // 0 children, removal would leave no root, so root stays as-is.
  if (newChildren.length === 1)
    return newChildren[0]!
  // newChildren.length === 0:
  if (isRoot)
    return candidate // preserve root invariant
  return null
}

// ============================================================================
// Public entry point
// ============================================================================

/**
 * Apply the D-12 collapse pass to a Component's tree.
 *
 * Pure function (D-53): returns a NEW Component (input is NOT mutated). The
 * caller (`normalizer/index.ts` step 6.5) is responsible for `Object.assign`-ing
 * the result back onto the source Component if in-place mutation is required.
 *
 * Contract:
 *   - `opts` is resolved against D-16 defaults internally via `resolveTreeOptions`.
 *   - Variant-union is constructed once (D-13), then every node consults the same
 *     view — guaranteeing byte-stable output across variants.
 *   - Issues are returned via the result `issues` array (D-49 / D-50: no
 *     `console.*`, no Logger calls). Caller stamps `source: 'source'` and routes.
 *   - Defensive root-collapse rescue: if the recursive transform somehow returns
 *     `null` for the root (it shouldn't because `isRoot=true` short-circuits),
 *     emit a `warn` Issue and return the unmodified original tree.
 */
export function collapseTree(
  component: Component,
  opts: TreeNormalizerOptions | undefined,
): { component: Component, issues: Omit<Issue, 'source'>[] } {
  // Defensive: until Plan 02 lands, the figma per-component normalizer doesn't
  // yet populate `tree` on every Component. Returning the input unchanged when
  // tree is absent keeps the existing test fixtures + downstream passes green.
  // Plan 01's IR contract REQUIRES `tree`, so once Plan 02 wires the extractor
  // this branch becomes unreachable in production. The defensive guard stays
  // as a paranoid safety net (Component[]'s in-flight construction inside the
  // grouping loop temporarily creates components without tree assignment).
  if ((component as { tree?: unknown }).tree === undefined) {
    return { component, issues: [] }
  }

  const resolved = resolveTreeOptions(opts)
  const unionMeaningfulIds = buildVariantUnionMeaningfulIds(component, resolved)
  const issues: Omit<Issue, 'source'>[] = []

  const collapsed = collapseNode(
    component.tree,
    /* isRoot */ true,
    resolved,
    unionMeaningfulIds,
    component.name,
  )

  // D-15 invariant: root cannot disappear. If it did (defensive — should be
  // impossible because `isRoot=true` returns the candidate directly), surface
  // a warn Issue and fall back to the original tree.
  if (collapsed === null) {
    issues.push(warn(
      `collapseTree internal invariant violated for component '${component.name}': root collapsed to null; preserving original tree`,
      { componentName: component.name },
    ))
    return { component, issues }
  }

  return {
    component: { ...component, tree: collapsed },
    issues,
  }
}
