/**
 * stripForEmit — mandatory pre-pass that produces the SerializableIr view
 * consumed by mapTokens (D6-09).
 *
 * D2-24 invariant — emitters MUST strip the volatile / per-pull source fields:
 *   - Drops `source.pulledAt` (volatile timestamp; breaks determinism).
 *   - Drops `source.fileName` (not part of SD source JSON output).
 *   - Drops `source.designspecVersion` (not part of SD source JSON output).
 *
 * Determinism (D6-12 byte-identical gate):
 *   - Sorts top-level `tokens` (collections) by `name` ASCII-lexicographic.
 *   - Per-collection: sorts `variables` by `name`, sorts `modes` by `id`.
 *   - Uses an explicit `<` / `>` comparator (NOT `localeCompare`) — locale-free.
 *
 * Mirrors the Phase 5 analog at `packages/mdx/src/frontmatter/stripForEmit.ts`
 * (D5-11) but operates on the TOKEN slice instead of the COMPONENT slice.
 * Components are not consumed by the SD emitter and therefore are NOT included
 * in the SerializableIr view.
 *
 * Returns NEW objects/arrays — input ir is not mutated.
 */
import type { Ir, TokenCollection, TokenMode, TokenVariable } from '@designspec/core'

/** Source-IR shape post-strip (D6-09): drops pulledAt / fileName / designspecVersion. */
export interface SerializableIrSource {
  fileId: string
  fileVersion: string
}

/**
 * Per-collection shape post-sort: variables sorted by name, modes sorted by id.
 *
 * Structurally identical to `TokenCollection` from `@designspec/core` — the
 * pre-pass does not drop any per-collection field, only reorders the inner
 * arrays. The fresh interface name documents the deterministic-ordering
 * post-condition for downstream consumers (`mapTokens`).
 */
export interface SerializableTokenCollection {
  id: TokenCollection['id']
  name: TokenCollection['name']
  modes: TokenMode[]
  variables: TokenVariable[]
}

/** SerializableIr: the pre-stripped view consumed by mapTokens (D6-09). */
export interface SerializableIr {
  source: SerializableIrSource
  tokens: SerializableTokenCollection[]
}

const cmpStr = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

export function stripForEmit(ir: Ir): SerializableIr {
  return {
    source: {
      fileId: ir.source.fileId,
      fileVersion: ir.source.fileVersion,
    },
    tokens: [...ir.tokens]
      .sort((a, b) => cmpStr(a.name, b.name))
      .map<SerializableTokenCollection>(c => ({
        id: c.id,
        name: c.name,
        modes: [...c.modes].sort((a, b) => cmpStr(a.id, b.id)),
        variables: [...c.variables].sort((a, b) => cmpStr(a.name, b.name)),
      })),
  }
}
