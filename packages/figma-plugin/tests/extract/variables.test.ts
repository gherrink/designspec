import type { ExtractVariablesInput } from '../../src/extract/variables.js'
/**
 * Plan 08.1-05 Task 2 (RED) — fixture-driven tests for extractVariables.
 *
 * Per D-32: extractVariables is a pure function over JSON-equivalent
 * `{rawCollections, rawVariables}` input → `{meta: {variables, variableCollections}}`
 * output (REST-equivalent envelope). Tests bypass figma.* entirely by loading
 * fixture pairs from `tests/fixtures/{raw,expected}/`.
 *
 * RED gate: imports a not-yet-existent module at `../../src/extract/variables.js`.
 */
import { describe, expect, it } from 'vitest'
import { extractVariables } from '../../src/extract/variables.js'
import { loadFixture } from '../helpers/loadFixture.js'

describe('extractVariables (Plan 08.1-05 / D-32 pure function)', () => {
  it('v1 — happy path: maps a simple 1-collection 1-mode fixture to the REST-equivalent envelope', () => {
    const input = loadFixture<ExtractVariablesInput>('raw/variables-simple.json')
    const expected = loadFixture<unknown>('expected/variables-simple.expected.json')
    expect(extractVariables(input)).toEqual(expected)
  })

  it('v2 — multi-mode: preserves both modeIds in every variable valuesByMode (D-30 mode-key preservation)', () => {
    const input = loadFixture<ExtractVariablesInput>('raw/variables-multi-mode.json')
    const expected = loadFixture<{
      meta: { variables: Record<string, { valuesByMode: Record<string, unknown> }> }
    }>('expected/variables-multi-mode.expected.json')

    const actual = extractVariables(input)
    expect(actual).toEqual(expected)

    // Defensive: every variable carries both modeIds (light=2:0, dark=2:1)
    for (const variable of Object.values((actual as typeof expected).meta.variables)) {
      expect(Object.keys(variable.valuesByMode).sort()).toEqual(['2:0', '2:1'])
    }
  })

  it('v3 — forward-compat: unknown extra fields do not throw (strip-on-emit; documented in SUMMARY)', () => {
    const input = loadFixture<ExtractVariablesInput>('raw/variables-simple.json')
    // Add an unknown top-level field — extractor must not crash on future API additions.
    const augmented = { ...input, futureFigmaField: 'lorem' } as ExtractVariablesInput & { futureFigmaField: string }
    expect(() => extractVariables(augmented)).not.toThrow()
    // The output must still include the known per-variable / per-collection entries.
    const result = extractVariables(augmented) as { meta: { variables: Record<string, unknown>, variableCollections: Record<string, unknown> } }
    expect(Object.keys(result.meta.variables).sort()).toEqual(['VariableID:1:1', 'VariableID:1:2'])
    expect(Object.keys(result.meta.variableCollections)).toEqual(['VariableCollectionId:1:1'])
    // Strip-on-emit policy (recorded in SUMMARY): unknown top-level fields are NOT
    // copied into the output envelope. The extractor's allowed top-level keys are
    // exactly `meta`. Plan 06's downstream Zod validation (zod/mini loose-object)
    // accepts additional keys but the extractor itself does not introduce them.
    expect(Object.keys(result).sort()).toEqual(['meta'])
  })

  it('v4 — explicit field selection: unknown per-variable / per-collection fields are stripped (strip-on-emit)', () => {
    // Add unknown fields per-variable and per-collection. The extractor's
    // explicit-field-selection policy strips them so future Figma API additions
    // never leak into the artifact without a schema bump.
    const input = loadFixture<ExtractVariablesInput>('raw/variables-simple.json')
    const augmentedCollection = { ...input.rawCollections[0]!, futureCollectionField: 'x' }
    const augmentedVariable = { ...input.rawVariables[0]!, futureVariableField: 'y' }
    const augmented: ExtractVariablesInput = {
      rawCollections: [augmentedCollection as ExtractVariablesInput['rawCollections'][number]],
      rawVariables: [augmentedVariable as ExtractVariablesInput['rawVariables'][number]],
    }
    const result = extractVariables(augmented)
    const variable = result.meta.variables['VariableID:1:1'] as Record<string, unknown>
    const collection = result.meta.variableCollections['VariableCollectionId:1:1'] as Record<string, unknown>
    expect(Object.keys(variable)).not.toContain('futureVariableField')
    expect(Object.keys(collection)).not.toContain('futureCollectionField')
  })
})
