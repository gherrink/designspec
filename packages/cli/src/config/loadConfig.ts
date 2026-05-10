import type { ResolvedConfig } from '@designspec/core'
/**
 * `loadConfig` (Plan 07-02, D7-09) — TDD-first config loader for the CLI.
 *
 * Behavior:
 *   1. Resolve config path:
 *      - If `opts.configOverride` is absolute, use it verbatim.
 *      - If relative, resolve against `opts.cwd` (D7-09 step 1).
 *      - Otherwise walk up from `opts.cwd`, looking for the first match in
 *        `FILENAMES` priority order at each level. Stop at git root
 *        (`.git/` directory marker) or filesystem root.
 *   2. Load via jiti v2's in-process import (D7-08; NO subprocess hop).
 *      jiti handles `.ts / .js / .mjs / .cjs` uniformly; module resolution
 *      walks up from the imported FILE's path, NOT the CLI's cwd
 *      (RESEARCH Pitfall 4).
 *   3. Validate via `validateConfig` from `@designspec/core` (Phase 2 D2-09).
 *      Per RESEARCH Pitfall 1: `validateConfig` throws plain `Error`, NOT
 *      `ZodError`. Wrap in CLI-local `ConfigValidationError` so the
 *      Plan 01 exit-code mapper reaches priority 5 via `instanceof
 *      ConfigValidationError` rather than priority 1 fallthrough.
 *   4. Resolve paths (relative → absolute against `configDir`) via
 *      `resolveConfig` (Phase 2 D2-15 invariant).
 *
 * Public surface (consumed by Plans 03/04/05 — `init`, `pull`, `validate`):
 *   - `LoadConfigOptions { cwd, configOverride? }` — `cwd` is passed
 *     explicitly per Pitfall 7 (never leak `process.cwd()` between tests).
 *   - `LoadedConfig { config, configPath, configDir }` — `configPath` and
 *     `configDir` are absolute; `config` is `ResolvedConfig` (D2-15).
 *
 * Module-cache caveat (RESEARCH Pitfall 9): jiti v2 caches resolved modules
 * per-`createJiti` instance + per-absolute-path. Tests that need to mutate
 * the same fixture path across `it` blocks must construct fresh `tmpDir`s
 * (different absolute paths) to avoid stale cache hits. The current 12-test
 * suite copies/symlinks each fixture into a unique `tmpDir` per `beforeEach`,
 * so the per-path cache is naturally fresh.
 */
import { existsSync } from 'node:fs'
import * as path from 'node:path'
import { validateConfig } from '@designspec/core'
import { createJiti } from 'jiti'
import {
  ConfigLoadError,
  ConfigNotFoundError,
  ConfigValidationError,
} from '../errors/index.js'
import { resolveConfig } from './resolveConfig.js'

/**
 * Walk-up filename priority order (D7-09 step 1). At each directory level we
 * check ALL extensions before walking up — `.ts` wins over `.js` if both exist
 * in the same directory.
 */
const FILENAMES = [
  'designspec.config.ts',
  'designspec.config.js',
  'designspec.config.mjs',
  'designspec.config.cjs',
] as const

export interface LoadedConfig {
  /**
   * Validated + path-resolved configuration. All string paths absolute.
   *
   * `outDir` is narrowed to required-string here because `loadConfig` always
   * resolves it (defaults to `configDir` when the user omits it) — see
   * `resolveConfig` in `./resolveConfig.ts`. `@designspec/core`'s
   * `ResolvedConfig.outDir` is typed `string | undefined` for backward
   * compatibility with `Config`'s optional shape; the CLI's loader
   * eliminates the `undefined` case at the boundary so downstream consumers
   * (Plans 03/04/05) do not need to non-null-assert.
   */
  config: ResolvedConfig & { outDir: string }
  /** Absolute path to the resolved config file. */
  configPath: string
  /** Absolute path to the directory containing the config file. */
  configDir: string
}

export interface LoadConfigOptions {
  /**
   * Caller-supplied current working directory. Pass `process.cwd()` from
   * the CLI entry point; tests pass a `tmpDir` per Pitfall 7.
   */
  cwd: string
  /**
   * Optional `--config <path>` override. Absolute path used verbatim;
   * relative path resolved against `cwd` (D7-09 step 1).
   */
  configOverride?: string
}

/**
 * Walk-up resolver per D7-09 step 1. Starting at `startDir`, look for any
 * `FILENAMES` entry; if none, walk up one directory and retry. Stop at git
 * root (`.git/` directory present) or filesystem root.
 *
 * Throws `ConfigNotFoundError` carrying the original `startDir` so error
 * messages are stable across walk-up depth.
 */
function findConfig(startDir: string): string {
  let dir = path.resolve(startDir)
  while (true) {
    for (const name of FILENAMES) {
      const abs = path.join(dir, name)
      if (existsSync(abs))
        return abs
    }
    // Stop at git root (project boundary) — never escape into an unrelated repo.
    if (existsSync(path.join(dir, '.git')))
      throw new ConfigNotFoundError(startDir)
    const parent = path.dirname(dir)
    // Stop at filesystem root.
    if (parent === dir)
      throw new ConfigNotFoundError(startDir)
    dir = parent
  }
}

export async function loadConfig(opts: LoadConfigOptions): Promise<LoadedConfig> {
  // Step 1 — resolve config path.
  let configPath: string
  if (opts.configOverride) {
    configPath = path.isAbsolute(opts.configOverride)
      ? opts.configOverride
      : path.resolve(opts.cwd, opts.configOverride)
    if (!existsSync(configPath))
      throw new ConfigNotFoundError(configPath)
  }
  else {
    configPath = findConfig(opts.cwd)
  }

  // Step 2 — load via jiti v2 (in-process; supports TS/ESM/CJS uniformly).
  // `createJiti(import.meta.url)` is the documented call site for ESM hosts;
  // jiti uses this hint for cache keying and base-URL resolution. Module
  // resolution from inside the loaded config still walks up from the config
  // file's own path (Pitfall 4) — symlinked test fixtures resolve via the
  // symlink's realpath, which lives inside the workspace.
  const jiti = createJiti(import.meta.url)
  let mod: { default?: unknown }
  try {
    mod = (await jiti.import(configPath)) as { default?: unknown }
  }
  catch (err) {
    throw new ConfigLoadError(configPath, err)
  }

  // Step 3 — validate via @designspec/core (D2-09 — Zod-backed).
  // RESEARCH Pitfall 1: validateConfig throws plain `Error`, NOT `ZodError`.
  // Wrap in `ConfigValidationError` so the exit-code mapper (Plan 01)
  // discriminates via `instanceof ConfigValidationError`.
  let validated
  try {
    validated = validateConfig(mod.default)
  }
  catch (err) {
    throw new ConfigValidationError(configPath, err as Error)
  }

  // Step 4 — resolve paths (D2-15 invariant: ResolvedConfig has absolute paths).
  const configDir = path.dirname(configPath)
  const resolved = resolveConfig(validated, configDir)

  return { config: resolved, configPath, configDir }
}
