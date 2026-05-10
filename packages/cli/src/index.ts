export type {
  ChangeManifest,
  ChangeManifestComponentBuckets,
  ChangeManifestTokenBuckets,
} from './manifest/schema.js'
/**
 * Public API of `designspec` (CLI package, Phase 7 D7-02).
 *
 * Per D2-21 / D2-08 / D5-02 / D6-02: re-exports are FLAT + split-form.
 * Type-only re-exports use the `.ts` specifier; runtime re-exports use `.js`
 * (Phase 1 / Phase 2 convention).
 *
 * Public surface (locked by `tests/public-surface.test.ts` per D7-30):
 *   - defineConfig (runtime, re-exported from @designspec/core)
 *   - transforms (runtime, re-exported from @designspec/core)
 *   - Config, ResolvedConfig (types, re-exported from @designspec/core)
 *   - ChangeManifest, ChangeManifestComponentBuckets, ChangeManifestTokenBuckets
 *     (types, defined in `./manifest/schema.ts` — placeholder-only in Plan 01;
 *     Plan 04 ships the concrete Zod schema)
 *
 * The subpath barrels (`./figma`, `./mdx`, `./style-dictionary`) are SEPARATE
 * `export *` shells per ADR-0007 (single-install UX) and are NOT re-exported
 * from this index — that is intentional: bundlers tree-shake unused subpaths
 * out of the user's `import { ... } from 'designspec'` calls.
 */
export { defineConfig, transforms } from '@designspec/core'
export type { Config, ResolvedConfig } from '@designspec/core'
