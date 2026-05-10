/**
 * Manifest helper primitives (Phase 7 Plan 04 D7-23 + D7-24).
 *
 * - `stableStringify` — ~50 LOC stable JSON serializer (sorts object keys
 *   lexicographically, preserves array order). Per RESEARCH § Pattern 5 and the
 *   Phase 4-6 minimal-dep precedent: no `safe-stable-stringify` dep needed.
 * - `shortHash` — sha256-prefix-16 over `stableStringify(value)`. Sufficient
 *   collision resistance for v1 scale (≤200 components per REQ-non-functional).
 * - `hashComponent` / `hashToken` — entity-specific projections that strip the
 *   matching key (`id`) and other transient fields before hashing. The
 *   `id`-stripped hash is what `diffById` compares to detect "modified".
 * - `diffById` — 4-bucket diff per D7-24 + Backlog G8: renamed-AND-modified
 *   appears in `renamed` ONLY (renames are the higher-information signal).
 */
import { createHash } from 'node:crypto'

/**
 * Stable JSON serializer.
 *
 * Contract:
 *   - Sorts object keys lexicographically at every level.
 *   - Preserves array order (arrays are positionally significant).
 *   - Primitives use `JSON.stringify` (so strings get standard escapes).
 *   - `null` and `undefined` both serialize to `'null'` (acceptable for hash
 *     purposes — IR fields are JSON-serializable, no `undefined` round-trips
 *     through `last-pull.json`).
 *
 * Per D7-23 + RESEARCH § Pattern 5: ~50 LOC; no third-party serializer dep.
 */
export function stableStringify(value: unknown): string {
  if (value === null || value === undefined)
    return 'null'
  const t = typeof value
  if (t === 'number' || t === 'boolean' || t === 'string')
    return JSON.stringify(value)
  if (Array.isArray(value)) {
    return `[${(value as unknown[]).map(stableStringify).join(',')}]`
  }
  if (t === 'object') {
    const obj = value as Record<string, unknown>
    const keys = Object.keys(obj).sort()
    return `{${keys.map(k => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`
  }
  // function / symbol / bigint → 'null' for hash purposes (not expected in IR).
  return 'null'
}

/**
 * 16-hex-char (8-byte) sha256 prefix.
 *
 * Per D7-23: collision resistance is sufficient for ≤200 components and ≤500
 * tokens (REQ-non-functional/scale). Uses `node:crypto` — no third-party dep.
 */
export function shortHash(value: unknown): string {
  return createHash('sha256').update(stableStringify(value)).digest('hex').slice(0, 16)
}

/**
 * Hash a `Component` minus the matching key (`id`) and minus the transient
 * `source.nodeId` (changes when a designer moves the component without
 * semantic change). All other fields — including `source.figmaKey`,
 * `source.figmaName`, props, slots, variants, tokensUsed, notes — feed the
 * hash. Per D7-23.
 */
export function hashComponent(
  component: { id: string, source?: Record<string, unknown> } & Record<string, unknown>,
): string {
  const { id: _id, source, ...rest } = component
  const sourceForHash = source !== undefined
    ? Object.fromEntries(Object.entries(source).filter(([k]) => k !== 'nodeId'))
    : undefined
  const projected = sourceForHash !== undefined ? { ...rest, source: sourceForHash } : rest
  return shortHash(projected)
}

/**
 * Hash a `TokenVariable` minus the matching key (`id`). All other fields —
 * `name`, `type`, all `values` per mode (literal + alias refs), `description` —
 * feed the hash. Per D7-23.
 */
export function hashToken(
  token: { id: string } & Record<string, unknown>,
): string {
  const { id: _id, ...rest } = token
  return shortHash(rest)
}

/**
 * Per-entity record indexed for diffing.
 *
 * - `id`: stable identity (Component.id, TokenVariable.id) — the bucket-
 *   assignment key.
 * - `name`: human-facing label printed in the manifest's bucket lists.
 * - `hash`: `hashComponent` / `hashToken` output — the modified-detection key.
 */
export interface IndexedItem {
  id: string
  name: string
  hash: string
}

/**
 * 4-bucket diff result per D7-24 + Backlog G8.
 *
 * `renamed` lists `{from, to}` pairs (paired source→destination). `added`,
 * `removed`, `modified` list current-side names directly (or previous-side
 * names for `removed`).
 */
export interface DiffBuckets {
  added: string[]
  removed: string[]
  renamed: Array<{ from: string, to: string }>
  modified: string[]
}

/**
 * Compute the 4-bucket diff between two indexed lists keyed by `id`.
 *
 * Bucket assignment rules (per D7-24 + Backlog G8):
 *   - id only in curr               → `added`
 *   - id only in prev               → `removed`
 *   - id in both, names differ      → `renamed` (regardless of hash difference)
 *   - id in both, names same, hash differs → `modified`
 *   - id in both, names same, hash same    → no bucket
 *
 * Renamed-AND-modified (id same, name differs, hash also differs) appears in
 * `renamed` ONLY — renames carry strictly more information than "the content
 * changed", and downstream AI agents need the rename pairing first.
 */
export function diffById(prev: IndexedItem[], curr: IndexedItem[]): DiffBuckets {
  const prevById = new Map(prev.map(p => [p.id, p]))
  const currById = new Map(curr.map(c => [c.id, c]))
  const added: string[] = []
  const removed: string[] = []
  const renamed: Array<{ from: string, to: string }> = []
  const modified: string[] = []

  for (const [id, currItem] of currById) {
    const prevItem = prevById.get(id)
    if (!prevItem) {
      added.push(currItem.name)
    }
    else if (prevItem.name !== currItem.name) {
      // Renamed (regardless of hash difference per D7-24 + Backlog G8).
      renamed.push({ from: prevItem.name, to: currItem.name })
    }
    else if (prevItem.hash !== currItem.hash) {
      modified.push(currItem.name)
    }
    // else: same id + same name + same hash → no bucket (no-op)
  }
  for (const [id, prevItem] of prevById) {
    if (!currById.has(id))
      removed.push(prevItem.name)
  }
  return { added, removed, renamed, modified }
}
