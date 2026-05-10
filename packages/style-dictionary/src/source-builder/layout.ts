/**
 * Source-builder layout utilities (D6-07, D6-11).
 *
 * Pure functions — no FS, no Date.now, no environment reads. Consumed by the
 * source-builder pipeline (Plan 06-04) before any SD source JSON is written.
 *
 * Phase 5 analog: packages/mdx/src/writer/kebab.ts (sanitization) +
 * packages/mdx/src/emitter.ts (collision detection). Phase 6 differs in two
 * key ways:
 *   - NO case-folding (preserves Figma's `Light`/`Dark` casing per D6-07).
 *   - Operates on collection + mode names separately (the layout joins them
 *     with `/` to form `<collection>/<mode>.json`).
 */
import type { Issue } from '@designspec/core'
import type { SerializableIr } from './strip.js'
import { error } from '@designspec/core'

export interface LayoutEntry {
  collectionName: string
  modeName: string
  collectionId: string
  modeId: string
  /** Relative path under <sourceDir>; e.g. "color/Light.json". POSIX-style separator. */
  relativePath: string
}

export interface LayoutResult {
  entries: LayoutEntry[]
  /** Issues raised during layout derivation. Caller stamps `source: 'emitter'`. */
  issues: Array<Omit<Issue, 'source'>>
}

/**
 * sanitizeName (D6-07 / D6-11) — replace `[\W_]+` with '-' (NO case-folding;
 * preserves Figma's mode-name casing per D6-07), collapse consecutive hyphens,
 * trim leading/trailing hyphens.
 *
 * Returns '' for inputs that become entirely empty after sanitization
 * (e.g. '___'). Callers MUST treat empty as a "non-renderable name" error.
 */
export function sanitizeName(name: string): string {
  return name
    .replace(/[\W_]+/g, '-') // any non-word OR underscore → hyphen
    .replace(/-{2,}/g, '-') // collapse runs (no-op given step 1, but defensive)
    .replace(/^-+|-+$/g, '') // trim
}

/**
 * detectCollectionCollisions (D6-11) — given an array of collection names,
 * return a Map<sanitized, original[]> for groups of 2+ AND for empty-string
 * sanitizations (so an empty-string-sanitized name is itself a
 * collision-worthy error condition the caller routes to an Issue).
 */
export function detectCollectionCollisions(names: string[]): Map<string, string[]> {
  const sanitizedToOriginals = new Map<string, string[]>()
  for (const name of names) {
    const sanitized = sanitizeName(name)
    const group = sanitizedToOriginals.get(sanitized)
    if (group !== undefined) {
      group.push(name)
    }
    else {
      sanitizedToOriginals.set(sanitized, [name])
    }
  }
  const collisions = new Map<string, string[]>()
  for (const [sanitized, originals] of sanitizedToOriginals) {
    if (originals.length > 1) {
      collisions.set(sanitized, originals)
    }
    else if (sanitized === '') {
      // Single empty-sanitization is also collision-worthy (caller routes to Issue).
      collisions.set(sanitized, originals)
    }
  }
  return collisions
}

/**
 * layoutFor (D6-07 / D6-11) — derive one LayoutEntry per (collection, mode)
 * with `relativePath` of `${sanitize(collection.name)}/${sanitize(mode.name)}.json`.
 * Skips collections involved in any collision (or with empty-sanitized names)
 * and emits an error Issue per skipped collection. Skips individual modes whose
 * sanitized name is empty.
 *
 * `relativePath` uses forward slashes (POSIX). Callers concatenate with
 * `<sourceDir>` via `path.join` for OS-native paths at write time. Forward
 * slashes are also what SD's `globSync(..., { posix: true })` consumes.
 */
