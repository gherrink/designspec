/**
 * renderSchematic — pure deterministic tree walker for the `## Schematic`
 * body section (Phase 08.2 / ADR-0010 D10-08, supersedes ADR-0008
 * D8-20..D8-26; extended Phase 08.3 / RESEARCH Q1+Q3 / D8.3-04, D8.3-07..10).
 *
 * Walks `component.tree` (a discriminated union over `kind`) and emits the
 * depth-indented self-closing / open-close form per D10-08 + D-23. Plan 04
 * (D-22..D-30, D-33, D-45) owns the rewrite from the legacy flat-XML
 * serializer; Phase 08.3 Plan 04 layered on four new attr categories
 * (`visible-when`, `component-name`, `main-component`, `characters`), the
 * InstanceNode tag-name rule (RESEARCH Q1), and a strict InstanceNode token
 * drop (D8.3-04). See `.planning/phases/08.2-...` and
 * `.planning/phases/08.3-instance-component-properties-extraction/` for the
 * locked decision IDs cited inline below.
 *
 * Walker rules (D-23 / D10-08):
 *   - Indent = `2 * depth` spaces; the root is depth 0.
 *   - Self-closing `<Foo .. />` form when a node has no children.
 *   - Open/close `<Foo ..>\\n{children}\\n{indent}</Foo>` form otherwise.
 *   - Trailing newline inside the fence: EXACTLY one (D-23).
 *
 * Per-kind attribute order (D-24 + Phase 08.3 D8.3-10 / RESEARCH Q3,
 * fixed for determinism — see the inline comment block at the head of
 * `renderInstanceNode` for the canonical InstanceNode order and the per-node
 * `renderXxxNode` bodies for the other three kinds):
 *   - ElementNode → visibility → layout → tokens.
 *       Layout = D10-06 key order: flow, gap, padding, align, justify,
 *       radius, size (composite keys follow the D-24 composite-serialization
 *       rule — see `renderPaddingAttrs` / `renderSizeAttrs`).
 *       Tokens = alphabetical by `property`.
 *   - InstanceNode → visibility → identity (component-name) → bindings
 *       (main-component first, then override forwards alphabetical) →
 *       literal overrides alphabetical. Per D8.3-04 `node.tokens` is
 *       DROPPED — see comment block at the head of `renderInstanceNode`.
 *       Per RESEARCH Q1 the tag IS the `componentName` unless `boundProp`
 *       is set OR `node.name !== node.componentName`, in which case the
 *       tag is the LAYER name and `component-name="..."` disambiguates.
 *   - TextNode → visibility → characters binding → body content.
 *       Per D8.3-09 `characters={prop}` is an ATTR and coexists with
 *       literal body content (RESEARCH A3 — supersedes the legacy
 *       `<Text>{prop}</Text>` child-placeholder form). Body escape via
 *       D-26 (see below).
 *   - SlotNode → visibility → name → preferred → default.
 *       Preserves D8-25 attribute order with the new visibility slot at
 *       the front. Lookup via `component.slots.find(s => s.name ===
 *       slotNode.slotName)`.
 *
 * Element-name collisions (D-28): per-parent scope (siblings of one parent,
 * not across parents). First occurrence keeps the bare normalized name;
 * subsequent occurrences receive a `-2`, `-3`, ... suffix and an info
 * Issue. Defensive — `extractor/normalizer` should already produce
 * collision-free siblings (D-09). Unnamed survivors matching AUTO_NAME_RE
 * render as `<Region />` per D-29 (NOT collision-tracked).
 *
 * JSX-safe tag-name sanitisation (CR-01 + iter-2 WR-06): the splice point
 * in `<{tagName} />` requires JSX-safe characters; raw Figma names can
 * contain `/` (e.g. `icon/chevron-right`), parentheses (the Figma default
 * `Frame (1)`), brackets, braces, `=`, quote marks, and other ASCII
 * punctuation that JSX/MDX parsers would mis-tokenise. `sanitizeTagName`
 * collapses anything outside the JSXIdentifier-safe set `[a-zA-Z0-9._-]`
 * to `-` before splicing (allowlist, not denylist); `emitTagNameIssueIfMutated`
 * surfaces an info Issue when the sanitiser actually fires so designers
 * can rename the layer upstream.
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
 * Phase 08.3 / Plan 04 (CR-01 + WR-06) — JSX-safe tag-name sanitiser.
 *
 * JSX/MDX tag-name grammar (the JSXIdentifier production) excludes any char
 * outside `[a-zA-Z0-9_$-]` plus `.` in member-expression position. Splicing a
 * raw Figma `name` like `icon/chevron-right`, `Frame (1)`, `My-Component {v2}`,
 * or `foo[bar]` into the angle-bracket position would produce broken output
 * that JSX/MDX parsers mis-tokenise at the first non-identifier char
 * (`<icon` followed by `/chevron-right />`, `<Frame` followed by `(1) />`,
 * etc.). `escapeAttr` is the wrong tool here (it handles `& " < >` via entity
 * references which are themselves not valid JSX tag-name chars).
 *
 * Iteration 2 widens the implementation from the original CR-01 denylist
 * (`/\s<>&"`) — which covered only six chars — to an ALLOWLIST of the
 * JSX-safe identifier set. Anything outside `[a-zA-Z0-9._-]` (ASCII letters,
 * digits, hyphens, dots, underscores) collapses to `-`. This is robust
 * against the full ASCII-punctuation surface that Figma layer names can
 * carry (`(`, `)`, `[`, `]`, `{`, `}`, `=`, `'`, etc.) plus unicode quote
 * marks and emoji that designers occasionally introduce — without further
 * regex edits when a new edge case surfaces. The cost is identical (single
 * regex pass); legal kebab/PascalCase names remain a no-op on the hot path.
 *
 * The cross-file `componentKeyToName` map carries names BEFORE normalisation
 * per `extractor/components.ts:117-121`, so this defends the InstanceNode
 * tag path where the raw Figma name survives.
 *
 * Belt-and-braces: callers should pair this with `emitTagNameIssueIfMutated`
 * so the designer gets a surfaced hint when sanitisation actually fires.
 */
