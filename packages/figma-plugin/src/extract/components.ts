/**
 * Plan 08.1-05 Task 3 (GREEN) — extractComponents pure function.
 *
 * Purpose: Aggregate COMPONENT and COMPONENT_SET nodes from a Figma file by
 * iterating PAGES, never the document root.
 *
 * D-30 + D-39(a) rationale: `findAllWithCriteria` is SUBTREE-scoped, NOT
 * document-scoped, so it must be called on each `PageNode`. The public API
 * surface enforces this by accepting a `findOnPage(pageId, criteria)` callback
 * — there is no field for a node reference, so the caller is forced into the
 * per-page iteration shape. Calling `findAllWithCriteria` on the document
 * root is forbidden under `documentAccess: 'dynamic-page'`.
 *
 * D-32 rationale: pure function with no plugin-global references. Production
 * (Plan 06's code.ts) wires `findOnPage` to `page.findAllWithCriteria(...)`;
 * tests wire it to a stub backed by fixture JSON.
 */

export type FindCriteriaFn = (
  pageId: string,
  criteria: { types: ReadonlyArray<'COMPONENT' | 'COMPONENT_SET'> },
) => ReadonlyArray<{
  id: string
  name: string
  type: 'COMPONENT' | 'COMPONENT_SET'
  key?: string
  description?: string
}>

export interface ExtractComponentsInput {
  /**
   * The plugin marshals the document's PageNode[] (the sandbox root's
   * children) into a minimal `{id, name}` shape for testability. The
   * findOnPage callback is the only way to read children of a page — the API
   * surface does not accept a node reference.
   */
  pages: ReadonlyArray<{ id: string, name: string }>
  /**
   * Dependency-injected per-page finder. Production: Plan 06's code.ts wires
   * this to `page.findAllWithCriteria({types})` on each PageNode. Tests: wire
   * to a fixture-backed stub. Per D-30 + D-39(a) this is invoked separately
   * for each type criterion (COMPONENT and COMPONENT_SET), preserving
   * subtree-scope semantics.
   */
  findOnPage: FindCriteriaFn
}

export interface ExtractComponentsOutput {
  components: Record<string, unknown>
  componentSets: Record<string, unknown>
}

/**
 * Pure function: iterates pages in input order, calls `findOnPage` once per
 * type per page (2 invocations per page), and aggregates into a flat keyed
 * record. Per-node fields are explicitly selected so future Figma API
 * additions don't leak into the artifact without a schema bump.
 *
 * Aggregation order: COMPONENT and COMPONENT_SET are accumulated into
 * separate top-level records; within each record, document-order is preserved
 * (page-1 nodes before page-2, etc.).
 */
export function extractComponents(input: ExtractComponentsInput): ExtractComponentsOutput {
  const components: Record<string, unknown> = {}
  const componentSets: Record<string, unknown> = {}

  for (const page of input.pages) {
    // Per-type calls (NOT a single combined call) — preserves the subtree-scope
    // contract and matches the D-30 + D-39(a) plugin-runtime sequence.
    const pageComponents = input.findOnPage(page.id, { types: ['COMPONENT'] })
    for (const node of pageComponents) {
      components[node.id] = selectFields(node)
    }

    const pageComponentSets = input.findOnPage(page.id, { types: ['COMPONENT_SET'] })
    for (const node of pageComponentSets) {
      componentSets[node.id] = selectFields(node)
    }
  }

  return { components, componentSets }
}

function selectFields(node: {
  id: string
  name: string
  type: 'COMPONENT' | 'COMPONENT_SET'
  key?: string
  description?: string
}): {
  id: string
  name: string
  type: 'COMPONENT' | 'COMPONENT_SET'
  key?: string
  description?: string
} {
  const out: ReturnType<typeof selectFields> = {
    id: node.id,
    name: node.name,
    type: node.type,
  }
  // Include `key` and `description` only when the source defines them; the
  // expected fixtures encode `description: ""` as present (empty string) so
  // we preserve that distinction from `undefined`.
  if (node.key !== undefined)
    out.key = node.key
  if (node.description !== undefined)
    out.description = node.description
  return out
}
