import type { EmitContext, EmitResult, Emitter, SourceAdapter, SourceContext } from '../interfaces/index.js'
import type { Ir } from '../ir/types.js'
import type { Transform } from '../pipeline/types.js'
import type { Config, TreeNormalizerOptions } from './types.js'
import { z } from 'zod'

/**
 * Zod schema for the user-authored `Config` shape.
 *
 * Per RESEARCH.md V5 Input Validation + RESEARCH.md "Don't Hand-Roll":
 * the schema validates STRUCTURE — that `source` is an adapter-shaped object,
 * `emitters` is an array of emitter-shaped objects, and `pipeline` is an array
 * of functions. It does NOT recurse into the adapters' opaque internals
 * (those are first-party trust boundaries).
 *
 * `z.custom<T>(predicate)` is the documented escape hatch for non-introspectable
 * function values — Zod's `z.function()` was deprecated in 4.x and isn't
 * appropriate for structural-shape checks. The predicate gives us the
 * `is a function?` runtime check; the type parameter keeps `z.infer<typeof
 * ConfigSchema>` assignable to `Config` so the postfix `satisfies z.ZodType<Config>`
 * stays sound (Pattern 1).
 *
 * Per D2-03: NO `z.transform`, `z.preprocess`, `z.coerce` here — those break
 * the `satisfies z.ZodType<T>` cross-check under input/output asymmetry.
 */

const SourceAdapterSchema = z.object({
  name: z.string(),
  pull: z.custom<(ctx: SourceContext) => Promise<Ir>>(v => typeof v === 'function', {
    message: 'expected `source.pull` to be a function',
  }),
}) satisfies z.ZodType<SourceAdapter>

const EmitterSchema = z.object({
  name: z.string(),
  emit: z.custom<(ir: Ir, ctx: EmitContext) => Promise<EmitResult>>(v => typeof v === 'function', {
    message: 'expected `emitter.emit` to be a function',
  }),
}) satisfies z.ZodType<Emitter>

const TransformFn = z.custom<Transform>(v => typeof v === 'function', {
  message: 'expected each pipeline entry to be a function',
})

/**
 * Tree-normalizer collapse-pass options (Phase 08.2 / ADR-0010 D-18).
 *
 * Validates the 4-knob shape declared in `config/types.ts`. The `shouldKeep`
 * predicate uses the same `z.custom<T>(v => typeof v === 'function')` escape
 * hatch as `SourceAdapter.pull` / `Emitter.emit` / `pipeline[]` above (Zod's
 * `z.function()` was deprecated in 4.x). Defaults are NOT applied here —
 * resolution happens at the figma source-adapter boundary per D-19.
 */
const TreeNormalizerOptionsSchema = z.object({
  collapseSingleChildWrappers: z.boolean().optional(),
  keepNamedFrames: z.boolean().optional(),
  minMeaningfulStyles: z.number().int().nonnegative().optional(),
  shouldKeep: z.custom<(node: unknown, ctx: { componentName: string }) => boolean>(
    v => typeof v === 'function',
    { message: 'expected `tree.shouldKeep` to be a function' },
  ).optional(),
}) satisfies z.ZodType<TreeNormalizerOptions>

export const ConfigSchema = z.object({
  source: SourceAdapterSchema,
  emitters: z.array(EmitterSchema),
  pipeline: z.array(TransformFn),
  outDir: z.string().optional(),
  tree: TreeNormalizerOptionsSchema.optional(),
}) satisfies z.ZodType<Config>
