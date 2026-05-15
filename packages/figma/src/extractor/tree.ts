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

  switch (node.type) {
    case 'TEXT': {
      const text: TextNode = {
        kind: 'text',
        id: node.id,
        name: resolvedName,
        ...readTextContent(node),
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
      // WR-04 (08.2-REVIEW): when the lookup misses, the prior implementation
      // dropped the raw, un-normalized Figma `node.name` directly into
      // `InstanceNode.componentName`. Per `core/src/ir/types.ts:171` that
      // field is documented to "Match a `Component.name`" — a normalized
      // value. The phase-08.2 SUMMARY for Plan 02 deliberately removed the
      // D8-04 extractComposition warn for unresolved keys but did NOT replace
      // it with a runtime check on the resolution. Restore an info-tagged
      // Issue (D-50: composer stamps source) and pass the fallback through
      // `normalizeComponentName` so a designer-typed `'My Custom Btn=Primary'`
      // becomes `'My Custom Btn'` instead of landing verbatim in the schematic.
      const resolved = ctx.componentKeyToName.get(compKey)
      if (resolved === undefined) {
        ctx.issues.push(info(
          `INSTANCE references unresolved componentKey '${compKey}' on node '${node.name}' in component '${ctx.componentName}' — using normalized figma name as fallback`,
          { componentName: ctx.componentName },
        ))
      }
      const componentName = resolved ?? normalizeComponentName(node.name)
      const instance: InstanceNode = {
        kind: 'instance',
        id: node.id,
        name: resolvedName,
        componentName,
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
      }
      return element
    }
  }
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
 * NOTE on `boundProp`: the bound-prop branch (`componentPropertyReferences.characters`
 * resolving to a parent prop name) is exercised by Task 2.3 alongside extractTokenRefs.
 * For Task 2.1 the bound-prop path is preserved as a no-op (the field is omitted)
 * so the tests in this plan can target the literal-content path independently.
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
