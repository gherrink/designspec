import type { Issue, Logger } from '@designspec/core'

/**
 * `invokeStyleDictionary` (D6-13 + RESEARCH Pitfalls 1, 3, 8) — async wrapper
 * around Style Dictionary's programmatic API.
 *
 * RESEARCH CORRECTIONS embedded here (do NOT regress):
 *
 *   1. **Function-local `await import('style-dictionary')`** — NOT a top-level
 *      static `import StyleDictionary from 'style-dictionary'` (RESEARCH
 *      Pitfall 3). Top-level static import breaks the tsup CJS bundle because
 *      tsup transpiles to `require()` but SD v5 is ESM-only; `require()` of
 *      ESM throws `ERR_REQUIRE_ESM` at runtime. Function-local dynamic import
 *      (`await import(...)`) works in BOTH ESM and CJS bundles uniformly
 *      (verified at /tmp/sd-check/, 2026-05-10).
 *
 *   2. **Iterate `Array.isArray(loadedConfig) ? loadedConfig : [loadedConfig]`**
 *      (RESEARCH Pitfall 1). SD's `combineJSON.js` performs a `deepExtend`
 *      merge of all `source` files into a single token tree BEFORE per-platform
 *      filters run, so two platforms in ONE config that filter on disjoint
 *      source globs collide on shared dot-paths. The fix is to ship multi-mode
 *      configs as `Array<Config>` (one per mode); the runner accepts EITHER
 *      shape and iterates with `new StyleDictionary(cfg)` per element.
 *
 *   3. **`formatSdError(err: unknown): string`** is exported as a pure helper
 *      (Pitfall 8). SD's internal pipeline can throw non-Error values (raw
 *      strings, plain objects, null, undefined). Extracting the
 *      `instanceof`-branching into a named helper makes the heterogeneous-error
 *      handling unit-testable WITHOUT mocking the `style-dictionary` module.
 *
 * SD log silencing (D6-13): SD has no logger callback (verified at
 * `lib/StyleDictionary.d.ts`). We pass `{ warnings: 'disabled', verbosity:
 * 'silent' }` as the second `new StyleDictionary(...)` argument to suppress
 * its stdout/stderr, and surface failures through `log.error` + Issues only.
 *
 * Error policy: this function NEVER throws. SD invocation rejections are
 * caught and returned as `error`-severity Issues (caller stamps `source:
 * 'emitter'`). One config rejecting does NOT stop iteration — other configs
 * in the array still process. Only an unrecoverable bug in this module itself
 * (e.g. `import('style-dictionary')` throws) would propagate.
 */
import * as path from 'node:path'
import { error } from '@designspec/core'

export interface InvokeResult {
  /** Concatenated SD output paths (cfg.platforms[*].buildPath + files[*].destination). */
  outputPaths: string[]
  /** Issues raised during SD invocation. Caller stamps `source: 'emitter'`. */
  issues: Array<Omit<Issue, 'source'>>
}

/**
 * Minimal structural shape we read from a loaded SD config to derive planned
 * output paths. We DO NOT validate this — SD itself validates at
 * `new StyleDictionary(cfg)` time and throws on malformed configs.
 */
interface MinimalSdConfig {
  platforms?: Record<string, {
    buildPath?: string
    files?: Array<{ destination?: string }>
  }>
}

function collectOutputPaths(cfg: MinimalSdConfig): string[] {
  const paths: string[] = []
  for (const platform of Object.values(cfg.platforms ?? {})) {
    const buildPath = platform.buildPath ?? ''
    for (const file of platform.files ?? []) {
      if (file.destination !== undefined) {
        paths.push(path.join(buildPath, file.destination))
      }
    }
  }
  return paths
}

/**
 * Pure helper extracted for unit-testability (Pitfall 8 / REVIEW WARNING fix
 * 2026-05-10). SD can throw non-Error values; the `instanceof Error` branch
 * extracts `.message`, otherwise we coerce via `String(err)` (which yields
 * `'null'`, `'undefined'`, `'[object Object]'`, etc.). The returned string is
 * pre-prefixed with `'Style Dictionary build failed: '` so the caller can
 * push it directly into an Issue.
 */
export function formatSdError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err)
  return `Style Dictionary build failed: ${message}`
}

export async function invokeStyleDictionary(
  loadedConfig: unknown,
  log: Logger,
): Promise<InvokeResult> {
  // RESEARCH Pitfall 3: function-local dynamic import (NOT top-level static).
  const { default: StyleDictionary } = await import('style-dictionary')

  // RESEARCH Pitfall 1: array-of-configs iteration. Single-config inputs are
  // wrapped in `[cfg]` so the loop body is uniform.
  const configs: unknown[] = Array.isArray(loadedConfig) ? loadedConfig : [loadedConfig]

  const outputPaths: string[] = []
  const issues: Array<Omit<Issue, 'source'>> = []

  for (const cfg of configs) {
    try {
      // Force log silencing — the user's config may set their own log
      // preferences; we override to keep SD off stdout/stderr. SD failures
      // route through `log.error` + Issues only (no console noise).
      const sd = new StyleDictionary(cfg as ConstructorParameters<typeof StyleDictionary>[0], {
        warnings: 'disabled',
        verbosity: 'silent',
      })
      await sd.buildAllPlatforms()
      for (const p of collectOutputPaths(cfg as MinimalSdConfig)) {
        outputPaths.push(p)
      }
    }
    catch (err) {
      // Pitfall 8: SD throws heterogeneous error shapes; format via pure helper.
      const message = formatSdError(err)
      log.error(message)
      issues.push(error(message))
    }
  }

  return { outputPaths, issues }
}
