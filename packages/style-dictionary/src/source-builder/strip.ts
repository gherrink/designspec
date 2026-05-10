import type { Ir, TokenMode, TokenVariable } from '@designspec/core'

/**
 * RED stub for `stripForEmit` (Plan 06-02 Task 1).
 *
 * Typechecks cleanly; throws at runtime so the Task 1 (RED) test suite fails
 * by construction. Task 2 (GREEN) replaces this body with the real
 * SerializableIr-producing pre-pass per D6-09.
 *
 * Stub-pattern matches the Phase 4 / Phase 5 RED convention (e.g.
 * `packages/figma/src/normalizer/components.ts` at commit 900b8a4): the
 * monorepo's `pnpm -r typecheck` pre-commit hook stays green while the
 * failing tests still surface at `vitest` time.
 */

/** Source-IR shape post-strip (D6-09): drops pulledAt / fileName / designspecVersion. */
export interface SerializableIrSource {
  fileId: string
  fileVersion: string
}

/** Per-collection shape post-sort: variables sorted by name, modes sorted by id. */
export interface SerializableTokenCollection {
  id: string
  name: string
  modes: TokenMode[]
  variables: TokenVariable[]
}

/** SerializableIr: the pre-stripped view consumed by mapTokens (D6-09). */
export interface SerializableIr {
  source: SerializableIrSource
  tokens: SerializableTokenCollection[]
}

export function stripForEmit(_ir: Ir): SerializableIr {
  throw new Error('stripForEmit: not implemented (RED stub — Plan 06-02 Task 2 implements)')
}
