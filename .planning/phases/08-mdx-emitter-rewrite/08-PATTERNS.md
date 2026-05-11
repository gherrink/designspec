# Phase 8: mdx-emitter-rewrite - Pattern Map

**Mapped:** 2026-05-11
**Phase:** 08 — Rewrite MDX emitter for new spec format (ADR-0008)
**Files analyzed:** 26 (new + modified + test fixtures)
**Analogs found:** 26 / 26 (every new/modified file has a concrete in-tree analog)

## File Classification

| File | Disposition | Role | Data Flow | Closest Analog | Match Quality |
|------|-------------|------|-----------|----------------|---------------|
| `packages/core/src/ir/types.ts` | extended (additive) | type-extension | n/a | self (extend in place) | exact |
| `packages/core/src/ir/schema.ts` | extended (additive) | type-extension (Zod) | n/a | self (extend in place) | exact |
| `packages/figma/src/extractor/components.ts` | extended (additive) | extractor / tree-walker | tree-walk | `extractComponentNodes` walker in same file | exact |
| `packages/figma/src/normalizer/index.ts` | extended (additive) | normalizer / pipeline | request-response | `pickVariantAxis` helper in same file (lines 186-209) | exact |
| `packages/mdx/src/frontmatter/keyOrder.ts` | extended (additive) | config / constants | n/a | self (extend `COMPONENT_ORDER`, `SLOT_FIELD_ORDER`) | exact |
| `packages/mdx/src/frontmatter/stripForEmit.ts` | extended (additive) | pure transform | request-response | self (extend strip body) | exact |
| `packages/mdx/src/render.ts` | **replaced (rewrite)** | pure renderer / orchestrator | request-response | self at HEAD (preserves contract; new tree shape) | exact |
| `packages/mdx/src/body/compose.ts` | **replaced (rewrite)** | body composer | request-response | self at HEAD + `composeBody` skeleton | exact |
| `packages/mdx/src/body/tables.ts` | **replaced (rewrite)** | pure renderer (markdown) | request-response | self at HEAD (column shapes change) | exact |
| `packages/mdx/src/body/schematic.ts` | **NEW** | pure renderer (XML-DSL) | request-response | `packages/mdx/src/body/tables.ts` | role-match |
| `packages/mdx/src/body/tokenGrouping.ts` | **NEW** | pure helper (partition + sort) | transform | `packages/mdx/src/frontmatter/stripForEmit.ts` (sort helper pattern) | role-match |
| `packages/mdx/src/body/source.ts` | **NEW** | pure renderer (markdown bullets) | request-response | `packages/mdx/src/body/tables.ts` (signature shape) | role-match |
| `packages/mdx/src/body/variants.ts` *(optional)* | **NEW (optional)** | pure renderer (markdown) | request-response | `packages/mdx/src/body/tables.ts` | role-match |
| `packages/mdx/tests/body/schematic.test.ts` | **NEW** | test (pure-render) | n/a | `packages/mdx/tests/body/tables.test.ts` | exact |
| `packages/mdx/tests/body/tokenGrouping.test.ts` | **NEW** | test (pure-helper) | n/a | `packages/mdx/tests/body/tables.test.ts` | role-match |
| `packages/mdx/tests/body/source.test.ts` | **NEW** | test (pure-render) | n/a | `packages/mdx/tests/body/tables.test.ts` | exact |
| `packages/mdx/tests/body/compose.test.ts` | **replaced (rewrite)** | test (pure-render) | n/a | self at HEAD (assertion targets change) | exact |
| `packages/mdx/tests/body/tables.test.ts` | **replaced (rewrite)** | test (pure-render) | n/a | self at HEAD (column shapes change) | exact |
| `packages/mdx/tests/render.test.ts` | extended (additive + 3 golden swaps) | test (pure-render) | n/a | self at HEAD | exact |
| `packages/mdx/tests/frontmatter/stripForEmit.test.ts` | extended (test 1 inverted) | test | n/a | self at HEAD | exact |
| `packages/mdx/tests/frontmatter/keyOrder.test.ts` | extended (additive) | test | n/a | self at HEAD | exact |
| `packages/mdx/tests/fixtures/ir/*.ts` (7 files) | extended (additive) | TS fixture | n/a | self at HEAD | exact |
| `packages/mdx/tests/fixtures/ir/header-mobile.ts` | **NEW** | TS fixture | n/a | `packages/mdx/tests/fixtures/ir/single-button.ts` | exact |
| `packages/mdx/tests/fixtures/mdx/*.mdx` (3 files) | **replaced (rewrite)** | text fixture | n/a | self at HEAD (format rewrite) | exact |
| `packages/mdx/tests/fixtures/mdx/header-mobile.mdx` | **NEW** | text fixture | n/a | `packages/mdx/tests/fixtures/mdx/single-button.mdx` (existing shape) → ADR-0008 lines 326-345 (new shape) | role-match |
| `docs/examples/component-spec.mdx` | **NEW** | doc fixture | n/a | `packages/mdx/tests/fixtures/mdx/single-button.mdx` (existing) | role-match |

---

## Pattern Assignments

### `packages/core/src/ir/types.ts` (type-extension, additive — D8-01 / D8-02)

**Disposition:** extended (additive). Decision: D8-01, D8-02.

**Current `Component` shape** (lines 71-90):
```typescript
export interface Component {
  id: string
  name: string
  description?: string
  source: { figmaKey: string; figmaName: string; nodeId: string }
  props: Prop[]
  slots: Slot[]
  tokensUsed: TokenReference[]
  variants: VariantMatrix | null
  notes: string[]
}
```

**Current `VariantMatrix` shape** (lines 125-132):
```typescript
export interface VariantMatrix {
  axes: { name: string, values: string[] }[]
  entries: Record<string, Partial<Component>>
}
```

**Delta:**
- Add `composition: string[]` to `Component` (optional in IR-sense; emitter omits if empty per D8-06 / D8-08). Position: after `notes` is acceptable (alphabetical fallback in YAML); keep TSDoc terse.
- Add `default?: string` to each entry of `VariantMatrix.axes[]`. Optional (omit when Figma `defaultValue` missing per D8-05).
- Both additions are purely additive at the type level — existing fixtures still type-check; public-surface drift test (per D5-23) does not regress because no new symbols are exported.

---

### `packages/core/src/ir/schema.ts` (type-extension Zod, additive — D8-01)

**Disposition:** extended (additive). Decision: D8-01, D8-02.

