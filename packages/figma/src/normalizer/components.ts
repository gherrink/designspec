import type { Component, Issue, Logger } from '@designspec/core'
import type { FigmaComponentMeta, FigmaComponentNode } from '../client/types.ts'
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
 * The `parentSetKey` argument is accepted but unused at this layer — passed
 * through to defaultNormalizer for variant-grouping discrimination (D4-09
 * step 6).
 */
export function normalizeComponent(
  componentNode: FigmaComponentNode,
  _parentSetKey: string | undefined,
  componentKeyToName: Map<string, string>,
  tokenIdLookup: Map<string, string>,
  componentMeta: Record<string, FigmaComponentMeta>,
  log: Logger,
): { component: Component, issues: Omit<Issue, 'source'>[] } {
  const issues: Omit<Issue, 'source'>[] = []

  // Compose props (D4-09 step 5)
  const props = extractProps(componentNode, componentKeyToName, issues)

  // Compose slots (D4-14, D4-15, D4-16)
  const { slots, issues: slotIssues } = extractSlots(componentNode, componentKeyToName, log)
  for (const i of slotIssues) issues.push(i)

  // Compose tokensUsed (D4-17, D4-18, D4-19, D4-20)
  const tokensUsed = extractTokenRefs(componentNode, tokenIdLookup, issues)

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
  }

  return { component, issues }
}
