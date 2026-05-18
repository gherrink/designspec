import type {
  Component,
  ElementNode,
  InstanceNode,
  Ir,
  NodeStyle,
  NodeTokenReference,
  Prop,
  Slot,
  SlotNode,
  TextNode,
  TokenCollection,
  TokenMode,
  TokenOrLiteral,
  TokenReference,
  TokenValue,
  TokenVariable,
  TreeNode,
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
  z.object({ kind: z.literal('instanceSwap'), name: z.string(), default: z.string().optional(), allowedComponents: z.array(z.string()) }),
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
  nodeName: z.string().optional(),
}) satisfies z.ZodType<TokenReference>

const SourceSchema = z.object({
  figmaKey: z.string(),
  figmaName: z.string(),
  nodeId: z.string(),
})

// ============================================================================
// Tree-shaped IR (Phase 08.2 / ADR-0010)
//
// `TreeNode` is a discriminated union over `kind` per D-02. Sub-schemas split
// into two groups:
//
//   1. Non-recursive sub-schemas (NodeStyle, NodeTokenReference, TokenOrLiteral)
//      use Pattern 1 — postfix `satisfies z.ZodType<T>`.
//
//   2. Recursive sub-schemas (ElementNode owns `children: TreeNode[]`) use
//      Pattern 2 — PREFIX `z.ZodType<T>` annotation, all annotations
//      mandatory per RESEARCH.md Pitfall 1 / GitHub issue colinhacks/zod#1504.
//      `TreeNodeSchema` itself wraps a `z.discriminatedUnion('kind', ...)` in
//      `z.lazy()` — the explicit prefix annotation gives Zod the discriminator
//      metadata it needs at construction time.
// ============================================================================

const TokenOrLiteralSchema = z.union([
  z.object({ token: z.string() }),
  z.object({ value: z.union([z.string(), z.number()]) }),
]) satisfies z.ZodType<TokenOrLiteral>

const NodeStyleSchema = z.object({
  flow: z.union([z.literal('row'), z.literal('column'), z.literal('wrap')]).optional(),
  gap: TokenOrLiteralSchema.optional(),
  padding: z.object({
    top: TokenOrLiteralSchema.optional(),
    right: TokenOrLiteralSchema.optional(),
    bottom: TokenOrLiteralSchema.optional(),
    left: TokenOrLiteralSchema.optional(),
  }).optional(),
  align: z.union([
    z.literal('start'),
    z.literal('center'),
    z.literal('end'),
    z.literal('stretch'),
    z.literal('baseline'),
  ]).optional(),
  justify: z.union([
    z.literal('start'),
    z.literal('center'),
    z.literal('end'),
    z.literal('between'),
    z.literal('around'),
    z.literal('evenly'),
  ]).optional(),
  radius: TokenOrLiteralSchema.optional(),
  borderWidth: TokenOrLiteralSchema.optional(),
  size: z.object({
    width: z.union([TokenOrLiteralSchema, z.literal('fill'), z.literal('hug')]).optional(),
    height: z.union([TokenOrLiteralSchema, z.literal('fill'), z.literal('hug')]).optional(),
  }).optional(),
}) satisfies z.ZodType<NodeStyle>

const NodeTokenReferenceSchema = z.object({
  property: z.string(),
  tokenName: z.string(),
}) satisfies z.ZodType<NodeTokenReference>

// Recursive cycle (D-03). `TreeNodeSchema` is a `z.discriminatedUnion('kind', …)`
// over the four node-kind sub-schemas. `ElementNodeSchema` owns the recursion
// point (`children: TreeNode[]`) — resolved lazily via the `get children()`
// getter idiom that matches the existing `ComponentSchema.variants` getter
// (lines below).
//
// IMPORTANT — Zod 4 typing nuance (RESEARCH.md Pitfall 1, GitHub issue
// colinhacks/zod#1504): the four node-kind sub-schemas MUST NOT carry the
// prefix `z.ZodType<T>` annotation. That annotation strips Zod 4's internal
// `_zod.propValues` discriminator-metadata, which then makes the schemas
// invalid inputs to `z.discriminatedUnion('kind', [...])`. We let TS infer the
// schema type instead and use `satisfies z.ZodType<T>` as a postfix check to
// ensure the inferred shape matches the hand-written TS interface.
//
// `TreeNodeSchema` itself MUST keep the prefix `z.ZodType<TreeNode>` annotation
// — that is the published-surface type the getter inside `ElementNodeSchema`
// forward-references, and it closes the recursive cycle. Wrapping in `z.lazy()`
// is unnecessary because the recursion is already deferred by the getter.

