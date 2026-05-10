/**
 * `buildManifest` + `writeManifest` + `readPreviousManifest` (Phase 7 Plan 04
 * D7-21 + D7-22).
 *
 * Composes the Task 1 primitives (`hashComponent`, `hashToken`, `diffById`)
 * into the concrete `ChangeManifest` shape and writes it to
 * `<configDir>/.designspec/last-pull.json`.
 *
 * Identity-by-id contract (D7-24 + PRD Resolved Decision #6 + Phase 4 D4-12):
 *   - Components matched by `Component.id` (stable Figma component key).
 *   - Tokens matched by `TokenVariable.id`.
 *   - The `name` field travels along for human readability ONLY; bucket
 *     assignment is purely id-driven.
 */
import type { Ir, Issue } from '@designspec/core'
import type { ChangeManifest, ChangeManifestComponentBuckets, ChangeManifestTokenBuckets } from './schema.js'
import type { IndexedItem } from './types.js'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import {

  MANIFEST_SCHEMA_VERSION,
} from './schema.js'
import { diffById, hashComponent, hashToken } from './types.js'

export interface BuildManifestInput {
  /** Previous manifest read from disk via `readPreviousManifest` (or undefined on first run). Currently unused — bucket assignment compares `previousIr` ↔ `ir`. Reserved for future schema-evolution paths. */
  previous: ChangeManifest | undefined
  /** Previous IR (post-pipeline, post-stripPulledAt). When undefined, every entity in `ir` is reported as `added`. */
  previousIr: Ir | undefined
  /** Current IR (post-pipeline, post-stripPulledAt). */
  ir: Ir
  /** Figma file id. Lifted from the resolved config's source-adapter options. */
  fileId: string
  /** Aggregated Issues from source / transforms / emitters. Each Issue's `source` field is preserved verbatim. */
  issues: Issue[]
  /** ISO timestamp from the calling command (set when the pull started). */
  pulledAt: string
}

function indexComponents(ir: Ir): IndexedItem[] {
  return ir.components.map(c => ({
    id: c.id,
    name: c.name,
    hash: hashComponent(c as unknown as { id: string } & Record<string, unknown>),
  }))
}

function indexTokens(ir: Ir): IndexedItem[] {
  const out: IndexedItem[] = []
  for (const collection of ir.tokens) {
    for (const variable of collection.variables) {
      out.push({
        id: variable.id,
        name: variable.name,
        hash: hashToken(variable as unknown as { id: string } & Record<string, unknown>),
      })
    }
  }
  return out
}

/**
 * Build a `ChangeManifest` from the current+previous IR pair.
 *
 * When `previousIr` is undefined (first run), every component and token in
 * `ir` is reported as `added`. Otherwise the 4-bucket rules apply (see
 * `diffById` doc).
 */
export function buildManifest(input: BuildManifestInput): ChangeManifest {
  const currComponents = indexComponents(input.ir)
  const currTokens = indexTokens(input.ir)
  const prevComponents = input.previousIr ? indexComponents(input.previousIr) : []
  const prevTokens = input.previousIr ? indexTokens(input.previousIr) : []

  const components: ChangeManifestComponentBuckets = diffById(prevComponents, currComponents)
  const tokens: ChangeManifestTokenBuckets = diffById(prevTokens, currTokens)

  return {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    pulledAt: input.pulledAt,
    source: { kind: 'figma', fileId: input.fileId },
    components,
    tokens,
    // Preserves each Issue.source verbatim per REQ-change-manifest.
    issues: input.issues,
  }
}

/**
 * Write the manifest to `<configDir>/.designspec/last-pull.json`.
 *
 * Creates the `.designspec/` directory if missing. The trailing `\n` matches
 * the MDX/SD writer convention so a future ESLint/editor pass on the file
 * does not no-op-trailing-newline-fix on first save.
 *
 * Returns the absolute path to the written file.
 */
export async function writeManifest(configDir: string, manifest: ChangeManifest): Promise<string> {
  const dir = path.join(configDir, '.designspec')
  const filePath = path.join(dir, 'last-pull.json')
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(filePath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  return filePath
}

/**
 * Read the previous manifest if it exists.
 *
 * Returns `undefined` on first run (file does not exist) or if the file
 * cannot be parsed. The caller treats undefined as "no previous state" and
 * reports every entity as `added`.
 *
 * IMPORTANT: this returns the *manifest* — not the IR. Bucket assignment in
 * `buildManifest` requires the previous IR (to recompute hashes), which is
 * NOT serialized into the manifest. Plan 04's CLI `runPull` therefore relies
 * on this only for schema-evolution paths (future versions). For diff
 * computation it would need to keep the previous IR in memory across runs;
 * v1 accepts the limitation and falls back to a full-`added` first-run
 * behavior whenever the previous IR is unavailable.
 */
export async function readPreviousManifest(configDir: string): Promise<ChangeManifest | undefined> {
  const filePath = path.join(configDir, '.designspec', 'last-pull.json')
  try {
    const content = await fs.readFile(filePath, 'utf8')
    return JSON.parse(content) as ChangeManifest
  }
  catch {
    return undefined
  }
}
