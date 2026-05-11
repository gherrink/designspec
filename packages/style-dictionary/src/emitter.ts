import type { EmitContext, EmitResult, Emitter, Ir, Issue } from '@designspec/core'
/**
 * `styleDictionaryEmitter` (D6-17) — `Emitter` factory composing the full
 * Phase 6 pipeline.
 *
 * Composition (in order):
 *   1. `resolveConfig(opts.sdConfig)` — throws `SdConfigMissingError` on
 *      ENOENT (D6-14, ROADMAP success criterion #2). Runs FIRST so the throw
 *      happens before any filesystem mutation.
 *   2. `stripForEmit(ir)` — pure pre-pass producing the SerializableIr view
 *      (D6-09).
 *   3. `layoutFor(stripped)` — filename derivation + collision detection
 *      (D6-11). Issues collected; colliding collections are excluded from the
 *      write loop.
 *   4. `mapTokens(stripped)` — DTCG-shaped JSON tree per (collection, mode)
 *      (D6-08, D6-10). Issues collected (e.g. orphaned aliases).
 *   5. **Cleanup** — `fs.rm(<sourceDir>, { recursive, force })` followed by
 *      `fs.mkdir(<sourceDir>, { recursive })` (D6-20 full directory rewrite).
 *      Gated by `ctx.dryRun`.
 *   6. **Write** — `fs.writeFile(...)` per source JSON file. Gated by
 *      `ctx.dryRun`. The `written[]` list is populated regardless of dryRun.
 *   7. **SD invocation** — `invokeStyleDictionary(resolvedConfig, ctx.log)`.
 *      Gated by `ctx.dryRun` AND skipped on empty IR (`mapResult.files.length
 *      === 0`) per D6-21. On dryRun, planned SD output paths are derived from
 *      the resolved config without running SD.
 *
 * Issue source-tagging (D6-15): every helper returns `Omit<Issue, 'source'>`;
 * this factory wraps each Issue with `source: 'emitter'` via `tagEmitter`
 * before adding to `EmitResult.issues`.
 *
 * No `console.*` (D6-15): logging routes through `ctx.log` only.
 *
 * SECURITY (T-06-06-01): `<sourceDir>` is documented as wholly emitter-owned.
 * The `recursive: true, force: true` rm is intentional — `pull` is
 * regenerative, not additive. Phase 7's CLI is responsible for ensuring
 * `outDir` and `sourceDir` are scoped under the user's project; Phase 6 trusts
 * the input.
 */
import * as fs from 'node:fs/promises'

import * as path from 'node:path'

import { invokeStyleDictionary } from './runner/invoke.js'
import { resolveConfig } from './runner/resolveConfig.js'
import { layoutFor } from './source-builder/layout.js'
import { mapTokens } from './source-builder/mapTokens.js'
import { stripForEmit } from './source-builder/strip.js'

export interface SdEmitterOptions {
  /**
   * Required. Path to the user's Style Dictionary config file (`.cjs`
   * preferred per ADR-0001). Phase 7's CLI ensures this is absolute before
   * passing through; Phase 6 calls `path.resolve` defensively via
   * `resolveConfig`.
   */
  sdConfig: string
  /**
   * Optional. Defaults to `path.join(EmitContext.outDir, 'tokens/source')`.
   * Where Phase 6 writes the derived SD source JSON tree. Per D6-20 this
   * directory is wholly emitter-owned and is fully rewritten on every
   * non-dryRun emit.
   *
   * RATIONALE for the nested default (changed from `ctx.outDir` in v0.7):
   * sibling emitters (e.g. `mdxEmitter`) also write into `ctx.outDir`. If
   * SD's `sourceDir` collapses onto `ctx.outDir`, the D6-20 full-rewrite
   * step (`fs.rm(sourceDir, { recursive, force })`) destroys those siblings'
   * output silently. The new default puts SD inside a dedicated subtree
   * under `outDir/tokens/source/` so the destructive rm only sweeps SD's
   * own files. The runtime collision guard below catches anyone who
   * explicitly re-introduces the foot-gun by passing `sourceDir === outDir`
   * (or an outer parent of `outDir`).
   *
   * Phase 7's `resolveConfig` already resolves user-supplied paths to
   * absolutes per D2-15; this emitter does NOT re-resolve `opts.sourceDir`.
   */
  sourceDir?: string
}

/** Stamp every Issue with `source: 'emitter'` (D6-15). */
function tagEmitter(issues: Array<Omit<Issue, 'source'>>): Issue[] {
  return issues.map(i => ({ ...i, source: 'emitter' as const }))
}

/**
 * Minimal structural shape we read from the resolved config to derive planned
 * SD output paths during dryRun. Mirrors the `MinimalSdConfig` in
 * `runner/invoke.ts` — duplicated here to keep the emitter dependency-free
 * of the runner's internal types.
 */
interface MinimalSdConfig {
  platforms?: Record<string, {
    buildPath?: string
    files?: Array<{ destination?: string }>
  }>
}

/**
 * On dryRun, derive planned SD output paths from the resolved config without
 * invoking SD. The resolved config is either an absolute path string (for
 * `.json/.js/.mjs/.ts` configs — SD would load it) or an object/array (for
 * `.cjs` configs — `resolveConfig` already loaded). Only the object/array
 * case exposes `platforms[*].buildPath + files[*].destination` to read; the
 * string case yields zero planned paths during dryRun (acceptable — the user
 * sees source JSON paths only).
 */