**Current relevant fragment** (lines 78-114) — `ComponentSchema` and `VariantMatrixSchema`:
```typescript
export const ComponentSchema: z.ZodType<Component> = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  source: SourceSchema,
  props: z.array(PropSchema),
  slots: z.array(SlotSchema),
  tokensUsed: z.array(TokenReferenceSchema),
  notes: z.array(z.string()),
  get variants(): z.ZodNullable<z.ZodType<VariantMatrix>> { /* ... */ },
})

export const VariantMatrixSchema: z.ZodType<VariantMatrix> = z.object({
  axes: z.array(z.object({ name: z.string(), values: z.array(z.string()) })),
  entries: z.record(/* ... */),
})
```

**Delta:**
- Add `composition: z.array(z.string())` to `ComponentSchema` (or make optional + default `[]` if any IR producer can leave it absent — but D8-04 makes the figma extractor always set it, so non-optional is consistent with `notes: z.array(z.string())`).
- Add `default: z.string().optional()` to the inner `z.object({...})` on `VariantMatrix.axes`.
- Mirror in `entries`'s lazy `Partial<Component>` shape — add `composition: z.array(z.string()).optional()`.

**Pattern rule (RESEARCH.md Pattern 2 / Pitfall 1 — preserved):** ComponentSchema continues to use PREFIX `z.ZodType<Component>` annotation because it is part of the recursive Component ↔ VariantMatrix cycle.

---

### `packages/figma/src/extractor/components.ts` (extended additively — D8-04)

**Disposition:** extended (additive). Decision: D8-04.

**Analog: the existing `walk` recursion at lines 28-52** (same file). The walker already descends into `children` and discriminates by `node.type`. The new INSTANCE-descendant collector is a sibling walker with the SAME shape:

```typescript
// Source: packages/figma/src/extractor/components.ts (lines 28-52, EXISTING)
function walk(node: FigmaNodeBase, parentSetKey: string | undefined, out: ExtractedComponent[]): void {
  if (node.type === 'COMPONENT_SET') { /* push + recurse */ }
  if (node.type === 'COMPONENT')     { /* push + recurse */ }
  // Non-component node — descend without changing parent context
  if (Array.isArray(node.children)) {
    for (const child of node.children) walk(child, parentSetKey, out)
  }
}
```

**Delta — new helper to add** (per D8-04):
- New exported function (or unexported helper consumed by the normalizer) — pure tree walk that:
  1. Takes a `FigmaComponentNode` (the COMPONENT or COMPONENT_SET root).
  2. Recurses into `children`, collecting nodes where `node.type === 'INSTANCE'`.
  3. **Stops at SLOT-typed children** (D8-04 scope-boundary rule — does NOT descend into slot default content).
  4. Returns `{ instances: FigmaInstanceNode[]; issues: Array<Omit<Issue, 'source'>> }`.

**Resolution step (consumer-side, in the normalizer):** For each collected INSTANCE node, read `componentId` / `componentKey` and look it up against `buildComponentKeyToName(response)` (already used at `packages/figma/src/normalizer/props.ts:50-52` and `packages/figma/src/normalizer/slots.ts:74-83` — copy that exact pattern):

```typescript
// Source: packages/figma/src/normalizer/props.ts:50-58 (analog pattern to copy)
for (const pv of def.preferredValues ?? []) {
  const resolved = componentKeyToName.get(pv.key)
  if (resolved) { allowed.push(resolved) }
  else {
    issues.push(warn(
      `prop '${name}' on '${node.name ?? '<unknown>'}' references out-of-scope component (key=${pv.key})`,
      { componentName: node.name },
    ))
  }
}
```

**Final step:** deduplicate by name (Set), sort `cmpStr` ASCII alphabetically, assign to `Component.composition`. Unresolved keys → `warn(...)` Issue tagged `source: 'source'` per D4-29.

**Important:** `FigmaInstanceNode` may not have an explicit interface yet — check `packages/figma/src/client/types.ts`. The base `FigmaNodeBase` exposes `type: string`; the instance-specific `componentId` field may need to be cast or extended via a narrow `Pick`.

---

### `packages/figma/src/normalizer/index.ts` (extended additively — D8-05)

**Disposition:** extended (additive). Decision: D8-05.

**Analog: `pickVariantAxis` at lines 186-209 (same file).** Its current signature drops `defaultValue`:

```typescript
// Source: packages/figma/src/normalizer/index.ts:186-209 (current)
function pickVariantAxis(
  setNode: FigmaComponentNode,
  setName: string,
  log: Logger,
): { axisName: string, axisKey: string, secondaryAxisNames: string[] } {
  const cpd = setNode.componentPropertyDefinitions ?? {}
  const variantEntries = Object.entries(cpd).filter(([, def]) => def.type === 'VARIANT')
  if (variantEntries.length === 0) { return { axisName: 'variant', axisKey: 'variant', secondaryAxisNames: [] } }
  const [primaryName] = variantEntries[0]!
  // ... primaryName / secondary[]
  return { axisName: primary, axisKey: primaryName, secondaryAxisNames: secondary }
}
```

**Delta:**
- Return shape adds `axisDefault?: string` — read from `cpd[primaryName].defaultValue`.
- Validate: if `defaultValue` is absent OR is not one of `axis.values` (the values list `groupVariantsHelper` will produce), omit `axisDefault` AND emit `warn(...)` Issue (per D8-05 — do NOT synthesize from first-value heuristic). The figma-side `routeIssue(...)` helper at lines 247-265 handles the log routing.
- Thread the value into the `into:` object passed to `groupVariantsHelper` so it lands on `VariantMatrix.axes[0].default`. **Pitfall 6 (RESEARCH.md):** this likely requires extending `groupVariantsHelper`'s `into` parameter shape in `@designspec/core` to accept an optional `axisDefault`. Alternative: post-mutate the merged `Component.variants.axes[0].default` after `groupVariantsHelper` returns (avoids touching core). Planner chooses; assume post-mutation is simpler.

**Type reference** (`packages/figma/src/client/types.ts:165-171`):
```typescript
export interface FigmaPropertyDef {
  type: FigmaPropertyType
  defaultValue?: boolean | string | number   // ← available
  preferredValues?: FigmaPropertyDefPreferredValue[]
  variantOptions?: string[]
  description?: string
}
```

---

### `packages/mdx/src/frontmatter/keyOrder.ts` (extended additively — D8-30 / D8-07 / D8-09)

**Disposition:** extended (additive). Decisions: D8-07, D8-09, D8-30.

**Analog: the `COMPONENT_ORDER`, `SLOT_FIELD_ORDER`, `PROP_FIELD_ORDER` constants** in the same file (lines 26-72):

