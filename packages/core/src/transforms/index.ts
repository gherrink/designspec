/**
 * Transforms sub-barrel — re-exports the four built-in transforms (filter,
 * rename, groupVariants, annotate) under both flat-named exports (tree-shake
 * friendly) AND a bundled `transforms` namespace (matches the documented user
 * API per `docs/examples/designspec.config.ts` and `docs/technical-spec.md:330`).
 *
 * Per D3-08: BOTH styles ship. Named exports are tree-shake-friendly; the
 * `transforms` namespace matches the documented public API (`import { transforms }
 * from 'designspec'`) and is what users see in the worked example.
 *
 * Per D3-21 / Phase 4 contract: `groupVariantsHelper` is re-exported publicly so
 * Phase 4's Figma adapter can import the pure IR-grouping algorithm and reuse
 * it from its default normalizer without crossing internal package boundaries.
 *
 * Per RESEARCH.md Pitfall 6 / D2-08: split-form barrels under
 * `verbatimModuleSyntax: true` use TWO separate `export { ... } from`
 * lines for runtime values vs `export type { ... } from` lines for types.
 * This file ships only RUNTIME values; no type re-exports here (the *Opts
 * types stay co-located with their factories per inlined-types convention).
 */

import { annotate } from './annotate.js'
import { filter } from './filter.js'
import { groupVariants } from './groupVariants.js'
import { rename } from './rename.js'

// Named flat exports (tree-shake friendly).
export { annotate } from './annotate.js'
export { filter } from './filter.js'
export { groupVariants, groupVariantsHelper } from './groupVariants.js'
export { rename } from './rename.js'

// Bundled namespace — matches docs/examples/designspec.config.ts user-facing API.
// `as const` so consumers get exact-name typing on `transforms.filter`, etc.
export const transforms = { annotate, filter, groupVariants, rename } as const
