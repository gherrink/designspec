/**
 * Extract `TokenReference[]` from a Figma node tree (D4-17, D4-18, D4-19, D4-20).
 *
 * Walks fills/strokes/effects on every node in the subtree (the passed-in node
 * and all descendants via `children`). For TEXT nodes, additionally walks
 * `node.style.boundVariables` (D4-18 — typography is NESTED under `style`,
 * NOT flat) and `node.styleOverrideTable[*].boundVariables` (D4-19 — Record
 * per Pitfall 4, iterated via `Object.entries`).
 *
 * Per D4-20: ONLY emits `TokenReference` when `boundVariables.<field>` is
 * present. Hardcoded values produce NO reference. The opt-in `inferTokens`
 * transform (`transforms/inferTokens.ts`) is the user-controlled escape hatch
 * for value-based backfill.
 *
 * `idLookup` maps Figma's numeric `VariableID:N:M` → IR `TokenVariable.name`
 * (dot-path). Plan 09's `defaultNormalizer` constructs this lookup AFTER
 * calling `normalizeTokens` (so the names are already dot-path normalized).
 *
 * Issues are accumulated into the caller-supplied `issues` array (D4-29 —
 * caller stamps `source: 'source'` when surfacing).
 *
 * Property-string convention (D4-17 / D4-18 / D4-19):
 * - `fills[0]` on TEXT node → "color"
 * - `fills[0]` on non-TEXT node → "background"
 * - `fills[i]` where i > 0 → "fills[i].color" (regardless of node type)
 * - `strokes[0]` → "border"
 * - `strokes[i]` where i > 0 → "strokes[i].color"
 * - `effects[i]` → "effects[i].color"
 * - `style.boundVariables.<field>` → "typography.<field>"
 * - `styleOverrideTable[<key>].boundVariables.<field>` → "typography.overrides[<key>].<field>"
 *
 * Each emitted `TokenReference` additionally carries `nodeName: <child.name>`
 * when the binding lives on a DESCENDANT of the walker's entry node; the
 * entry node's own bindings (the OUTER `walkNodeForRefs` invocation) carry
 * NO `nodeName` (the field is omitted from the literal — `'nodeName' in ref`
 * is `false` for root bindings; quick-260515-lzw).
 *
 * Per-Component dedup (BUG 1 fix, quick-260515-l0a; tuple extended in
 * quick-260515-lzw): `extractTokenRefs` deduplicates the returned array by
 * `(property, tokenName, nodeName)` tuple using a `Set` keyed by
 * `${property}\x00${tokenName}\x00${nodeName ?? ''}` (same separator and
 * tuple shape as `core/src/transforms/groupVariants.ts:127-138`'s top-level
 * merge dedup and `mdx/src/frontmatter/stripForEmit.ts`'s tertiary sort
 * key). First-seen order is preserved.
 *
 * Per D4-20 Open Question 1: v1 emits ONLY color bindings on effects.
 * Non-color shadow bindings (radius/spread/offsetX/offsetY) are skipped silently.
 */
import type { Issue, NodeTokenReference, TokenReference, TreeNode } from '@designspec/core'
import type {
  FigmaEffect,
  FigmaNodeBase,
  FigmaPaint,
  FigmaTypeStyle,
} from '../client/types.ts'
import { warn } from '@designspec/core'

/**
 * The 8 typography fields that may carry a `VariableAlias` per Figma OpenAPI
 * `TypeStyle.boundVariables` (lines 5592-5612). Order is informational only —
 * iteration order is preserved by V8/SpiderMonkey.
 */
const TYPE_BV_FIELDS = [
  'fontFamily',
  'fontSize',
  'fontStyle',
  'fontWeight',
  'letterSpacing',
  'lineHeight',
  'paragraphSpacing',
  'paragraphIndent',
] as const

/**
 * Phase 08.2 Plan 02 Task 2.3 (D-10 + Pitfall 4): when the optional `tree`
 * argument is provided, the walker ALSO stamps `NodeTokenReference[]` onto
 * matching `TreeNode.tokens` via in-place mutation. The flat `TokenReference[]`
 * roll-up returned by the function is UNCHANGED — it is the existing 3-tuple
 * (property, tokenName, nodeName) dedup'd shape.
 *
 * Per-node dedup is 2-tuple (property, tokenName) per D-05 — distinct from
 * the flat roll-up's 3-tuple by design. The two outputs are intentionally
 * different: the flat roll-up uses `nodeName` to disambiguate same-property
 * bindings across siblings (e.g. button outer `border` vs descendant `shape`
 * strokes both labeled `border`); the per-node form does not need it because
 * the tree position itself disambiguates (D-05 commentary at ADR-0010 lines
 * 93-95).
 *
 * Single-writer contract (D-10): only this function mutates `treeNode.tokens`.
 * `extractor/tree.ts` produces tree shape only (no `.tokens` writes); `mdx/`
 * READS `.tokens` at emit time. The split keeps the source-of-truth boundary
 * crisp.
 */