function sanitizeTagName(raw: string): string {
  return raw.replace(/[^\w.-]+/g, '-')
}

/**
 * CR-01 — Emit an info Issue when `sanitizeTagName` actually mutates the name.
 * No-op when the sanitiser is a no-op (the hot path on legal names). Pushes
 * `Omit<Issue, 'source'>` per D-50 — composer stamps `source: 'emitter'`.
 */
function emitTagNameIssueIfMutated(
  rawName: string,
  sanitized: string,
  componentName: string,
  issues: Array<Omit<Issue, 'source'>>,
): void {
  if (rawName === sanitized)
    return
  issues.push(info(
    `tag name '${rawName}' on '${componentName}' contains JSX-unsafe characters; rendering as '${sanitized}' — consider renaming the layer`,
    { componentName },
  ))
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
 * D-24 / D8.6-08 — assemble the layout block in D10-06 key order:
 *   flow → gap → padding → align → justify → radius → borderWidth → size
 *
 * Phase 08.6 / PATTERNS Pitfall 10 — `renderLayoutAttrs` ENUMERATES NodeStyle
 * keys explicitly (not a generic key-iterator), so a new field added to
 * NodeStyle is silent in the schematic block until a branch lands here.
 * `borderWidth` is rendered between `radius` and `size` to match the
 * `decomposeNodeStyleToProperties` logical-property NAMING alignment in
 * geometry.ts (single source of truth on the logical-property identifier
 * set between the inline schematic and the `## Geometry` projection). This
 * is naming alignment, NOT order alignment — the geometry projection
 * alpha-sorts properties downstream regardless of the order these branches
 * fire (REVIEW WR-01).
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
  if (style.borderWidth !== undefined)
    attrs.push(`border-width="${escapeAttr(renderTokenOrLiteral(style.borderWidth))}"`)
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
 *
 * Phase 08.4 / D8.4-07 — paired-instance suppression: when both `<base>`
 * (BOOLEAN, literal value `"false"`) AND `<base>-instance` (INSTANCE_SWAP)
 * are present in `overrides`, the `<base>-instance` entry is suppressed
 * (the swap target is irrelevant noise when the base toggle is hidden;
 * the `<base>="false"` attr is preserved so consumers can see the icon is
 * off). Pairing detected by stripping the `-instance` suffix and looking
 * up the bare key. Forward-bound (`{ prop }`) BOOLEAN values never trigger
 * suppression — runtime decides truthiness; the conservative default is
 * to keep the swap-target attr. Forward-bound INSTANCE_SWAP entries
 * (rare; `{ prop }` on the `-instance` side) ARE subject to suppression
 * iff the paired BOOLEAN is literal `"false"`. Strict equality check
 * `=== 'false'` after a `typeof === 'string'` guard — never truthy-test
 * (would catch `"true"` and any non-empty string).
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

  // D8.4-07 — paired-instance suppression filter. Iteration order is
  // membership-only (Set lookup is order-independent); the existing
  // alpha-sort below operates on the post-filter survivors so output
  // remains byte-deterministic.
  const INSTANCE_SUFFIX = '-instance'
  const suppressed = new Set<string>()
  for (const key of Object.keys(overrides)) {
    if (!key.endsWith(INSTANCE_SUFFIX))
      continue
    const baseKey = key.slice(0, -INSTANCE_SUFFIX.length)
    const paired = overrides[baseKey]
    // Strict-equality on the paired BOOLEAN literal — never falsy/truthy
    // check (Pitfall 6 — would catch `"true"` and any non-empty string).
    if (typeof paired === 'string' && paired === 'false')
      suppressed.add(key)
  }

  const literalKeys: string[] = []
  const forwardKeys: string[] = []
  for (const key of Object.keys(overrides)) {
    if (suppressed.has(key))
      continue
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
    // WR-02 — symmetric `escapeAttr` discipline across the three curly-brace
    // binding renderers. `renderInstanceBindingAttrs` and `renderTextBindingAttrs`
    // both wrap their inner identifier in `escapeAttr`; this path now matches.
    // The values are nominally identifier-shaped (per Figma's
    // `componentPropertyReferences` contract), so the escape collapses to a
    // no-op on the hot path — the wrap centralises the "this is a prop name"
    // discipline per § Security Domain.
    forwards.push(`${escapeAttr(key)}={${escapeAttr(v.prop)}}`)
  }
  return { propBound, forwards }
}

