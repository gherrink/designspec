/**
 * keyOrderComparator — for yaml.stringify's `sortMapEntries` option (D5-05).
 *
 * Implements the four-group explicit order at the top level + each nested map,
 * with alphabetical fallback for any key not in the explicit table:
 *
 *   Top level:    designspec → component
 *   designspec.*: schemaVersion → source
 *   component.*:  name → variants → props → slots → tokensUsed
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
  source: 1,
}
const COMPONENT_ORDER: Record<string, number> = {
  name: 0,
  variants: 1,
  props: 2,
  slots: 3,
  tokensUsed: 4,
}

const ALL_TABLES: Record<string, number>[] = [TOP_LEVEL_ORDER, DESIGNSPEC_ORDER, COMPONENT_ORDER]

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
