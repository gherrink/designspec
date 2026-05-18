/**
 * Canonical TypeScript declarations for the @designspec/core Intermediate Representation.
 *
 * This file is the source of truth (D2-04). Zod schemas in `./schema.ts` are hand-written
 * and asserted against these types via `satisfies z.ZodType<T>` — the schemas conform to
 * the types, not the reverse.
 *
 * Per D2-08 / RESEARCH.md Architectural Responsibility Map: this file MUST have zero
 * runtime imports. Type-only consumers (`import type { Ir } from '@designspec/core'`)
 * MUST NOT pull Zod into their bundle.
 */

// ============================================================================
// Top-level shape
// ============================================================================

export interface Ir {
  source: {
    fileId: string
    fileName: string
    /** Figma file version ID. */
    fileVersion: string
    /**
     * ISO timestamp recording when the pull happened.
     *
     * Consumed by the change manifest only — emitters MUST strip it before writing.
     */
    pulledAt: string
    designspecVersion: string
  }
  tokens: TokenCollection[]
  components: Component[]
}

// ============================================================================
// Tokens
// ============================================================================

export interface TokenCollection {
  /** Stable, derived from Figma collection key. */
  id: string
  name: string
  modes: TokenMode[]
  variables: TokenVariable[]
}

export interface TokenMode {
  id: string
  /** e.g. "Light", "Dark". */
  name: string
}

export interface TokenVariable {
  id: string
  /** Dot-path normalized: `"color.brand.primary"`. */
  name: string
  type: 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN'
  /** Keyed by `TokenMode.id`. */
  values: Record<string, TokenValue>
  description?: string
}

export type TokenValue
  = | { kind: 'literal', value: string | number | boolean }
    | { kind: 'alias', ref: string /* TokenVariable.id */ }

// ============================================================================
// Components
// ============================================================================

export interface Component {
  /** Stable, derived from Figma component key. */
  id: string
  /** Normalized PascalCase. */
  name: string
  /** Verbatim from Figma component description. */
  description?: string
  source: {
    figmaKey: string
    /** Original Figma name before normalization. */
    figmaName: string
    nodeId: string
  }
  props: Prop[]
  slots: Slot[]
  tokensUsed: TokenReference[]
  variants: VariantMatrix | null
  /** Human-readable annotations rendered into the emitted MDX body. */
  notes: string[]
  /**
   * Tree-shaped composition of this component (Phase 08.2 / ADR-0010 D10-01).
   *
   * REQUIRED (D-01): every Component carries a `tree` field describing its
   * structural composition as a discriminated union over `kind`
   * (`element` / `text` / `instance` / `slot`). The figma extractor populates
   * the tree by walking the Figma COMPONENT/COMPONENT_SET subtree
   * (`@designspec/figma` Plan 02/03); the mdx emitter renders the tree as
   * the `## Schematic` body section (`@designspec/mdx` Plan 04).
   *
   * The legacy `composition: string[]` flat roll-up (Phase 8 D8-01 / ADR-0008)
   * is REMOVED from the IR; consumers that need the sub-component-name list
   * derive it on demand by walking `tree` and collecting every
   * `InstanceNode.componentName` (D-32).
   */
  tree: TreeNode
}

// ============================================================================
// Tree-shaped composition (Phase 08.2 / ADR-0010 D10-01, D10-02)
//
// `TreeNode` is a discriminated union over `kind` per D-02. The 4 node kinds
// share a `NodeBase` shape (id + name + optional style + optional tokens);
// `NodeBase` is intentionally NOT exported (D-04) — consumers narrow via the
// `kind` discriminator instead. Recursive cycle (`ElementNode.children:
// TreeNode[]`) is resolved at the schema level via `z.lazy()` (D-03).
// ============================================================================

/**
 * Internal helper interface — NOT exported (D-04).
 *
 * Every `TreeNode` carries `id` (Figma `node.id` verbatim per D-07), `name`
 * (normalized via the same `normalizeComponentName` helper the components
 * extractor uses per D-09), and the optional `style`/`tokens` channels.
 */
