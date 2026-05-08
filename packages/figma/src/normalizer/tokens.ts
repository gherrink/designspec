import type { Issue, TokenCollection, TokenValue, TokenVariable } from '@designspec/core'
import type {
  GetLocalVariablesResponse,
  LocalVariable,
  RGBA,
  VariableAlias,
  VariableValue,
} from '../client/types.ts'
import { warn } from '@designspec/core'

/**
 * Normalize a Figma `GET /v1/files/:file_key/variables/local` response into
 * `TokenCollection[]` (D4-09 steps 1-3, D4-12, D4-13).
 *
 * Returns `{ collections, issues: Omit<Issue, 'source'>[] }` — caller stamps
 * `source: 'source'` per D4-29 (typically via `ctx.log.warn`).
 *
 * Two-pass alias resolution (D4-12 + Pattern 1 in 04-RESEARCH.md):
 *   1. Build `Map<numericId, key>` over every variable.
 *   2. Walk values; translate `VARIABLE_ALIAS.id` (numeric) → `key` (cross-file
 *      stable). Cross-library misses fall back to the numeric id with a `warn`.
 *
 * Empty-key fallback (Pitfall 8 / D4-12 defensive): if `variable.key` is the
 * empty string, fall back to `variable.id` and emit a `warn`. Same for
 * `collection.key`.
 *
 * Unsupported variable types (D4-13): drop + `warn`. Only `COLOR | FLOAT |
 * STRING | BOOLEAN` are supported per `packages/core/src/ir/types.ts:54`.
 *
 * Name normalization (D4-09 step 5 / `Component.name` IR convention): replace
 * `/` with `.` so Figma's `color/brand/primary` becomes the IR's
 * `color.brand.primary` (per `packages/core/src/ir/types.ts:55`).
 *
 * RGBA serialization (planner choice — Pitfall 9 + D4-11): COLOR variable
 * values are flattened to a hex string `#rrggbbaa` (lowercase). This
 * canonicalizes the float→string conversion at the boundary so downstream
 * `inferTokens` (Plan 07) can do strict-equality matching on hex strings
 * without floating-point pitfalls.
 */

const SUPPORTED_TYPES = new Set(['COLOR', 'FLOAT', 'STRING', 'BOOLEAN'] as const)

type SupportedType = 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN'

function isSupportedType(t: string): t is SupportedType {
  return SUPPORTED_TYPES.has(t as SupportedType)
}

function clamp01(n: number): number {
  if (Number.isNaN(n))
    return 0
  if (n < 0)
    return 0
  if (n > 1)
    return 1
  return n
}

function toHexComponent(n: number): string {
  const v = Math.round(clamp01(n) * 255)
  return v.toString(16).padStart(2, '0')
}

function rgbaToHex(c: RGBA): string {
  return `#${toHexComponent(c.r)}${toHexComponent(c.g)}${toHexComponent(c.b)}${toHexComponent(c.a)}`
}

function isVariableAlias(v: VariableValue): v is VariableAlias {
  return typeof v === 'object' && v !== null && 'type' in v && (v as { type?: string }).type === 'VARIABLE_ALIAS'
}

function literalFromValue(value: VariableValue, type: SupportedType): TokenValue {
  if (type === 'COLOR') {
    // Treat any object value as RGBA; non-object COLORs are spec-impossible — fall back to a black hex.
    if (typeof value === 'object' && value !== null && 'r' in value)
      return { kind: 'literal', value: rgbaToHex(value as RGBA) }
    return { kind: 'literal', value: '#00000000' }
  }
  if (type === 'FLOAT')
    return { kind: 'literal', value: typeof value === 'number' ? value : 0 }
  if (type === 'STRING')
    return { kind: 'literal', value: typeof value === 'string' ? value : '' }
  // BOOLEAN
  return { kind: 'literal', value: Boolean(value) }
}

function normalizeName(figmaName: string): string {
  // D4-09 step 5 / IR convention: dot-path. Replace `/` separators only;
  // leave the rest (including spaces) for user-side rename transforms.
  return figmaName.replace(/\//g, '.')
}

export function normalizeTokens(
  response: GetLocalVariablesResponse,
): { collections: TokenCollection[], issues: Omit<Issue, 'source'>[] } {
  const issues: Omit<Issue, 'source'>[] = []

  // Pitfall 3: meta.variableCollections is a Record, NOT an array.
  const collectionsRecord = response.meta?.variableCollections ?? {}
  const variablesRecord = response.meta?.variables ?? {}

  // Pass 1 — numericId → key lookup over EVERY variable (D4-12 / Pattern 1).
  const idLookup = new Map<string, string>()
  for (const variable of Object.values(variablesRecord)) {
    const key = variable.key && variable.key.length > 0 ? variable.key : variable.id
    idLookup.set(variable.id, key)
  }

  // Build per-collection variable lists keyed by collection numericId.
  const variablesByCollection = new Map<string, LocalVariable[]>()
  for (const variable of Object.values(variablesRecord)) {
    const list = variablesByCollection.get(variable.variableCollectionId) ?? []
    list.push(variable)
    variablesByCollection.set(variable.variableCollectionId, list)
  }

  const collections: TokenCollection[] = []

  for (const collection of Object.values(collectionsRecord)) {
    let collectionId: string
    if (collection.key && collection.key.length > 0) {
      collectionId = collection.key
    }
    else {
      collectionId = collection.id
      issues.push(warn(`collection '${collection.name}' has empty key; using file-local id (id-stability not guaranteed across pulls)`))
    }

    const tokenVariables: TokenVariable[] = []
    const collectionVariables = variablesByCollection.get(collection.id) ?? []

    for (const variable of collectionVariables) {
      // D4-13: skip unsupported types
      if (!isSupportedType(variable.resolvedType)) {
        issues.push(warn(`variable '${variable.name}' has unsupported type '${variable.resolvedType}'`, { tokenName: variable.name }))
        continue
      }
      const type: SupportedType = variable.resolvedType

      // D4-12: id strategy + empty-key fallback (Pitfall 8)
      let variableId: string
      if (variable.key && variable.key.length > 0) {
        variableId = variable.key
      }
      else {
        variableId = variable.id
        issues.push(warn(`variable '${variable.name}' has empty key; using file-local id (id-stability not guaranteed across pulls)`, { tokenName: variable.name }))
      }

      const values: Record<string, TokenValue> = {}
      for (const [modeId, raw] of Object.entries(variable.valuesByMode)) {
        if (isVariableAlias(raw)) {
          const targetKey = idLookup.get(raw.id)
          if (targetKey) {
            values[modeId] = { kind: 'alias', ref: targetKey }
          }
          else {
            // Cross-library miss — emit warn, store numeric id as fallback (D4-12).
            issues.push(warn(`variable '${variable.name}' alias references variable not in response (id=${raw.id}); storing numeric id as fallback`, { tokenName: variable.name }))
            values[modeId] = { kind: 'alias', ref: raw.id }
          }
        }
        else {
          values[modeId] = literalFromValue(raw, type)
        }
      }

      const tokenVariable: TokenVariable = {
        id: variableId,
        name: normalizeName(variable.name),
        type,
        values,
        ...(variable.description ? { description: variable.description } : {}),
      }
      tokenVariables.push(tokenVariable)
    }

    collections.push({
      id: collectionId,
      name: collection.name,
      modes: collection.modes.map(m => ({ id: m.modeId, name: m.name })),
      variables: tokenVariables,
    })
  }

  return { collections, issues }
}
