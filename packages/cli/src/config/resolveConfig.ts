import type { Config, ResolvedConfig } from '@designspec/core'
/**
 * `resolveConfig` (Plan 07-02, D7-09 step 5 + Phase 2 D2-15 invariant).
 *
 * Pure transform — NO I/O, NO `process.cwd()` reads. Callers pass `configDir`
 * explicitly so paths resolve deterministically against the config-file's
 * directory (Pitfall 7: never leak `process.cwd()`).
 *
 * v1 only resolves `outDir`. Per-emitter `outDir` overrides
 * (e.g. `mdxEmitter.opts.outDir`) are reserved for v1.x — currently the
 * project-level `outDir` is the only knob (RESEARCH Pitfall 3).
 *
 * Behavior:
 *   - `config.outDir` absent → returned `outDir` is `configDir`.
 *   - `config.outDir` absolute → returned verbatim.
 *   - `config.outDir` relative → `path.resolve(configDir, config.outDir)`.
 *
 * Per Phase 2 D2-15: the returned `ResolvedConfig` is structurally a `Config`
 * with the documented invariant that all string paths are absolute.
 */
import * as path from 'node:path'

export function resolveConfig(
  config: Config,
  configDir: string,
): ResolvedConfig & { outDir: string } {
  const outDir = config.outDir
    ? path.isAbsolute(config.outDir)
      ? config.outDir
      : path.resolve(configDir, config.outDir)
    : configDir
  return { ...config, outDir }
}