export function layoutFor(strippedIr: SerializableIr): LayoutResult {
  const entries: LayoutEntry[] = []
  const issues: Array<Omit<Issue, 'source'>> = []

  const collisions = detectCollectionCollisions(strippedIr.tokens.map(c => c.name))
  const skipNames = new Set<string>()

  for (const [sanitized, originals] of collisions) {
    // De-dup the originals once per collision group so the rendered message
    // does not contain `''` (empty string) when the same name appears twice
    // (e.g. `['Color', 'Color']`). The de-duplicated list is used both for
    // skipping (Set) and for the per-name error message rendering.
    const uniqueOriginals = [...new Set(originals)]
    for (const name of originals) {
      skipNames.add(name)
      const others = uniqueOriginals.filter(n => n !== name)
      const message = sanitized === ''
        ? `collection '${name}' sanitizes to an empty string; rename to use word characters or digits`
        : others.length === 0
          // All originals are the same string (exact-duplicate collection
          // names): no "other" name to enumerate. Use a duplication message.
          ? `collection '${name}' is duplicated; rename to disambiguate`
          : `collection '${name}' and '${others.join('\', \'')}' both produce sanitized name '${sanitized}'; rename to disambiguate`
      issues.push(error(message))
    }
  }

  for (const collection of strippedIr.tokens) {
    if (skipNames.has(collection.name)) {
      continue
    }
    const sanitizedCol = sanitizeName(collection.name)

    // WR-02: detect intra-collection mode-name collisions before iterating
    // modes. Two modes with the same sanitized name produce duplicate
    // relative paths; the emitter's write loop would silently overwrite
    // the first file. Flag the collision and skip ALL participating modes
    // for this collection — no LayoutEntry is emitted, and one error Issue
    // per offending sanitized name is added.
    //
    // Detection delegates to detectCollectionCollisions, which also flags
    // single empty-sanitized names. We split the two cases:
    //   - Multi-mode collisions (originals.length > 1): handled here with
    //     a per-collection Issue, and the participating mode IDs are added
    //     to modeSkipIds.
    //   - Single empty-sanitized modes: NOT handled here (originals.length
    //     === 1 and the per-mode empty-name branch below already emits the
    //     'sanitizes to an empty string' Issue and skips the mode).
    const modeNameCollisions = detectCollectionCollisions(collection.modes.map(m => m.name))
    const modeSkipIds = new Set<string>()
    for (const [sanitizedMode, originals] of modeNameCollisions) {
      if (originals.length < 2) {
        // Solo empty-sanitized mode: leave to the per-mode loop below.
        continue
      }
      // Mark every mode whose name appears in `originals` as skipped, even
      // if duplicate IDs map to the same name. We iterate all modes once
      // and check Set-membership to avoid O(n^2) lookups on large mode
      // counts (rare, but cheap to do correctly).
      const offendingNames = new Set(originals)
      for (const mode of collection.modes) {
        if (offendingNames.has(mode.name)) {
          modeSkipIds.add(mode.id)
        }
      }
      const uniqueOriginals = [...new Set(originals)]
      const message = sanitizedMode === ''
        ? `collection '${collection.name}' has multiple modes with names that sanitize to an empty string [${uniqueOriginals.map(n => `'${n}'`).join(', ')}]; rename the Figma modes to disambiguate`
        : `collection '${collection.name}' has multiple modes [${uniqueOriginals.map(n => `'${n}'`).join(', ')}] that produce sanitized name '${sanitizedMode}'; rename the Figma modes to disambiguate`
      issues.push(error(message))
    }

    for (const mode of collection.modes) {
      if (modeSkipIds.has(mode.id)) {
        // Already covered by the per-collection collision Issue above.
        continue
      }
      const sanitizedMode = sanitizeName(mode.name)
      if (sanitizedMode === '') {
        // Mode name itself is non-renderable — emit error and skip THIS mode only.
        issues.push(error(
          `collection '${collection.name}' mode '${mode.name}' sanitizes to an empty string; rename the Figma mode`,
        ))
        continue
      }
      entries.push({
        collectionName: collection.name,
        modeName: mode.name,
        collectionId: collection.id,
        modeId: mode.id,
        relativePath: `${sanitizedCol}/${sanitizedMode}.json`,
      })
    }
  }

  return { entries, issues }
}
