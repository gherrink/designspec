/**
 * Delimiter round-trip splice (D5-08).
 *
 * `spliceReference(existing, freshReferenceBlock, componentName)` returns
 *   - `{ result: <new file content>, issues: [] }` when a single delimiter pair is replaced cleanly.
 *   - `{ result: <new file content>, issues: [warn(multiple...)] }` when 2+ pairs are collapsed to the outermost.
 *   - `{ result: null, issues: [warn(missing...)] }` when no end delimiter (or no markers) — refuse to overwrite.
 *   - `{ result: <new file content>, issues: [] }` when the user moved markers — supported pattern, no warn.
 *
 * Edge case 4 (description contains literal delimiter) is detected in compose.ts,
 * NOT here — this function only knows about the existingFile string.
 *
 * Greedy/lazy: lazy pattern for the normal single-pair case; greedy pattern for
 * the multi-pair collapse. Lazy on a multi-pair input would replace only the
 * FIRST pair, leaving residual `<!-- designspec:reference:start -->...end -->`
 * delimiters in the output (Pitfall 2).
 *
 * Returned issues are `Omit<Issue, 'source'>` — the emitter stamps `source: 'emitter'`.
 */
import type { Issue } from '@designspec/core'
import { warn } from '@designspec/core'

export const DELIMITER_START = '<!-- designspec:reference:start -->'
export const DELIMITER_END = '<!-- designspec:reference:end -->'

export const SINGLE_PAIR_PATTERN
  = /<!-- designspec:reference:start -->[\s\S]*?<!-- designspec:reference:end -->/

export const MULTI_PAIR_PATTERN
  = /<!-- designspec:reference:start -->[\s\S]*<!-- designspec:reference:end -->/

const startCount = (s: string): number => (s.match(/<!-- designspec:reference:start -->/g) ?? []).length
const endCount = (s: string): number => (s.match(/<!-- designspec:reference:end -->/g) ?? []).length

export interface SpliceResult {
  result: string | null
  issues: Array<Omit<Issue, 'source'>>
}

export function spliceReference(
  existing: string,
  freshReferenceBlock: string,
  componentName: string,
): SpliceResult {
  const starts = startCount(existing)
  const ends = endCount(existing)

  // Edge 1 / Test 7: missing end (or no markers) → refuse-to-overwrite.
  if (starts === 0 || ends === 0 || ends < starts) {
    return {
      result: null,
      issues: [warn(
        `reference end-delimiter missing in ${componentName}.mdx; refusing to overwrite to preserve user content`,
        { componentName },
      )],
    }
  }

  // Edge 2: multiple pairs → collapse outermost using GREEDY pattern.
  if (starts > 1 || ends > 1) {
    return {
      result: existing.replace(MULTI_PAIR_PATTERN, freshReferenceBlock),
      issues: [warn(
        `multiple reference delimiters found in ${componentName}.mdx; collapsing to outermost pair`,
        { componentName },
      )],
    }
  }

  // Normal case (and edge 3 — user moved markers — same handling): single pair, lazy replace.
  return {
    result: existing.replace(SINGLE_PAIR_PATTERN, freshReferenceBlock),
    issues: [],
  }
}
