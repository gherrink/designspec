/**
 * TreeNode walker (Phase 08.2 Plan 02 / D-06, D-07, D-08, D-09, D-11).
 *
 * Builds a `Component.tree: TreeNode` from a raw Figma COMPONENT/COMPONENT_SET
 * subtree. Node classification is top-down per D-08:
 *
 *   1. `node.type === 'TEXT'`     → `TextNode`     (leaf; reads `characters`)
 *   2. `node.type === 'INSTANCE'` → `InstanceNode` (leaf; resolves `componentId` via
 *                                                   `componentKeyToName`; STOP descending)
 *   3. `node.type === 'SLOT'`     → `SlotNode`     (leaf; STOP descending — slot
 *                                                   default content is owned by
 *                                                   `Component.slots[]`)
 *   4. default                     → `ElementNode`  (recurse into `children`)
 *
 * Per D-07: `TreeNode.id` is the verbatim Figma `node.id` (e.g. `'180:1'`); no
 * sanitization. Within-component uniqueness is trivially guaranteed by Figma.
 *
 * Per D-09 + D-11: element names are normalized via `normalizeComponentName`
 * EXCEPT for auto-generated Figma names (`Frame 12`, `Group 3`, ...) which are
 * preserved verbatim so Plan 03's collapse pass can route them to `<Region />`
 * via the `keepNamedFrames` knob. Per-parent name collisions get `-2`/`-3`/...
 * suffixes at extract time (D-09); each collision emits an `info`-tagged Issue
 * with `source` omitted (composer stamps `source: 'source'` per D-50 / D4-29).
 *
 * Per D-21 (Task 2.4): literal (non-tokenized) fills/strokes detected during
 * extraction emit `info`-tagged Issues with message format
 * `unbound color on node '{nodeName}' in component '{componentName}' —
 * consider adding a token`. The literal value is DROPPED — NOT added to
 * `NodeStyle` (D-20 7-key lock — no background/border/color) and NOT added
 * to `tree.tokens` (D-10 strict `boundVariables` policy — single-writer:
 * only `tokenRefs.ts` mutates `tree.tokens`). Per D-50 the extractor pushes
 * Issues with `source` omitted; the composer (`normalizer/components.ts`)
 * stamps `source: 'source'` per D4-29.
 *
 * D5-10 / D-53 purity contract: NO FS, NO `Date.now()`, NO env reads, NO
 * direct console writes (D-49 — all logging via the `Issue` channel). Pure
 * function of inputs.
 */
import type { ElementNode, InstanceNode, Issue, NodeStyle, SlotNode, TextNode, TokenOrLiteral, TreeNode } from '@designspec/core'
import type { FigmaComponentNode, FigmaNodeBase, FigmaPaint } from '../client/types.ts'
import { info, warn } from '@designspec/core'
import { normalizeComponentName } from '../normalizer/names.js'

/**
 * Auto-generated Figma name regex (D-11).
 *
 * The 10 documented Figma native node-creation types: Frame, Group, Rectangle,
 * Ellipse, Line, Vector, Star, Polygon, Slice, Boolean Operation. A name like
 * `Frame 12` matches; `HeroBlock` and `Frame` (no trailing number) do NOT.
 *
 * Plan 03's collapse pass uses this to detect "unnamed" survivors for the
 * `keepNamedFrames` knob.
 */
export const AUTO_NAME_RE = /^(Frame|Group|Rectangle|Ellipse|Line|Vector|Star|Polygon|Slice|Boolean Operation)\s+\d+$/

/**
 * Strip the trailing `#nodeId` disambiguator that Figma appends to component-
 * property keys and references (e.g. `'label#39:0'` → `'label'`,
 * `'icon-leading#39:37'` → `'icon-leading'`). Per Phase 08.3 RESEARCH §D8.3-02
 * + Q2 the regex is intentionally narrow (`#\d+:\d+$` only) — narrower than
 * `normalizeComponentName`'s suffix-strip path. Kept local to tree.ts for this
 * phase to avoid touching `@designspec/figma` public-surface assumptions.
 *
 * Schematic-stripping only; `Component.props[].name` policy at the props.ts
 * producer is unchanged (frontmatter preserves the suffix for collision-
 * disambiguation per RESEARCH Q2).
 */