function plannedSdPaths(resolvedConfig: unknown): string[] {
  const configs: unknown[] = Array.isArray(resolvedConfig)
    ? resolvedConfig
    : (typeof resolvedConfig === 'object' && resolvedConfig !== null ? [resolvedConfig] : [])
  const out: string[] = []
  for (const cfg of configs) {
    const c = cfg as MinimalSdConfig
    for (const platform of Object.values(c.platforms ?? {})) {
      const buildPath = platform.buildPath ?? ''
      for (const file of platform.files ?? []) {
        if (file.destination !== undefined) {
          const planned = path.join(buildPath, file.destination)
          out.push(path.isAbsolute(planned) ? planned : path.resolve(planned))
        }
      }
    }
  }
  return out
}

export function styleDictionaryEmitter(opts: SdEmitterOptions): Emitter {
  return {
    name: 'style-dictionary',
    async emit(ir: Ir, ctx: EmitContext): Promise<EmitResult> {
      // Step 1: resolve & validate config — THROWS SdConfigMissingError on
      // missing path (D6-14, ROADMAP success criterion #2). Run BEFORE any
      // filesystem mutation so the throw is non-destructive.
      const resolvedConfig = await resolveConfig(opts.sdConfig)

      // sourceDir default (v0.7 layout fix): nest under `<outDir>/tokens/source`
      // so sibling emitters writing into `outDir` are NOT swept by the D6-20
      // full-rewrite step below. See SdEmitterOptions.sourceDir JSDoc for the
      // full rationale.
      const sourceDir = opts.sourceDir !== undefined
        ? opts.sourceDir
        : path.join(ctx.outDir, 'tokens/source')
      const stripped = stripForEmit(ir)

      const issues: Issue[] = []
      const written: string[] = []
      const removed: string[] = []

      // Step 2: layout (collision-aware) + mapTokens (alias-aware).
      const layoutResult = layoutFor(stripped)
      issues.push(...tagEmitter(layoutResult.issues))

      const mapResult = mapTokens(stripped)
      issues.push(...tagEmitter(mapResult.issues))

      // Collision guard (v0.7 — paired with the new sourceDir default).
      // Refuse the destructive D6-20 cleanup when `sourceDir` overlaps with
      // `ctx.outDir` in the UNSAFE direction:
      //   - `sourceAbs === outAbs`      → would rm `outDir` itself (the bug).
      //   - `outAbs` is INSIDE `sourceAbs` → rm of sourceDir wipes outDir + siblings.
      //
      // The SAFE direction (`sourceAbs` is INSIDE `outAbs` — the new default)
      // does NOT throw. Disjoint siblings (neither contains the other) also
      // do NOT throw.
      //
      // The `+ path.sep` trick on `startsWith` prevents `/foo/barbar` from
      // being mis-classified as nested inside `/foo/bar`. Bare `startsWith`
      // alone would falsely flag sibling paths.
      //
      // Runs BEFORE the `if (!ctx.dryRun)` gate so a dry-run of a misconfigured
      // project also fails loud — a destructive op that would silently destroy
      // sibling output should not appear to "succeed" during preview.
      const sourceAbs = path.resolve(sourceDir)
      const outAbs = path.resolve(ctx.outDir)
      const isEqual = sourceAbs === outAbs
      const outInSrc = (outAbs + path.sep).startsWith(sourceAbs + path.sep) && !isEqual
      if (isEqual || outInSrc) {
        throw new Error(
          `style-dictionary sourceDir (${sourceDir}) overlaps with outDir (${ctx.outDir}); refusing destructive cleanup. Set sourceDir to a dedicated subdirectory (e.g. <outDir>/tokens/source).`,
        )
      }

      // Step 3: cleanup (D6-20 full directory rewrite — gated by dryRun).
      if (!ctx.dryRun) {
        try {
          await fs.rm(sourceDir, { recursive: true, force: true })
        }
        catch {
          // Non-fatal: directory may not exist on first run, or rm may race
          // with another process. The subsequent mkdir handles re-creation.
        }
        await fs.mkdir(sourceDir, { recursive: true })
      }

      // Step 4: write source JSON files.
      // The set of valid relative paths comes from layoutFor; mapTokens uses
      // the same sanitizeName under the hood, so non-colliding collections'
      // relativePath strings match byte-for-byte. Colliding collections are
      // skipped here (they appear in `issues` only).
      const validRelativePaths = new Set(layoutResult.entries.map(e => e.relativePath))
      for (const file of mapResult.files) {
        if (!validRelativePaths.has(file.relativePath)) {
          continue
        }
        const absolutePath = path.join(sourceDir, file.relativePath)
        written.push(absolutePath)
        if (!ctx.dryRun) {
          await fs.mkdir(path.dirname(absolutePath), { recursive: true })
          await fs.writeFile(absolutePath, `${JSON.stringify(file.content, null, 2)}\n`, 'utf8')
        }
      }

      // Step 5: SD invocation. Skip on dryRun OR empty IR (D6-21).
      if (mapResult.files.length > 0) {
        if (!ctx.dryRun) {
          const invokeResult = await invokeStyleDictionary(resolvedConfig, ctx.log)
          issues.push(...tagEmitter(invokeResult.issues))
          for (const p of invokeResult.outputPaths) {
            written.push(path.isAbsolute(p) ? p : path.resolve(p))
          }
        }
        else {
          // dryRun: derive planned SD output paths without running SD.
          for (const p of plannedSdPaths(resolvedConfig)) {
            written.push(p)
          }
        }
      }

      return { written, removed, issues }
    },
  }
}
