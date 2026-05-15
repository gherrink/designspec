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
 * Collect INSTANCE-typed descendants of a COMPONENT / COMPONENT_SET root
 * (D8-04). Walks `node.children` recursively, collecting every node whose
 * `type === 'INSTANCE'` into a flat list (caller resolves and dedupes).
 *
 * **Slot-boundary stop rule** (D8-04 + ADR-0008 § Scope contract): when the
 * walker encounters a child whose `type === 'SLOT'`, it does NOT descend into
 * the slot's default content. INSTANCEs that appear inside slot default
 * children are deliberately excluded — slots represent user-overridable
 * regions that may carry arbitrary content at consumer sites, and including
 * the default content's instances would re-introduce the descendant-leak
 * failure mode ADR-0008 is designed to prevent.
 *
 * INSTANCEs themselves are leaves at the v1 grammar level — once collected
 * we do NOT recurse into their internal structure (their composition is the
 * referenced component's concern, not the host's).
 *
 * Pure function: no mutation of input; no resolver lookup (caller does the
 * `componentKeyToName.get(...)` resolution). Returns instances in DOCUMENT
 * order; caller is responsible for sort + dedup.
 */
export function collectInstanceDescendants(node: FigmaNodeBase): FigmaNodeBase[] {
  const out: FigmaNodeBase[] = []
  if (Array.isArray(node.children)) {
    for (const child of node.children) collectInstancesWalk(child, out)
  }
  return out
}

function collectInstancesWalk(node: FigmaNodeBase, out: FigmaNodeBase[]): void {
  // Slot-boundary stop (D8-04): do NOT descend into slot default content.
  if (node.type === 'SLOT')
    return
  if (node.type === 'INSTANCE') {
    out.push(node)
    // v1 grammar: INSTANCEs are leaves. Their internal structure belongs to
    // the referenced component, not the host.
    return
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) collectInstancesWalk(child, out)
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
 * Per Pitfall 7: lookup keys are component KEYS (cross-file-stable), NOT node
 * ids. The `Record<key, FigmaComponentMeta>` matches this contract.
 *
 * Dual-shape contract (260515-cfa Bug A): on the plugin path, the outer
 * Record key IS the cross-file hash and inner `.key` is either the same
 * hash or absent. On the REST path, the outer key is the nodeId and the
 * inner `.key` is the hash. `meta.key ?? outerKey` reduces to identity on
 * plugin output and prefers the hash on REST, so the resulting Map is
 * consistently keyed by the cross-file componentKey on both paths.
 */
export function buildComponentKeyToName(response: GetFileResponse): Map<string, string> {
  const lookup = new Map<string, string>()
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
