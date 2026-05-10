/**
 * mapTokens (D6-08 / D6-10) — Token IR → DTCG-shaped JSON tree per (collection, mode).
 *
 * RED STUB (Plan 06-04 Task 1): this stub satisfies the workspace typecheck
 * (cross-package `tsc --noEmit` runs as a pre-commit hook; an absent module
 * would block the RED commit). The implementation lands in Plan 06-04 Task 2
 * (GREEN gate) and turns every mapTokens.test.ts assertion green.
 *
 * Contract sketch (final shape lives here in Task 2):
 *   - Pure function: no FS, no Date.now, no env reads, no input mutation.
 *   - Returns one file per (collection, mode); content is DTCG-shaped JSON.
 *   - Aliases resolved via Map<TokenVariable.id, TokenVariable.name> → dot-path.
 *   - Orphan aliases emit error Issue and write the raw {ref} as $value.
 */
import type { Issue } from '@designspec/core'
import type { SerializableIr } from './strip.js'

export interface MapTokensFile {
  /** Relative path under <sourceDir>; matches LayoutEntry.relativePath. */
  relativePath: string
  /** DTCG-shaped JSON tree; serialized via JSON.stringify by the emitter. */
  content: Record<string, unknown>
}

export interface MapTokensResult {
  files: MapTokensFile[]
  issues: Array<Omit<Issue, 'source'>>
}

export function mapTokens(_strippedIr: SerializableIr): MapTokensResult {
  // RED stub — intentional no-op. GREEN gate replaces the whole body.
  return { files: [], issues: [] }
}
