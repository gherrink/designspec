/**
 * Plan 08.1-05 Task 3 (GREEN) — barrel for the pure-fn extract layer.
 *
 * Consumed by Plan 06's `code.ts` (the plugin-global call site marshals raw
 * values into the input shapes documented in each module, then composes
 * their outputs into the FileArtifact / VariablesArtifact envelopes that
 * `@designspec/figma/artifact-schemas` validates).
 */
export { extractComponents, type ExtractComponentsInput, type ExtractComponentsOutput, type FindCriteriaFn } from './components.js'
export { extractFile, type ExtractFileInput, type ExtractFileOutput } from './file.js'
export { extractVariables, type ExtractVariablesInput, type ExtractVariablesOutput } from './variables.js'
