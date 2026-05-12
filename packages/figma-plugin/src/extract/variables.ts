/**
 * Plan 08.1-05 Task 3 (GREEN) — extractVariables pure function.
 *
 * Purpose: Convert JSON-equivalent `{rawCollections, rawVariables}` (the shape
 * Plan 06's code.ts marshals from `getLocalVariableCollectionsAsync()` and
 * `getLocalVariablesAsync()` on the plugin's variables namespace) into the
 * REST-equivalent envelope documented in ADR-0009 §"The artifacts" —
 * `{meta: {variables, variableCollections}}`. Validated downstream by
 * `variablesArtifactSchema` (Plan 02).
 *
 * D-32 rationale: pure function with no plugin-global references. All
 * branching / iteration logic lives here and is testable via fixture pairs in
 * `tests/fixtures/{raw,expected}/` with no plugin-global mock.
 */

export interface ExtractVariablesInput {
  rawCollections: ReadonlyArray<{
    id: string
    name: string
    modes: ReadonlyArray<{ modeId: string, name: string }>
    defaultModeId?: string
    hiddenFromPublishing?: boolean
    remote?: boolean
  }>
  rawVariables: ReadonlyArray<{
    id: string
    name: string
    resolvedType: 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN'
    variableCollectionId: string
    valuesByMode: Record<string, unknown>
    remote?: boolean
    description?: string
    hiddenFromPublishing?: boolean
    scopes?: ReadonlyArray<string>
  }>
}

export interface ExtractVariablesOutput {
  meta: {
    variables: Record<string, unknown>
    variableCollections: Record<string, unknown>
  }
}

/**
 * Pure function: maps the plugin-marshalled raw arrays to the REST envelope.
 * Unknown extra fields on the input root are ignored (forward-compat by omission).
 * Per-variable / per-collection field selection is explicit so future Figma
 * API additions don't leak into the artifact without a schema bump.
 */
export function extractVariables(input: ExtractVariablesInput): ExtractVariablesOutput {
  const variableCollections: Record<string, unknown> = {}
  for (const collection of input.rawCollections) {
    variableCollections[collection.id] = {
      id: collection.id,
      name: collection.name,
      modes: collection.modes.map(m => ({ modeId: m.modeId, name: m.name })),
      defaultModeId: collection.defaultModeId,
      hiddenFromPublishing: collection.hiddenFromPublishing,
      remote: collection.remote,
    }
  }

  const variables: Record<string, unknown> = {}
  for (const variable of input.rawVariables) {
    variables[variable.id] = {
      id: variable.id,
      name: variable.name,
      resolvedType: variable.resolvedType,
      variableCollectionId: variable.variableCollectionId,
      // Preserve valuesByMode keys verbatim — value-shape normalization is
      // the normalizer's job (packages/figma/src/normalizer/tokens.ts), not
      // the extractor's.
      valuesByMode: { ...variable.valuesByMode },
      remote: variable.remote,
      description: variable.description,
      hiddenFromPublishing: variable.hiddenFromPublishing,
      scopes: variable.scopes,
    }
  }

  return { meta: { variables, variableCollections } }
}
