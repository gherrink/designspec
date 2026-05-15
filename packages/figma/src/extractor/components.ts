import type { FigmaComponentMeta, FigmaComponentNode, FigmaComponentSetMeta, FigmaNodeBase, GetFileResponse } from '../client/types.ts'

/**
 * Document-tree walker (D4-16 Pass 1, Pitfalls 4 + 5).
 *
 * Walks `document.children` recursively, collecting every COMPONENT and
 * COMPONENT_SET node. For COMPONENTs nested inside a COMPONENT_SET, sets
 * `parentSetKey` so Plan 09's defaultNormalizer can discriminate variant-set
 * children for `groupVariantsHelper` (Pitfall 5).
 *
 * Per Pitfall 4: properties / fills / effects / children all live on the node
 * tree — NEVER on the top-level `response.components` Record (which is
 * metadata-only). This walker reads the node tree.
 *
 * REST↔plugin shape parity (260515-cfa Bug A): the Figma REST API omits
 * `key` on COMPONENT / COMPONENT_SET nodes inside `document.children` — the
 * cross-file-stable hash lives only on the top-level
 * `response.components[nodeId].key` / `response.componentSets[nodeId].key`
 * Records. The plugin path populates `node.key` directly. `resolveNodeKey`
 * normalizes this at extract time so every downstream reader sees a
 * populated `string` key regardless of source.
 */

export interface ExtractedComponent {
  node: FigmaComponentNode
  /** Set when the COMPONENT lives inside a COMPONENT_SET (Pitfall 5). Undefined for COMPONENT_SET nodes themselves and for top-level components. */
  parentSetKey?: string
}

/**
 * Resolve a node's cross-file-stable componentKey across both Figma source
 * shapes. Priority order (260515-cfa Bug A):
 *
 *   1. `node.key` populated on the tree — plugin path; first branch wins.
 *   2. `components[node.id]?.key` — REST COMPONENT path.
 *   3. `componentSets[node.id]?.key` — REST COMPONENT_SET path.
 *   4. `node.id` — defensive fallback for malformed inputs (prevents
 *      `Map<undefined, ...>` collapse downstream).
 *
 * Validity check on every branch is `typeof x === 'string' && x.length > 0`
 * so both REST representations of "absent" (the field is omitted entirely
 * AND the legacy CONTEXT note that some adapters write `null`) collapse to
 * the next branch.
 *
 * Internal helper — not exported from the package surface; callers consume
 * the resolved key via `extractComponentNodes`.
 */
function resolveNodeKey(
  node: FigmaNodeBase,
  components: Record<string, FigmaComponentMeta>,
  componentSets: Record<string, FigmaComponentSetMeta>,
): string {
  const tree = (node as Partial<FigmaComponentNode>).key
  if (typeof tree === 'string' && tree.length > 0)
    return tree
  const fromComp = components[node.id]?.key
  if (typeof fromComp === 'string' && fromComp.length > 0)
    return fromComp
  const fromSet = componentSets[node.id]?.key
  if (typeof fromSet === 'string' && fromSet.length > 0)
    return fromSet
  return node.id
}

export function extractComponentNodes(
  document: FigmaNodeBase,
  components: Record<string, FigmaComponentMeta>,
  componentSets: Record<string, FigmaComponentSetMeta>,
): ExtractedComponent[] {
  const out: ExtractedComponent[] = []
  walk(document, undefined, components, componentSets, out)
  return out
}