interface NodeBase {
  /** Figma `node.id` verbatim (e.g. `"180:1"`). Within-component unique by Figma. */
  id: string
  /** Element/text/instance/slot label after normalization. */
  name: string
  /** Layout vocabulary per the 7 D-20 keys (no background/border/color). */
  style?: NodeStyle
  /** Per-node token bindings (D-10); `nodeName` lives only on the flat roll-up (D-05). */
  tokens?: NodeTokenReference[]
  /**
   * Prop binding for conditional rendering — name of a `Prop` on the host
   * Component with `kind === 'boolean'`. When set, the node is rendered only
   * when the bound prop is `true`. Extracted from Figma's
   * `componentPropertyReferences.visible` (D8.3-07).
   */
  visibleBoundProp?: string
}

/**
 * Discriminated union over `kind` per D-02. The 4 node kinds map directly to
 * Figma's classification (D-08): `TEXT`→`text`, `INSTANCE`→`instance`,
 * `SLOT`→`slot`, everything-else (`FRAME`/`GROUP`/`RECTANGLE`/...)→`element`.
 */
export type TreeNode = ElementNode | TextNode | InstanceNode | SlotNode

/**
 * Container node — the recursion point. `children: TreeNode[]` is the cycle
 * resolved via `z.lazy()` in `schema.ts` (Pattern-2 per D-03).
 */
export interface ElementNode extends NodeBase {
  kind: 'element'
  children: TreeNode[]
}

/**
 * Text leaf — either prop-bound (`<Text>{boundProp}</Text>`) or literal content
 * (`<Text>literal</Text>`) or empty (`<Text></Text>`) per D-25 / D10-03.
 */
export interface TextNode extends NodeBase {
  kind: 'text'
  /** Literal content (escaped per D-26 at emit time). */
  content?: string
  /** Prop binding — name of a `Prop` on the host Component. */
  boundProp?: string
}

/**
 * Instance leaf — `INSTANCE`-typed Figma nodes are leaves in the v1 IR; their
 * internal structure belongs to the referenced component, not the host (D-08).
 */
export interface InstanceNode extends NodeBase {
  kind: 'instance'
  /** Resolved via `buildComponentKeyToName` (D-08). Matches a `Component.name`. */
  componentName: string
  /**
   * Per-property override values. Either a literal string (e.g. `'Save'`) or
   * a `{ prop }` reference forwarding from a parent prop (D10-04).
   */
  overrides?: Record<string, string | { prop: string }>
  /** Prop binding for an `instanceSwap` prop on the host Component. */
  boundProp?: string
}

/**
 * Slot leaf — references a `Component.slots[].name`. The slot's default
 * content (if any) is OWNED by the component schema; v1 does NOT descend
 * into the slot's default-content subtree from the host (D-08).
 */
export interface SlotNode extends NodeBase {
  kind: 'slot'
  /** Matches a `Component.slots[].name`. */
  slotName: string
}

/**
 * Layout vocabulary per D-20 / ADR-0010 D10-06: EXACTLY 8 keys. No
 * `background` / `border-COLOR` / `fill` — those route through `tokens` only.
 *
 * Phase 08.6 (2026-05-18): `borderWidth` added as the 8th key — structural
 * measurement, NOT color. D-20 amended; see ADR-0010 D10-06 amendment note.
 *
 * Keys not declared here are stripped on parse (Zod default `.strip()`).
 * New keys land via an ADR-0010 amendment with concrete justification.
 */
