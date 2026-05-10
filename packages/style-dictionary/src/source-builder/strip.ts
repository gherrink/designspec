/**
 * Minimal stub for cross-Wave-1 dependency: 06-03 (layout.ts) requires the
 * `SerializableIr` type defined by 06-02 (strip.ts). 06-02 runs in parallel
 * in another worktree; when its branch merges, this stub will be replaced
 * by the full `stripForEmit` implementation.
 *
 * Per the 06-02 PLAN, the `SerializableIr` shape consumed downstream is:
 *   { source: { fileId, fileVersion }, tokens: SerializableTokenCollection[] }
 *
 * This stub exports ONLY the type surface 06-03 consumes. The real
 * `stripForEmit` function and the `SerializableTokenCollection` interface
 * land with 06-02.
 *
 * NOTE: this file is committed as a Rule-3 deviation (auto-fix blocking
 * issue: parallel-wave dependency unmet in this worktree). The orchestrator
 * merge step will resolve any conflicts toward 06-02's full implementation.
 */
import type { TokenMode, TokenVariable } from '@designspec/core'

export interface SerializableIrSource {
  fileId: string
  fileVersion: string
}

export interface SerializableTokenCollection {
  id: string
  name: string
  modes: TokenMode[]
  variables: TokenVariable[]
}

export interface SerializableIr {
  source: SerializableIrSource
  tokens: SerializableTokenCollection[]
}