```typescript
// Source: packages/mdx/src/frontmatter/keyOrder.ts:34-66 (current)
const COMPONENT_ORDER: Record<string, number> = {
  name: 0, variants: 1, props: 2, slots: 3, tokensUsed: 4,
}
const PROP_FIELD_ORDER: Record<string, number> = {
  name: 0, kind: 1, default: 2, allowedComponents: 3,
}
const SLOT_FIELD_ORDER: Record<string, number> = {
  name: 0, description: 1, preferredComponents: 2, hasDefaultContent: 3,
}
const VARIANT_FIELD_ORDER: Record<string, number> = { name: 0, values: 1 }
const TOKEN_FIELD_ORDER: Record<string, number> = { property: 0, tokenName: 1 }
const SOURCE_FIELD_ORDER: Record<string, number> = { fileId: 0, fileVersion: 1, nodeId: 2 }
```

**Delta:**
- `COMPONENT_ORDER`: add `composition: 5` (after `tokensUsed`). D8-07.
- `SLOT_FIELD_ORDER`: REORDER (NOT additive) — the current order is `name → description → preferredComponents → hasDefaultContent`. D8-09 requires `name → preferredComponents → hasDefaultContent → description`. New ranks:
  ```typescript
  const SLOT_FIELD_ORDER: Record<string, number> = {
    name: 0, preferredComponents: 1, hasDefaultContent: 2, description: 3,
  }
  ```
- `VARIANT_FIELD_ORDER`: add `default: 2` (after `values`). D8-09.
- `PROP_FIELD_ORDER`: unchanged (`name → kind → default → allowedComponents` matches D8-09).
- `TOKEN_FIELD_ORDER`, `SOURCE_FIELD_ORDER`: unchanged.
- `ALL_TABLES` array (lines 74-83): no edit needed — tables are registered already.

**Note on test impact:** `packages/mdx/tests/frontmatter/keyOrder.test.ts` will need extension (assert `composition` placement; assert new slot order; assert `default` on variants).

---

### `packages/mdx/src/frontmatter/stripForEmit.ts` (extended additively — D8-30 / D8-08)

**Disposition:** extended (additive). Decisions: D8-08, D8-30.

**Analog: self at HEAD (lines 53-70).** Current strip body:

```typescript
// Source: packages/mdx/src/frontmatter/stripForEmit.ts:53-70 (current)
export function stripForEmit(ir: Ir): SerializableIr {
  return {
    source: {
      fileId: ir.source.fileId,
      fileVersion: ir.source.fileVersion,
    },
    components: ir.components.map<SerializableComponent>(c => ({
      ...c,
      props: [...c.props].sort((a, b) => cmpStr(a.name, b.name)),
      slots: c.slots.map(stripSlot).sort((a, b) => cmpStr(a.name, b.name)),
      tokensUsed: [...c.tokensUsed].sort((a, b) => {
        const pc = cmpStr(a.property, b.property)
        return pc !== 0 ? pc : cmpStr(a.tokenName, b.tokenName)
      }),
      // variants & notes intentionally preserved verbatim
    })),
  }
}
```

**Delta:**
1. Add `designspecVersion: ir.source.designspecVersion` to the `source` block. (Currently dropped — D8-30 STOPS dropping it.) Update `SerializableIrSource` interface (lines 22-25) to include `designspecVersion: string`.
2. Add to the component map step: `composition: [...(c.composition ?? [])].sort(cmpStr)` (alphabetical sort matching the props/slots pattern; safe-default `?? []` until every IR producer is wired through D8-04).
3. **Omit-empty-arrays (D8-08)**: implement at this layer OR in `buildFrontmatterValue` in `render.ts` — D8-08 leaves the choice open. **Recommendation:** keep `stripForEmit` mechanically simple (just strip + sort), and implement omit-empty via conditional key-assignment in `buildFrontmatterValue` (analog: the existing `if (component.props.length > 0)` guard at `render.ts:61`). This preserves `stripForEmit`'s "always returns the same shape" contract — `SerializableComponent` is type-stable; `buildFrontmatterValue` controls what reaches YAML.

**Test impact (Pitfall 1 in RESEARCH.md):** `packages/mdx/tests/frontmatter/stripForEmit.test.ts` test 1 (line 11-17) currently asserts `designspecVersion` is undefined — INVERT to assert it's PRESENT and equals the input. The `pulledAt` / `fileName` assertions in test 1 stay correct.

---

### `packages/mdx/src/render.ts` (replaced — rewrite — D8-31)

**Disposition:** **replaced (full rewrite, same file path).** Decision: D8-31.

**Analog: self at HEAD (the renderComponent + buildFrontmatterValue functions).** Contract preserved (pure, no FS, no time, no env per D5-10):

```typescript
// Source: packages/mdx/src/render.ts:88-112 (current shape — to be replaced)
export function renderComponent(input: RenderComponentInput): RenderComponentResult {
  const fmValue = buildFrontmatterValue(input.component, input.source, input.schemaVersion)
  const fmYaml = serializeFrontmatter(fmValue)
  const bodyResult = composeBody({
    description: input.component.description,
    component: input.component,
    existingFile: stripFrontmatter(input.existingFile),
  })
  const fileContent = `---\n${fmYaml}---\n\n${bodyResult.body.trimEnd()}\n`
  return { fileContent, issues: bodyResult.issues, refusedOverwrite: bodyResult.refusedOverwrite }
}
```

**Delta:**
- `buildFrontmatterValue` adds:
  - `designspec.source.designspecVersion` → passes through to body's Source section (NOT into YAML — Source body section reads it). Actually: the field stays OFF the frontmatter (per ADR-0008 line 287 + D8-07 — the `source:` block has `fileId`, `fileVersion`, `nodeId` only). `designspecVersion` is carried through `SerializableIrSource` for body consumption only.
  - `component.composition` conditional emit per D8-08 (omit when empty).
  - Per-axis `default` on variants (when present) per D8-09 `VARIANT_FIELD_ORDER` extension.
  - `kind: 'instanceSwap'` props: omit `default` (already happens — preserved); for `kind: 'boolean'` / `'text'`: include `default` (preserved).
- `composeBody` is called with the new section ordering — signature is broadened to accept `source: SerializableIrSource` + `schemaVersion: number` (so body can render the `## Source` section).
- **`existingFile` handling** (the `stripFrontmatter` helper at lines 120-129) — PRESERVED verbatim; it's format-agnostic.