export function extractTokenRefs(
  node: FigmaNodeBase,
  idLookup: Map<string, string>,
  issues: Omit<Issue, 'source'>[],
  tree?: TreeNode,
): TokenReference[] {
  const refs: TokenReference[] = []
  // Build node-id → TreeNode lookup for per-node stamping (D-10). Memoized
  // single-pass DFS at the entry point.
  const nodeIdToTreeNode = tree !== undefined ? buildNodeIdToTreeNode(tree) : undefined
  // OUTER call: entry node is the COMPONENT root — its bindings carry NO
  // nodeName (quick-260515-lzw / LOCKED). Recursive descent into children
  // stamps `child.name`.
  walkNodeForRefs(node, idLookup, refs, issues, undefined, nodeIdToTreeNode)
  // Dedup by (property, tokenName, nodeName) tuple, preserving first-seen
  // order. Same `\x00` separator and 3-tuple shape as
  // `core/src/transforms/groupVariants.ts:127-138` so the in-extractor and
  // merge-time dedup contracts agree (quick-260515-lzw).
  const seen = new Set<string>()
  const deduped: TokenReference[] = []
  for (const ref of refs) {
    const key = `${ref.property}\x00${ref.tokenName}\x00${ref.nodeName ?? ''}`
    if (seen.has(key))
      continue
    seen.add(key)
    deduped.push(ref)
  }
  return deduped
}

/**
 * Build a `Map<figmaNodeId, TreeNode>` for per-node stamping. DFS pre-order;
 * single pass. Per D-07 the TreeNode.id IS the verbatim Figma node.id, so the
 * mapping is direct (no transformation).
 *
 * Boundary stops mirror `extractor/tree.ts` walker: INSTANCE / SLOT do NOT
 * carry `children` on the IR side; ElementNode is the only kind that recurses.
 */
function buildNodeIdToTreeNode(tree: TreeNode): Map<string, TreeNode> {
  const out = new Map<string, TreeNode>()
  walk(tree)
  function walk(node: TreeNode): void {
    out.set(node.id, node)
    if (node.kind === 'element') {
      for (const c of node.children) walk(c)
    }
  }
  return out
}

/**
 * Per-node 2-tuple dedup helper. Mutates `treeNode.tokens` in place. Per D-05
 * the per-node `NodeTokenReference` carries NO `nodeName` (tree position
 * disambiguates). If the (property, tokenName) tuple already exists, no-op.
 */
function stampNodeToken(
  treeNode: TreeNode,
  property: string,
  tokenName: string,
): void {
  treeNode.tokens ??= []
  const exists = treeNode.tokens.some(t => t.property === property && t.tokenName === tokenName)
  if (exists)
    return
  const ref: NodeTokenReference = { property, tokenName }
  treeNode.tokens.push(ref)
}

