import type { Issue } from '@designspec/core'
import type { SerializableIr } from './strip.js'

/**
 * RED stub for source-builder/layout (Plan 06-03 Task 1).
 *
 * Typechecks cleanly; throws at runtime so the Task 1 (RED) test suite fails
 * by construction. Task 2 (GREEN) replaces these bodies with the real
 * sanitization, collision detection, and layout-derivation logic per D6-07
 * and D6-11.
 *
 * Stub-pattern matches the Phase 4 / Phase 5 / Phase 6 (06-02) RED convention:
 * the monorepo's `pnpm -r typecheck` pre-commit hook stays green while the
 * failing tests surface at vitest time.
 */

export interface LayoutEntry {
  collectionName: string
  modeName: string
  collectionId: string
  modeId: string
  /** Relative path under <sourceDir>; e.g. "color/Light.json". POSIX-style. */
  relativePath: string
}

export interface LayoutResult {
  entries: LayoutEntry[]
  /** Issues raised during layout derivation. Caller stamps `source: 'emitter'`. */
  issues: Array<Omit<Issue, 'source'>>
}

export function sanitizeName(_name: string): string {
  throw new Error('sanitizeName: not implemented (RED stub — Plan 06-03 Task 2 implements)')
}

export function detectCollectionCollisions(_names: string[]): Map<string, string[]> {
  throw new Error('detectCollectionCollisions: not implemented (RED stub — Plan 06-03 Task 2 implements)')
}

export function layoutFor(_strippedIr: SerializableIr): LayoutResult {
  throw new Error('layoutFor: not implemented (RED stub — Plan 06-03 Task 2 implements)')
}
