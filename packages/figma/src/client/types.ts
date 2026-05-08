/**
 * Hand-declared subset of the Figma OpenAPI spec — only fields Phase 4 reads
 * (D4-04). NOT pulling `figma/rest-api-spec` as a codegen dep; small surface,
 * faster to evolve.
 *
 * Per D2-08: this file MUST have zero runtime imports — type-only consumers
 * MUST NOT pull anything into their bundle.
 *
 * Per Pitfalls 3 + 4 (04-RESEARCH.md): `meta.variables`, `meta.variableCollections`,
 * `componentPropertyDefinitions`, `styleOverrideTable` are Records (NOT arrays).
 *
 * Source-of-truth line numbers in the Figma OpenAPI spec
 * (`https://github.com/figma/rest-api-spec/blob/main/openapi/openapi.yaml`):
 *   - LocalVariable                lines 8039-8112
 *   - LocalVariableCollection      lines 7952-8038
 *   - VariableAlias                lines 5872-5887
 *   - ComponentPropertyDefinition  lines 5663-5689
 *   - TypeStyle.boundVariables     lines 5592-5612
 *   - Paint.boundVariables.color   lines 4718-4724
 *   - BaseShadowEffect             lines 5031-5045
 *   - styleOverrideTable           lines 3567-3570
 */

// ============================================================================
// Common shapes
// ============================================================================

export interface RGBA {
  r: number
  g: number
  b: number
  a: number
}

export interface VariableAlias {
  type: 'VARIABLE_ALIAS'
  /** Numeric file-local id, e.g. `VariableID:1:1`. Resolves to a cross-file `key` via the response's lookup (D4-12 two-pass). */
  id: string
}

// ============================================================================
// Variables (GET /v1/files/:file_key/variables/local)
// ============================================================================

export type VariableValue
  = | RGBA
    | number
    | string
    | boolean
    | VariableAlias

export interface LocalVariable {
  /** Numeric file-local id (e.g. `VariableID:1:1`). */
  id: string
  /** Cross-file-stable key — D4-12 uses this as `TokenVariable.id`. */
  key: string
  name: string
  resolvedType: 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN' | string /* OpenAPI promises stable enum but reserves future types */
  /** Keyed by `LocalVariableCollection.modes[].modeId`. */
  valuesByMode: Record<string, VariableValue>
  variableCollectionId: string
  description?: string
  hiddenFromPublishing?: boolean
  scopes?: string[]
  codeSyntax?: Record<string, string>
}

export interface LocalVariableCollectionMode {
  modeId: string
  name: string
}

export interface LocalVariableCollection {
  id: string
  key: string
  name: string
  modes: LocalVariableCollectionMode[]
  defaultModeId: string
  hiddenFromPublishing?: boolean
  variableIds?: string[]
}

export interface GetLocalVariablesResponse {
  status: 200
  error: false
  meta: {
    /** Pitfall 3: this is a Record, NOT an array. Iterate via `Object.values()`. */
    variables: Record<string, LocalVariable>
    /** Pitfall 3: this is a Record, NOT an array. */
    variableCollections: Record<string, LocalVariableCollection>
  }
}

// ============================================================================
// Components (GET /v1/files/:file_key)
// ============================================================================

export interface BoundColorVariable {
  color?: VariableAlias
}

export interface FigmaPaint {
  type: 'SOLID' | 'GRADIENT_LINEAR' | 'GRADIENT_RADIAL' | 'GRADIENT_ANGULAR' | 'GRADIENT_DIAMOND' | 'IMAGE' | 'EMOJI' | 'VIDEO' | string
  color?: RGBA
  opacity?: number
  visible?: boolean
  /** D4-17 + Pitfall 4: bound color via VariableAlias. */
  boundVariables?: BoundColorVariable
}

export interface FigmaEffectBoundVariables {
  /** D4-17 sketches `effects[i].color`; non-color shadow bindings (radius/spread/offsetX/offsetY) deferred per Open Question 1. */
  color?: VariableAlias
  radius?: VariableAlias
  spread?: VariableAlias
  offsetX?: VariableAlias
  offsetY?: VariableAlias
}

