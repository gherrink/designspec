/**
 * renderSchematic — pure deterministic tree walker for the `## Schematic`
 * body section (Phase 08.2 / ADR-0010 D10-08, supersedes ADR-0008
 * D8-20..D8-26).
 *
 * Walks `component.tree` (a discriminated union over `kind`) and emits the
 * depth-indented self-closing / open-close form per D10-08 + D-23. Plan 04
 * (D-22..D-30, D-33, D-45) owns the rewrite from the legacy flat-XML
 * serializer; see `.planning/phases/08.2-.../08.2-04-PLAN.md` for the locked
 * decision IDs cited inline below.
 *
 * Walker rules (D-23 / D10-08):
 *   - Indent = `2 * depth` spaces; the root is depth 0.
 *   - Self-closing `<Foo .. />` form when a node has no children.
 *   - Open/close `<Foo ..>\\n{children}\\n{indent}</Foo>` form otherwise.
 *   - Trailing newline inside the fence: EXACTLY one (D-23).
 *
 * Attribute order on every tag (D-24, fixed for determinism):
 *   1. Layout attributes — D10-06 key order: flow, gap, padding, align,
 *      justify, radius, size. Composite keys (padding, size) follow the
 *      D-24 composite-serialization rule (see `renderPaddingAttr` /
 *      `renderSizeAttr`).
 *   2. Token-bound attributes — alphabetical by `property`.
 *   3. Prop-bound attributes (literal overrides on InstanceNodes) —
 *      alphabetical by override key.
 *   4. Instance forwards (`{ prop: ... }` overrides on InstanceNodes) —
 *      alphabetical by override key.
 *
 * Per-node-kind shapes:
 *   - ElementNode → tag = normalized name, with D-28 collision suffixing
 *     (defensive — extractor already uses `normalizeComponentName`; this
 *     catches transform-introduced collisions). Unnamed survivors matching
 *     AUTO_NAME_RE render as `<Region />` per D-29.
 *   - TextNode (D-25) → `<Text>{boundProp}</Text>` when `boundProp` set;
 *     `<Text>literal</Text>` when `content` set (D-26 escape applied);
 *     `<Text></Text>` when both absent.
 *   - InstanceNode → leaf, self-closing per D-30; emits attributes only
 *     (no token block — instances delegate to their referenced component).
 *   - SlotNode (D-27) → `<Slot ... />` preserving D8-25 form: name →
 *     preferred → default attribute order; pipe-joined preferredComponents;
 *     bare `default` flag when `hasDefaultContent`. Lookup goes via
 *     `component.slots.find(s => s.name === slotNode.slotName)`.
 *
 * Text-content escape (D-26 — extends the existing escapeAttr ampersand-first
 * ordering):
 *   - `&`  → `&amp;`     (FIRST — must precede the entity-introducing
 *                          replacements below).
 *   - `<`  → `&lt;`
 *   - `>`  → `&gt;`
 *   - `{`  → `&#123;`    (D10-03 — avoid prop-binding ambiguity)
 *   - `}`  → `&#125;`
 *   - Pipe (`|`) is intentionally NOT escaped (D10-03 line 125 — pipes
 *     are not structural in text-content position).
 *   - Multi-line literal collapses to a single line via `.replace(/\\s+/g,
 *     ' ').trim()`; the Props table stays canonical for the original value.
 *
 * Variant cells with structural diffs (D-33 → ADR-0011 follow-up):
 *   - When a `variants.entries[cellKey]` carries a `tree` field whose node
 *     ID set differs from `component.tree`, emit a warn-tagged Issue with
 *     the D-33 message format. Rendering proceeds with the default tree
 *     (D-34 fallback); attribute-only overrides are out of scope here.
 *
 * Issue source-tag wrapping (D-50): emitter pushes `Omit<Issue, 'source'>`;
 * the caller (composeBody) stamps `source: 'emitter'`.
 *
 * Purity contract (D-53 / D5-10): no FS, no time reads, no env reads, no
 * logging. Pure function of inputs.
 *
 * Module is INTERNAL — not re-exported from `src/index.ts` (D-52).
 */
import type {
  ElementNode,
  InstanceNode,
  Issue,
  NodeStyle,
  NodeTokenReference,
  SlotNode,
  TextNode,
  TokenOrLiteral,
  TreeNode,
} from '@designspec/core'
import type { SerializableComponent, SerializableSlot } from '../frontmatter/stripForEmit.js'
import { info, warn } from '@designspec/core'

