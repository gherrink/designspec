/**
 * renderSchematic — pure XML-DSL serializer for the `## Schematic` body
 * section (D8-20..D8-26). Returns a multi-line string ready to be wrapped
 * in the ` ```xml ` fence by compose.ts (fence wrapping is compose's job,
 * not this module's).
 *
 * Grammar in scope for v1 (per ADR-0008 § Allowed elements):
 *   - `<ComponentName>` (root) — open + close, or self-closing.
 *   - `<Slot ... />`             — always self-closing.
 *   - `<ChildComponent />`       — composition leaf; always self-closing,
 *                                  NO attributes allowed in v1.
 *
 * Out-of-scope for v1 (ADR-0008 § Reserved for v2):
 *   - `<Region>`, `<Text>`, `<Repeat>`, attributes on `<ChildComponent />`.
 *
 * Root-tag attribute order (D8-21):
 *   1. Variant axes — Figma order (no sort).
 *   2. Boolean props — alphabetical by `name`.
 *   3. Text props — alphabetical by `name`.
 *   4. Instance-swap props — alphabetical by `name`.
 *
 * Attribute disambiguation rules (D8-22, evaluated in order, first match wins):
 *   1. Boolean prop → `{name}?` (no `=`).
 *   2. Instance-swap → `{name}="<{allowed|joined}>"`.
 *   3. Variant axis → `{name}="{values|joined}"`.
 *   4. Text prop → `{name}="{escapedOrEmpty}"`.
 *
 * Text-default escape (D8-23):
 *   - Default contains `|`, `<`, `>`, or `&` → emit empty `{name}=""`; the
 *     Props table holds the canonical default.
 *   - Default contains `"` → emit `&quot;` for each occurrence.
 *   - Otherwise → emit verbatim inside double quotes.
 *
 * Children (D8-24):
 *   - Slots first (alphabetical by `Slot.name`), then composition leaves
 *     (alphabetical by name).
 *   - Each child is on its own line, indented 2 spaces.
 *
 * `<Slot>` attributes (D8-25):
 *   - `name` (required).
 *   - `preferred="..."` (pipe-joined; omit when array empty).
 *   - `default` (bare flag; omit when `hasDefaultContent === false`).
 *   - Attribute order: name → preferred → default. Always self-closing.
 *
 * Self-closing root when no children (D8-26 / RESEARCH.md Pitfall 4):
 *   - If `slots + composition` is empty, root tag is `<Name ... />`, not
 *     `<Name ...></Name>` (Avatar / Spinner pattern).
 *
 * Output trailing newline: exactly one (D8-26). compose.ts wraps in the
 * fenced block and adds any surrounding structure.
 *
 * Purity contract (D5-10 / D8-43): no FS, no time reads, no env reads,
 * no logging. Pure function of inputs.
 *
 * Module is INTERNAL — not re-exported from `src/index.ts` (D8-46).
 */
import type { Prop } from '@designspec/core'
import type { SerializableComponent, SerializableSlot } from '../frontmatter/stripForEmit.js'

const cmpStr = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/**
 * D8-23 text-default escape:
 *   - empty / undefined        → '' (renders as `name=""`)
 *   - contains `|`, `<`, `>`, `&` → '' (table is canonical; schematic stays unambiguous)
 *   - contains `"`             → escape each `"` as `&quot;`
 *   - otherwise                → verbatim
 */
function escapeTextDefault(defaultValue: string | undefined): string {
  if (defaultValue === undefined || defaultValue === '')
    return ''
  if (/[|<>&]/.test(defaultValue))
    return ''
  if (defaultValue.includes('"'))
    return defaultValue.replaceAll('"', '&quot;')
  return defaultValue
}

/**
 * Build the attribute strings for the root tag in the D8-21 fixed order:
 * variants (Figma order) → boolean (alpha) → text (alpha) → instanceSwap (alpha).
 */
function buildRootAttrs(component: SerializableComponent): string[] {
  const attrs: string[] = []

  // 1. Variant axes — Figma order preserved (no sort) per D8-21.
  if (component.variants !== null) {
    for (const axis of component.variants.axes) {
      // D8-22 rule 3: `name="a|b|c"`.
      attrs.push(`${axis.name}="${axis.values.join('|')}"`)
    }
  }

  const props = component.props

  // 2. Boolean props — alphabetical by name (D8-21).
  const booleanProps = props
    .filter((p): p is Extract<Prop, { kind: 'boolean' }> => p.kind === 'boolean')
    .slice()
    .sort((a, b) => cmpStr(a.name, b.name))
  for (const p of booleanProps) {
    // D8-22 rule 1: `name?` (no `=`).
    attrs.push(`${p.name}?`)
  }

  // 3. Text props — alphabetical by name (D8-21).
  const textProps = props
    .filter((p): p is Extract<Prop, { kind: 'text' }> => p.kind === 'text')
    .slice()
    .sort((a, b) => cmpStr(a.name, b.name))
  for (const p of textProps) {
    // D8-22 rule 4: `name="{escapedOrEmpty}"`.
    attrs.push(`${p.name}="${escapeTextDefault(p.default)}"`)
  }

  // 4. Instance-swap props — alphabetical by name (D8-21).
  const instanceSwapProps = props
    .filter((p): p is Extract<Prop, { kind: 'instanceSwap' }> => p.kind === 'instanceSwap')
    .slice()
    .sort((a, b) => cmpStr(a.name, b.name))
  for (const p of instanceSwapProps) {
    // D8-22 rule 2: `name="<Comp1|Comp2>"`.
    attrs.push(`${p.name}="<${p.allowedComponents.join('|')}>"`)
  }

  return attrs
}

/**
 * D8-25 `<Slot>` attribute order: name → preferred → default. Self-closing.
 * Indent 2 spaces (D8-26).
 */
function renderSlotLine(slot: SerializableSlot): string {
  const parts: string[] = [`name="${slot.name}"`]
  if (slot.preferredComponents.length > 0)
    parts.push(`preferred="${slot.preferredComponents.join('|')}"`)
  if (slot.hasDefaultContent)
    parts.push('default')
  return `  <Slot ${parts.join(' ')} />`
}

export function renderSchematic(
  component: SerializableComponent,
  composition: readonly string[],
): string {
  const rootAttrs = buildRootAttrs(component)

  // Children: slots first (alpha by Slot.name) — D8-24.
  // Slots are pre-sorted by stripForEmit; defensive copy + sort keeps this
  // module robust against future strip-layer changes.
  const sortedSlots = [...component.slots].sort((a, b) => cmpStr(a.name, b.name))
  const sortedComposition = [...composition].sort(cmpStr)

  const childLines: string[] = []
  for (const slot of sortedSlots) {
    childLines.push(renderSlotLine(slot))
  }
  for (const leaf of sortedComposition) {
    // D8-24: `<ChildComponent />` — always self-closing, NO attributes (v1).
    childLines.push(`  <${leaf} />`)
  }

  const attrSpace = rootAttrs.length > 0 ? ` ${rootAttrs.join(' ')}` : ''

  // D8-26 / RESEARCH.md Pitfall 4 — self-closing root when no children.
  if (childLines.length === 0) {
    return `<${component.name}${attrSpace} />\n`
  }

  // D8-26 — open/close form with 2-space-indented children + exactly one
  // trailing newline.
  return `<${component.name}${attrSpace}>\n${childLines.join('\n')}\n</${component.name}>\n`
}
