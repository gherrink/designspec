import type { Issue, Logger, Slot } from '@designspec/core'
import type { FigmaNodeBase, FigmaPropertyDef } from '../client/types.ts'

/**
 * RED stub — implementation lands in Task 2 GREEN.
 */
export function extractSlots(
  _node: { name?: string, componentPropertyDefinitions?: Record<string, FigmaPropertyDef>, children?: FigmaNodeBase[] },
  _componentKeyToName: Map<string, string>,
  _log: Logger,
): { slots: Slot[], issues: Omit<Issue, 'source'>[] } {
  throw new Error('extractSlots not yet implemented (RED)')
}
