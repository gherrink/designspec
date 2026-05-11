/**
 * groupTokens — pure helper that partitions a `TokenReference[]` into the
 * six-bucket label table from ADR-0008 § Token grouping (D8-27 / D8-28).
 *
 * Groups (fixed iteration order — D8-27 / RESEARCH.md Pitfall 3):
 *   Color → Spacing → Typography → Border → Effect → Other
 *
 * Group derivation:
 *   `tokenName.split('.')[0].toLowerCase()` is looked up in a static dispatch
 *   table. Unknown first-segments fall through to `Other`.
 *
 *     color | colour            → Color
 *     spacing | space           → Spacing
 *     typography | font | text  → Typography
 *     radius | border           → Border
 *     shadow | effect           → Effect
 *     (else)                    → Other
 *
 * Within each group, references are sorted ASCII-strict by `property`
 * (matches stripForEmit's tuple-sort precedent — D5-10 determinism).
 *
 * Empty groups are NOT inserted into the returned Map — consumers iterate
 * `map.entries()` without empty-check.
 *
 * The returned Map's iteration order is driven by the static GROUP_ORDER
 * array, NOT by token input order. This is the canonical mitigation for
 * RESEARCH.md Pitfall 3 (Map insertion-order trap).
 *
 * Token grouping is presentation-only (D8-28). The IR's `Component.tokensUsed`
 * shape is unchanged — no group label is persisted.
 *
 * Purity contract (D5-10 / D8-43): no FS, no time reads, no env reads, no
 * logging. Pure function of inputs; input array is not mutated.
 *
 * Module is INTERNAL — not re-exported from `src/index.ts` (D8-46).
 */
import type { TokenReference } from '@designspec/core'

export type GroupLabel = 'Color' | 'Spacing' | 'Typography' | 'Border' | 'Effect' | 'Other'

/** Fixed iteration order driving the returned Map's insertion sequence (D8-27 / Pitfall 3). */

const GROUP_ORDER: readonly GroupLabel[] = ['Color', 'Spacing', 'Typography', 'Border', 'Effect', 'Other']

/** Static first-segment dispatch table (lowercased) per D8-27. */
const FIRST_SEGMENT_TO_GROUP: Readonly<Record<string, GroupLabel>> = {
  color: 'Color',
  colour: 'Color',
  spacing: 'Spacing',
  space: 'Spacing',
  typography: 'Typography',
  font: 'Typography',
  text: 'Typography',
  radius: 'Border',
  border: 'Border',
  shadow: 'Effect',
  effect: 'Effect',
}

const cmpStr = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

function classify(tokenName: string): GroupLabel {
  const firstSegment = tokenName.split('.')[0]?.toLowerCase() ?? ''
  return FIRST_SEGMENT_TO_GROUP[firstSegment] ?? 'Other'
}

export function groupTokens(
  tokensUsed: readonly TokenReference[],
): Map<GroupLabel, TokenReference[]> {
  // Bucket-partition pass — does NOT mutate the input array.
  const buckets: Record<GroupLabel, TokenReference[]> = {
    Color: [],
    Spacing: [],
    Typography: [],
    Border: [],
    Effect: [],
    Other: [],
  }
  for (const token of tokensUsed) {
    buckets[classify(token.tokenName)].push(token)
  }

  // Build the returned Map by iterating the FIXED GROUP_ORDER — this is
  // what gives the Map its deterministic insertion order regardless of how
  // tokens arrived in `tokensUsed` (Pitfall 3 mitigation).
  const result = new Map<GroupLabel, TokenReference[]>()
  for (const label of GROUP_ORDER) {
    const refs = buckets[label]
    if (refs.length === 0)
      continue
    // ASCII-strict within-group sort by property (stripForEmit cmpStr precedent).
    refs.sort((a, b) => cmpStr(a.property, b.property))
    result.set(label, refs)
  }
  return result
}
