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
   * Sub-component names referenced inside this component (D8-01 / ADR-0008).
   *
   * Populated by the figma extractor's INSTANCE-descendant walk in Phase 8 Plan 02;
   * alphabetized; deduplicated. Optional at the type level so existing producers and
   * fixtures don't need to be updated atomically with this declaration (must_haves
   * "purely additive type-level change"). Once Plan 02 lands, every producer will
   * always emit a (possibly empty) array; the emitter omits the corresponding
   * frontmatter key when the array is empty or absent (D8-08).
   */
  composition?: string[]
}

/**
 * Variant properties never appear in `Prop[]` — they always feed `VariantMatrix`.
 */
export type Prop
  = | { kind: 'boolean', name: string, default: boolean }
    | { kind: 'text', name: string, default?: string }
    | { kind: 'instanceSwap', name: string, allowedComponents: string[] /* Component.name values */ }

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
