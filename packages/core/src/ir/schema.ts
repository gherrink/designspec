import type {
  Component,
  Ir,
  Prop,
  Slot,
  TokenCollection,
  TokenMode,
  TokenReference,
  TokenValue,
  TokenVariable,
  VariantMatrix,
} from './types.js'
import { z } from 'zod'

// ============================================================================
// Tokens (no recursion — RESEARCH.md Pattern 1: postfix `satisfies z.ZodType<T>`)
// ============================================================================

export const TokenModeSchema = z.object({
  id: z.string(),
  name: z.string(),
}) satisfies z.ZodType<TokenMode>

export const TokenValueSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('literal'), value: z.union([z.string(), z.number(), z.boolean()]) }),
  z.object({ kind: z.literal('alias'), ref: z.string() }),
]) satisfies z.ZodType<TokenValue>

export const TokenVariableSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.union([z.literal('COLOR'), z.literal('FLOAT'), z.literal('STRING'), z.literal('BOOLEAN')]),
  values: z.record(z.string(), TokenValueSchema),
  description: z.string().optional(),
}) satisfies z.ZodType<TokenVariable>

export const TokenCollectionSchema = z.object({
  id: z.string(),
  name: z.string(),
  modes: z.array(TokenModeSchema),
  variables: z.array(TokenVariableSchema),
}) satisfies z.ZodType<TokenCollection>

// ============================================================================
// Components — non-recursive subschemas first
// ============================================================================

export const PropSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('boolean'), name: z.string(), default: z.boolean() }),
  z.object({ kind: z.literal('text'), name: z.string(), default: z.string().optional() }),
  z.object({ kind: z.literal('instanceSwap'), name: z.string(), allowedComponents: z.array(z.string()) }),
]) satisfies z.ZodType<Prop>

export const SlotSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  preferredComponents: z.array(z.string()),
  hasDefaultContent: z.boolean(),
  nodeId: z.string().optional(),
}) satisfies z.ZodType<Slot>

export const TokenReferenceSchema = z.object({
  property: z.string(),
  tokenName: z.string(),
}) satisfies z.ZodType<TokenReference>

const SourceSchema = z.object({
  figmaKey: z.string(),
  figmaName: z.string(),
  nodeId: z.string(),
})

// ============================================================================
// Recursive cycle — Component ↔ VariantMatrix (RESEARCH.md Pattern 2: PREFIX z.ZodType<T>)
// All three annotations are mandatory (RESEARCH.md Pitfall 1).
// ============================================================================

export const ComponentSchema: z.ZodType<Component> = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  source: SourceSchema,
  props: z.array(PropSchema),
  slots: z.array(SlotSchema),
  tokensUsed: z.array(TokenReferenceSchema),
  notes: z.array(z.string()),
  get variants(): z.ZodNullable<z.ZodType<VariantMatrix>> {
    // Recursive cycle: ComponentSchema ↔ VariantMatrixSchema. The getter resolves
    // VariantMatrixSchema lazily at parse time, so the forward reference is
    // intentional (RESEARCH.md Pattern 2 / Pitfall 1).
    // eslint-disable-next-line ts/no-use-before-define
    return z.nullable(VariantMatrixSchema)
  },
})

export const VariantMatrixSchema: z.ZodType<VariantMatrix> = z.object({
  axes: z.array(z.object({ name: z.string(), values: z.array(z.string()) })),
  entries: z.record(
    z.string(),
    z.lazy((): z.ZodType<Partial<Component>> =>
      z.object({
        id: z.string().optional(),
        name: z.string().optional(),
        description: z.string().optional(),
        source: SourceSchema.optional(),
        props: z.array(PropSchema).optional(),
        slots: z.array(SlotSchema).optional(),
        tokensUsed: z.array(TokenReferenceSchema).optional(),
        notes: z.array(z.string()).optional(),
        variants: z.lazy(() => VariantMatrixSchema).nullable().optional(),
      }),
    ),
  ),
})

// ============================================================================
// Top-level Ir (non-recursive — back to postfix `satisfies`)
// ============================================================================

export const IrSchema = z.object({
  source: z.object({
    fileId: z.string(),
    fileName: z.string(),
    fileVersion: z.string(),
    // Validate the ISO-timestamp invariant the type's TSDoc already promises (D2-24).
    // `z.iso.datetime()` is a pure string-format validator — it does NOT transform
    // input/output types — so D2-03 (no `z.transform` / `z.preprocess` / `z.coerce`)
    // is unaffected and the `satisfies z.ZodType<Ir>` cross-check below stays sound.
    pulledAt: z.iso.datetime(),
    designspecVersion: z.string(),
  }),
  tokens: z.array(TokenCollectionSchema),
  components: z.array(ComponentSchema),
}) satisfies z.ZodType<Ir>