function stripPropSuffix(raw: string): string {
  return raw.replace(/#\d+:\d+$/, '')
}

/** Walker context threaded through the recursion — stable across siblings/depth. */
interface WalkContext {
  /** The root component's name (for D-21 Issue location). */
  componentName: string
  /** Cross-file componentKey → Component.name lookup (D-08 INSTANCE resolution). */
  componentKeyToName: Map<string, string>
  /** Numeric variable-id → token name lookup (D-10 — for boundVariables resolution on geometry fields per Phase 08.6 D8.6-04). */
  tokenIdLookup: Map<string, string>
  /** Issue accumulator (D-50 — caller stamps `source: 'source'`). */
  issues: Omit<Issue, 'source'>[]
}

/**
 * Phase 08.6 Plan 03 — Variable-id alias lookup helper (Pattern F local analog).
 *
 * Mirrors `packages/figma/src/normalizer/tokenRefs.ts:310-321` (D8.6-06: the
 * extractor MUST NOT depend on tokenRefs — see CONTEXT § D-10 single-writer
 * split). On miss → push `warn(...)` Issue + return undefined; on hit →
 * return the dot-path token name.
 */
function lookupAliasName(
  numericId: string,
  idLookup: Map<string, string>,
  issues: Omit<Issue, 'source'>[],
): string | undefined {
  const tokenName = idLookup.get(numericId)
  if (tokenName === undefined) {
    issues.push(warn(`bound variable id '${numericId}' not in token lookup; binding skipped`))
    return undefined
  }
  return tokenName
}

/**
 * Phase 08.6 Plan 03 — Pattern F (flat boundVariables resolver).
 *
 * Used for `itemSpacing` + `paddingTop|Right|Bottom|Left` (PATTERNS.md §Pattern F).
 *
 * Resolution order (per RESEARCH §4 producer pseudocode):
 *   1. If `node.boundVariables.<figmaField>.id` is set AND resolves via
 *      `tokenIdLookup` → `{ token: name }`.
 *   2. Else if `value` is a number (Figma scalar fallback) → `{ value }`.
 *   3. Else `undefined` (field is absent from raw Figma node).
 *
 * The `figmaField` argument is the Figma raw-node field name (e.g.
 * `'paddingTop'`, `'itemSpacing'`); `value` is the corresponding scalar
 * already read off the node (so the helper does not need to know how to
 * access the scalar). `boundVariables` is read via cast-through-unknown
 * to mirror the existing INSTANCE branch convention (FigmaNodeBase keeps
 * a minimal surface; D4-04).
 */
function resolveBoundFlat(
  node: FigmaNodeBase,
  figmaField: string,
  value: unknown,
  ctx: WalkContext,
): TokenOrLiteral | undefined {
  const bv = (node as unknown as {
    boundVariables?: Record<string, { id?: unknown } | undefined>
  }).boundVariables
  const alias = bv?.[figmaField]
  if (alias !== undefined && typeof alias.id === 'string') {
    const tokenName = lookupAliasName(alias.id, ctx.tokenIdLookup, ctx.issues)
    if (tokenName !== undefined)
      return { token: tokenName }
  }
  if (typeof value === 'number')
    return { value }
  return undefined
}

/**
 * Phase 08.6 Plan 03 — Pattern G (per-edge uniformity resolver — NEW per
 * RESEARCH §2.D8.6-05). NO codebase precedent prior to this phase.
 *
 * Used for `radius` (via `boundVariables.rectangleCornerRadii.RECTANGLE_*_CORNER_RADIUS`)
 * and `borderWidth` (via `boundVariables.individualStrokeWeights.BORDER_*_WEIGHT`).
 *
 * CONTEXT D8.6-05 incorrectly stated these were flat keys (analog of
 * `paint.boundVariables.color`). RESEARCH §2.D8.6-05 verified empirically
 * that Figma emits these as NESTED records keyed by edge-name, with one
 * `VARIABLE_ALIAS` per edge. The producer must collect all 4 edge ids and
 * verify they reference the SAME variable (uniform binding) before emitting
 * a `{ token }`.
 *
 * Decision rules:
 *   - `nest` absent (no `boundVariables.<nestKey>` at all) → fall back to
 *     `{ value: fallbackScalar }` if scalar provided, else `undefined`.
 *   - 0 edge ids present in `nest` → fall back to scalar (defensive — same
 *     branch as "nest absent").
 *   - <4 edge ids OR 4 ids but not all identical → DROP + emit a `warn`
 *     Issue with message `non-uniform per-edge <nestKey> on node '<name>'
 *     in component '<componentName>'; dropped`.
 *   - 4 identical edge ids that resolve via `tokenIdLookup` → `{ token }`.
 *   - 4 identical ids that fail lookup → fall back to scalar (matches
 *     `lookupAliasName` policy — missing-lookup is a warn-Issue, not a hard
 *     error, so we still surface a value if one exists).
 */
function resolveBoundPerEdge(
  node: FigmaNodeBase,
  nestKey: 'rectangleCornerRadii' | 'individualStrokeWeights',
  edgeKeys: readonly [string, string, string, string],
  fallbackScalar: number | undefined,
  ctx: WalkContext,
): TokenOrLiteral | undefined {
  const bv = (node as unknown as {
    boundVariables?: Record<string, Record<string, { id?: unknown } | undefined> | undefined>
  }).boundVariables
  const nest = bv?.[nestKey]
  if (nest === undefined) {
    return typeof fallbackScalar === 'number' ? { value: fallbackScalar } : undefined
  }
  const ids = edgeKeys
    .map(k => nest[k]?.id)
    .filter((id): id is string => typeof id === 'string')
  if (ids.length === 0) {
    return typeof fallbackScalar === 'number' ? { value: fallbackScalar } : undefined
  }
  if (ids.length < 4 || new Set(ids).size > 1) {
    ctx.issues.push(warn(
      `non-uniform per-edge ${nestKey} on node '${node.name}' in component '${ctx.componentName}'; dropped`,
      { componentName: ctx.componentName },
    ))
    return undefined
  }
  // REVIEW WR-04: differentiate the lookup-miss diagnostic so the user sees a
  // single coherent message (rather than the generic `binding skipped` from
  // `lookupAliasName` paired with a silent literal emit). Inline the lookup
  // here so we can phrase the warn as "falling back to literal value" when a
  // scalar IS being emitted (the only ambiguous case).
  const numericId = ids[0]!
  const tokenName = ctx.tokenIdLookup.get(numericId)
  if (tokenName === undefined) {
    const fallbackMsg = typeof fallbackScalar === 'number'
      ? `falling back to literal value ${fallbackScalar}`
      : 'binding skipped'
    ctx.issues.push(warn(
      `bound variable id '${numericId}' not in token lookup; ${fallbackMsg}`,
    ))
    return typeof fallbackScalar === 'number' ? { value: fallbackScalar } : undefined
  }
  return { token: tokenName }
}

/**
 * Phase 08.6 Plan 03 — Pattern H (2D-vector size binding resolver — NEW per
 * RESEARCH §3). Reads `boundVariables.size.x` (axis === 'x', width) or
 * `boundVariables.size.y` (axis === 'y', height) independently.
 *
 * Returns the bound axis as `{ token }` when present + resolvable. Otherwise
 * falls through to the `layoutSizingValue` enum sentinel:
 *   - `'HUG'`  → `'hug'`
 *   - `'FILL'` → `'fill'`
 *   - `'FIXED'` → `{ value: fallbackBoundingBoxDimension }` (literal pixel
 *     value from `absoluteBoundingBox.<width|height>`)
 *   - anything else / `undefined` → `undefined`
 *
 * **Partial binding decision (REQ-2 sub-rule, RESEARCH §6 Pitfall 8):** the
 * helper resolves each axis INDEPENDENTLY. When only `size.x` is bound and
 * `size.y` is absent (the common designer pattern: a button bound to a
 * width-token with a fixed/literal height), the helper emits the bound axis
 * + the literal from `absoluteBoundingBox` for the unbound axis. NO
 * warn-Issue fires for the unbound axis — partial binding is valid
 * designer intent, NOT an error.
 */
function resolveSizeAxisBinding(
  node: FigmaNodeBase,
  axis: 'x' | 'y',
  layoutSizingValue: unknown,
  fallbackBoundingBoxDimension: number | undefined,
  ctx: WalkContext,
): TokenOrLiteral | 'fill' | 'hug' | undefined {
  const bv = (node as unknown as {
    boundVariables?: { size?: { x?: { id?: unknown }, y?: { id?: unknown } } }
  }).boundVariables
  const ax = bv?.size?.[axis]
  if (ax !== undefined && typeof ax.id === 'string') {
    const tokenName = lookupAliasName(ax.id, ctx.tokenIdLookup, ctx.issues)
    if (tokenName !== undefined)
      return { token: tokenName }
  }
  // Fall through to layoutSizing sentinel — independently of the binding
  // status of the OTHER axis (partial-binding rule, no warn for absent axis).
  if (layoutSizingValue === 'HUG')
    return 'hug'
  if (layoutSizingValue === 'FILL')
    return 'fill'
  if (layoutSizingValue === 'FIXED' && typeof fallbackBoundingBoxDimension === 'number') {
    return { value: fallbackBoundingBoxDimension }
  }
  return undefined
}

/**
 * Phase 08.6 Plan 03 — Per-edge corner-radius and per-side stroke-weight
 * key sets (Pattern G constants). Frozen tuples so the type system enforces
 * the exact 4-element-readonly shape expected by `resolveBoundPerEdge`.
 */
const RADIUS_EDGE_KEYS = [
  'RECTANGLE_TOP_LEFT_CORNER_RADIUS',
  'RECTANGLE_TOP_RIGHT_CORNER_RADIUS',
  'RECTANGLE_BOTTOM_LEFT_CORNER_RADIUS',
  'RECTANGLE_BOTTOM_RIGHT_CORNER_RADIUS',
] as const
const BORDER_EDGE_KEYS = [
  'BORDER_TOP_WEIGHT',
  'BORDER_RIGHT_WEIGHT',
  'BORDER_BOTTOM_WEIGHT',
  'BORDER_LEFT_WEIGHT',
] as const

/**
 * Phase 08.6 Plan 03 — NodeStyle producer (D8.6-03). Reads up to 8 raw
 * Figma fields off a node and emits a populated `NodeStyle` (per
 * `packages/core/src/ir/types.ts:209-226`) with `TokenOrLiteral` values.
 *
 * The 8 fields per RESEARCH §4 producer pseudocode (lines 282-339):
 *
 *   1. flow            ← enum-map(layoutMode)
 *   2. gap             ← resolveBoundFlat('itemSpacing')
 *   3. padding{T,R,B,L}← resolveBoundFlat('paddingTop|Right|Bottom|Left')
 *      (the `padding` object is emitted only when at least one edge resolves)
 *   4. align           ← enum-map(counterAxisAlignItems)
 *   5. justify         ← enum-map(primaryAxisAlignItems)
 *   6. radius          ← resolveBoundPerEdge('rectangleCornerRadii', …)
 *   7. size.{width,height} ← resolveSizeAxisBinding × 2 axes (independent)
 *   8. borderWidth     ← resolveBoundPerEdge('individualStrokeWeights', …)
 *      **GATED**: emitted ONLY when `strokes.length > 0` (RESEARCH §6
 *      Pitfall 3 — moves the strokes-gate out of the meaning filter).
 *
 * Returns `NodeStyle` if at least one key is populated, else `undefined`
 * (matches the conditional-spread idiom — Pattern B / S5).
 */
function buildNodeStyle(node: FigmaNodeBase, ctx: WalkContext): NodeStyle | undefined {
  // Cast through unknown to read fields not declared on FigmaNodeBase
  // (D4-04 minimal-surface; same convention as INSTANCE branch).
  const raw = node as unknown as {
    layoutMode?: unknown
    itemSpacing?: unknown
    paddingTop?: unknown
    paddingRight?: unknown
    paddingBottom?: unknown
    paddingLeft?: unknown
    primaryAxisAlignItems?: unknown
    counterAxisAlignItems?: unknown
    cornerRadius?: unknown
    strokeWeight?: unknown
    layoutSizingHorizontal?: unknown
    layoutSizingVertical?: unknown
    absoluteBoundingBox?: { width?: unknown, height?: unknown }
  }

  const style: NodeStyle = {}

  // 1. flow ← layoutMode enum-map
  if (raw.layoutMode === 'HORIZONTAL')
    style.flow = 'row'
  else if (raw.layoutMode === 'VERTICAL')
    style.flow = 'column'
  else if (raw.layoutMode === 'WRAP')
    style.flow = 'wrap'

  // 2. gap ← Pattern F (flat) on itemSpacing
  const gap = resolveBoundFlat(node, 'itemSpacing', raw.itemSpacing, ctx)
  if (gap !== undefined)
    style.gap = gap

  // 3. padding{top,right,bottom,left} ← Pattern F (flat) × 4 edges
  const padding: NonNullable<NodeStyle['padding']> = {}
  const padTop = resolveBoundFlat(node, 'paddingTop', raw.paddingTop, ctx)
  if (padTop !== undefined)
    padding.top = padTop
  const padRight = resolveBoundFlat(node, 'paddingRight', raw.paddingRight, ctx)
  if (padRight !== undefined)
    padding.right = padRight
  const padBottom = resolveBoundFlat(node, 'paddingBottom', raw.paddingBottom, ctx)
  if (padBottom !== undefined)
    padding.bottom = padBottom
  const padLeft = resolveBoundFlat(node, 'paddingLeft', raw.paddingLeft, ctx)
  if (padLeft !== undefined)
    padding.left = padLeft
  if (Object.keys(padding).length > 0)
    style.padding = padding

  // 4. align ← counterAxisAlignItems enum-map
  if (raw.counterAxisAlignItems === 'MIN')
    style.align = 'start'
  else if (raw.counterAxisAlignItems === 'CENTER')
    style.align = 'center'
  else if (raw.counterAxisAlignItems === 'MAX')
    style.align = 'end'
  else if (raw.counterAxisAlignItems === 'BASELINE')
    style.align = 'baseline'

  // 5. justify ← primaryAxisAlignItems enum-map
  if (raw.primaryAxisAlignItems === 'MIN')
    style.justify = 'start'
  else if (raw.primaryAxisAlignItems === 'CENTER')
    style.justify = 'center'
  else if (raw.primaryAxisAlignItems === 'MAX')
    style.justify = 'end'
  else if (raw.primaryAxisAlignItems === 'SPACE_BETWEEN')
    style.justify = 'between'

  // 6. radius ← Pattern G (per-edge uniformity) on rectangleCornerRadii
  const radiusFallback = typeof raw.cornerRadius === 'number' ? raw.cornerRadius : undefined
  const radius = resolveBoundPerEdge(node, 'rectangleCornerRadii', RADIUS_EDGE_KEYS, radiusFallback, ctx)
  if (radius !== undefined)
    style.radius = radius

  // 7. size.{width,height} ← Pattern H (2D-vector) × 2 axes (INDEPENDENT)
  const bbWidth = typeof raw.absoluteBoundingBox?.width === 'number' ? raw.absoluteBoundingBox.width : undefined
  const bbHeight = typeof raw.absoluteBoundingBox?.height === 'number' ? raw.absoluteBoundingBox.height : undefined
  const sizeWidth = resolveSizeAxisBinding(node, 'x', raw.layoutSizingHorizontal, bbWidth, ctx)
  const sizeHeight = resolveSizeAxisBinding(node, 'y', raw.layoutSizingVertical, bbHeight, ctx)
  if (sizeWidth !== undefined || sizeHeight !== undefined) {
    const sizeOut: NonNullable<NodeStyle['size']> = {}
    if (sizeWidth !== undefined)
      sizeOut.width = sizeWidth
    if (sizeHeight !== undefined)
      sizeOut.height = sizeHeight
    style.size = sizeOut
  }

  // 8. borderWidth ← Pattern G (per-edge uniformity) on individualStrokeWeights
  //    GATED on `strokes.length > 0` per RESEARCH §6 Pitfall 3 (producer-side
  //    strokes gate; REQ-3 D-17 meaning-filter rules for `borderWidth: { value: 0 }`
  //    remain owned by Plan 04). When strokes are absent/empty, SKIP the field
  //    entirely — never emit it on NodeStyle.
  if (Array.isArray(node.strokes) && node.strokes.length > 0) {
    const bwFallback = typeof raw.strokeWeight === 'number' ? raw.strokeWeight : undefined
    const borderWidth = resolveBoundPerEdge(node, 'individualStrokeWeights', BORDER_EDGE_KEYS, bwFallback, ctx)
    if (borderWidth !== undefined)
      style.borderWidth = borderWidth
  }

  return Object.keys(style).length > 0 ? style : undefined
}

/**
 * Public entry: build the `Component.tree` from the raw Figma COMPONENT subtree.
 *
 * Per D-15 / D10-08 the result is always a single root node. The root carries
 * the COMPONENT's verbatim id and normalized name (matching the existing
 * `Component.name` normalization at `normalizer/components.ts`).
 *
 * Issues array is mutated in-place per the existing extractor pattern (D-50).
 *
 * Phase 08.6 Plan 03 — 4th argument `tokenIdLookup` (D8.6-04): numeric
 * variable-id → IR-tokenName (dot-path) map, used by Patterns F/G/H above
 * to resolve `boundVariables.<field>.id` on geometry fields (gap, padding,
 * radius, borderWidth, size). The map is already constructed by
 * `normalizer/index.ts:buildTokenIdLookup` (line 83) for the existing
 * `extractTokenRefs` pipeline — the extractor consumes the same map.
 */
export function extractTree(
  componentNode: FigmaComponentNode,
  componentKeyToName: Map<string, string>,
  tokenIdLookup: Map<string, string>,
  issues: Omit<Issue, 'source'>[],
): TreeNode {
  const ctx: WalkContext = {
    componentName: componentNode.name,
    componentKeyToName,
    tokenIdLookup,
    issues,
  }
  // Root sibling-name counts are scoped per-parent; the root node has no siblings
  // so the map is fresh.
  return walkNode(componentNode, new Map<string, number>(), ctx)
}

function walkNode(
  node: FigmaNodeBase,
  siblingNameCounts: Map<string, number>,
  ctx: WalkContext,
): TreeNode {
  // D-21 literal-color detection — runs BEFORE constructing the kind-specific
  // shape so the order of Issues emitted is DFS pre-order (RESEARCH
  // "Determinism Guardrails"). Fires uniformly across kinds (TEXT included
  // per Test 16; INSTANCE/SLOT also inspected so a designer-mistake fill on
  // the boundary leaf is still surfaced).
  detectUnboundColors(node, ctx.componentName, ctx.issues)

  // Element-name resolution — applied to ALL kinds. Auto-generated names per
  // AUTO_NAME_RE survive verbatim (D-09 + D-11); designer-named pass through
  // normalizeComponentName. Per-parent collision suffix is applied via
  // siblingNameCounts (the Map IS the parent's per-call scope; D-09).
  const resolvedName = resolveElementName(node.name, siblingNameCounts, ctx)

  // D8.3-07 pre-switch universal pass — read `componentPropertyReferences`
  // ONCE here so all four kind branches can project `visibleBoundProp` via
  // conditional-spread (Pattern S5). The field is intentionally not declared
  // on `FigmaNodeBase` (D4-04 minimal surface); cast-through-unknown mirrors
  // the existing `componentKey/componentId` pattern in the INSTANCE branch.
  // Does NOT push Issues here — that would violate DFS pre-order Issue
  // emission (Issues are still emitted exclusively by `detectUnboundColors`
  // and the kind-specific branches below).
  const cprRefs = (node as unknown as {
    componentPropertyReferences?: Record<string, string>
  }).componentPropertyReferences
  const rawVisible = cprRefs?.visible
  const visibleBoundProp
    = typeof rawVisible === 'string' && rawVisible.length > 0
      ? stripPropSuffix(rawVisible)
      : undefined

  // Phase 08.6 Plan 03 — single-shot NodeStyle producer (D8.6-03). Runs once
  // per node regardless of kind so the conditional-spread below can attach it
  // uniformly to all four kind-shapes (ElementNode / TextNode / InstanceNode /
  // SlotNode all carry `style: NodeStyle.optional()` per schema.ts:164,175,190,200).
  const nodeStyle = buildNodeStyle(node, ctx)

  switch (node.type) {
    case 'TEXT': {
      // D8.3-09: `componentPropertyReferences.characters` projects to
      // `TextNode.boundProp` (stripped). Coexists with literal `content`
      // (per RESEARCH A3 — attribute form alongside body content; the prior
      // 8.2 deferral docstring at the bottom of this file is updated).
      const charactersRef = cprRefs?.characters
      const text: TextNode = {
        kind: 'text',
        id: node.id,
        name: resolvedName,
        ...(nodeStyle !== undefined ? { style: nodeStyle } : {}),
        ...readTextContent(node),
        ...(typeof charactersRef === 'string' && charactersRef.length > 0
          ? { boundProp: stripPropSuffix(charactersRef) }
          : {}),
        ...(visibleBoundProp !== undefined ? { visibleBoundProp } : {}),
      }
      return text
    }

    case 'INSTANCE': {
      // INSTANCE leaf — resolve componentName via the lookup. The figma REST
      // and plugin paths disagree on field names; mirror `readInstanceKey`
      // (formerly at `normalizer/components.ts:95-102`): prefer `componentKey`
      // (cross-file-stable hash; Pitfall 7) and fall back to `componentId`
      // (in-file numeric id). Cast through `unknown` since neither field is
      // declared on FigmaNodeBase (D4-04 minimal surface).
      const raw = node as unknown as { componentKey?: unknown, componentId?: unknown }
      const compKey
        = typeof raw.componentKey === 'string' && raw.componentKey.length > 0
          ? raw.componentKey
          : typeof raw.componentId === 'string'
            ? raw.componentId
            : ''
      // Q5 wording (Phase 08.3 RESEARCH + WR-05 follow-up): after D8.3-06's
      // dual-priority lookup (componentKey-hash OR componentId/node-id), the
      // legacy `componentKey='${compKey}'` label was misleading because in
      // practice 100 % of in-file INSTANCEs in REST data carry only
      // `componentId` (= node-id) — the diagnostic would surface e.g.
      // `componentKey='38:4'` even though that value is a node-id, not a
      // Figma cross-file hash. The label now matches whichever branch of
      // the dual-priority lookup produced the value (`componentKey` vs
      // `componentId`), with a `value` fallback when both fields were
      // absent. This mirrors `resolveSwapValue`'s `(value='${value}')` form.
      const labelKey
        = typeof raw.componentKey === 'string' && raw.componentKey.length > 0
          ? 'componentKey'
          : typeof raw.componentId === 'string' && raw.componentId.length > 0
            ? 'componentId'
            : 'value'
      const resolved = ctx.componentKeyToName.get(compKey)
      if (resolved === undefined) {
        ctx.issues.push(info(
          `INSTANCE on node '${node.name}' in component '${ctx.componentName}' references unresolvable component (${labelKey}='${compKey}'); using normalized figma name '${normalizeComponentName(node.name)}' as fallback`,
          { componentName: ctx.componentName },
        ))
      }
      const componentName = resolved ?? normalizeComponentName(node.name)

      // D8.3-02 / D8.3-03 — project `componentProperties` into `overrides`.
      // Type-dispatch by `entry.type`: BOOLEAN → string-literal `'true'`/`'false'`
      // (D8.3-02); VARIANT/TEXT → pass-through string; INSTANCE_SWAP →
      // resolveSwapValue (D8.3-03 — emits info Issue on miss).
      const propsRaw = (node as unknown as {
        componentProperties?: Record<string, { type: string, value: unknown }> | null
      }).componentProperties
      const overrides: Record<string, string | { prop: string }> = {}
      // WR-01 — loose-null check (`!= null`) covers both `undefined` AND `null`.
      // Some legacy Figma adapter paths emit `componentProperties: null` for
      // absent records (mirrors the `meta.key` precedent cited at
      // `components.ts:42-46`). `propsRaw !== undefined` would let `null`
      // through, and `Object.entries(null)` throws TypeError. The sibling
      // `cprRefs?.visible` path at lines 132-139 uses optional chaining for
      // the same reason — this aligns the two paths.
      if (propsRaw != null) {
        for (const [rawKey, entry] of Object.entries(propsRaw)) {
          const key = stripPropSuffix(rawKey)
          switch (entry.type) {
            case 'BOOLEAN':
              overrides[key] = String(Boolean(entry.value))
              break
            case 'VARIANT':
            case 'TEXT':
              overrides[key] = String(entry.value)
              break
            case 'INSTANCE_SWAP':
              overrides[key] = resolveSwapValue(key, entry.value, node, ctx)
              break
            // Other / unknown — skip (defensive; no Issue, just omit).
          }
        }
      }

      // D8.3-08: `componentPropertyReferences.mainComponent` projects to
      // `InstanceNode.boundProp` (stripped).
      const mainComponentRef = cprRefs?.mainComponent

      const instance: InstanceNode = {
        kind: 'instance',
        id: node.id,
        name: resolvedName,
        ...(nodeStyle !== undefined ? { style: nodeStyle } : {}),
        componentName,
        ...(Object.keys(overrides).length > 0 ? { overrides } : {}),
        ...(typeof mainComponentRef === 'string' && mainComponentRef.length > 0
          ? { boundProp: stripPropSuffix(mainComponentRef) }
          : {}),
        ...(visibleBoundProp !== undefined ? { visibleBoundProp } : {}),
      }
      return instance
    }

    case 'SLOT': {
      // SLOT leaf — boundary stop (do NOT descend into default content). The
      // `slotName` matches a `Component.slots[].name` extracted by
      // `normalizer/slots.ts`. Slot's own children belong to the slot's default
      // contract — NOT this tree (D-08).
      const slot: SlotNode = {
        kind: 'slot',
        id: node.id,
        name: resolvedName,
        ...(nodeStyle !== undefined ? { style: nodeStyle } : {}),
        slotName: node.name,
        ...(visibleBoundProp !== undefined ? { visibleBoundProp } : {}),
      }
      return slot
    }

    default: {
      // ElementNode — recurse into children with a NEW per-parent collision
      // counts map (collisions are per-parent scope; D-09).
      const childCounts = new Map<string, number>()
      const children: TreeNode[] = []
      if (Array.isArray(node.children)) {
        for (const child of node.children) {
          children.push(walkNode(child, childCounts, ctx))
        }
      }
      const element: ElementNode = {
        kind: 'element',
        id: node.id,
        name: resolvedName,
        ...(nodeStyle !== undefined ? { style: nodeStyle } : {}),
        children,
        ...(visibleBoundProp !== undefined ? { visibleBoundProp } : {}),
      }
      return element
    }
  }
}

/**
 * D8.3-03 — resolve an `INSTANCE_SWAP` override's value via the
 * `componentKeyToName` lookup. The lookup is dual-indexed (componentKey-hash
 * AND node-id; D8.3-06 / Plan 02) so both REST and plugin paths converge.
 *
 * On miss, pushes an info-tagged Issue per D-50 (extractor pushes
 * `Omit<Issue, 'source'>`; composer stamps `source: 'source'`). Fallback is
 * the host INSTANCE's `normalizeComponentName(node.name)` — same shape as
 * the host's own componentName-resolution fallback above.
 *
 * Defensive: malformed values (non-string, empty) return the fallback WITHOUT
 * emitting an Issue (the Issue surface is reserved for "we tried to look up
 * something and the lookup missed"; a malformed value is a different class).
 */
function resolveSwapValue(
  key: string,
  value: unknown,
  node: FigmaNodeBase,
  ctx: WalkContext,
): string {
  const fallback = normalizeComponentName(node.name)
  if (typeof value !== 'string' || value.length === 0)
    return fallback
  const resolved = ctx.componentKeyToName.get(value)
  if (resolved !== undefined)
    return resolved
  ctx.issues.push(info(
    `INSTANCE_SWAP override on prop '${key}' references unresolvable component (value='${value}') in component '${ctx.componentName}'; using normalized figma name '${fallback}' as fallback`,
    { componentName: ctx.componentName },
  ))
  return fallback
}

/**
 * Resolve an element's display name per D-09 + D-11. Auto-generated Figma
 * names survive verbatim (so Plan 03 can route to `<Region />`); designer
 * names are normalized via `normalizeComponentName`. Per-parent collisions
 * suffix `-2`, `-3`, ... and emit an info Issue (composer stamps source).
 */
function resolveElementName(
  rawName: string,
  siblingNameCounts: Map<string, number>,
  ctx: WalkContext,
): string {
  const baseName = AUTO_NAME_RE.test(rawName) ? rawName : normalizeComponentName(rawName)
  const seen = siblingNameCounts.get(baseName) ?? 0
  if (seen === 0) {
    siblingNameCounts.set(baseName, 1)
    return baseName
  }
  // Collision — assign next suffix (-2, -3, ...).
  const newName = `${baseName}-${seen + 1}`
  siblingNameCounts.set(baseName, seen + 1)
  ctx.issues.push(info(
    `element-name collision in component '${ctx.componentName}': '${baseName}' renamed to '${newName}'`,
    { componentName: ctx.componentName },
  ))
  return newName
}

/**
 * Read TEXT-node content per D-25 / D10-03. Conditional-spread `content` only
 * when `characters` is a non-empty string (PATTERNS conditional-spread for
 * optional IR fields — keeps the literal free of empty-string content keys).
 *
 * NOTE on `boundProp`: per D8.3-09 (Phase 08.3 Plan 03), the bound-prop branch
 * is now handled inline in the TEXT case of `walkNode` via
 * `componentPropertyReferences.characters`. Content and boundProp coexist on
 * the same TextNode when both are present in the Figma source.
 */
function readTextContent(node: FigmaNodeBase): { content?: string } {
  const chars = (node as unknown as { characters?: unknown }).characters
  if (typeof chars === 'string' && chars.length > 0) {
    return { content: chars }
  }
  return {}
}

/**
 * D-21 literal-color detection. Emits one info Issue per SOLID fill/stroke
 * that lacks a `boundVariables.color` binding. The literal value is DROPPED:
 * NOT added to NodeStyle (D-20 lock — no background/border/color keys), NOT
 * added to tree.tokens (D-10 strict policy — single-writer; only tokenRefs.ts
 * mutates tree.tokens).
 *
 * Conservative scope: only SOLID paints are inspected. Image / gradient /
 * video paints are out of scope for D-21 — they are not "unbound colors" but
 * fill modes the IR doesn't represent at all (the spec describes intent, not
 * pixel-accurate visual).
 *
 * No dedup at extraction (Test 14): each unbound color is its own actionable
 * hint. Designer-controlled `node.name` and `componentName` are embedded in
 * the message verbatim (T-08.2-02-04 — accepted per CON-issue-channel; same
 * surface as existing collision Issues at D-09).
 */
function detectUnboundColors(
  figmaNode: FigmaNodeBase,
  componentName: string,
  issues: Omit<Issue, 'source'>[],
): void {
  inspectPaintArray(figmaNode, figmaNode.fills, componentName, issues)
  inspectPaintArray(figmaNode, figmaNode.strokes, componentName, issues)
}

function inspectPaintArray(
  figmaNode: FigmaNodeBase,
  paints: FigmaPaint[] | undefined,
  componentName: string,
  issues: Omit<Issue, 'source'>[],
): void {
  if (!Array.isArray(paints) || paints.length === 0)
    return
  for (const paint of paints) {
    if (paint.type !== 'SOLID')
      continue
    const hasBinding = paint.boundVariables?.color !== undefined && paint.boundVariables.color !== null
    if (hasBinding)
      continue
    issues.push(info(
      `unbound color on node '${figmaNode.name}' in component '${componentName}' — consider adding a token`,
      { componentName },
    ))
  }
}
