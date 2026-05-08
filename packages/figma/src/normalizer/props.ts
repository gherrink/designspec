import type { Issue, Prop } from '@designspec/core'
import type { FigmaPropertyDef } from '../client/types.ts'

/**
 * RED stub — implementation lands in Task 2 GREEN.
 */
export function extractProps(
  _node: { name?: string, componentPropertyDefinitions?: Record<string, FigmaPropertyDef> },
  _componentKeyToName: Map<string, string>,
  _issues: Omit<Issue, 'source'>[],
): Prop[] {
  throw new Error('extractProps not yet implemented (RED)')
}
