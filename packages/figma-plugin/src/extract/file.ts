/**
 * Plan 08.1-05 Task 3 (GREEN) — extractFile pure function.
 *
 * Purpose: Compose the FileArtifact envelope (mirror of Figma REST
 * `GET /v1/files/:id` response body) from already-marshalled inputs. Heavy
 * lifting — document-tree walk, components/styles aggregation — happens at
 * the call site (Plan 06's code.ts) using extractComponents + a recursive
 * walker; this function just binds the outputs into the FileArtifact shape
 * and asserts required-field presence.
 *
 * D-32 rationale: pure function with no plugin-global references. Required
 * fields (`name`, `lastModified`, `version`, `document`, `components`,
 * `styles`) are asserted at runtime via `TypeError` so the plugin's Zod
 * boundary (Plan 02) gets a clear cause when an upstream step omits one.
 */

export interface ExtractFileInput {
  name: string
  lastModified: string
  version: string
  role?: string
  editorType?: string
  thumbnailUrl?: string
  document: unknown
  components: unknown
  componentSets?: unknown
  styles: unknown
  schemaVersion?: number
}

export interface ExtractFileOutput {
  name: string
  lastModified: string
  version: string
  role?: string
  editorType?: string
  thumbnailUrl?: string
  document: unknown
  components: unknown
  componentSets?: unknown
  styles: unknown
  schemaVersion?: number
}

/**
 * Compose the FileArtifact envelope. Required fields are validated at
 * runtime; optional fields are passed through only if defined (so the
 * output JSON does not include `"role": undefined` noise).
 */
export function extractFile(input: ExtractFileInput): ExtractFileOutput {
  // Required-field presence checks. Throwing a TypeError here gives Plan 06's
  // code.ts a clear, actionable cause when an upstream step accidentally
  // omits a required artifact field.
  assertRequired(input, 'name')
  assertRequired(input, 'lastModified')
  assertRequired(input, 'version')
  assertRequired(input, 'document')
  assertRequired(input, 'components')
  assertRequired(input, 'styles')

  const output: ExtractFileOutput = {
    name: input.name,
    lastModified: input.lastModified,
    version: input.version,
    document: input.document,
    components: input.components,
    styles: input.styles,
  }
  if (input.role !== undefined)
    output.role = input.role
  if (input.editorType !== undefined)
    output.editorType = input.editorType
  if (input.thumbnailUrl !== undefined)
    output.thumbnailUrl = input.thumbnailUrl
  if (input.componentSets !== undefined)
    output.componentSets = input.componentSets
  if (input.schemaVersion !== undefined)
    output.schemaVersion = input.schemaVersion

  return output
}

function assertRequired(input: ExtractFileInput, field: keyof ExtractFileInput): void {
  if (input[field] === undefined || input[field] === null) {
    throw new TypeError(`extractFile: required field '${String(field)}' is missing or null`)
  }
}
