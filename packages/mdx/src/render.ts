/**
 * renderComponent — pure deterministic boundary (D5-10).
 *
 * Composes serializeFrontmatter() + composeBody() against a SerializableComponent
 * and SerializableIrSource. Returns the full file content (`---\nFM---\n\nBODY\n`)
 * plus issues + refusedOverwrite flag.
 *
 * Purity contract (D5-10):
 *   - Zero FS access.
 *   - Zero `Date.now()` / `crypto.randomUUID()`.
 *   - Zero `process.env` reads.
 *   - The output is solely a function of the input.
 *
 * Frontmatter shape: per docs/technical-spec.md:246-283, mirroring D5-05's
 * four-group key order. Variant `default` field is OMITTED in v1 (Open Q3 — the IR's
 * VariantMatrix.axes type doesn't carry a default; future IR extension can add it
 * without breaking the contract).
 */
import type { Issue } from '@designspec/core'
import type { SerializableComponent, SerializableIrSource } from './frontmatter/stripForEmit.js'
import { composeBody } from './body/compose.js'
import { serializeFrontmatter } from './frontmatter/serialize.js'

export interface RenderComponentInput {
  component: SerializableComponent
  source: SerializableIrSource
  schemaVersion: number
  existingFile?: string
}

export interface RenderComponentResult {
  /** Full file content: `---\n${frontmatter}---\n\n${body}\n` */
  fileContent: string
  /** Issues from compose (T-5-02 + delimiter splice). Caller stamps source: 'emitter'. */
  issues: Array<Omit<Issue, 'source'>>
  /** When true, caller MUST NOT write — preserve existing file. */
  refusedOverwrite: boolean
}

function buildFrontmatterValue(
  component: SerializableComponent,
  source: SerializableIrSource,
  schemaVersion: number,
): Record<string, unknown> {
  const designspec: Record<string, unknown> = {
    schemaVersion,
    source: {
      fileId: source.fileId,
      fileVersion: source.fileVersion,
      nodeId: component.source.nodeId, // Component.source.nodeId — NOT Slot.nodeId (Open Q2)
    },
  }

  const componentBlock: Record<string, unknown> = { name: component.name }

  if (component.variants !== null && component.variants.axes.length > 0) {
    // Open Q3: omit `default` field (not in IR).
    componentBlock.variants = component.variants.axes.map(a => ({ name: a.name, values: a.values }))
  }

  if (component.props.length > 0) {
    componentBlock.props = component.props.map((p) => {
      if (p.kind === 'instanceSwap') {
        return { name: p.name, kind: p.kind, allowedComponents: p.allowedComponents }
      }
      return { name: p.name, kind: p.kind, default: p.default }
    })
  }

  if (component.slots.length > 0) {
    componentBlock.slots = component.slots.map((s) => {
      const obj: Record<string, unknown> = { name: s.name }
      if (s.description !== undefined)
        obj.description = s.description
      obj.preferredComponents = s.preferredComponents
      obj.hasDefaultContent = s.hasDefaultContent
      return obj
    })
  }

  if (component.tokensUsed.length > 0) {
    componentBlock.tokensUsed = component.tokensUsed.map(t => ({ property: t.property, tokenName: t.tokenName }))
  }

  return { designspec, component: componentBlock }
}

export function renderComponent(input: RenderComponentInput): RenderComponentResult {
  const fmValue = buildFrontmatterValue(input.component, input.source, input.schemaVersion)
  const fmYaml = serializeFrontmatter(fmValue)

  // composeBody handles description + delimited reference block + notes + T-5-02
  // detection. Forward existingFile so spliceReference can preserve user prose.
  // Phase 8: composeBody signature now requires source + schemaVersion (D8-19 / D8-31).
  const bodyResult = composeBody({
    description: input.component.description,
    component: input.component,
    source: input.source,
    schemaVersion: input.schemaVersion,
    existingFile: stripFrontmatter(input.existingFile),
  })

  // Assemble the full file: ---\nFM---\n\nBODY\n
  // trimEnd() normalises any trailing whitespace from the body (e.g. accumulated
  // from re-emits where stripFrontmatter preserves a trailing \n from the
  // previous file) so every emit produces exactly one trailing newline (CR-03,
  // D5-06 determinism contract).
  const fileContent = `---\n${fmYaml}---\n\n${bodyResult.body.trimEnd()}\n`

  return {
    fileContent,
    issues: bodyResult.issues,
    refusedOverwrite: bodyResult.refusedOverwrite,
  }
}

/**
 * Helper: when the caller provides an `existingFile` string that includes its
 * own frontmatter wrapper, strip the leading `---...---\n` so spliceReference
 * sees only the body. This keeps composeBody's contract (operates on body
 * strings) while letting render.ts accept the raw on-disk file.
 */
function stripFrontmatter(existing: string | undefined): string | undefined {
  if (existing === undefined)
    return undefined
  if (!existing.startsWith('---\n'))
    return existing
  const closing = existing.indexOf('\n---\n', 4)
  if (closing === -1)
    return existing
  return existing.slice(closing + '\n---\n'.length).replace(/^\n+/, '')
}
