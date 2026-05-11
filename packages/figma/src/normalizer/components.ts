import type { Component, Issue, Logger } from '@designspec/core'
import type { FigmaComponentMeta, FigmaComponentNode, FigmaNodeBase } from '../client/types.ts'
import { warn } from '@designspec/core'
import { collectInstanceDescendants } from '../extractor/components.js'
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

  // Compose composition (D8-04): walk INSTANCE descendants, resolve via
  // componentKeyToName, dedup by name, sort alphabetical. Slot-boundary stop
  // is enforced inside collectInstanceDescendants. Unresolved keys emit a
  // warn Issue (out-of-scope reference) — the figma adapter boundary stamps
  // source: 'source' per D4-29.
  const composition = extractComposition(componentNode, componentKeyToName, issues)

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
    composition,
  }

  return { component, issues }
}

/**
 * Read componentKey / componentId off an INSTANCE-typed FigmaNodeBase. The
 * Figma REST API ships both fields on INSTANCE nodes but `FigmaNodeBase` only
 * declares the universal fields (D4-04 — minimal type surface). Cast through
 * unknown to read the instance-specific fields without polluting the base
 * type. `componentKey` is the cross-file-stable lookup key (Pitfall 7);
 * `componentId` is the in-file numeric node id (fallback).
 */
function readInstanceKey(node: FigmaNodeBase): string | undefined {
  const raw = node as unknown as { componentKey?: unknown, componentId?: unknown }
  if (typeof raw.componentKey === 'string')
    return raw.componentKey
  if (typeof raw.componentId === 'string')
    return raw.componentId
  return undefined
}

/**
 * Resolve INSTANCE descendants → composition names list (D8-04).
 *
 *  - Walk via `collectInstanceDescendants` (slot-boundary stop enforced).
 *  - Resolve each instance's componentKey via `componentKeyToName.get(...)`.
 *  - Out-of-scope keys → push a warn Issue (no `source` stamp — caller stamps).
 *  - Dedup by name (Set).
 *  - Sort alphabetical (ASCII lexicographic, matching `stripForEmit` precedent).
 */
function extractComposition(
  componentNode: FigmaComponentNode,
  componentKeyToName: Map<string, string>,
  issues: Omit<Issue, 'source'>[],
): string[] {
  const instances = collectInstanceDescendants(componentNode)
  const names = new Set<string>()
  for (const instance of instances) {
    const key = readInstanceKey(instance)
    if (key === undefined) {
      // No componentKey/Id at all — silently skip (extremely defensive — the
      // Figma REST API is contractually obligated to provide one on INSTANCE).
      continue
    }
    const resolved = componentKeyToName.get(key)
    if (resolved) {
      names.add(resolved)
    }
    else {
      issues.push(warn(
        `component '${componentNode.name}' references out-of-scope sub-component (key=${key})`,
        { componentName: componentNode.name },
      ))
    }
  }
  return [...names].sort()
}
