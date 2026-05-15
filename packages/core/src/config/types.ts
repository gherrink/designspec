import type { Emitter, SourceAdapter } from '../interfaces/index.ts'
import type { Transform } from '../pipeline/types.ts'

/**
 * Tree-normalizer collapse-pass options (Phase 08.2 / ADR-0010 D10-05, D-18).
 *
 * Defaults are applied at the figma source-adapter boundary (D-19), NOT at
 * config-resolve time, so `@designspec/core` stays free of source-adapter
 * specifics.
 *
 * Default values when omitted (D-16):
 *   - `collapseSingleChildWrappers`: `true`
 *   - `keepNamedFrames`: `true`
 *   - `minMeaningfulStyles`: `1`
 *   - `shouldKeep`: `undefined` (no predicate)
 *
 * `shouldKeep` is **veto-only** per D-14: returning `true` FORCES keep;
 * returning `false` defers to the declarative collapse rules.
 */
export interface TreeNormalizerOptions {
  /** Collapse single-child auto-named wrappers when their `NodeStyle` is empty (D-14). */
  collapseSingleChildWrappers?: boolean
  /** Treat designer-named frames as "named" and never collapse them (D-14, D-11). */
  keepNamedFrames?: boolean
  /** Floor on the number of meaningful `NodeStyle` keys before a node is considered collapsible. */
  minMeaningfulStyles?: number
  /**
   * Per-node escape-hatch predicate. The `node` parameter is typed as `unknown`
   * to avoid a `core/config → core/ir` type-only import cycle; callers in the
   * adapter layer narrow to `TreeNode` at the point of use. The `ctx` block
   * carries the host component's name so user predicates can scope decisions.
   */
  shouldKeep?: (node: unknown, ctx: { componentName: string }) => boolean
}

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
  /**
   * Tree-normalizer collapse-pass options (Phase 08.2 / ADR-0010 D-18).
   *
   * Consumed by the figma source adapter's `defaultNormalizer` after the
   * variant-grouping step (D-12, D-13). Defaults applied at the adapter
   * boundary (D-19) — see {@link TreeNormalizerOptions} for default values.
   *
   * Optional: when omitted, the adapter applies all defaults (collapse on,
   * keep-named-frames on, `minMeaningfulStyles: 1`, no predicate).
   */
  tree?: TreeNormalizerOptions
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