**Test impact:** `packages/mdx/tests/render.test.ts` (current 15 tests) — keep contract tests (tests 1-9), update fixture-equality tests (11, 12, 13) since the goldens are replaced; add tests for `## Schematic`, `## Source`, omit-empty section behavior. Test 6 ("variants emitted without `default` field") INVERTS — variants now DO carry `default` when populated. Test 4 (Slot.nodeId stripped) PRESERVED. Test 8 (delimiter block present) PRESERVED.

---

### `packages/mdx/src/body/compose.ts` (replaced — rewrite — D8-31)

**Disposition:** **replaced (full rewrite, same file path).** Decision: D8-31.

**Analog: self at HEAD (the `renderReferenceBlock` + `composeBody` functions).** The orchestration shape stays — only the body-block builder changes.

```typescript
// Source: packages/mdx/src/body/compose.ts:55-73 (current — to be replaced)
function renderReferenceBlock(component: SerializableComponent): string {
  // NOTE: No section heading emitted — the delimiter pair IS the section boundary
  const parts: string[] = [DELIMITER_START]
  const tables = [
    renderVariantsTable(component.variants),
    renderPropsTable(component.props),
    renderSlotsTable(component.slots),
    renderTokensTable(component.tokensUsed),
  ].filter(t => t.length > 0)
  if (tables.length > 0) parts.push(tables.join('\n'))
  if (component.notes.length > 0) {
    const notesLines = ['## Notes', ...component.notes.map(n => `- ${n}`)]
    parts.push(notesLines.join('\n'))
  }
  parts.push(DELIMITER_END)
  return parts.join('\n')
}
```

**Delta (per D8-12 body shape):**
- The delimited block now EMITS explicit `## H2` headings for every section (inverts the "no heading; delimiter IS the boundary" rule).
- New section order: `## Schematic` → `## Variants` (+ optional `### Non-default combinations`) → `## Props` → `## Slots` → `## Tokens` → `## Notes` → `## Source`. Every section omitted when empty EXCEPT `## Source` which always renders + always appears last.
- `compose.ts` calls into three new modules: `renderSchematic(component, composition)` (D8-20), `groupTokens(tokensUsed)` (D8-27), `renderSource(irSource, componentSource, schemaVersion)` (D8-19). Inline-rendered: variants table, props table, slots table (via the replaced `tables.ts`), tokens grouped bullet list, notes bullet list.
- Section-omission rule: `if (component.props.length > 0) { sections.push(renderPropsSection(...)) }`.
- Source section ALWAYS appended last (before `DELIMITER_END`).

**Preserved:**
- T-5-02 description-contains-delimiter detection (lines 79-86) — verbatim.
- Notes-contain-delimiter detection (lines 89-100) — verbatim.
- `spliceReference` call for existing-file round-trip (lines 115-124) — verbatim.
- `ComposeBodyInput` / `ComposeBodyResult` interfaces — extend `ComposeBodyInput` with `source: SerializableIrSource` + `schemaVersion: number` (needed by the new Source section). `existingFile` and `description` fields unchanged.

**Test impact:** `tests/body/compose.test.ts` REWRITE — its 10 assertions check legacy body shape; new assertions check section ordering with explicit `## H2` headings.

---

### `packages/mdx/src/body/tables.ts` (replaced — rewrite — D8-31 / D8-13 / D8-15)

**Disposition:** **replaced (full rewrite, same file path).** Decisions: D8-13, D8-15, D8-31.

**Analog: self at HEAD.** The `escapeCell` helper (line 21) — PRESERVED verbatim. The three remaining renderers — column shapes change; `renderTokensTable` REMOVED entirely.

```typescript
// Source: packages/mdx/src/body/tables.ts (current — column shapes change)
function escapeCell(s: string | undefined): string {
  return s === undefined ? '' : s.replaceAll('|', '\\|')
}

export function renderVariantsTable(variants: VariantMatrix | null): string {
  if (!variants || variants.axes.length === 0) return ''
  const lines = [
    '| Axis | Values |',
    '| --- | --- |',
    ...variants.axes.map(a => `| ${escapeCell(a.name)} | ${a.values.map(v => escapeCell(v)).join(', ')} |`),
  ]
  return `${lines.join('\n')}\n`
}
```

**Delta:**
- `renderVariantsTable` → new 3-column shape `| axis | values | default |` per D8-13. `default` cell: emit value, or `—` (em-dash U+2014) when absent.
- `renderPropsTable` → new 4-column shape `| name | kind | default | allowed |` per D8-15. `default` shows the value for boolean/text or `—` for instanceSwap; `allowed` shows comma-joined `allowedComponents` for instanceSwap or `—` otherwise. Sort already happens upstream (`stripForEmit` lines 61-62) — preserved.
- `renderSlotsTable` → new 4-column shape `| name | preferred | default content | description |` per D8-15. `default content` is `yes`/`no`; `description` is the slot description or `—`. Sort already happens upstream.
- `renderTokensTable` → **REMOVED**. Tokens are now a grouped bullet list emitted by `compose.ts` using `tokenGrouping.ts`.

**Test impact:** `tests/body/tables.test.ts` REWRITE (12 assertions become ~9). Drop test 9 + test 10 (tokens). Update tests 2, 5, 7 to assert new column counts/contents.

---

### `packages/mdx/src/body/schematic.ts` (NEW — D8-20..D8-26)

**Disposition:** **NEW.** Decisions: D8-20, D8-21, D8-22, D8-23, D8-24, D8-25, D8-26.

**Analog: `packages/mdx/src/body/tables.ts`.** Same pure-function-returning-string pattern; same `escapeCell`-style sanitation; same "empty input → empty string" early return. Differences: emits XML-DSL text instead of markdown tables.

**Imports pattern (from analog, lines 18-22):**
```typescript
// Source: packages/mdx/src/body/tables.ts:18-22
import type { Prop, TokenReference, VariantMatrix } from '@designspec/core'
import type { SerializableSlot } from '../frontmatter/stripForEmit.js'
```

**Core pattern shape (analog: `renderVariantsTable` lines 25-34):**
```typescript
export function renderVariantsTable(variants: VariantMatrix | null): string {
  if (!variants || variants.axes.length === 0) return ''
  const lines = [
    '| Axis | Values |',
    '| --- | --- |',
    ...variants.axes.map(a => `| ${escapeCell(a.name)} | ${a.values.map(v => escapeCell(v)).join(', ')} |`),
  ]
  return `${lines.join('\n')}\n`
}
```

**New function signature (per D8-20):**
```typescript
export function renderSchematic(
  component: SerializableComponent,
  composition: readonly string[],
): string
```

