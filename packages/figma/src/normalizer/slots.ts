import type { Issue, Logger, Slot } from '@designspec/core'
import type { FigmaNodeBase, FigmaPropertyDef } from '../client/types.ts'
import { info, warn } from '@designspec/core'
import { sanitizeSlotName } from './names.js'

/**
 * Map SLOT-typed `componentPropertyDefinitions` to `Slot[]` (D4-14, D4-15,
 * D4-16; Pitfalls 6, 7).
 *
 * Returns `{ slots, issues }`. Callers (Plan 08's component normalizer) stamp
 * `source: 'source'` per D4-29.
 *
 * Per D4-15: a component with zero SLOT entries returns `slots: []` + a
 * `log.debug(...)` trace — NOT a `warn`. Empty slots is a legitimate state.
 *
 * Per D4-16:
 *   - Sanitize trailing `#N:M` from the property name.
 *   - Read `description` from `def.description`.
 *   - Resolve `preferredValues` against `componentKeyToName` (Pitfall 7 — keys);
 *     out-of-scope keys drop + `warn(message, { componentName, slotName })`.
 *   - Locate the SlotNode child in the component's tree (`children.find(c =>
 *     c.type === 'SLOT' && sanitized(c.name) === slotName)`).
 *   - `hasDefaultContent = (slotNode?.children?.length ?? 0) > 0`.
 *   - `nodeId = slotNode?.id` (omitted via conditional spread when not found;
 *     emit `info` Issue per D4-16).
 *
 * Per Pitfall 6: dedup post-sanitize. If two slot definitions resolve to the
 * same name, append `2`, `3`, … to subsequent collisions and `warn` with the
 * raw Figma key for traceability.
 */
export function extractSlots(
  node: { name?: string, componentPropertyDefinitions?: Record<string, FigmaPropertyDef>, children?: FigmaNodeBase[] },
  componentKeyToName: Map<string, string>,
  log: Logger,
): { slots: Slot[], issues: Omit<Issue, 'source'>[] } {
  const cpd = node.componentPropertyDefinitions ?? {}
  const slotEntries = Object.entries(cpd).filter(([, def]) => def.type === 'SLOT')

  if (slotEntries.length === 0) {
    log.debug(`component '${node.name ?? '<unknown>'}' has no SLOT-typed properties; emitting empty slots[]`)
    return { slots: [], issues: [] }
  }

  const issues: Omit<Issue, 'source'>[] = []
  const slots: Slot[] = []
  // WR-03: track FINAL emitted names so dedup re-checks against already-
  // emitted suffix variants. The previous Map<base, count> indexed only the
  // base name — three slots with raw keys `content#0:1`, `content#0:2`,
  // `content2` would emit two slots both named `content2`.
  const finalNames = new Set<string>()

  for (const [rawName, def] of slotEntries) {
    const baseName = sanitizeSlotName(rawName)

    // WR-03: Pitfall 6 — dedup post-suffix-strip. Increment until we find a
    // suffix that does not collide with any prior FINAL name (not just the
    // base). Skips suffix `1` per established convention (first dup → `…2`).
    let slotName = baseName
    if (finalNames.has(baseName)) {
      let i = 2
      while (finalNames.has(`${baseName}${i}`)) i++
      const dedupedName = `${baseName}${i}`
      issues.push(warn(
        `slot '${baseName}' on '${node.name ?? '<unknown>'}' has duplicate name after suffix-strip; renamed to '${dedupedName}' (raw key='${rawName}')`,
        { componentName: node.name, slotName: dedupedName },
      ))
      slotName = dedupedName
    }
    finalNames.add(slotName)

    // Resolve preferredValues (Pitfall 7 — keys, not ids)
    const preferredComponents: string[] = []
    for (const pv of def.preferredValues ?? []) {
      const resolved = componentKeyToName.get(pv.key)
      if (resolved) {
        preferredComponents.push(resolved)
      }
      else {
        issues.push(warn(
          `slot '${slotName}' on '${node.name ?? '<unknown>'}' references out-of-scope component (key=${pv.key})`,
          { componentName: node.name, slotName },
        ))
      }
    }

    // WR-04: Find SlotNode child by the PRE-dedup base name. Figma's
    // SlotNode child in the document tree is named after the original
    // slot (the `#0:N` disambiguator only attaches to the property key in
    // `componentPropertyDefinitions`, not the visible SlotNode's `name`).
    // Looking up by the post-dedup `slotName` would always miss for the
    // second-and-later duplicates, leaving them with `hasDefaultContent:
    // false`, no `nodeId`, and a spurious "SlotNode child not found" info.
    const slotNode = findSlotNode(node.children ?? [], baseName)
    let hasDefaultContent = false
    let nodeIdField: { nodeId?: string } = {}
    if (slotNode) {
      hasDefaultContent = Array.isArray(slotNode.children) && slotNode.children.length > 0
      nodeIdField = { nodeId: slotNode.id }
    }
    else {
      issues.push(info(
        `slot '${slotName}' on '${node.name ?? '<unknown>'}': SlotNode child not found in main component tree; nodeId omitted`,
        { componentName: node.name, slotName },
      ))
    }

    const description = def.description
    const slot: Slot = {
      name: slotName,
      ...(description ? { description } : {}),
      preferredComponents,
      hasDefaultContent,
      ...nodeIdField,
    }
    slots.push(slot)
  }

  return { slots, issues }
}

/**
 * Locate a SlotNode child by sanitized name. Searches direct children only
 * (Figma's SlotNode appears as a direct child of the COMPONENT).
 */
function findSlotNode(children: FigmaNodeBase[], slotName: string): FigmaNodeBase | undefined {
  for (const child of children) {
    if (child.type !== 'SLOT')
      continue
    if (sanitizeSlotName(child.name) === slotName)
      return child
  }
  return undefined
}
