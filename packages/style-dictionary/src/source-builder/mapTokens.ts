/**
 * mapTokens (D6-08 / D6-10) — Token IR → DTCG-shaped JSON tree per (collection, mode).
 *
 * Pure function:
 *   - No FS, no Date.now, no environment reads, no input mutation.
 *   - Returns one `MapTokensFile` per (collection, mode), `content` is a
 *     DTCG-shaped JSON object (`$value` / `$type` / optional `$description`).
 *   - Aliases resolved via Map<TokenVariable.id, TokenVariable.name>; the
 *     resolved DTCG ref uses dot-path syntax `{color.bg.primary}` (D6-10).
 *   - Orphaned aliases (ref not in lookup) emit an `error` Issue and write the
 *     raw `{ref}` as `$value`. SD's reference resolver then fails loudly at
 *     `buildAllPlatforms()` time — surfaced via D6-13 try/catch — preserving
 *     data integrity rather than silently producing broken CSS.
 *   - Determinism (D6-12 byte-identical gate): the input is already sorted by
 *     `stripForEmit` (collections by name, variables by name, modes by id);
 *     `insertAtDotPath` walks the dot-path in declaration order, so the
 *     resulting tree's key insertion order is deterministic across runs.
 *
 * DTCG `$type` mapping (lowercased per RESEARCH Open Questions 1-2 + DTCG
 * v2025.10):
 *   - `'COLOR'`   → `'color'`
 *   - `'FLOAT'`   → `'number'`
 *   - `'STRING'`  → `'string'`
 *   - `'BOOLEAN'` → `'boolean'`
 *
 * Phase 6 internal — not exported from the package barrel.
 */
import type { Issue, TokenValue, TokenVariable } from '@designspec/core'
import type { SerializableIr } from './strip.js'
import { error } from '@designspec/core'
import { sanitizeName } from './layout.js'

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

/**
 * Map TokenVariable.type to the DTCG $type token.
 *
 * Lowercase the IR type per RESEARCH Open Questions 1-2; SD silently ignores
 * unknown $type values, but the convention aligns with DTCG v2025.10 where
 * `'COLOR'` → `'color'`, `'FLOAT'` → `'number'`, etc.
 */
function dtcgTypeFor(type: TokenVariable['type']): string {
  switch (type) {
    case 'COLOR': return 'color'
    case 'FLOAT': return 'number'
    case 'STRING': return 'string'
    case 'BOOLEAN': return 'boolean'
  }
}

/**
 * Insert `leaf` at `dotPath` in `tree`, creating intermediate objects in
 * declaration-order. Mutates `tree` in place (caller owns it).
 *
 * Note: dot-path navigation uses string `.split('.')`. The IR's
 * `TokenVariable.name` is already a normalized dot-path (per D2-04 doc on
 * `TokenVariable.name`), so we don't escape dots.
 */
function insertAtDotPath(
  tree: Record<string, unknown>,
  dotPath: string,
  leaf: Record<string, unknown>,
): void {
  const parts = dotPath.split('.')
  let node: Record<string, unknown> = tree
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i]!
    if (typeof node[key] !== 'object' || node[key] === null) {
      node[key] = {}
    }
    node = node[key] as Record<string, unknown>
  }
  node[parts[parts.length - 1]!] = leaf
}

/**
 * Encode a single TokenValue into a DTCG leaf node `{ $value, $type }`.
 *
 * Pushes an `error` Issue (caller stamps `source: 'emitter'`) if the alias
 * `ref` cannot be resolved via `idToName`. The raw `{ref}` is written so SD's
 * reference resolver fails loudly downstream rather than silently producing
 * broken output.
 */
function encodeValue(
  value: TokenValue,
  $type: string,
  idToName: Map<string, string>,
  tokenName: string,
  issues: Array<Omit<Issue, 'source'>>,
): { $value: unknown, $type: string } {
  if (value.kind === 'literal') {
    return { $value: value.value, $type }
  }
  // alias
  const targetName = idToName.get(value.ref)
  if (targetName === undefined) {
    issues.push(error(
      `alias '${tokenName}' references unknown variable id '${value.ref}'; emitting raw ref`,
      { tokenName },
    ))
    return { $value: `{${value.ref}}`, $type }
  }
  return { $value: `{${targetName}}`, $type }
}

/**
 * mapTokens — convert a SerializableIr (output of `stripForEmit`) into a list
 * of DTCG-shaped JSON files, one per (collection, mode). See module-level
 * doc for full contract (purity, $type mapping, determinism).
 */
export function mapTokens(strippedIr: SerializableIr): MapTokensResult {
  // Phase 1: build TokenVariable.id → TokenVariable.name lookup across ALL
  // collections (cross-collection aliases must resolve correctly per D6-10).
  const idToName = new Map<string, string>()
  for (const collection of strippedIr.tokens) {
    for (const variable of collection.variables) {
      idToName.set(variable.id, variable.name)
    }
  }

  const files: MapTokensFile[] = []
  const issues: Array<Omit<Issue, 'source'>> = []

  // Phase 2: per (collection, mode), build the DTCG tree from sorted variables.
  // Both collections and variables are pre-sorted by `stripForEmit`; modes are
  // pre-sorted by id. The Cartesian iteration order therefore drives the
  // `files[]` insertion order deterministically.
  for (const collection of strippedIr.tokens) {
    for (const mode of collection.modes) {
      const tree: Record<string, unknown> = {}
      for (const variable of collection.variables) {
        const value = variable.values[mode.id]
        if (value === undefined) {
          // Variable doesn't define a value for this mode — silent skip
          // (sparse modes are valid IR; not an error per D2-04).
          continue
        }
        const $type = dtcgTypeFor(variable.type)
        const leaf: Record<string, unknown> = encodeValue(value, $type, idToName, variable.name, issues)
        if (variable.description !== undefined) {
          leaf.$description = variable.description
        }
        insertAtDotPath(tree, variable.name, leaf)
      }
      files.push({
        relativePath: `${sanitizeName(collection.name)}/${sanitizeName(mode.name)}.json`,
        content: tree,
      })
    }
  }

  return { files, issues }
}