export interface NodeStyle {
  /** Layout direction. Mapped from Figma's `layoutMode` (D-17). */
  flow?: 'row' | 'column' | 'wrap'
  /** Inter-child spacing. Mapped from Figma's `itemSpacing` (D-17). */
  gap?: TokenOrLiteral
  /** Per-edge padding. Mapped from Figma's `paddingLeft|Right|Top|Bottom` (D-17). */
  padding?: { top?: TokenOrLiteral, right?: TokenOrLiteral, bottom?: TokenOrLiteral, left?: TokenOrLiteral }
  /** Cross-axis alignment. Mapped from Figma's `counterAxisAlignItems` (D-17). */
  align?: 'start' | 'center' | 'end' | 'stretch' | 'baseline'
  /** Main-axis distribution. Mapped from Figma's `primaryAxisAlignItems` (D-17). */
  justify?: 'start' | 'center' | 'end' | 'between' | 'around' | 'evenly'
  /** Corner radius. Mapped from Figma's `cornerRadius` (D-17). */
  radius?: TokenOrLiteral
  /** Border width. Mapped from Figma's uniform stroke-weight via boundVariables.individualStrokeWeights.BORDER_*_WEIGHT (per-edge uniformity check) OR raw scalar (D-17 — emitted only when strokes.length > 0). */
  borderWidth?: TokenOrLiteral
  /** Width/height. Mapped from Figma's `layoutSizingHorizontal|Vertical` (D-17). */
  size?: { width?: TokenOrLiteral | 'fill' | 'hug', height?: TokenOrLiteral | 'fill' | 'hug' }
}

/**
 * Either a token reference (`{ token: "spacing.md" }`) or a literal value
 * (`{ value: 8 }` / `{ value: "8px" }`). Literals route through `value`;
 * non-tokenized colors are intentionally NOT representable here per D-20.
 */
export type TokenOrLiteral = { token: string } | { value: number | string }

/**
 * Per-node token reference (D-10 / D-05). Distinct from the component-level
 * `TokenReference` above which keeps an optional `nodeName` for the flat
 * `Component.tokensUsed[]` roll-up — on the per-node flavor, the tree
 * position itself disambiguates so `nodeName` is intentionally omitted.
 */
export interface NodeTokenReference {
  /** e.g. `"background"`, `"border.color"`, `"text.color"`. */
  property: string
  /** Dot-path matching `TokenVariable.name`, e.g. `"color.brand.primary"`. */
  tokenName: string
}

/**
 * Variant properties never appear in `Prop[]` — they always feed `VariantMatrix`.
 */
export type Prop
  = | { kind: 'boolean', name: string, default: boolean }
    | { kind: 'text', name: string, default?: string }
    | { kind: 'instanceSwap', name: string, default?: string, allowedComponents: string[] /* Component.name values */ }

export interface Slot {
  /** From the SLOT property name (sanitized; trailing `#0:N` identifiers stripped). */
  name: string
  /** From the SLOT property description (Figma supports this on slots only). */
  description?: string
  /** `Component.name` values resolved from Figma's `preferredValues`. */
  preferredComponents: string[]
  /** `true` when the slot ships with default content in Figma. */
  hasDefaultContent: boolean
  /**
   * Figma node ID of the SlotNode in the main component; consumed by `validate` for
   * deep-linking.
   *
   * Emitters MUST NOT serialize this field.
   */
  nodeId?: string
}

export interface TokenReference {
  /** e.g. `"background"`, `"padding.x"`, `"typography.heading"`. */
  property: string
  /** Dot-path matching `TokenVariable.name`, e.g. `"color.brand.primary"`. */
  tokenName: string
  /**
   * Originating descendant node name when the binding lives on a CHILD of the
   * COMPONENT root. OMITTED when the binding is on the root itself.
   *
   * Surfaced in MDX `## Tokens` as `` - `{property}` (`{nodeName}`) → `{tokenName}` ``
   * to disambiguate same-property bindings across siblings (e.g. button outer
   * `border` vs descendant `shape` strokes both labeled `border`).
   */
  nodeName?: string
}

export interface VariantMatrix {
  /**
   * Per-axis declaration. `default` (D8-01 / ADR-0008) is the optional default
   * value for this axis — populated when Figma's
   * `componentPropertyDefinitions.<axis>.defaultValue` is set and valid; omitted
   * otherwise. Emitters render it in the Variants table (D8-13) and frontmatter
   * (D8-09).
   */
  axes: { name: string, values: string[], default?: string }[]
  /**
   * Entries are sparse — only present when distinct from the default.
   * Keyed by axis-value tuple, e.g. `"size=md,tone=primary"`.
   */
  entries: Record<string, Partial<Component>>
}
