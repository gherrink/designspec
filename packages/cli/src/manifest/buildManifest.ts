/**
 * `buildManifest` + `writeManifest` + `readPreviousManifest` (Phase 7 Plan 04
 * D7-21 + D7-22).
 *
 * Composes the Task 1 primitives (`hashComponent`, `hashToken`, `diffById`)
 * into the concrete `ChangeManifest` shape and writes it to
 * `<outDir>/last-pull.json`.
 *
 * v0.7 layout (quick-260511-lr3): the manifest is now anchored to the user's
 * `outDir` config knob rather than hardcoded under `<configDir>/.designspec/`.
 * In the DEFAULT case (`outDir: './.designspec'`) the physical path is
 * identical to before — existing default-config users keep finding their
 * `last-pull.json` after upgrade. Users with a custom `outDir` get a fresh
 * manifest at the new location; the first post-upgrade `pull` reports
 * "everything added" (acceptable per the changeset migration note).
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
 * Write the manifest to `<outDir>/last-pull.json`.
 *
 * Creates `outDir` if missing. The trailing `\n` matches the MDX/SD writer
 * convention so a future ESLint/editor pass on the file does not
 * no-op-trailing-newline-fix on first save.
 *
 * v0.7 (quick-260511-lr3): renamed first parameter from `configDir` to
 * `outDir`. In the default case (`outDir: './.designspec'`) the physical
 * path is unchanged from the prior `<configDir>/.designspec/last-pull.json`
 * layout, so existing default-config users keep finding their manifests
 * after upgrade.
 *
 * Returns the absolute path to the written file.
 */
export async function writeManifest(outDir: string, manifest: ChangeManifest): Promise<string> {
  const filePath = path.join(outDir, 'last-pull.json')
  await fs.mkdir(outDir, { recursive: true })
  await fs.writeFile(filePath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  return filePath
}

/**
 * Read the previous manifest from `<outDir>/last-pull.json` if it exists.
 *
 * ENOENT (first run) is the ONLY silent path: returns `undefined` and the
 * caller treats it as "no previous state" → every entity reported as
 * `added`.
 *
 * v0.7 (quick-260511-lr3): renamed first parameter from `configDir` to
 * `outDir`; see `writeManifest` JSDoc for the layout rationale.
 *
 * Phase 7 WR-03 fix: pre-fix `catch {}` swallowed every error class — corrupt
 * JSON, EACCES, schemaVersion mismatches all silently looked like a first
 * run, and the next pull would OVERWRITE the corrupt file with a fresh
 * "everything added" manifest, losing the diff history. Now non-ENOENT I/O
 * errors AND JSON parse errors AND schemaVersion mismatches re-throw with
 * an actionable message; the manifest is a CON-change-manifest-schema
 * public contract, so corruption must surface, not hide.
 */
export async function readPreviousManifest(outDir: string): Promise<ChangeManifest | undefined> {
  const filePath = path.join(outDir, 'last-pull.json')
  let content: string
  try {
    content = await fs.readFile(filePath, 'utf8')
  }
  catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT')
      return undefined
    throw new Error(
      `Failed to read previous manifest at ${filePath}: ${(err as Error).message}`,
    )
  }
  let parsed: ChangeManifest
  try {
    parsed = JSON.parse(content) as ChangeManifest
  }
  catch (err) {
    throw new Error(
      `Failed to parse previous manifest at ${filePath}: ${(err as Error).message}`,
    )
  }
  if (parsed.schemaVersion !== MANIFEST_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported manifest schemaVersion ${String(parsed.schemaVersion)} at ${filePath}; expected ${MANIFEST_SCHEMA_VERSION}`,
    )
  }
  return parsed
}

/**
 * Path to the persisted previous-IR JSON. v0.7 (quick-260511-lr3): lives
 * directly under `<outDir>/` alongside `last-pull.json` (no `.designspec`
 * child segment — `outDir` itself is the unified root now).
 *
 * The IR is persisted alongside the manifest so the next `pull` can compute
 * a real 4-bucket diff (previous vs current) without keeping in-memory
 * state across CLI invocations. Without this persistence, every CLI-driven
 * `pull` would fall back to "everything added" — making ROADMAP success
 * criteria #3 (localized diff) and #4 (removal flow) unobservable in CI.
 *
 * The persisted IR is INTERNAL to the manifest mechanism. It is NOT part
 * of the public `ChangeManifest` schema (CON-change-manifest-schema commits
 * `last-pull.json` only); future schema changes to this internal file do
 * not require a major version bump.
 */
const IR_FILENAME = 'last-pull.ir.json'

/**
 * Persist the IR (post-pipeline, post-stripPulledAt) to
 * `<outDir>/last-pull.ir.json` so the next `pull` can recover it for diff
 * computation. Idempotent on the directory creation; overwrites the file
 * unconditionally (it tracks the latest pull's IR only).
 *
 * v0.7 (quick-260511-lr3): renamed first parameter from `configDir` to
 * `outDir`; see `writeManifest` JSDoc for the layout rationale.
 */
export async function writeIr(outDir: string, ir: Ir): Promise<string> {
  const filePath = path.join(outDir, IR_FILENAME)
  await fs.mkdir(outDir, { recursive: true })
  await fs.writeFile(filePath, `${JSON.stringify(ir, null, 2)}\n`, 'utf8')
  return filePath
}

/**
 * Read the persisted previous-run IR from `<outDir>/last-pull.ir.json` if
 * it exists.
 *
 * ENOENT (first run) is the ONLY silent path: returns `undefined` and the
 * caller falls back to "everything added".
 *
 * v0.7 (quick-260511-lr3): renamed first parameter from `configDir` to
 * `outDir`; see `writeManifest` JSDoc for the layout rationale.
 *
 * Phase 7 WR-03 fix: same rationale as `readPreviousManifest` — non-ENOENT
 * I/O errors and JSON parse errors now surface with an actionable message
 * rather than silently masking corruption (which would cause the next pull
 * to overwrite the corrupt file with a fresh "first run" state, losing the
 * previous diff anchor). The persisted IR has no schemaVersion field — it
 * is an internal-only artifact (NOT part of CON-change-manifest-schema) —
 * so no version check applies here.
 */
export async function readPreviousIr(outDir: string): Promise<Ir | undefined> {
  const filePath = path.join(outDir, IR_FILENAME)
  let content: string
  try {
    content = await fs.readFile(filePath, 'utf8')
  }
  catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT')
      return undefined
    throw new Error(
      `Failed to read previous IR at ${filePath}: ${(err as Error).message}`,
    )
  }
  try {
    return JSON.parse(content) as Ir
  }
  catch (err) {
    throw new Error(
      `Failed to parse previous IR at ${filePath}: ${(err as Error).message}`,
    )
  }
}