/**
 * Phase 08.3 / Plan 04 (D8.3-07, D8.3-10) — visibility category attr renderer.
 *
 * Applies to ALL four node kinds (Element/Text/Instance/Slot) via the shared
 * `NodeBase.visibleBoundProp` field (Plan 01). When set, emits a single
 * `visible-when="<propName>"` attribute as the FIRST attr (cross-category
 * ordering rule per RESEARCH Q3). Empty result → omission, not empty attr.
 *
 * The cast through `{ visibleBoundProp?: string }` reads the NodeBase field
 * uniformly across the union without narrowing on `kind`. `escapeAttr` is
 * defensive — propName values are identifiers so the escape chars cannot
 * legally appear; the wrap centralizes the discipline per § Security Domain.
 */
function renderVisibilityAttrs(node: TreeNode): string[] {
  const v = (node as { visibleBoundProp?: string }).visibleBoundProp
  if (v === undefined)
    return []
  return [`visible-when="${escapeAttr(v)}"`]
}

/**
 * Phase 08.3 / Plan 04 (D8.3-10 / RESEARCH Q1) — identity (component-name)
 * attr renderer for InstanceNode.
 *
 * Q1 emission rule: emit `component-name="..."` when either (a) the instance
 * has a `boundProp` (designer wired a `mainComponent` prop so the layer name
 * carries semantic intent that survives swaps), or (b) the layer `name`
 * diverges from the resolved `componentName` (a renamed instance). When
 * neither holds, the tag IS the componentName and the attr would be
 * redundant noise (`<Button component-name="Button" />`).
 *
 * Tag-name selection is computed elsewhere (in `renderInstanceNode`) but
 * follows the SAME predicate — keeps the rule symmetric.
 */
function renderIdentityAttrs(node: InstanceNode): string[] {
  const shouldEmit = node.boundProp !== undefined || node.componentName !== node.name
  if (!shouldEmit)
    return []
  return [`component-name="${escapeAttr(node.componentName)}"`]
}

