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
 * XML-attribute escape (CR-02 — generalises D8-23 to every non-text-default
 * attribute interpolation):
 *   - `&` → `&amp;` (must come first so subsequent entity-prefix `&`s are
 *     not double-escaped).
 *   - `"` → `&quot;`
 *   - `<` → `&lt;`
 *   - `>` → `&gt;`
 *   Applied to: variant axis names, text/boolean/instance-swap prop names,
 *   slot names, component name, and (via `escapePipeValue`) every value
 *   that participates in pipe-joining (variant values, slot.preferredComponents,
 *   instanceSwap.allowedComponents). Pipe-joined values additionally escape
 *   `|` → `&#124;` so the rule-3 disambiguation in D8-22 still picks the
 *   right tag when a value contains a literal pipe.
 *
 * Degenerate-attribute filtering (WR-03):
 *   - A variant axis with `values.length === 0` is dropped from the root
 *     tag (rule-3 → rule-4 collapse would silently misclassify it as a
 *     text prop named after the axis).
 *   - An instance-swap prop with `allowedComponents.length === 0` is
 *     dropped (would emit the awkward `name="<>"` form).
 *   Both cases surface an `emitter`-tagged `warn` Issue through the
 *   returned `issues` array so the user can correct the Figma source.
 *   A variant axis with `values.length === 1` is filtered upstream by
 *   D8-13 — kept here defensively.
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
import type { Issue, Prop } from '@designspec/core'
import type { SerializableComponent, SerializableSlot } from '../frontmatter/stripForEmit.js'
import { warn } from '@designspec/core'

const cmpStr = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/**
 * CR-02 — XML-attribute-value escape. The ampersand replacement MUST come
 * first; later replacements introduce literal `&` characters that we do not
 * want to re-escape.
 */
function escapeAttr(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

/**
 * CR-02 — Escape for values inside a `a|b|c` pipe-joined attribute. Pipes
 * are STRUCTURAL separators in the schematic grammar (D8-22 rule 3 / rule 2);
 * a value that itself contains `|` would collapse with its neighbour. The
 * pipe replacement runs AFTER the standard XML-attr escape so the `&` inside
 * `&#124;` is not itself re-escaped to `&amp;#124;`.
 */
function escapePipeValue(value: string): string {
  return escapeAttr(value).replaceAll('|', '&#124;')
}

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

interface RootAttrsResult {
  attrs: string[]
  issues: Array<Omit<Issue, 'source'>>
}

/**
 * Build the attribute strings for the root tag in the D8-21 fixed order:
 * variants (Figma order) → boolean (alpha) → text (alpha) → instanceSwap (alpha).
 *
 * Collects WR-03 warns for degenerate axes / empty-allowed instance-swap props.
 */
function buildRootAttrs(component: SerializableComponent): RootAttrsResult {
  const attrs: string[] = []
  const issues: Array<Omit<Issue, 'source'>> = []

  // 1. Variant axes — Figma order preserved (no sort) per D8-21.
  if (component.variants !== null) {
    for (const axis of component.variants.axes) {
      // WR-03: zero-value axis collapses rule 3 → rule 4 (text prop). Skip
      // the axis on the root tag and warn — the IR-level filter (D8-13)
      // catches the single-value case; defensive guard kept here.
      if (axis.values.length === 0) {
        issues.push(warn(
          `variant axis \`${axis.name}\` has no values — omitted from schematic root tag; surrounding tables remain canonical`,
          { componentName: component.name },
        ))
        continue
      }
      if (axis.values.length === 1)
        continue // upstream-filtered; defensive.
      // D8-22 rule 3: `name="a|b|c"`. Names + values escaped per CR-02.
      attrs.push(`${escapeAttr(axis.name)}="${axis.values.map(escapePipeValue).join('|')}"`)
    }
  }

  const props = component.props

  // 2. Boolean props — alphabetical by name (D8-21).
  const booleanProps = props
    .filter((p): p is Extract<Prop, { kind: 'boolean' }> => p.kind === 'boolean')
    .slice()
    .sort((a, b) => cmpStr(a.name, b.name))
  for (const p of booleanProps) {
    // D8-22 rule 1: `name?` (no `=`). Name escaped per CR-02.
    attrs.push(`${escapeAttr(p.name)}?`)
  }

  // 3. Text props — alphabetical by name (D8-21).
  const textProps = props
    .filter((p): p is Extract<Prop, { kind: 'text' }> => p.kind === 'text')
    .slice()
    .sort((a, b) => cmpStr(a.name, b.name))
  for (const p of textProps) {
    // D8-22 rule 4: `name="{escapedOrEmpty}"`. Name escaped per CR-02;
    // default escape stays on D8-23 contract (escapeTextDefault).
    attrs.push(`${escapeAttr(p.name)}="${escapeTextDefault(p.default)}"`)
  }

  // 4. Instance-swap props — alphabetical by name (D8-21).
  const instanceSwapProps = props
    .filter((p): p is Extract<Prop, { kind: 'instanceSwap' }> => p.kind === 'instanceSwap')
    .slice()
    .sort((a, b) => cmpStr(a.name, b.name))
  for (const p of instanceSwapProps) {
    // WR-03: zero-allowed swaps emit `name="<>"` which is awkward / ambiguous.
    // Drop the attribute and warn — surrounding Props table is canonical.
    if (p.allowedComponents.length === 0) {
      issues.push(warn(
        `instance-swap prop \`${p.name}\` has no allowed components — omitted from schematic root tag; Props table remains canonical`,
        { componentName: component.name },
      ))
      continue
    }
    // D8-22 rule 2: `name="<Comp1|Comp2>"`. Name + allowed escaped per CR-02.
    attrs.push(`${escapeAttr(p.name)}="<${p.allowedComponents.map(escapePipeValue).join('|')}>"`)
  }

  return { attrs, issues }
}

/**
 * D8-25 `<Slot>` attribute order: name → preferred → default. Self-closing.
 * Indent 2 spaces (D8-26). CR-02: slot name + preferred values escaped.
 */
function renderSlotLine(slot: SerializableSlot): string {
  const parts: string[] = [`name="${escapeAttr(slot.name)}"`]
  if (slot.preferredComponents.length > 0)
    parts.push(`preferred="${slot.preferredComponents.map(escapePipeValue).join('|')}"`)
  if (slot.hasDefaultContent)
    parts.push('default')
  return `  <Slot ${parts.join(' ')} />`
}

export interface RenderSchematicResult {
  xml: string
  issues: Array<Omit<Issue, 'source'>>
}

export function renderSchematic(
  component: SerializableComponent,
  composition: readonly string[],
): RenderSchematicResult {
  const { attrs: rootAttrs, issues } = buildRootAttrs(component)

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
    // CR-02: composition-leaf name escaped (defensive — the leaf is a
    // sanitized component name, but a corrupted Figma file could surface
    // unsafe characters).
    childLines.push(`  <${escapeAttr(leaf)} />`)
  }

  // CR-02: root component name escaped.
  const tagName = escapeAttr(component.name)
  const attrSpace = rootAttrs.length > 0 ? ` ${rootAttrs.join(' ')}` : ''

  // D8-26 / RESEARCH.md Pitfall 4 — self-closing root when no children.
  if (childLines.length === 0) {
    return { xml: `<${tagName}${attrSpace} />\n`, issues }
  }

  // D8-26 — open/close form with 2-space-indented children + exactly one
  // trailing newline.
  return {
    xml: `<${tagName}${attrSpace}>\n${childLines.join('\n')}\n</${tagName}>\n`,
    issues,
  }
}
