import type { Emitter, SourceAdapter } from '../interfaces/index.ts'
import type { Transform } from '../pipeline/types.ts'

/**
 * User-authored configuration shape — what `defineConfig({...})` accepts and what
 * `validateConfig(input)` returns.
 *
 * String paths in `Config` MAY be relative to the config file. Path resolution
 * happens in the CLI loader (Phase 7 G2 `resolveConfig()`); the resolved form is
 * `ResolvedConfig` (below).
 *
 * Per D2-14: Phase 2 ships this type AND `ResolvedConfig`. Phase 7 wires the
 * resolve step. Per D2-16: `validateConfig(input): Config` returns the
 * user-written shape, NOT the resolved one.
 */
export interface Config {
  /** The single source adapter for this project (v1 supports one source). */
  source: SourceAdapter
  /** Ordered list of emitters. Each runs against the transformed IR. */
  emitters: Emitter[]
  /**
   * Ordered pipeline of pure synchronous transforms.
   *
   * Per ADR-0004: transforms are `(ir, ctx) => Ir`; pure and synchronous in v1.
   */
  pipeline: Transform[]
  /**
   * Project-level output directory (used by emitters that don't override it).
   * MAY be a relative path in `Config`; absolute in `ResolvedConfig`.
   */
  outDir?: string
}

/**
 * Resolved configuration — structurally identical to `Config`, with the documented
 * invariant that all string paths are absolute.
 *
 * Per D2-15: Phase 2 ships this as a structural copy + TSDoc invariant rather than
 * a branded `AbsPath` type (Claude's Discretion default — less ceremony, no brand
 * boilerplate). Phase 7 G2's `resolveConfig()` is responsible for satisfying the
 * invariant at runtime.
 *
 * `TransformContext.config` references `ResolvedConfig`, NOT `Config`, so transforms
 * always receive resolved paths.
 *
 * **Invariant:** Every string path in this config tree (e.g. `outDir`, plus paths
 * supplied by `SourceAdapter`/`Emitter` factories) is absolute. Documented here;
 * enforced at runtime by Phase 7 G2's `resolveConfig()`.
 */
export interface ResolvedConfig extends Config { /* same structure, documented invariant */ }