const TextNodeSchema = z.object({
  kind: z.literal('text'),
  id: z.string(),
  name: z.string(),
  style: NodeStyleSchema.optional(),
  tokens: z.array(NodeTokenReferenceSchema).optional(),
  visibleBoundProp: z.string().optional(),
  content: z.string().optional(),
  boundProp: z.string().optional(),
}) satisfies z.ZodType<TextNode>

const InstanceNodeSchema = z.object({
  kind: z.literal('instance'),
  id: z.string(),
  name: z.string(),
  style: NodeStyleSchema.optional(),
  tokens: z.array(NodeTokenReferenceSchema).optional(),
  visibleBoundProp: z.string().optional(),
  componentName: z.string(),
  overrides: z.record(
    z.string(),
    z.union([z.string(), z.object({ prop: z.string() })]),
  ).optional(),
  boundProp: z.string().optional(),
}) satisfies z.ZodType<InstanceNode>

const SlotNodeSchema = z.object({
  kind: z.literal('slot'),
  id: z.string(),
  name: z.string(),
  style: NodeStyleSchema.optional(),
  tokens: z.array(NodeTokenReferenceSchema).optional(),
  visibleBoundProp: z.string().optional(),
  slotName: z.string(),
}) satisfies z.ZodType<SlotNode>

const ElementNodeSchema = z.object({
  kind: z.literal('element'),
  id: z.string(),
  name: z.string(),
  style: NodeStyleSchema.optional(),
  tokens: z.array(NodeTokenReferenceSchema).optional(),
  visibleBoundProp: z.string().optional(),
  get children(): z.ZodArray<z.ZodType<TreeNode>> {
    // Forward-ref the recursive cycle via the published-surface alias.
    // eslint-disable-next-line ts/no-use-before-define
    return z.array(TreeNodeSchema)
  },
}) satisfies z.ZodType<ElementNode>

export const TreeNodeSchema: z.ZodType<TreeNode> = z.discriminatedUnion('kind', [
  ElementNodeSchema,
  TextNodeSchema,
  InstanceNodeSchema,
  SlotNodeSchema,
])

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
  // Phase 08.2 / ADR-0010 D-01: Component.tree is REQUIRED (no `.optional()`).
  // The legacy `composition: z.array(z.string()).optional()` field (D8-01) is
  // REMOVED — the figma extractor populates `tree`, the mdx emitter derives the
  // sub-component-name list at emit time by walking the tree (D-32).
  tree: TreeNodeSchema,
  get variants(): z.ZodNullable<z.ZodType<VariantMatrix>> {
    // Recursive cycle: ComponentSchema ↔ VariantMatrixSchema. The getter resolves
    // VariantMatrixSchema lazily at parse time, so the forward reference is
    // intentional (RESEARCH.md Pattern 2 / Pitfall 1).
    // eslint-disable-next-line ts/no-use-before-define
    return z.nullable(VariantMatrixSchema)
  },
})

export const VariantMatrixSchema: z.ZodType<VariantMatrix> = z.object({
  // D8-01: per-axis `default` is optional — omitted when Figma's
  // `componentPropertyDefinitions.<axis>.defaultValue` is missing or not one of
  // `axis.values` (the figma normalizer is responsible for the validity check
  // and warn-Issue routing per D8-05).
  axes: z.array(z.object({
    name: z.string(),
    values: z.array(z.string()),
    default: z.string().optional(),
  })),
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
        // Phase 08.2 / ADR-0010 D-01 + CR-01 (08.2-REVIEW): per-variant `tree`
        // overrides are preserved on the entries schema so two production
        // consumers see them after IR round-trip through `IrSchema.parse` /
        // `validateIr`:
        //   - D-13 variant-union builder (`figma/normalizer/tree.ts:329-338`)
        //     reads `entries[cellKey].tree` to extend the meaningful-id set
        //     across variant-tree shapes.
        //   - D-33 structural-diff detector (`mdx/body/schematic.ts:466-470`)
        //     reads `entries[cellKey].tree` to detect node-id-set divergence
        //     and emit the warn-Issue.
        // Without `tree` here, Zod's default `.strip()` mode would silently
        // drop the field on parse and BOTH features would degrade silently.
        // Per-variant rendering (ADR-0011) is still future work — the field
        // is preserved purely so the variant-union and structural-diff
        // signals survive round-trip.
        tree: z.lazy(() => TreeNodeSchema).optional(),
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
