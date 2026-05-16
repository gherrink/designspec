import type { Issue, Prop } from '@designspec/core'
import type { FigmaPropertyDef } from '../client/types.ts'
import { warn } from '@designspec/core'

/**
 * Map `componentPropertyDefinitions` to `Prop[]` (D4-09 step 5).
 *
 * Per D4-09 step 6: VARIANT entries are SKIPPED (they feed `VariantMatrix` in
 * Plan 09's defaultNormalizer). Per D4-14: SLOT entries are also skipped here
 * — `extractSlots` (slots.ts) produces `Slot[]` separately.
 *
 * INSTANCE_SWAP `preferredValues` resolve via `componentKeyToName` (Pitfall 7
 * — keys, not ids). Out-of-scope keys drop + `warn` Issue.
 *
 * Per D4-29: returns issues as `Omit<Issue, 'source'>[]` mutations on the
 * caller-supplied `issues` array (matches the analog `groupVariants.ts` style
 * where the helper accumulates into a passed-in array). Caller stamps source.
 */
export function extractProps(
  node: { name?: string, componentPropertyDefinitions?: Record<string, FigmaPropertyDef> },
  componentKeyToName: Map<string, string>,
  issues: Omit<Issue, 'source'>[],
): Prop[] {
  const cpd = node.componentPropertyDefinitions ?? {}
  const props: Prop[] = []

  for (const [name, def] of Object.entries(cpd)) {
    if (def.type === 'VARIANT')
      continue // D4-09 step 6 — feeds VariantMatrix, not Prop[]
    if (def.type === 'SLOT')
      continue // D4-14 — extractSlots handles SLOT separately

    if (def.type === 'BOOLEAN') {
      props.push({ kind: 'boolean', name, default: Boolean(def.defaultValue ?? false) })
      continue
    }
    if (def.type === 'TEXT') {
      const dv = def.defaultValue
      if (dv !== undefined && dv !== null) {
        props.push({ kind: 'text', name, default: String(dv) })
      }
      else {
        props.push({ kind: 'text', name })
      }
      continue
    }
    if (def.type === 'INSTANCE_SWAP') {
      const allowed: string[] = []
      for (const pv of def.preferredValues ?? []) {
        const resolved = componentKeyToName.get(pv.key)
        if (resolved) {
          allowed.push(resolved)
        }
        else {
          issues.push(warn(
            `prop '${name}' on '${node.name ?? '<unknown>'}' references out-of-scope component (key=${pv.key})`,
            { componentName: node.name },
          ))
        }
      }
      // D8.4-08 — project `defaultValue` (a Figma node-id string like "38:4")
      // through the same `componentKeyToName` Map. Defensive coercion: only
      // honour string defaultValues with length > 0 (FigmaPropertyDef.defaultValue
      // typed `boolean | string | number | undefined`). On lookup miss or
      // malformed input: omit `default:` (mirrors the TEXT branch). NO new
      // Issue category — the existing `preferredValues` warn above already
      // covers same-component miss noise (D8.4-08 explicit).
      const resolvedDefault
        = typeof def.defaultValue === 'string' && def.defaultValue.length > 0
          ? componentKeyToName.get(def.defaultValue)
          : undefined
      props.push({
        kind: 'instanceSwap',
        name,
        ...(resolvedDefault !== undefined ? { default: resolvedDefault } : {}),
        allowedComponents: allowed,
      })
      continue
    }
    // Unknown type — silently skip (defensive; OpenAPI may add new types — T-04-06-01).
  }

  return props
}