export interface FigmaEffect {
  type: 'INNER_SHADOW' | 'DROP_SHADOW' | 'LAYER_BLUR' | 'BACKGROUND_BLUR' | string
  visible?: boolean
  radius?: number
  spread?: number
  color?: RGBA
  offset?: { x: number, y: number }
  boundVariables?: FigmaEffectBoundVariables
}

/** D4-18 — typography fields with VariableAlias bindings (8 fields per OpenAPI line 5592-5612). */
export interface FigmaTypeStyleBoundVariables {
  fontFamily?: VariableAlias
  fontSize?: VariableAlias
  fontStyle?: VariableAlias
  fontWeight?: VariableAlias
  letterSpacing?: VariableAlias
  lineHeight?: VariableAlias
  paragraphSpacing?: VariableAlias
  paragraphIndent?: VariableAlias
}

export interface FigmaTypeStyle {
  fontFamily?: string
  fontSize?: number
  fontStyle?: string
  fontWeight?: number
  letterSpacing?: number
  lineHeight?: { value: number, unit: string } | number
  paragraphSpacing?: number
  paragraphIndent?: number
  boundVariables?: FigmaTypeStyleBoundVariables
}

/** D4-19 — `styleOverrideTable` is a Record keyed by characterStyleOverrides id. */
export type StyleOverrideTable = Record<string, FigmaTypeStyle>

/** D4-14 — REST returns SLOT despite OpenAPI not listing it; D4-15 graceful-degradation handles missing entries. */
export type FigmaPropertyType = 'BOOLEAN' | 'INSTANCE_SWAP' | 'TEXT' | 'VARIANT' | 'SLOT' | string

export interface FigmaPropertyDefPreferredValue {
  type: 'COMPONENT' | 'COMPONENT_SET'
  key: string
}

export interface FigmaPropertyDef {
  type: FigmaPropertyType
  defaultValue?: boolean | string | number
  preferredValues?: FigmaPropertyDefPreferredValue[]
  variantOptions?: string[]
  description?: string
}

/** D4-16 — base node shape. SlotNode children appear with `type: 'SLOT'` (Plugin API confirmed; D4-15 fallback). */
export interface FigmaNodeBase {
  id: string
  name: string
  type: string
  visible?: boolean
  children?: FigmaNodeBase[]
  fills?: FigmaPaint[]
  strokes?: FigmaPaint[]
  effects?: FigmaEffect[]
  /** Only present on TextNodes — D4-18 nested-under-style requirement. */
  style?: FigmaTypeStyle
  /** Pitfall 4 — Record, not array. */
  styleOverrideTable?: StyleOverrideTable
  characters?: string
}

export interface FigmaComponentNode extends FigmaNodeBase {
  type: 'COMPONENT' | 'COMPONENT_SET' | string
  /** Cross-file-stable key — D4-12. */
  key: string
  /** Pitfall 3 — Record, not array. */
  componentPropertyDefinitions?: Record<string, FigmaPropertyDef>
  componentSetId?: string
}

/** Top-level `components` Record metadata only (Pitfall 4). */
export interface FigmaComponentMeta {
  key: string
  name: string
  description: string
  componentSetId?: string
  documentationLinks?: { uri: string }[]
  remote?: boolean
}

/** Top-level `componentSets` Record metadata only. */
export interface FigmaComponentSetMeta {
  key: string
  name: string
  description: string
  documentationLinks?: { uri: string }[]
  remote?: boolean
}

export interface GetFileResponse {
  name: string
  lastModified: string
  version: string
  document: FigmaNodeBase
  /** Pitfall 4 — metadata Record only. Properties/fills/effects/children live on the document tree. */
  components: Record<string, FigmaComponentMeta>
  componentSets: Record<string, FigmaComponentSetMeta>
  schemaVersion: number
  styles: Record<string, unknown>
  thumbnailUrl?: string
}

export interface GetFileMetaResponse {
  file: {
    name: string
    lastModified: string
    version: string
    /** Used by `figmaUrl` deep-links surfaced in Issues (Phase 7 `validate`). */
    fileKey?: string
  }
}