const cmpStr = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/**
 * Auto-generated Figma name regex (D-11 — referenced by D-29 fallback). Mirrors
 * `packages/figma/src/normalizer/tree.ts` (Plan 03); kept local here to avoid
 * cross-package coupling on a regex constant.
 */
const AUTO_NAME_RE = /^(?:Frame|Group|Rectangle|Ellipse|Line|Vector|Star|Polygon|Slice|Boolean Operation)\s+\d+$/

/**
 * CR-02 — XML-attribute-value escape. The ampersand replacement MUST come
 * first; later replacements introduce literal `&` characters that we do not
 * want to re-escape.
 */
function escapeAttr(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

/**
 * CR-02 — Escape for values inside a `a|b|c` pipe-joined attribute. Pipes
 * are STRUCTURAL separators in the schematic grammar (preserved from D8-25
 * for the `<Slot preferred="..." />` form); a value containing `|` would
 * collapse with its neighbour. Runs AFTER escapeAttr so the `&` inside
 * `&#124;` is not itself re-escaped.
 */
function escapePipeValue(value: string): string {
  return escapeAttr(value).replaceAll('|', '&#124;')
}

/**
 * D-26 text-content escape. Same ampersand-first ordering as escapeAttr;
 * different mappings — `{` and `}` become entity references to avoid being
 * mistaken for a prop binding (D10-03), `"` is left alone (text content,
 * not an attribute value), and pipe is intentionally NOT escaped.
 */
function escapeTextContent(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('{', '&#123;')
    .replaceAll('}', '&#125;')
}

/**
 * D-26 multi-line collapse. Multi-line literal text in a Figma TextNode
 * collapses to a single line for the schematic; the Props table stays
 * canonical for the original value.
 */
function collapseMultiLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

/**
 * D-24 — render a `TokenOrLiteral` as the right-hand side of an attribute.
 * Token references emit the bare token name (e.g. `lg`, `background.section.dark`);
 * literal values emit verbatim (numbers stringified).
 */
function renderTokenOrLiteral(value: TokenOrLiteral): string {
  if ('token' in value)
    return value.token
  return String(value.value)
}

/**
 * D-24 composite — `padding`. When all 4 sides are set to the SAME single
 * token reference, emit shorthand `padding="lg"`. Otherwise emit per-edge
 * attributes in alpha edge order (`padding-bottom`, `padding-left`,
 * `padding-right`, `padding-top`). Edges that are unset are omitted.
 */
function renderPaddingAttrs(padding: NonNullable<NodeStyle['padding']>): string[] {
  const sides = ['bottom', 'left', 'right', 'top'] as const
  const presentTokens = sides
    .map(s => padding[s])
    .filter((v): v is TokenOrLiteral => v !== undefined)

  // Shorthand when all 4 sides are present, all are token references, and
  // they share the same token name.
  const allFour = presentTokens.length === 4
  const allTokens = allFour && presentTokens.every(v => 'token' in v)
  if (allTokens) {
    const firstToken = (presentTokens[0] as { token: string }).token
    const allEqual = presentTokens.every(v => 'token' in v && v.token === firstToken)
    if (allEqual)
      return [`padding="${escapeAttr(firstToken)}"`]
  }

  // Expanded form — alpha edge order, only present edges.
  const out: string[] = []
  for (const side of sides) {
    const v = padding[side]
    if (v === undefined)
      continue
    out.push(`padding-${side}="${escapeAttr(renderTokenOrLiteral(v))}"`)
  }
  return out
}

/**
 * D-24 composite — `size`. Always per-axis (no shorthand for size). Alpha
 * order — `height` before `width`. Each axis can be a TokenOrLiteral or
 * the string sentinel `'fill'` / `'hug'` (per NodeStyle definition D-20).
 */
function renderSizeAttrs(size: NonNullable<NodeStyle['size']>): string[] {
  const out: string[] = []
  if (size.height !== undefined) {
    const v = size.height
    const rendered = typeof v === 'string' ? v : renderTokenOrLiteral(v)
    out.push(`height="${escapeAttr(rendered)}"`)
  }
  if (size.width !== undefined) {
    const v = size.width
    const rendered = typeof v === 'string' ? v : renderTokenOrLiteral(v)
    out.push(`width="${escapeAttr(rendered)}"`)
  }
  return out
}

/**
 * D-24 — assemble the layout block in D10-06 key order:
 *   flow → gap → padding → align → justify → radius → size
 */
function renderLayoutAttrs(style: NodeStyle | undefined): string[] {
  if (style === undefined)
    return []
  const attrs: string[] = []
  if (style.flow !== undefined)
    attrs.push(`flow="${escapeAttr(style.flow)}"`)
  if (style.gap !== undefined)
    attrs.push(`gap="${escapeAttr(renderTokenOrLiteral(style.gap))}"`)
  if (style.padding !== undefined)
    attrs.push(...renderPaddingAttrs(style.padding))
  if (style.align !== undefined)
    attrs.push(`align="${escapeAttr(style.align)}"`)
  if (style.justify !== undefined)
    attrs.push(`justify="${escapeAttr(style.justify)}"`)
  if (style.radius !== undefined)
    attrs.push(`radius="${escapeAttr(renderTokenOrLiteral(style.radius))}"`)
  if (style.size !== undefined)
    attrs.push(...renderSizeAttrs(style.size))
  return attrs
}

/**
 * D-24 — token-bound attributes alpha-sorted by `property`.
 */
function renderTokenAttrs(tokens: NodeTokenReference[] | undefined): string[] {
  if (tokens === undefined || tokens.length === 0)
    return []
  return [...tokens]
    .sort((a, b) => cmpStr(a.property, b.property))
    .map(t => `${escapeAttr(t.property)}="${escapeAttr(t.tokenName)}"`)
}

/**
 * D-24 — InstanceNode overrides split into prop-bound (literal string) vs
 * forwards (`{ prop: ... }`). Each group is alpha-sorted by override key;
 * the literal group renders as `key="value"` (escaped); the forward group
 * renders as `key={parentPropName}` (no quotes — curly-brace prop binding
 * per D10-04).
 */
interface OverrideAttrsResult {
  propBound: string[]
  forwards: string[]
}

function renderInstanceOverrideAttrs(
  overrides: InstanceNode['overrides'] | undefined,
): OverrideAttrsResult {
  const propBound: string[] = []
  const forwards: string[] = []
  if (overrides === undefined)
    return { propBound, forwards }

  const literalKeys: string[] = []
  const forwardKeys: string[] = []
  for (const key of Object.keys(overrides)) {
    const v = overrides[key]
    if (typeof v === 'string')
      literalKeys.push(key)
    else
      forwardKeys.push(key)
  }
  literalKeys.sort(cmpStr)
  forwardKeys.sort(cmpStr)

  for (const key of literalKeys) {
    const v = overrides[key] as string
    propBound.push(`${escapeAttr(key)}="${escapeAttr(v)}"`)
  }
  for (const key of forwardKeys) {
    const v = overrides[key] as { prop: string }
    forwards.push(`${escapeAttr(key)}={${v.prop}}`)
  }
  return { propBound, forwards }
}

/**
 * Collision-suffix tracker — D-28. Threaded through the recursion via a
 * `Map<string, number>` keyed on the bare normalized name; the first
 * occurrence keeps the bare name, subsequent occurrences receive the
 * `-2`, `-3`, … suffix, and an info Issue is pushed.
 *
 * Defensive: `extractor/normalizer` should already produce collision-free
 * sibling names (D-09); this catches transform-introduced collisions.
 */
function resolveTagName(
  rawName: string,
  componentName: string,
  collisionCounts: Map<string, number>,
  issues: Array<Omit<Issue, 'source'>>,
): string {
  // D-29: AUTO_NAME_RE survivor → Region fallback. The fallback is not
  // collision-tracked (multiple <Region /> siblings are intentional).
  if (AUTO_NAME_RE.test(rawName))
    return 'Region'

  const prevCount = collisionCounts.get(rawName) ?? 0
  const nextCount = prevCount + 1
  collisionCounts.set(rawName, nextCount)
  if (nextCount === 1)
    return rawName

  const suffixed = `${rawName}-${nextCount}`
  issues.push(info(
    `element-name collision on '${componentName}': sibling '${rawName}' suffixed as '${suffixed}'`,
    { componentName },
  ))
  return suffixed
}

/**
 * Walker dispatch (D-22). Switch on `node.kind`; each branch returns the
 * fully-rendered substring for that node + its subtree.
 *
 * Element-name collisions are scoped per-PARENT (siblings of one parent,
 * not across parents) — a fresh `collisionCounts` Map is created for each
 * recursion into `renderElementNode`'s children. Top-level (root) is
 * itself a single tag, so its `collisionCounts` for siblings is empty.
 */
function renderNode(
  node: TreeNode,
  depth: number,
  component: SerializableComponent,
  issues: Array<Omit<Issue, 'source'>>,
  parentCollisions: Map<string, number>,
): string {
  const indent = ' '.repeat(depth * 2)
  switch (node.kind) {
    case 'element':
      return renderElementNode(node, depth, indent, component, issues, parentCollisions)
    case 'text':
      return renderTextNode(node, indent, issues, component.name)
    case 'instance':
      return renderInstanceNode(node, indent, component, issues, parentCollisions)
    case 'slot':
      return renderSlotNode(node, indent, component)
  }
}

function renderElementNode(
  node: ElementNode,
  depth: number,
  indent: string,
  component: SerializableComponent,
  issues: Array<Omit<Issue, 'source'>>,
  parentCollisions: Map<string, number>,
): string {
  const tagName = resolveTagName(node.name, component.name, parentCollisions, issues)
  const layoutAttrs = renderLayoutAttrs(node.style)
  const tokenAttrs = renderTokenAttrs(node.tokens)
  // Elements have no overrides — they're not instances. Order: layout → tokens.
  const attrs = [...layoutAttrs, ...tokenAttrs]
  const attrSpace = attrs.length > 0 ? ` ${attrs.join(' ')}` : ''

  if (node.children.length === 0) {
    // D-30 atomic / leaf-element form.
    return `${indent}<${escapeAttr(tagName)}${attrSpace} />`
  }

  // Open/close form — fresh collision scope for THIS node's children.
  const childCollisions = new Map<string, number>()
  const childLines = node.children
    .map(c => renderNode(c, depth + 1, component, issues, childCollisions))
    .join('\n')
  return `${indent}<${escapeAttr(tagName)}${attrSpace}>\n${childLines}\n${indent}</${escapeAttr(tagName)}>`
}

function renderTextNode(
  node: TextNode,
  indent: string,
  issues: Array<Omit<Issue, 'source'>>,
  componentName: string,
): string {
  // D-25 — three branches.
  // WR-02 (08.2-REVIEW): TextNodeSchema accepts both `content` and `boundProp`
  // simultaneously (see core/tests/ir/schema.test.ts test 'textNode accepts
  // content and boundProp'). Historically renderTextNode silently dropped
  // `content` when `boundProp` was set (the boundProp branch returns first).
  // Surface the conflict via a warn-Issue so a designer who legitimately has
  // both a literal default AND a prop binding notices the silent data loss.
  if (node.boundProp !== undefined && node.content !== undefined) {
    issues.push(warn(
      `text node '${node.name}' on '${componentName}' has both content and boundProp; rendering boundProp (content ignored)`,
      { componentName },
    ))
  }
  if (node.boundProp !== undefined) {
    // WR-01 (08.2-REVIEW): boundProp is interpolated raw into the delimited
    // region — a value containing the literal `<!-- designspec:reference:end -->`
    // delimiter substring would corrupt the splice on re-emit. escapeAttr
    // mangles `<` / `>` / `&` / `"` so the delimiter literal cannot survive.
    // Well-formed boundProp values (identifiers like `title`, `iconName`) are
    // unaffected — they contain none of those characters.
    return `${indent}<Text>{${escapeAttr(node.boundProp)}}</Text>`
  }
  if (node.content !== undefined)
    return `${indent}<Text>${escapeTextContent(collapseMultiLine(node.content))}</Text>`
  return `${indent}<Text></Text>`
}

function renderInstanceNode(
  node: InstanceNode,
  indent: string,
  _component: SerializableComponent,
  _issues: Array<Omit<Issue, 'source'>>,
  _parentCollisions: Map<string, number>,
): string {
  // Instances are leaves (D-08 / D-30). Tag name is the resolved Component
  // reference (`componentName`); collision tracking is intentionally NOT
  // applied — instances are referred to by their canonical Component name
  // and may legitimately recur across siblings.
  const tagName = node.componentName
  const tokenAttrs = renderTokenAttrs(node.tokens)
  const { propBound, forwards } = renderInstanceOverrideAttrs(node.overrides)
  // D-24 attribute order on instances: tokens (alpha) → prop-bound (alpha) → forwards (alpha).
  // Layout block is omitted — instances delegate to their referenced
  // component for layout (per D10-04).
  const attrs = [...tokenAttrs, ...propBound, ...forwards]
  const attrSpace = attrs.length > 0 ? ` ${attrs.join(' ')}` : ''
  return `${indent}<${escapeAttr(tagName)}${attrSpace} />`
}

/**
 * D-27 — SlotNode renders the existing `<Slot ... />` form (preserves
 * D8-25 attribute ordering). Looks up the matching `Component.slots[]`
 * entry by `slotName` to resolve `preferredComponents` and
 * `hasDefaultContent`. When the lookup misses (defensive — shouldn't
 * happen in practice), emits a bare `<Slot name="..." />` with no
 * preferred / default flags.
 */
function renderSlotNode(
  node: SlotNode,
  indent: string,
  component: SerializableComponent,
): string {
  const slot = component.slots.find(s => s.name === node.slotName)
  if (slot === undefined) {
    return `${indent}<Slot name="${escapeAttr(node.slotName)}" />`
  }
  return renderSlotLine(slot, indent)
}

/**
 * D-27 / D8-25 — `<Slot>` attribute order: name → preferred → default.
 * Always self-closing. Preserved verbatim from the legacy implementation;
 * indent becomes depth-aware (was hard-coded `  ` two spaces).
 */
function renderSlotLine(slot: SerializableSlot, indent: string): string {
  const parts: string[] = [`name="${escapeAttr(slot.name)}"`]
  if (slot.preferredComponents.length > 0)
    parts.push(`preferred="${slot.preferredComponents.map(escapePipeValue).join('|')}"`)
  if (slot.hasDefaultContent)
    parts.push('default')
  return `${indent}<Slot ${parts.join(' ')} />`
}

/**
 * D-33 — detect variant cells whose tree shape DIFFERS from the default
 * tree (i.e. the set of node IDs is not the same). Each diff emits a
 * warn-tagged Issue with the D-33 message format. Attribute-only
 * differences are NOT structural diffs — only structural (node-ID-set)
 * differences trigger the warn.
 *
 * Uses the cellKey verbatim from `variants.entries`; the format is
 * `name=value,name=value,...` per groupVariantsHelper (quick-260515-h0l).
 */
function detectStructuralVariantDiffs(
  component: SerializableComponent,
  issues: Array<Omit<Issue, 'source'>>,
): void {
  const variants = component.variants
  if (variants === null)
    return
  const defaultNodeIds = collectNodeIds(component.tree)
  const sortedKeys = Object.keys(variants.entries).slice().sort(cmpStr)
  for (const cellKey of sortedKeys) {
    const cell = variants.entries[cellKey]
    // Only cells that carry a `tree` field are structural-diff candidates;
    // cells that only override tokens / props / etc. fall through to the
    // attribute-only path (D-34) without warn.
    const cellTree = (cell as Partial<SerializableComponent>).tree
    if (cellTree === undefined)
      continue
    const cellNodeIds = collectNodeIds(cellTree)
    if (!setsEqual(defaultNodeIds, cellNodeIds)) {
      issues.push(warn(
        `variant cell '${cellKey}' on '${component.name}' requires structural tree diff; rendering as default tree with attribute-only overrides (ADR-0011 not yet implemented)`,
        { componentName: component.name },
      ))
    }
  }
}

function collectNodeIds(node: TreeNode): Set<string> {
  const ids = new Set<string>()
  function walk(n: TreeNode): void {
    ids.add(n.id)
    if (n.kind === 'element') {
      for (const c of n.children)
        walk(c)
    }
  }
  walk(node)
  return ids
}

function setsEqual(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size)
    return false
  for (const v of a) {
    if (!b.has(v))
      return false
  }
  return true
}

export interface RenderSchematicResult {
  xml: string
  issues: Array<Omit<Issue, 'source'>>
}

export function renderSchematic(component: SerializableComponent): RenderSchematicResult {
  const issues: Array<Omit<Issue, 'source'>> = []
  // D-33 structural-variant detection runs FIRST so its warn appears before
  // any walker-emitted Issues in DFS pre-order — keeps Issue ordering
  // deterministic across the whole result.
  detectStructuralVariantDiffs(component, issues)

  // Root node has no parent; collision tracking starts empty.
  const rootCollisions = new Map<string, number>()
  const xml = `${renderNode(component.tree, 0, component, issues, rootCollisions)}\n`
  return { xml, issues }
}