Returns a multi-line string ready to be wrapped in the ` ```xml ` fence by `compose.ts`. **Compose owns the fence wrapper, not this module** — keeps schematic.ts focused on the grammar.

**Implementation contract (D8-20 through D8-26):**
- Hand-rolled. Zero new deps. No third-party XML serializer (D8-20 / D5-09 precedent).
- Root tag attributes assembled in fixed order per D8-21: variant axes (Figma order) → boolean props (alpha) → text props (alpha) → instance-swap props (alpha).
- Attribute disambiguation rules in order per D8-22 (first match wins): boolean → `{name}?`, instance-swap → `{name}="<{allowed-joined-by-|}>"`, variant → `{name}="{values-joined-by-|}"`, text → `{name}="{escaped-or-empty}"`.
- Text-prop default escaping per D8-23: chars `|`, `<`, `>`, `&` → emit `{name}=""`; char `"` → `&quot;`; otherwise verbatim in double quotes.
- Children (per D8-24): slot tags first (alpha by `Slot.name`), then composition leaves (alpha by name). Each on its own line, indented 2 spaces.
- `<Slot>` attrs (D8-25): `name` (required), `preferred="..."` (omit if empty array), `default` (bare flag if true; omit if false). Order: `name → preferred → default`. Always self-closing.
- `<{ChildComponent} />` (D8-24): always self-closing, NO attributes (v1).
- **Self-closing root when no children** (D8-26 + Pitfall 4 in RESEARCH.md): if combined `slots + composition` is empty, root tag is `<Name ... />` not `<Name ...></Name>`.
- v1 does NOT emit `<Region>` or `<Text>` elements (deferred).

**Delta from analog:** Where `tables.ts` returns markdown table text, this returns XML-DSL text. Same purity, same early-return-on-empty pattern, same string-concatenation idiom — just a different grammar.

---

### `packages/mdx/src/body/tokenGrouping.ts` (NEW — D8-27)

**Disposition:** **NEW.** Decision: D8-27, D8-28.

**Analog: `packages/mdx/src/frontmatter/stripForEmit.ts`.** Closest analog because both are pure data-transform helpers: take an input array, return a sorted/grouped output. Compare with `cmpStr` from `stripForEmit.ts`.

**Imports pattern (from `stripForEmit.ts` lines 20):**
```typescript
import type { Component, Ir, Slot } from '@designspec/core'
```

**Sort helper pattern (from `stripForEmit.ts` line 44):**
```typescript
const cmpStr = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
```

**New function signature (per D8-27):**
```typescript
import type { TokenReference } from '@designspec/core'

export type GroupLabel = 'Color' | 'Spacing' | 'Typography' | 'Border' | 'Effect' | 'Other'

export function groupTokens(
  tokensUsed: readonly TokenReference[],
): Map<GroupLabel, TokenReference[]>
```

