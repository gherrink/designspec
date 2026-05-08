import type { Component, Issue, Logger } from '@designspec/core'
import type { FigmaComponentMeta, FigmaComponentNode } from '../client/types.ts'

/**
 * RED stub for `normalizeComponent` (Plan 04-08).
 *
 * Typechecks cleanly; throws at runtime so the Task 1 (RED) test suite fails
 * by construction. Task 2 (GREEN) replaces this body with the real
 * composition of extractProps + extractSlots + extractTokenRefs.
 *
 * This stub-pattern matches Plan 04-07's RED convention (see 04-07-SUMMARY.md
 * decisions): typecheck-green RED keeps `pnpm -r typecheck` clean across the
 * monorepo while the failing tests still surface.
 */
export function normalizeComponent(
  _componentNode: FigmaComponentNode,
  _parentSetKey: string | undefined,
  _componentKeyToName: Map<string, string>,
  _tokenIdLookup: Map<string, string>,
  _componentMeta: Record<string, FigmaComponentMeta>,
  _log: Logger,
): { component: Component, issues: Omit<Issue, 'source'>[] } {
  throw new Error('normalizeComponent: not implemented (RED stub — Plan 04-08 Task 2 implements)')
}
