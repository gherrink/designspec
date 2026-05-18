import type { Component, Issue, Logger } from '@designspec/core'
import type { FigmaComponentMeta, FigmaComponentNode, FigmaPropertyDef } from '../client/types.ts'
import { extractTree } from '../extractor/tree.js'
import { normalizeComponentName } from './names.js'
import { extractProps } from './props.js'
import { extractSlots } from './slots.js'
import { extractTokenRefs } from './tokenRefs.js'

/**
 * Per-component normalizer (D4-09 step 5).
 *
 * Composes extractProps + extractSlots + extractTokenRefs against a single
 * FigmaComponentNode. Returns `{ component, issues }`. Caller (Plan 09's
 * defaultNormalizer) stamps `source: 'source'` per D4-29.
 *
 * Per D4-09 step 6: this function emits `variants: null` for every component.
 * The orchestrator (defaultNormalizer in Plan 09) calls `groupVariantsHelper`
 * after per-component normalization to populate `VariantMatrix` for components
 * inside a COMPONENT_SET.
 *
 * Per Pitfall 4 + D4-22 ("Component.description is read verbatim from Figma"):
 * description comes from `response.components[node.key].description` (the
 * top-level metadata Record), NOT from any field on the node tree.
 *
 * Per Pattern S5 (conditional-spread for optional IR fields): empty
 * description is OMITTED from the output (avoids `description: ''` in IR
 * which would fail Zod's strict validation in `validateIr`).
 *
 * The `parentSetKey` argument is threaded back to `defaultNormalizer` for
 * variant-grouping discrimination (D4-09 step 6). The `parentSetNode`
 * argument (D8.3-05) is the actual COMPONENT_SET node — when defined, its
 * `componentPropertyDefinitions` (which carries the non-VARIANT defs:
 * TEXT / BOOLEAN / INSTANCE_SWAP) is merged with the child component's own
 * (which carries only the VARIANT axis defs in Figma's REST shape) before
 * being passed to `extractProps`. `extractProps` already SKIPS VARIANT
 * entries (props.ts:28-29) so duplicate VARIANT defs from the merged map
 * collapse silently. Standalone components (parentSetNode === undefined)
 * collapse to the child's own defs only — no behavioral change.
 */
export function normalizeComponent(
  componentNode: FigmaComponentNode,
  parentSetKey: string | undefined,
  parentSetNode: FigmaComponentNode | undefined,
  componentKeyToName: Map<string, string>,
  tokenIdLookup: Map<string, string>,
  componentMeta: Record<string, FigmaComponentMeta>,
  log: Logger,
): { component: Component, issues: Omit<Issue, 'source'>[] } {
  const issues: Omit<Issue, 'source'>[] = []

  // D8.3-05 — Merge parent COMPONENT_SET's `componentPropertyDefinitions`
  // with the child component's own. Per RESEARCH §D8.3-05: in Figma's REST
  // shape, variant child COMPONENTs carry `componentPropertyDefinitions`
  // ONLY for VARIANT (axis) entries; the non-VARIANT defs (TEXT / BOOLEAN /
  // INSTANCE_SWAP) live exclusively on the parent COMPONENT_SET. Without
  // this merge, every variant child's `Component.props[]` is empty for the
  // non-VARIANT props (the 5 missing rows in smoketest button.mdx).
  //
  // The child's own defs intentionally win on collision (the spread order
  // below puts the child LAST). VARIANT entries common to both maps
  // collapse to the child's value, but `extractProps` skips VARIANT anyway
  // (props.ts:28-29), so this is a no-op for VARIANT and irrelevant for
  // the non-VARIANT props (which exist only on the parent).
  //
  // Standalone components (parentSetNode === undefined) collapse to the
  // child's own defs — the first spread becomes an empty object. The
  // `parentSetKey` argument is threaded through unchanged for the caller's
  // variant-grouping discriminator (Pitfall 5 / D4-09 step 6) — it is
  // intentionally not consumed here.
  void parentSetKey
  const mergedCpd: Record<string, FigmaPropertyDef> = {
    ...(parentSetNode?.componentPropertyDefinitions ?? {}),
    ...(componentNode.componentPropertyDefinitions ?? {}),
  }

  // Compose props (D4-09 step 5; D8.3-05 — merged defs threaded through).
  const props = extractProps(
    { ...componentNode, componentPropertyDefinitions: mergedCpd },
    componentKeyToName,
    issues,
  )

  // Compose slots (D4-14, D4-15, D4-16)
  const { slots, issues: slotIssues } = extractSlots(componentNode, componentKeyToName, log)
  for (const i of slotIssues) issues.push(i)

  // Compose tree (Phase 08.2 D-01 / D-06): the TreeNode walker classifies
  // the COMPONENT subtree per D-08 and stamps element names per D-09 / D-11.
  // extractTree must run BEFORE extractTokenRefs so Task 2.3's per-node
  // NodeTokenReference[] stamping has the tree shape to attach to.
  //
  // Phase 08.6 Plan 03 — 4th arg `tokenIdLookup` (D8.6-04) plumbs the
  // numeric variable-id → tokenName map into the walker so the new
  // 8-field NodeStyle producer can resolve `boundVariables.<field>.id`
  // on geometry fields (gap, padding, radius, borderWidth, size) via
  // Patterns F/G/H in `extractor/tree.ts`.
  const tree = extractTree(componentNode, componentKeyToName, tokenIdLookup, issues)

  // Compose tokensUsed (D4-17, D4-18, D4-19, D4-20). The flat
  // Component.tokensUsed[] roll-up is unchanged (3-tuple dedup with optional
  // nodeName per quick-260515-lzw); per D-10 / Pitfall 4 the walker ALSO
  // stamps NodeTokenReference[] onto matching TreeNode.tokens via the 4th
  // `tree` argument (single-writer principle — tokenRefs is the only
  // mutator of `tree.tokens`).
  const tokensUsed = extractTokenRefs(componentNode, tokenIdLookup, issues, tree)

  // Per Phase 08.2 D-01: standalone extractComposition (D8-04) is REMOVED.
  // The flat Component.composition: string[] field is no longer on the IR;
  // consumers derive it on demand by walking `tree` and collecting every
  // InstanceNode.componentName (D-32 — done at emit time in mdx/render.ts).

  // Description from metadata Record (Pitfall 4 + D4-22 verbatim)
  const description = componentMeta[componentNode.key]?.description
  const hasDescription = typeof description === 'string' && description.length > 0

  const component: Component = {
    id: componentNode.key,
    name: normalizeComponentName(componentNode.name),
    ...(hasDescription ? { description } : {}),
    source: {
      figmaKey: componentNode.key,
      figmaName: componentNode.name,
      nodeId: componentNode.id,
    },
    props,
    slots,
    tokensUsed,
    // D4-09 step 6: defaultNormalizer (Plan 09) replaces this with VariantMatrix
    // for COMPONENT_SET children via groupVariantsHelper.
    variants: null,
    notes: [],
    tree,
  }

  return { component, issues }
}