**Implementation contract (D8-27 + Pitfall 3 in RESEARCH.md):**
- Use a STATIC group-label array `['Color', 'Spacing', 'Typography', 'Border', 'Effect', 'Other']` as the iteration source (the returned Map's insertion order MUST match this order regardless of token iteration order).
- For each token, split `tokenName` on `.`, take `[0]`, lowercase, look up in static dispatch table:
  ```
  color|colour → Color
  spacing|space → Spacing
  typography|font|text → Typography
  radius|border → Border
  shadow|effect → Effect
  (else) → Other
  ```
- Within each group, sort by `property` ASCII (matches `stripForEmit.ts` lines 63-66 tuple sort precedent).
- Empty groups: do NOT add to the map (so the consumer can iterate over `map.entries()` without empty-check).
- The frontmatter `tokensUsed:` array is NOT affected — D8-28 says grouping is presentation-only.

**Delta from analog:** Where `stripForEmit` sorts-in-place into a flat array, this partitions into a Map. Same `cmpStr` precedent; same pure-function shape; same "no mutation of input" rule (returns new Map + new arrays).

---

### `packages/mdx/src/body/source.ts` (NEW — D8-19)

**Disposition:** **NEW.** Decision: D8-19.

**Analog: `packages/mdx/src/body/tables.ts`.** Same pure renderer pattern — input data → output string. Differences: emits 3 markdown bullets instead of a table.

**New function signature (per D8-19):**
```typescript
import type { SerializableIrSource } from '../frontmatter/stripForEmit.js'

export function renderSource(
  irSource: SerializableIrSource,    // .fileId, .fileVersion, .designspecVersion
  componentSource: { nodeId: string }, // pulled from Component.source.nodeId
  schemaVersion: number,
): string
```

**Output template (D8-19 fixed text):**
```
- Figma file `{irSource.fileId}` @ version `{irSource.fileVersion}`
- Node `{componentSource.nodeId}`
- Generated by `designspec` v{irSource.designspecVersion}, schema v{schemaVersion}
```

Returned WITHOUT the `## Source` heading (`compose.ts` owns the heading wrapper, matching how `tables.ts` returns bare table blocks without `## H2` wrappers — though under the new format `compose.ts` will prepend the heading itself).

**Pattern reference (analog `tables.ts:65-71` for shape — current `renderTokensTable`, before removal):**
```typescript
export function renderTokensTable(tokensUsed: TokenReference[]): string {
  if (tokensUsed.length === 0) return ''
  const lines = ['| Property | Token |', '| --- | --- |']
  for (const t of tokensUsed) lines.push(`| ${escapeCell(t.property)} | ${escapeCell(t.tokenName)} |`)
  return `${lines.join('\n')}\n`
}
```

**Delta from analog:** No early-return-on-empty (Source section ALWAYS renders, per D8-12). No escaping concerns (the inputs are tokens like file IDs / node IDs which don't carry markdown-special chars — but if `fileId` ever contains backticks, escape with a backslash; otherwise emit verbatim inside backticks).

**Pitfall 2 (RESEARCH.md) — `designspecVersion` fixture pinning:** Source renders `irSource.designspecVersion` verbatim. All IR fixtures use `'0.1.0'` today (search: every fixture file has `designspecVersion: '0.1.0'`). Goldens will hardcode `v0.1.0`. Decision for the planner: pin every fixture's `designspecVersion` to `'0.1.0'` and document the convention so package-version bumps don't break goldens.

---

### `packages/mdx/src/body/variants.ts` (NEW — optional, planner's discretion per D8-32)

**Disposition:** **NEW (optional).** Decision: D8-32 (Claude's Discretion).

**Analog: `packages/mdx/src/body/tables.ts`.** If `compose.ts` exceeds ~150 LOC, extract the "Non-default combinations" subsection (D8-14) and the variants-table renderer into this module. Default: don't create; keep variants logic inlined in `compose.ts` + the new 3-column `renderVariantsTable` in `tables.ts`.

**If created:**
```typescript
export function renderVariantNonDefaultCombinations(
  entries: VariantMatrix['entries'],
): string
```
Returns `### Non-default combinations\n- \`{key}\` — sparse override on {fields}\n...` or `''` when empty (per D8-14).

---

## Test Pattern Assignments

### `packages/mdx/tests/body/schematic.test.ts` (NEW — D8-38)

**Analog: `packages/mdx/tests/body/tables.test.ts`.** Same test-file shape — top-level `describe` + numbered `it(...)` cases, no setup/teardown, pure function input → string output → string assertions.

**Imports pattern (analog lines 1-7):**
```typescript
import { describe, expect, it } from 'vitest'
import { renderPropsTable, renderSlotsTable, renderTokensTable, renderVariantsTable } from '../../src/body/tables.js'
```

**Test-case shape (analog lines 27-34):**
```typescript
it('test 3 — variant value order preserved', () => {
  const out = renderVariantsTable({
    axes: [{ name: 'size', values: ['lg', 'md', 'sm'] }],
    entries: {},
  })
  expect(out.indexOf('lg')).toBeLessThan(out.indexOf('md'))
  expect(out.indexOf('md')).toBeLessThan(out.indexOf('sm'))
})
```

**Required test coverage (D8-38):**
- Four attribute-disambiguation rules (D8-22): one case per kind (boolean, instance-swap, variant, text).
- Text-prop escape edge cases (D8-23): one case for each unsafe char (`|`, `<`, `>`, `&`, `"`).
- No-attributes-on-children rule (D8-24): assert `<{ChildComponent} />` has no `=` in its emit.
- Composition alphabetical sort: pass `['Zebra', 'Apple', 'Mango']`, assert emit order is Apple → Mango → Zebra.
- `<Slot>` attribute combinations: with/without `preferred`, with/without `default` flag.
- Self-closing root with no children (Pitfall 4 in RESEARCH.md): `Avatar` / `Spinner` shape with no slots/composition → ` />` not `></Name>`.

---

### `packages/mdx/tests/body/tokenGrouping.test.ts` (NEW — D8-38)

**Analog: `packages/mdx/tests/body/tables.test.ts`.** Same shape.

**Required test coverage (D8-38):**
- All 6 groups produce expected labels for known first-segments (one assertion per group).
- "Other" fallback for unrecognized first-segments.
- Within-group sort by `property` ASCII.
- Empty input → empty Map.
- Group iteration order is FIXED regardless of input order (Pitfall 3 in RESEARCH.md): mix `radius.*` first + `something.*` second → assert "Other" appears AFTER "Border" in the Map's iteration.

---

### `packages/mdx/tests/body/source.test.ts` (NEW — D8-38)

**Analog: `packages/mdx/tests/body/tables.test.ts`.** Same shape.

**Required test coverage (D8-38):**
- 3-bullet output with correct text.
- `schemaVersion: 1` literal in the output.
- `designspecVersion: '0.1.0'` from IR flows through to the rendered string verbatim.
- Backticks around IDs.
- Stable string for same inputs (determinism — implicit but worth one assertion).

---

### `packages/mdx/tests/body/compose.test.ts` (REPLACED — D8-31)

**Analog: self at HEAD.** Existing test scaffolding pattern (fixture imports, `stripForEmit` setup at lines 8-12) preserved verbatim:

```typescript
// Source: packages/mdx/tests/body/compose.test.ts:1-12 (preserved)
import { describe, expect, it } from 'vitest'
import { composeBody } from '../../src/body/compose.js'
import { DELIMITER_END, DELIMITER_START } from '../../src/body/delimiter.js'
import { stripForEmit } from '../../src/frontmatter/stripForEmit.js'
import { singleButtonWithNotes } from '../fixtures/ir/single-button-with-notes.js'
import { singleButtonWithoutNotes } from '../fixtures/ir/single-button-without-notes.js'
import { singleButton } from '../fixtures/ir/single-button.js'

const stripped = stripForEmit(singleButton)
const button = stripped.components.find(c => c.name === 'Button')!
```

**Delta:**
- Test 8 ("empty component yields delimited block with no tables/notes"): UPDATE — empty component now still produces `## Source` section (always-renders rule per D8-12).
- Test 10 ("reference block ordering"): UPDATE — new ordering is `## Schematic` → `## Variants` → `## Props` → `## Slots` → `## Tokens` → `## Notes` → `## Source`.
- New tests: section-omission per omit-empty rule (D8-08 applied to body); explicit `## H2` heading per non-empty section.
- T-5-02 tests (test 6, test 7) — PRESERVED unchanged.
- `composeBody` signature now includes `source` + `schemaVersion` — fixture-setup `composeBody({ ... })` calls must add these.

---

### `packages/mdx/tests/body/tables.test.ts` (REPLACED — D8-31)

**Analog: self at HEAD.** Same `describe` + numbered `it` shape; same fixture-free pure-function-call assertions.

**Delta:**
- Drop tests 9, 10 (tokens table — function removed).
- Update tests 2, 3 to assert 3-column variants table (`| axis | values | default |`).
- Update test 5 to assert 4-column props table (`| name | kind | default | allowed |`).
- Update test 7, 8 to assert 4-column slots table (`| name | preferred | default content | description |`).
- New: assert `—` (em-dash) for missing defaults.
- Test 11 (newline-terminated) + test 12 (pipe-escape) — PRESERVED unchanged.

---

### `packages/mdx/tests/render.test.ts` (EXTENDED + 3 golden swaps — D8-38)

**Analog: self at HEAD.** Existing test list:
- Tests 1-5 (return shape, frontmatter wrapping, designspec/component groups, Slot.nodeId stripped, pulledAt absent) — PRESERVED unchanged.
- Test 6 ("variants emitted without `default` field"): INVERT — variants now CARRY `default` when populated.
- Tests 7-10 (description, delimiter, notes inside, determinism) — PRESERVED.
- Tests 11, 12, 13 (snapshot match: single-button, single-button-without-notes, empty-component): goldens regenerated; assertions structurally unchanged.
- Test 15 (existingFile forwarded) — PRESERVED.

**New assertions per D8-38:**
- `## Schematic` heading present + fenced ```xml block contains the root element.
- `## Source` always renders (even for empty component); always last.
- Omit-empty: fixture with empty `slots` → assert no `slots:` key in frontmatter AND no `## Slots` heading in body. Same for `tokensUsed`, `composition`, `props`, `variants`.
- `designspecVersion` flows through to body Source section (NOT into frontmatter — frontmatter `source:` only has `fileId/fileVersion/nodeId`).

---

### `packages/mdx/tests/frontmatter/stripForEmit.test.ts` (extended — Pitfall 1)

**Analog: self at HEAD.** **Critical test inversion:**

```typescript
// Source: packages/mdx/tests/frontmatter/stripForEmit.test.ts:11-17 (current — INVERT)
it('test 1 — drops source.pulledAt / fileName / designspecVersion', () => {
  const r = stripForEmit(withPulledAt)
  expect(Object.keys(r.source).sort()).toEqual(['fileId', 'fileVersion'])
  expect((r.source as any).pulledAt).toBeUndefined()
  expect((r.source as any).fileName).toBeUndefined()
  expect((r.source as any).designspecVersion).toBeUndefined()   // ← INVERT
})
```

**Delta:**
- Rename to `test 1 — drops source.pulledAt / fileName; keeps designspecVersion`.
- Assert `r.source.designspecVersion` is the input value (`'2026-05-08T12:34:56.789Z'` no — that's `pulledAt`; the field is the `'0.1.0'` literal from the fixture). Update assertion to `expect(r.source.designspecVersion).toBe('0.1.0')`.
- Update `Object.keys(r.source).sort()` to `['designspecVersion', 'fileId', 'fileVersion']`.
- Keep `pulledAt` / `fileName` undefined-assertions.

**New tests (D8-08 + D8-04 sweep):**
- `Component.composition` is sorted alphabetically (matches the props/slots/tokensUsed sort precedent).
- Empty-composition fixture handled (`composition: []` after strip).

---

### `packages/mdx/tests/frontmatter/keyOrder.test.ts` (extended additively)

**Analog: self at HEAD.** Extend with assertions:
- `composition` ranks after `tokensUsed` in `COMPONENT_ORDER`.
- New slot order: `name → preferred → hasDefaultContent → description`.
- `default` ranks after `values` in `VARIANT_FIELD_ORDER`.

---

## TS Fixture Extensions (D8-34)

### `packages/mdx/tests/fixtures/ir/{empty-ir,multi-component,single-button,single-button-with-notes,single-button-without-notes,slot-with-nodeid,with-pulledat}.ts` (7 files, ALL extended)

**Analog: `packages/mdx/tests/fixtures/ir/single-button.ts`** — the canonical existing TS-fixture pattern.

**Current shape (single-button.ts excerpt, lines 15-21):**
```typescript
export const singleButton = {
  source: {
    fileId: 'fixture-single-button',
    fileName: 'Single Button Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-07T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  // ...
} satisfies Ir
```

**Delta per fixture:** add to EVERY component object:
- `composition: []` (atomic components — most fixtures).
- For `multi-component.ts`: no composition links yet; all components stay `[]`.
- For `single-button.ts`: optionally add `composition: ['IconStar', 'IconArrow']` to the Button — exercises the new field. Or leave `[]` and rely on `header-mobile.ts` (D8-35) to be the populated case.

**Delta for `VariantMatrix.axes`:** `single-button.ts` has variants — extend the axis object to add `default: 'primary'` (or omit to test the absent-default path). At least one fixture MUST exercise `default` populated; another MUST exercise it absent.

---

### `packages/mdx/tests/fixtures/ir/header-mobile.ts` (NEW — D8-35)

**Analog: `packages/mdx/tests/fixtures/ir/single-button.ts`.** Same TS-fixture pattern; new content per ADR-0008 § Worked Examples "Composing — HeaderMobile" (lines 326-345).

**Required IR content:**
- Component `HeaderMobile` with:
  - `composition: ['Logo', 'IconButton']` (populated — the key v1 use-case).
  - Slots: `start`, `center`, `end` (or whatever ADR-0008 worked example shows).
  - Variants OR no variants — match ADR-0008 example.
  - Source nodeId, designspec source fields populated.
- Additional components if composition leaves require IR presence: `Logo`, `IconButton` as atomic components (so the lookup resolves at extractor stage in a hypothetical end-to-end test; but for emitter pure-render test, they're just strings in composition).

**Reference: read ADR-0008 lines 326-345** for the canonical schematic; mirror its structure in the IR fixture so the emitted MDX matches the ADR worked example.

---

## MDX Fixture Replacements (D8-33)

### `packages/mdx/tests/fixtures/mdx/{single-button,single-button-without-notes,empty-component}.mdx` (3 files, REPLACED)

**Analog: legacy goldens at HEAD (deleted + replaced).**

**Legacy single-button.mdx excerpt (lines 40-61) — TO BE REPLACED:**
```mdx
<!-- designspec:reference:start -->
| Axis | Values |
| --- | --- |
| tone | primary, secondary |
...
| Property | Token |
| --- | --- |
| background | color.brand.primary |

## Notes
- Use Title Case for button labels.
<!-- designspec:reference:end -->
```

**New shape (per D8-12 + D8-13 + D8-15 + D8-16 + D8-18 + D8-19):**
```mdx
---
designspec:
  schemaVersion: 1
  source:
    fileId: fixture-single-button
    fileVersion: "1"
    nodeId: 1:2
component:
  name: Button
  variants:
    - name: tone
      values:
        - primary
        - secondary
      default: primary
  props:
    - name: disabled
      kind: boolean
      default: false
    - name: icon
      kind: instanceSwap
      allowedComponents:
        - IconStar
        - IconArrow
    - name: label
      kind: text
      default: Click me
  slots:
    - name: content
      preferredComponents:
        - IconStar
      hasDefaultContent: true
      description: Inner content of the button.
  tokensUsed:
    - property: background
      tokenName: color.brand.primary
---

Primary call-to-action button.

<!-- designspec:reference:start -->

## Schematic
` ` `xml
<Button tone="primary|secondary" disabled? icon="<IconStar|IconArrow>" label="Click me">
  <Slot name="content" preferred="IconStar" default />
</Button>
` ` `

## Variants
| axis | values | default |
| --- | --- | --- |
| tone | primary, secondary | primary |

## Props
| name | kind | default | allowed |
| --- | --- | --- | --- |
| disabled | boolean | false | — |
| icon | instanceSwap | — | IconStar, IconArrow |
| label | text | Click me | — |

## Slots
| name | preferred | default content | description |
| --- | --- | --- | --- |
| content | IconStar | yes | Inner content of the button. |

## Tokens
**Color**
- `background` → `color.brand.primary`

## Notes
- Use Title Case for button labels.

## Source

- Figma file `fixture-single-button` @ version `1`
- Node `1:2`
- Generated by `designspec` v0.1.0, schema v1

<!-- designspec:reference:end -->
```

(Replace the `` ` `xml `` placeholders above with real fences when authoring; my output is escaping them to render here.)

---

### `packages/mdx/tests/fixtures/mdx/header-mobile.mdx` (NEW — D8-35)

**Analog (shape): `packages/mdx/tests/fixtures/mdx/single-button.mdx` after replacement.** Content sourced from ADR-0008 lines 326-345.

This is the success-criterion-#4 smoketest target (per CONTEXT.md domain section): an LLM-coding-agent reads this file and ought to understand the spec at a glance.

---

### `docs/examples/component-spec.mdx` (NEW — D8-37)

**Analog: `packages/mdx/tests/fixtures/mdx/header-mobile.mdx`** (new, per D8-35) OR `packages/mdx/tests/fixtures/mdx/single-button.mdx` after replacement.

**Source:** copy whichever reads cleaner as a standalone doc example. Phase 9 docs work depends on this being present.

---

## Shared Patterns

### Issue construction + source-stamping (D8-44)

**Source:** `packages/figma/src/normalizer/props.ts:50-58` (figma-side `warn(...)` pattern); `packages/mdx/src/emitter.ts:100-107` (emitter-side `{ ...error(...), source: 'emitter' }` spread); `packages/figma/src/normalizer/index.ts:247-265` (`routeIssue` helper).

**Apply to:**
- D8-04 unresolved-composition: figma-side, tagged `source: 'source'` (via `routeIssue`).
- D8-05 missing-axis-default: figma-side, tagged `source: 'source'` (via `routeIssue`).
- All emitter-side issues in `compose.ts` / `schematic.ts` / `tokenGrouping.ts` / `source.ts`: return `Omit<Issue, 'source'>` from `warn(...)` / `error(...)` / `info(...)` helpers; emitter spreads `source: 'emitter'` at the boundary (`emitter.ts` line 105).

```typescript
// Source: packages/mdx/src/emitter.ts:100-107 (canonical emitter-boundary stamp pattern)
issues.push({
  ...error(
    `component '${name}' kebab-collides with '${others}' ...`,
    { componentName: name },
  ),
  source: 'emitter',
})
```

### Pure-render contract preservation (D5-10, D8-43)

**Source:** `packages/mdx/src/render.ts:88-112` (the existing `renderComponent` shape).

**Apply to:** every new module (`schematic.ts`, `tokenGrouping.ts`, `source.ts`) and every replaced module (`render.ts`, `compose.ts`, `tables.ts`). No FS access, no `Date.now()`, no `crypto.randomUUID()`, no `process.env` reads, no `console.*`. All logging via `ctx.log` (the `Logger` from `EmitContext`). Test-side logger: existing `tests/helpers/silentLogger.ts` (D5-22).

### Cross-package imports (D8-45)

**Source:** `packages/mdx/src/body/compose.ts:28-30`:
```typescript
import type { Issue } from '@designspec/core'
import type { SerializableComponent } from '../frontmatter/stripForEmit.js'
import { warn } from '@designspec/core'
```

**Rule:** `verbatimModuleSyntax: true` (D1-05). Every type-only import uses `import type`. Cross-package imports use the bare package name (`'@designspec/core'`). Same-package imports use the bare specifier with `.js` extension (resolved by tsup at build).

**Apply to:** every new `.ts` file in `packages/mdx/src/body/`.

### Split-form barrel — internal modules NOT exported (D8-46)

**Source:** `packages/mdx/src/index.ts` (referenced by D8-46; not shown above but the pattern is "two-line barrel" — `export { mdxEmitter } from './emitter.js'` runtime + `export type { MdxEmitterOptions } from './emitter.js'` type).

**Apply to:** `schematic.ts`, `tokenGrouping.ts`, `source.ts`, optional `variants.ts` — these are INTERNAL modules. Do NOT add them to `src/index.ts`. The public surface stays at exactly `mdxEmitter` (runtime) + `MdxEmitterOptions` (type). Public-surface drift test (`tests/public-surface.test.ts`) MUST stay green unchanged (D8-39).

### TS-fixture pattern (D5-19 preserved)

**Source:** `packages/mdx/tests/fixtures/ir/single-button.ts:15-86`:
```typescript
import type { Ir } from '@designspec/core'

export const singleButton = {
  source: { /* ... */ },
  tokens: [ /* ... */ ],
  components: [ /* ... */ ],
} satisfies Ir
```

**Apply to:** the new `header-mobile.ts` fixture + the 7 fixture extensions. `satisfies Ir` (not `as Ir`) so the IR-type extensions catch fixture-author mistakes at compile time.

### Frontmatter-test isolated assertion technique (preserved)

**Source:** `packages/mdx/tests/render.test.ts:64-72` (test 6's "isolate the variants block" technique):
```typescript
const fmMatch = r.fileContent.match(/^---\n([\s\S]+?)\n---\n/)
const fm = fmMatch ? fmMatch[1]! : ''
const variantsStart = fm.indexOf('  variants:')
const propsStart = fm.indexOf('  props:')
const variantsEnd = propsStart !== -1 ? propsStart : fm.length
const variantsBlock = variantsStart !== -1 ? fm.slice(variantsStart, variantsEnd) : ''
expect(variantsBlock).not.toMatch(/^\s*default:/m)
```

**Apply to:** new omit-empty assertions in `render.test.ts` (isolate the `component:` block, assert specific keys absent). Same technique avoids false positives when a `default:` substring appears elsewhere in the file.

---

## No Analog Found

None. Every new and modified file has a concrete in-tree analog. The schematic XML-DSL serializer is the most novel — but its purity, signature shape, and string-concatenation idiom are direct ports of `tables.ts`'s pattern (only the grammar differs).

---

## Metadata

**Analog search scope:**
- `packages/mdx/src/` (all `.ts` files)
- `packages/mdx/tests/` (all `.ts` and `.mdx` files)
- `packages/core/src/ir/` (types + schema)
- `packages/figma/src/extractor/` + `packages/figma/src/normalizer/` (cross-package extension points)

**Files scanned:** 24 source / test / fixture files read; ~20 referenced by line number from CONTEXT.md + RESEARCH.md without full read (line:column citations verified in RESEARCH.md).

**Key insight:** Phase 8 is a body/frontmatter-shape rewrite. The writer (`writer/*.ts`), delimiter (`body/delimiter.ts`), frontmatter serializer (`frontmatter/serialize.ts`), and emitter factory shape (`emitter.ts`) are 100% preserved (D8-29). The planner's primary job is to ensure each new and replaced module copies the existing pure-function / no-FS / no-time pattern from `tables.ts` and `stripForEmit.ts` — which is already the dominant idiom in `@designspec/mdx`.
