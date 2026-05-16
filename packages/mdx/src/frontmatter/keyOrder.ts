/**
 * keyOrderComparator — for yaml.stringify's `sortMapEntries` option (D5-05).
 *
 * Implements the four-group explicit order at the top level + each nested map,
 * with alphabetical fallback for any key not in the explicit table:
 *
 *   Top level:    designspec → component
 *   designspec.*: schemaVersion → source
 *   component.*:  name → variants → props → slots → tokensUsed → composition  (D8-07)
 *   prop.*:       name → kind → default → allowedComponents
 *   slot.*:       name → preferredComponents → hasDefaultContent → description  (D8-09)
 *   variant.*:    name → values → default  (D8-09)
 *   tokenRef.*:   property → tokenName
 *   source.*:     fileId → fileVersion → nodeId
 *
 * The comparator receives full Pair nodes from yaml v2 (Pitfall 1: pair.key is
 * a YAML Scalar with .value, not a plain string — accessor is defensive).
 *
 * Strategy: lookup the key in EVERY ranking table (top-level, designspec, component);
 * if found, use that rank. Two keys both in the same table compare by rank. One in
 * a table and the other not in any table: in-table wins. Neither in any table:
 * alphabetical.
 */
import type { Pair } from 'yaml'

const TOP_LEVEL_ORDER: Record<string, number> = {
  designspec: 0,
  component: 1,
}
const DESIGNSPEC_ORDER: Record<string, number> = {
  schemaVersion: 0,
  generator: 1,
  source: 2,
}
// D8.5-01: variants/props/slots/tokensUsed/composition no longer emitted in frontmatter; COMPONENT_ORDER ranks kept inert.
const COMPONENT_ORDER: Record<string, number> = {
  name: 0,
  variants: 1,
  props: 2,
  slots: 3,
  tokensUsed: 4,
  composition: 5,
}
// Prop-field ordering (matches docs/technical-spec.md:246-283 shape):
//   name → kind → default → allowedComponents
const PROP_FIELD_ORDER: Record<string, number> = {
  name: 0,
  kind: 1,
  default: 2,
  allowedComponents: 3,
}
// Slot-field ordering (D8-09 — reordered from Phase 5):
//   name → preferredComponents → hasDefaultContent → description
const SLOT_FIELD_ORDER: Record<string, number> = {
  name: 0,
  preferredComponents: 1,
  hasDefaultContent: 2,
  description: 3,
}
// Variant-axis ordering: name → values → default (D8-09)
const VARIANT_FIELD_ORDER: Record<string, number> = {
  name: 0,
  values: 1,
  default: 2,
}
// TokenRef-field ordering: property → tokenName
const TOKEN_FIELD_ORDER: Record<string, number> = {
  property: 0,
  tokenName: 1,
}
// Source-field ordering: fileId → fileVersion → nodeId
const SOURCE_FIELD_ORDER: Record<string, number> = {
  fileId: 0,
  fileVersion: 1,
  nodeId: 2,
}

const ALL_TABLES: Record<string, number>[] = [
  TOP_LEVEL_ORDER,
  DESIGNSPEC_ORDER,
  COMPONENT_ORDER,
  PROP_FIELD_ORDER,
  SLOT_FIELD_ORDER,
  VARIANT_FIELD_ORDER,
  TOKEN_FIELD_ORDER,
  SOURCE_FIELD_ORDER,
]

function pairKey(p: Pair): string {
  const k = p.key as unknown
  if (k && typeof k === 'object' && 'value' in (k as Record<string, unknown>)) {
    return String((k as { value: unknown }).value)
  }
  return String(k)
}

function rank(key: string): number | null {
  for (const tbl of ALL_TABLES) {
    if (key in tbl)
      return tbl[key]!
  }
  return null
}

export function keyOrderComparator(a: Pair, b: Pair): number {
  const ak = pairKey(a)
  const bk = pairKey(b)
  const ar = rank(ak)
  const br = rank(bk)

  // Both in some table: rank-by-rank (same nesting since yaml only sorts siblings).
  if (ar !== null && br !== null)
    return ar - br
  // Only one in a table: that one wins.
  if (ar !== null)
    return -1
  if (br !== null)
    return 1
  // Neither: alphabetical.
  return ak < bk ? -1 : ak > bk ? 1 : 0
}