function walkNodeForRefs(
  node: FigmaNodeBase,
  idLookup: Map<string, string>,
  refs: TokenReference[],
  issues: Omit<Issue, 'source'>[],
  nodeName: string | undefined,
  nodeIdToTreeNode: Map<string, TreeNode> | undefined,
): void {
  // quick-260515-lzw: every refs.push uses the spread-conditional pattern so
  // root-level refs LITERALLY lack a `nodeName` key (readers can use
  // `'nodeName' in ref` semantics). `nodeName` is `undefined` for the OUTER
  // call (entry node = COMPONENT root); recursive descent passes
  // `child.name`.
  //
  // Phase 08.2 D-10: when `nodeIdToTreeNode` is provided, ALSO stamp the
  // matching TreeNode.tokens via `stampNodeToken` (2-tuple dedup; D-05).
  const treeNode = nodeIdToTreeNode?.get(node.id)

  // Fills (D4-17)
  if (Array.isArray(node.fills)) {
    for (let i = 0; i < node.fills.length; i++) {
      const fill = node.fills[i]!
      const tokenName = resolveBoundColor(fill, idLookup, issues)
      if (tokenName !== undefined) {
        const property = i === 0
          ? (node.type === 'TEXT' ? 'color' : 'background')
          : `fills[${i}].color`
        refs.push({ property, tokenName, ...(nodeName !== undefined ? { nodeName } : {}) })
        if (treeNode !== undefined)
          stampNodeToken(treeNode, property, tokenName)
      }
    }
  }

  // Strokes (D4-17)
  if (Array.isArray(node.strokes)) {
    for (let i = 0; i < node.strokes.length; i++) {
      const stroke = node.strokes[i]!
      const tokenName = resolveBoundColor(stroke, idLookup, issues)
      if (tokenName !== undefined) {
        const property = i === 0 ? 'border' : `strokes[${i}].color`
        refs.push({ property, tokenName, ...(nodeName !== undefined ? { nodeName } : {}) })
        if (treeNode !== undefined)
          stampNodeToken(treeNode, property, tokenName)
      }
    }
  }

  // Effects (D4-17 — color only in v1; non-color shadow bindings deferred per Open Question 1)
  if (Array.isArray(node.effects)) {
    for (let i = 0; i < node.effects.length; i++) {
      const effect = node.effects[i]!
      const tokenName = resolveEffectBoundColor(effect, idLookup, issues)
      if (tokenName !== undefined) {
        const property = `effects[${i}].color`
        refs.push({ property, tokenName, ...(nodeName !== undefined ? { nodeName } : {}) })
        if (treeNode !== undefined)
          stampNodeToken(treeNode, property, tokenName)
      }
    }
  }

  // Typography — D4-18 (boundVariables NESTED under style; TEXT nodes only)
  if (node.type === 'TEXT' && node.style) {
    extractTypographyRefs(node.style, idLookup, refs, issues, nodeName, 'typography', treeNode)

    // styleOverrideTable — D4-19 (Record, iterate via Object.entries)
    if (node.styleOverrideTable) {
      for (const [overrideKey, overrideStyle] of Object.entries(node.styleOverrideTable)) {
        extractTypographyRefs(
          overrideStyle,
          idLookup,
          refs,
          issues,
          nodeName,
          `typography.overrides[${overrideKey}]`,
          treeNode,
        )
      }
    }
  }

  // Recurse into children — but STOP at nested COMPONENT/COMPONENT_SET
  // boundaries (WR-05). The extractor in `extractor/components.ts` already
  // surfaces nested components as separate `ExtractedComponent` entries;
  // each is normalized via `normalizeComponent` and gets its own
  // `extractTokenRefs` walk. Without this guard, an inner component's
  // bound colors/typography appear in BOTH the outer's `tokensUsed` AND
  // the inner's — silently double-counting.
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      if (child.type === 'COMPONENT' || child.type === 'COMPONENT_SET')
        continue
      // quick-260515-lzw: recursive descent stamps the originating
      // descendant's `name` on every ref it emits.
      walkNodeForRefs(child, idLookup, refs, issues, child.name, nodeIdToTreeNode)
    }
  }
}

function extractTypographyRefs(
  style: FigmaTypeStyle,
  idLookup: Map<string, string>,
  refs: TokenReference[],
  issues: Omit<Issue, 'source'>[],
  nodeName: string | undefined,
  propertyPrefix: string,
  treeNode: TreeNode | undefined,
): void {
  const bv = style.boundVariables
  if (!bv)
    return
  for (const field of TYPE_BV_FIELDS) {
    const alias = bv[field]
    if (!alias)
      continue
    const tokenName = lookupAliasName(alias.id, idLookup, issues)
    if (tokenName !== undefined) {
      const property = `${propertyPrefix}.${field}`
      refs.push({ property, tokenName, ...(nodeName !== undefined ? { nodeName } : {}) })
      if (treeNode !== undefined)
        stampNodeToken(treeNode, property, tokenName)
    }
  }
}

function resolveBoundColor(
  paint: FigmaPaint,
  idLookup: Map<string, string>,
  issues: Omit<Issue, 'source'>[],
): string | undefined {
  const bv = paint.boundVariables?.color
  if (!bv)
    return undefined
  return lookupAliasName(bv.id, idLookup, issues)
}

function resolveEffectBoundColor(
  effect: FigmaEffect,
  idLookup: Map<string, string>,
  issues: Omit<Issue, 'source'>[],
): string | undefined {
  const bv = effect.boundVariables?.color
  if (!bv)
    return undefined
  return lookupAliasName(bv.id, idLookup, issues)
}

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