/**
 * Phase 08.3 / Plan 04 (D8.3-08) — InstanceNode binding attr renderer.
 *
 * Emits `main-component={<propName>}` curly-brace prop reference (mirrors the
 * forwards-overrides idiom in `renderInstanceOverrideAttrs`) when the
 * InstanceNode carries `boundProp` (Figma `componentPropertyReferences.mainComponent`).
 *
 * `escapeAttr` is defensive — propName values are identifiers and cannot
 * legally carry the escapable chars; the helper centralizes the discipline
 * per § Security Domain.
 */
function renderInstanceBindingAttrs(node: InstanceNode): string[] {
  if (node.boundProp === undefined)
    return []
  return [`main-component={${escapeAttr(node.boundProp)}}`]
}

/**
 * Phase 08.3 / Plan 04 (D8.3-09 / RESEARCH A3) — TextNode binding attr renderer.
 *
 * Emits `characters={<propName>}` curly-brace prop reference (mirrors the
 * forwards-overrides idiom). The attribute form COEXISTS with literal body
 * content per A3 — `<Text characters={label}>Button Label</Text>` is the
 * canonical shape when both `boundProp` AND `content` are set on a TextNode
 * (Plan 03 populates them simultaneously from Figma's
 * `componentPropertyReferences.characters` + node text).
 *
 * The legacy `<Text>{boundProp}</Text>` child-placeholder form is GONE
 * (Phase 08.2 D-25 superseded by Phase 08.3 D8.3-09).
 */
