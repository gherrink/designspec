/**
 * renderComponent — pure deterministic boundary (Phase 8 — D5-10, D5-11, D8-31).
 *
 * Composes serializeFrontmatter() + composeBody() against a SerializableComponent
 * and SerializableIrSource. Returns the full file content (`---\nFM---\n\nBODY\n`)
 * plus issues + refusedOverwrite flag.
 *
 * Purity contract (D5-10 / D8-43):
 *   - Zero FS access.
 *   - Zero `Date.now()` / `crypto.randomUUID()`.
 *   - Zero `process.env` reads.
 *   - Zero `console.*`.
 *   - The output is solely a function of the input.
 *
 * Frontmatter shape (Phase 8 — D8-07 / D8-08 / D8-09 / D8-31):
 *
 *   designspec:
 *     schemaVersion: <number>
 *     source:
 *       fileId / fileVersion / nodeId    # D8-07 — designspecVersion NOT in YAML
 *   component:
 *     name
 *     variants:                          # omit when empty (D8-08)
 *       - { name, values, default? }     # D8-09 — default omitted per-axis when absent
 *     props:                             # omit when empty (D8-08)
 *       - { name, kind, default?, allowedComponents? }
 *     slots:                             # omit when empty (D8-08)
 *       - { name, preferredComponents, hasDefaultContent, description? }  # D8-09 reorder
 *     tokensUsed:                        # omit when empty (D8-08)
 *       - { property, tokenName }
 *     composition:                       # omit when empty (D8-08)
 *       - <componentName>
 *
 * Omit-empty rule (D8-08 / RESEARCH.md Pattern 2): conditional key-assignment
 * BEFORE YAML serialization. NEVER post-hoc string manipulation of YAML output.
 *
 * `designspecVersion` is NOT in the frontmatter YAML (D8-07). It flows from
 * `input.source.designspecVersion` to `composeBody` and from there to the body's
 * Source section (D8-19).
 */
import type { Issue, TreeNode } from '@designspec/core'
import type { SerializableComponent, SerializableIrSource } from './frontmatter/stripForEmit.js'
import { composeBody } from './body/compose.js'
import { serializeFrontmatter } from './frontmatter/serialize.js'

/**
 * Phase 08.2 / Plan 04 D-32 + RESEARCH Pitfall 5 — derive the frontmatter
 * `composition:` array by walking `component.tree` and collecting every
 * InstanceNode.componentName. Dedup via Set; sort alphabetically AFTER
 * dedup (matches the prior stripForEmit.ts pre-sort behavior; D8-04
 * strip-side ordering preserved at the consumer boundary).
 *
 * O(nodes) per emit — negligible vs YAML serialization cost; D-32
 * rationale: keeps the derivation at the point where it's used,
 * preserves the D5-10 pure-function contract, and avoids materializing a
 * 3rd source of truth as a cached field on Component.
 */
function deriveComposition(node: TreeNode): string[] {
  const names = new Set<string>()
  function walk(n: TreeNode): void {
    if (n.kind === 'instance') {
      names.add(n.componentName)
      return
    }
    if (n.kind === 'element') {
      for (const c of n.children)
        walk(c)
    }
    // text / slot leaves contribute no composition entries
  }
  walk(node)
  return [...names].sort()
}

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
  // designspec block — designspecVersion intentionally OMITTED from YAML (D8-07).
  // It flows separately via composeBody → renderSource for the body Source section.
  const designspec: Record<string, unknown> = {
    schemaVersion,
    source: {
      fileId: source.fileId,
      fileVersion: source.fileVersion,
      nodeId: component.source.nodeId, // Component.source.nodeId — NOT Slot.nodeId
    },
  }

  // Component block — start with the required `name`, then add optional sections
  // ONLY when non-empty (omit-empty per D8-08 via conditional key-assignment).
  const componentBlock: Record<string, unknown> = { name: component.name }

  // D8-08 / D8-09: variants emit `default` per-axis only when present.
  if (component.variants !== null && component.variants.axes.length > 0) {
    componentBlock.variants = component.variants.axes.map((a) => {
      if (a.default !== undefined)
        return { name: a.name, values: a.values, default: a.default }
      return { name: a.name, values: a.values }
    })
  }

  if (component.props.length > 0) {
    componentBlock.props = component.props.map((p) => {
      if (p.kind === 'instanceSwap') {
        // D8.4-08 — conditional key-assignment (Pattern S5): emit `default:`
        // ONLY when the IR carries it. Key order in the produced object is
        // `name → kind → default → allowedComponents`; the YAML serializer's
        // keyOrderComparator (frontmatter/keyOrder.ts PROP_FIELD_ORDER) is
        // the authoritative sort at emit time, but the field is OMITTED when
        // `p.default === undefined` so the comparator never sees a null entry.
        const obj: Record<string, unknown> = { name: p.name, kind: p.kind }
        if (p.default !== undefined)
          obj.default = p.default
        obj.allowedComponents = p.allowedComponents
        return obj
      }
      // boolean / text: emit default verbatim
      return { name: p.name, kind: p.kind, default: p.default }
    })
  }

  if (component.slots.length > 0) {
    // D8-09 SLOT_FIELD_ORDER: name → preferredComponents → hasDefaultContent → description
    componentBlock.slots = component.slots.map((s) => {
      const obj: Record<string, unknown> = {
        name: s.name,
        preferredComponents: s.preferredComponents,
        hasDefaultContent: s.hasDefaultContent,
      }
      if (s.description !== undefined)
        obj.description = s.description
      return obj
    })
  }

  if (component.tokensUsed.length > 0) {
    componentBlock.tokensUsed = component.tokensUsed.map(t => ({
      property: t.property,
      tokenName: t.tokenName,
    }))
  }

  // D-32 (Plan 04) + D8-08: composition is DERIVED at emit time from
  // `component.tree` (walk InstanceNode.componentName, dedup, alpha sort).
  // The omit-empty rule is preserved — the frontmatter key is omitted
  // entirely when the derived array is empty (atomic components, leaf
  // elements with no instance children, etc.).
  const composition = deriveComposition(component.tree)
  if (composition.length > 0) {
    componentBlock.composition = composition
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
