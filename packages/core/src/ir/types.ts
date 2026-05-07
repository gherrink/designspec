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
}

export interface VariantMatrix {
  axes: { name: string, values: string[] }[]
  /**
   * Entries are sparse — only present when distinct from the default.
   * Keyed by axis-value tuple, e.g. `"size=md,tone=primary"`.
   */
  entries: Record<string, Partial<Component>>
}