function renderTextBindingAttrs(node: TextNode): string[] {
  if (node.boundProp === undefined)
    return []
  return [`characters={${escapeAttr(node.boundProp)}}`]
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
  rootTagOverride?: string,
): string {
  const indent = ' '.repeat(depth * 2)
  switch (node.kind) {
    case 'element':
      // D8.5-12 — `rootTagOverride` is consulted ONLY by `renderElementNode`
      // at the resolved-tag-name splice site, and it is forwarded ONLY at
      // depth 0 from `renderSchematic`. Recursive calls inside
      // `renderElementNode` to its children NEVER thread the override
      // (children always resolve their own tag via `resolveTagName`).
      return renderElementNode(node, depth, indent, component, issues, parentCollisions, rootTagOverride)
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
  rootTagOverride?: string,
): string {
  // D8.5-12 — override flows through sanitizeTagName for CR-01 symmetry;
  // ADR-0010 grammar unchanged. When `rootTagOverride` is defined (only
  // possible at depth 0 — `renderSchematic` forwards it once, recursion
  // below drops it), substitute the resolved tag name with the override.
  // The regular `resolveTagName → sanitizeTagName` JSX-safety pipeline still
  // applies symmetrically (the override is a producer-controlled
  // `component.name` string normalised at extract time, but the
  // angle-bracket splice site is the canonical sanitisation gate so we
  // route every path through it).
  const resolvedName = rootTagOverride ?? resolveTagName(node.name, component.name, parentCollisions, issues)
  // CR-01 — Splicing a raw Figma name into the angle-bracket position requires
  // JSX-safe characters; `escapeAttr` (the previous wrap here) handles `& " < >`
  // via entity references but does NOT touch `/`, which appears in real Figma
  // names like `icon/chevron-right`. Sanitise to a JSX-safe form and surface an
  // info Issue when the sanitiser actually fires so designers can rename
  // upstream.
  const tagName = sanitizeTagName(resolvedName)
  emitTagNameIssueIfMutated(resolvedName, tagName, component.name, issues)
  const visibilityAttrs = renderVisibilityAttrs(node)
  const layoutAttrs = renderLayoutAttrs(node.style)
  const tokenAttrs = renderTokenAttrs(node.tokens)
  // Phase 08.3 / RESEARCH Q3 order: visibility → layout → tokens.
  // Elements have no overrides — they're not instances.
  const attrs = [...visibilityAttrs, ...layoutAttrs, ...tokenAttrs]
  const attrSpace = attrs.length > 0 ? ` ${attrs.join(' ')}` : ''

  if (node.children.length === 0) {
    // D-30 atomic / leaf-element form.
    return `${indent}<${tagName}${attrSpace} />`
  }

  // Open/close form — fresh collision scope for THIS node's children.
  // D8.5-12 — `rootTagOverride` is NEVER threaded into the recursion; children
  // always resolve their own tag via `resolveTagName` (Pitfall 2 — accidental
  // descendant rewrite). The depth-0-only contract mirrors the `rootCollisions`
  // Map which is also depth-0-only.
  const childCollisions = new Map<string, number>()
  const childLines = node.children
    .map(c => renderNode(c, depth + 1, component, issues, childCollisions))
    .join('\n')
  return `${indent}<${tagName}${attrSpace}>\n${childLines}\n${indent}</${tagName}>`
}

function renderTextNode(
  node: TextNode,
  indent: string,
  _issues: Array<Omit<Issue, 'source'>>,
  _componentName: string,
): string {
  // Phase 08.3 / Plan 04 (D8.3-09 / RESEARCH A3, A4 / R6) — single-branch attr+body form.
  //
  // The legacy three-branch shape (`<Text>{boundProp}</Text>` OR `<Text>literal</Text>` OR
  // `<Text></Text>`, plus a WR-02 warn when both were present) is superseded:
  //   - `characters={prop}` becomes an ATTR (renderTextBindingAttrs).
  //   - Literal body content COEXISTS with the attr per A3.
  //   - WR-02 warn is REMOVED per A4 / R6 — the combination is now the normal path.
  //
  // RESEARCH Q3 order on TextNode: visibility → characters binding → body.
  // `_issues` / `_componentName` are kept in the signature for API stability —
  // future visibility-conflict warns or characters-content reconciliation could
  // re-use them without touching the dispatch site.
  const visibilityAttrs = renderVisibilityAttrs(node)
  const bindingAttrs = renderTextBindingAttrs(node)
  const attrs = [...visibilityAttrs, ...bindingAttrs]
  const attrSpace = attrs.length > 0 ? ` ${attrs.join(' ')}` : ''
  // Body content: escape + multi-line collapse per D-26 when content is set;
  // empty body otherwise. The `characters={prop}` attr is NOT a body — both
  // can coexist (per A3 — e.g. <Text characters={label}>Button Label</Text>).
  const body = node.content !== undefined
    ? escapeTextContent(collapseMultiLine(node.content))
    : ''
  return `${indent}<Text${attrSpace}>${body}</Text>`
}

function renderInstanceNode(
  node: InstanceNode,
  indent: string,
  component: SerializableComponent,
  issues: Array<Omit<Issue, 'source'>>,
  _parentCollisions: Map<string, number>,
): string {
  // Instances are leaves (D-08 / D-30). Collision tracking is intentionally
  // NOT applied — instances may legitimately recur across siblings.
  //
  // Phase 08.3 / Plan 04 — three structural changes vs Phase 08.2:
  //
  // (1) D8.3-10 / RESEARCH Q1 tag-name rule: when the instance has a boundProp
  //     (designer wired a `mainComponent` prop) OR the layer name diverges
  //     from the resolved componentName (renamed instance), the TAG is the
  //     LAYER name (`node.name`) and the `component-name="..."` identity attr
  //     disambiguates. Otherwise the tag IS the componentName and the attr
  //     would be redundant noise.
  //
  // (2) D8.3-04 strict instance-tokens drop: `node.tokens` is NO LONGER
  //     rendered on the instance tag. Resolved tokens belong on the referenced
  //     component (ElementNode / TextNode / SlotNode) — they were noise on the
  //     instance tag where Figma already binds them via component-property
  //     paths. The `node.tokens` field stays in the IR (extractor still
  //     populates it for other consumers); only the schematic emitter drops
  //     it here. Note: ElementNode tokens are unchanged (see renderElementNode).
  //
  // (3) D8.3-10 / RESEARCH Q3 cross-category attr ordering:
  //     visibility → identity → bindings (main-component first, then override
  //     forwards alpha) → literal overrides alpha. The existing
  //     renderInstanceOverrideAttrs helper produces `forwards` + `propBound`
  //     unchanged; D8.3-01 verbose VARIANT-axis serialization slots into
  //     `propBound` automatically (Plan 03 emits VARIANT entries as string
  //     literals).
  const rawTagName = node.boundProp !== undefined || node.componentName !== node.name
    ? node.name
    : node.componentName
  // CR-01 — Both branches of the tag-name predicate can carry raw Figma names
  // (e.g. `icon/chevron-right`). The `componentName` branch is especially
  // exposed because the cross-file `componentKeyToName` map carries names
  // BEFORE normalization per `extractor/components.ts:117-121`. Sanitise to a
  // JSX-safe form so `<icon-chevron-right />` is emitted rather than the
  // malformed `<icon/chevron-right />`. The `component-name="..."` identity
  // attr (when present) still carries the verbatim name via `escapeAttr`, so
  // round-trip lookups are preserved.
  const tagName = sanitizeTagName(rawTagName)
  emitTagNameIssueIfMutated(rawTagName, tagName, component.name, issues)
  const visibilityAttrs = renderVisibilityAttrs(node)
  const identityAttrs = renderIdentityAttrs(node)
  const bindingAttrs = renderInstanceBindingAttrs(node)
  const { propBound, forwards } = renderInstanceOverrideAttrs(node.overrides)
  // RESEARCH Q3 order: visibility → identity → main-component (first binding)
  // → override forwards (alpha) → literal overrides (alpha).
  const attrs = [
    ...visibilityAttrs,
    ...identityAttrs,
    ...bindingAttrs,
    ...forwards,
    ...propBound,
  ]
  const attrSpace = attrs.length > 0 ? ` ${attrs.join(' ')}` : ''
  return `${indent}<${tagName}${attrSpace} />`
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
  // Phase 08.3 / Plan 04 (D8.3-07 / RESEARCH Q3) — visibility prepends to the
  // existing slot attr block (name → preferred → default). The visibility
  // attr lives in front per RESEARCH Q3 cross-category ordering.
  const visibilityAttrs = renderVisibilityAttrs(node)
  const slot = component.slots.find(s => s.name === node.slotName)
  if (slot === undefined) {
    const attrs = [...visibilityAttrs, `name="${escapeAttr(node.slotName)}"`]
    return `${indent}<Slot ${attrs.join(' ')} />`
  }
  return renderSlotLine(slot, indent, visibilityAttrs)
}

/**
 * D-27 / D8-25 — `<Slot>` attribute order: name → preferred → default.
 * Always self-closing. Preserved verbatim from the legacy implementation;
 * indent becomes depth-aware (was hard-coded `  ` two spaces).
 *
 * Phase 08.3 / Plan 04 (D8.3-07 / RESEARCH Q3) — accepts a leading
 * `visibilityAttrs` slot that prepends to the existing `name → preferred →
 * default` order. Empty array → no change vs Phase 08.2 output.
 */
function renderSlotLine(
  slot: SerializableSlot,
  indent: string,
  visibilityAttrs: string[] = [],
): string {
  const parts: string[] = [...visibilityAttrs, `name="${escapeAttr(slot.name)}"`]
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

  // D8.5-12 — root-tag override (depth-0 only) when component-set wrapper's
  // root element name collides with a variant-axis name. ADR-0010 grammar
  // unchanged; only the root tag is substituted with `component.name` (which
  // still flows through `sanitizeTagName` inside `renderElementNode` for
  // CR-01 symmetry). The override fires ONLY when:
  //   (a) the tree root is an ElementNode (axes apply to wrapper roots), AND
  //   (b) the Component has variants (atomic Components with `variants: null`
  //       are exempt — Pitfall 2 guard against rewriting a generically-named
  //       atomic root), AND
  //   (c) the root tag name (lowercased) is in the variant-axis-names set
  //       (lowercased).
  // Forwarded ONLY into the depth-0 `renderNode` call; recursion drops it.
  let rootTagOverride: string | undefined
  if (component.tree.kind === 'element' && component.variants !== null) {
    const axisNames = new Set(component.variants.axes.map(a => a.name.toLowerCase()))
    if (axisNames.has(component.tree.name.toLowerCase()))
      rootTagOverride = component.name
  }

  // Root node has no parent; collision tracking starts empty.
  const rootCollisions = new Map<string, number>()
  const xml = `${renderNode(component.tree, 0, component, issues, rootCollisions, rootTagOverride)}\n`
  return { xml, issues }
}
