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
import type { ElementNode, InstanceNode, Issue, SlotNode, TextNode, TreeNode } from '@designspec/core'
import type { FigmaComponentNode, FigmaNodeBase, FigmaPaint } from '../client/types.ts'
import { info } from '@designspec/core'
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
  /** Issue accumulator (D-50 — caller stamps `source: 'source'`). */
  issues: Omit<Issue, 'source'>[]
}

/**
 * Public entry: build the `Component.tree` from the raw Figma COMPONENT subtree.
 *
 * Per D-15 / D10-08 the result is always a single root node. The root carries
 * the COMPONENT's verbatim id and normalized name (matching the existing
 * `Component.name` normalization at `normalizer/components.ts`).
 *
 * Issues array is mutated in-place per the existing extractor pattern (D-50).
 */
export function extractTree(
  componentNode: FigmaComponentNode,
  componentKeyToName: Map<string, string>,
  issues: Omit<Issue, 'source'>[],
): TreeNode {
  const ctx: WalkContext = {
    componentName: componentNode.name,
    componentKeyToName,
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
