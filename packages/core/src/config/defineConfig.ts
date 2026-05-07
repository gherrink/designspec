import type { Config } from './types.ts'

/**
 * Identity helper providing type inference at the call site.
 *
 * Per D2-17 / ADR-0005 / RESEARCH.md Anti-Patterns:
 * - This function is a one-liner returning its argument unchanged.
 * - It does NOT validate (`validateConfig` does that).
 * - It does NOT resolve paths (Phase 7 G2 `resolveConfig()` does that).
 * - It does NOT merge defaults (the user's config is the user's config).
 *
 * Adding ANY runtime logic here turns it from "type-inference helper" into
 * "runtime function with surprise semantics" — explicitly forbidden by D2-17.
 *
 * Re-exported from `designspec` (CLI) at Phase 7 G1 so users do NOT need to
 * install or import `@designspec/core` directly.
 *
 * @example
 * ```ts
 * // designspec.config.ts
 * import { defineConfig, transforms } from 'designspec'
 * export default defineConfig({
 *   source: figmaSource({ ... }),
 *   emitters: [mdxEmitter({ ... })],
 *   pipeline: [transforms.filter({ ... })],
 * })
 * ```
 */
export function defineConfig(config: Config): Config {
  return config
}