function walk(
  node: FigmaNodeBase,
  parentSetKey: string | undefined,
  components: Record<string, FigmaComponentMeta>,
  componentSets: Record<string, FigmaComponentSetMeta>,
  out: ExtractedComponent[],
): void {
  if (node.type === 'COMPONENT_SET') {
    const setNode = node as FigmaComponentNode
    const resolvedKey = resolveNodeKey(setNode, components, componentSets)
    // Shallow-spread with resolved key so downstream readers see a populated
    // `string` regardless of plugin/REST source. parentSetKey threaded
    // below uses `resolvedKey` (NOT `setNode.key`) so COMPONENT children
    // record the same identity the helper indexes on (Pitfall 5).
    out.push({ node: { ...setNode, key: resolvedKey } })
    if (Array.isArray(setNode.children)) {
      for (const child of setNode.children) walk(child, resolvedKey, components, componentSets, out)
    }
    return
  }
  if (node.type === 'COMPONENT') {
    const componentNode = node as FigmaComponentNode
    const resolvedKey = resolveNodeKey(componentNode, components, componentSets)
    const spread: FigmaComponentNode = { ...componentNode, key: resolvedKey }
    out.push(parentSetKey ? { node: spread, parentSetKey } : { node: spread })
    // COMPONENTs may also have children (the slot tree). Continue descending so nested
    // COMPONENT/COMPONENT_SET nodes (rare but legal) are not missed.
    if (Array.isArray(componentNode.children)) {
      for (const child of componentNode.children) walk(child, parentSetKey, components, componentSets, out)
    }
    return
  }
  // Non-component node — descend without changing parent context
  if (Array.isArray(node.children)) {
    for (const child of node.children) walk(child, parentSetKey, components, componentSets, out)
  }
}

/**
 * Build the Pass-1 `componentKey → Component.name` lookup (D4-09 step 4, D4-16).
 *
 * Reads from `response.components` Record (metadata only — Pitfall 4) so the
 * map carries names BEFORE normalization (callers normalize via
 * `normalizeComponentName` from `../normalizer/names.js` if they want the
 * IR-shaped name; for slot/instance-swap resolution, the raw Figma name is
 * sufficient because preferredValues match by `key`, not by name).
 *
 * **Dual-index (D8.3-06):** the Map is keyed by BOTH the outer Record key
 * (the Figma node-id, e.g. `'38:4'`) AND the inner `meta.key` (the
 * cross-file-stable hash, e.g. `'354286abc'`). Both branches point at
 * `meta.name`. The cross-file hash branch writes LAST so it wins on
 * collision — though in practice no collision is possible (Figma
 * componentKeys are 40-char hex hashes; node-ids are `\d+:\d+`; the
 * character sets are disjoint).
 *
 * **Rationale:** Per RESEARCH §D8.3-06, **0 of 1089 INSTANCE nodes in the
 * smoketest carry `componentKey`** — every one carries only `componentId =
 * nodeId`. Indexing by hash alone misses 100% of in-file INSTANCE
 * references; the node-id branch resolves those.
 *
 * Dual-shape contract (260515-cfa Bug A): on the plugin path, the outer
 * Record key IS the cross-file hash and inner `.key` is either the same
 * hash or absent. On the REST path, the outer key is the nodeId and the
 * inner `.key` is the hash. The dual-loop pattern below covers both:
 * the hash branch (`meta.key ?? outerKey`) reduces to identity on plugin
 * output and prefers the hash on REST.
 */
export function buildComponentKeyToName(response: GetFileResponse): Map<string, string> {
  const lookup = new Map<string, string>()
  // Priority 2 (node-id branch — runs first so the hash branch below
  // overwrites on collision per dual-shape priority discipline; mirrors
  // `resolveNodeKey`'s priority order in the same file).
  for (const [outerKey, meta] of Object.entries(response.components ?? {})) {
    lookup.set(outerKey, meta.name)
  }
  for (const [outerKey, meta] of Object.entries(response.componentSets ?? {})) {
    lookup.set(outerKey, meta.name)
  }
  // Priority 1 (cross-file componentKey hash branch — preserved at highest
  // priority; `meta.key ?? outerKey` falls back to outerKey on the plugin
  // path where `.key` may be absent, so the two passes converge on the
  // same value for those entries).
  for (const [outerKey, meta] of Object.entries(response.components ?? {})) {
    lookup.set(meta.key ?? outerKey, meta.name)
  }
  // ComponentSets carry their own metadata Record; Phase 4's slot/instance-swap resolvers
  // resolve preferredValues against EITHER components OR componentSets, so include both.
  for (const [outerKey, meta] of Object.entries(response.componentSets ?? {})) {
    lookup.set(meta.key ?? outerKey, meta.name)
  }
  return lookup
}
