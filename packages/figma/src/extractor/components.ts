import type { FigmaComponentNode, FigmaNodeBase, GetFileResponse } from '../client/types.ts'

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
 */

export interface ExtractedComponent {
  node: FigmaComponentNode
  /** Set when the COMPONENT lives inside a COMPONENT_SET (Pitfall 5). Undefined for COMPONENT_SET nodes themselves and for top-level components. */
  parentSetKey?: string
}

export function extractComponentNodes(document: FigmaNodeBase): ExtractedComponent[] {
  const out: ExtractedComponent[] = []
  walk(document, undefined, out)
  return out
}

function walk(node: FigmaNodeBase, parentSetKey: string | undefined, out: ExtractedComponent[]): void {
  if (node.type === 'COMPONENT_SET') {
    const setNode = node as FigmaComponentNode
    out.push({ node: setNode })
    // Recurse into children with parentSetKey set to this set's key
    if (Array.isArray(setNode.children)) {
      for (const child of setNode.children) walk(child, setNode.key, out)
    }
    return
  }
  if (node.type === 'COMPONENT') {
    const componentNode = node as FigmaComponentNode
    out.push(parentSetKey ? { node: componentNode, parentSetKey } : { node: componentNode })
    // COMPONENTs may also have children (the slot tree). Continue descending so nested
    // COMPONENT/COMPONENT_SET nodes (rare but legal) are not missed.
    if (Array.isArray(componentNode.children)) {
      for (const child of componentNode.children) walk(child, parentSetKey, out)
    }
    return
  }
  // Non-component node — descend without changing parent context
  if (Array.isArray(node.children)) {
    for (const child of node.children) walk(child, parentSetKey, out)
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
 */
export function buildComponentKeyToName(response: GetFileResponse): Map<string, string> {
  const lookup = new Map<string, string>()
  for (const [key, meta] of Object.entries(response.components ?? {})) {
    lookup.set(key, meta.name)
  }
  // ComponentSets carry their own metadata Record; Phase 4's slot/instance-swap resolvers
  // resolve preferredValues against EITHER components OR componentSets, so include both.
  for (const [key, meta] of Object.entries(response.componentSets ?? {})) {
    lookup.set(key, meta.name)
  }
  return lookup
}
