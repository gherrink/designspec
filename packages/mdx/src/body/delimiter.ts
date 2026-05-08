/**
 * Delimiter round-trip splice (D5-08).
 * STUB — implementation follows in GREEN commit.
 */
import type { Issue } from '@designspec/core'

export const DELIMITER_START = '<!-- designspec:reference:start -->'
export const DELIMITER_END = '<!-- designspec:reference:end -->'

export const SINGLE_PAIR_PATTERN
  = /<!-- designspec:reference:start -->[\s\S]*?<!-- designspec:reference:end -->/

export const MULTI_PAIR_PATTERN
  = /<!-- designspec:reference:start -->[\s\S]*<!-- designspec:reference:end -->/

export interface SpliceResult {
  result: string | null
  issues: Array<Omit<Issue, 'source'>>
}

export function spliceReference(
  _existing: string,
  _freshReferenceBlock: string,
  _componentName: string,
): SpliceResult {
  void _existing
  void _freshReferenceBlock
  void _componentName
  throw new Error('Not implemented')
}
