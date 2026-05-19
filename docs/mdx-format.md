# MDX Output Format

Each component is emitted to `.designspec/specs/<kebab-name>.mdx`. The file has two parts: frontmatter (YAML) and body (Markdown). The body opens with a *schematic* — an XML-shaped diagram that conveys the component's surface in a single block — and is followed by ordered reference sections delimited by `<!-- designspec:reference:start -->` and `<!-- designspec:reference:end -->`.

> **Format contract recorded in [ADR-0010](./adr/0010-tree-shaped-component-ir.md) and [ADR-0012](./adr/0012-lean-mdx-output.md) (both Accepted).** This document is the canonical implementer reference; the ADRs carry the rationale, alternatives, and consequences. Sections of [ADR-0008](./adr/0008-component-spec-format.md) superseded by ADR-0010/0012 are referenced via their inline supersession markers, never duplicated.

## Frontmatter

Frontmatter is the spec's provenance block. It carries exactly four keys (per ADR-0012 D12-01):

- `designspec.schemaVersion` (string, e.g. `"1"`) — major version of the spec format. Bumped only on a breaking change to the body contract or the frontmatter shape.
- `designspec.generator` (string) — verbatim passthrough of `source.designspecVersion` (e.g. `designspec@0.1.0`). Records which emitter version wrote this file (D8.5-09 / D8.5-10).
- `designspec.source` (object) — provenance triple identifying the design back at the source: `{ fileId, fileVersion, nodeId }`. The Figma source adapter also writes a `fetchedAt` field on the underlying artifact, but the emitted frontmatter strips timestamps to preserve byte-determinism (CON-mdx-stability-rules).
- `component.name` (string) — the component's PascalCase name, as resolved by the parent-set walker (Phase 8.3 — instance tags carry the COMPONENT_SET name, not a variant cell name).

```yaml
---
designspec:
  schemaVersion: 1
  generator: designspec@0.1.0
  source:
    fileId: fixture-single-button
    fileVersion: "1"
    nodeId: 1:2
component:
  name: Button
---
```

Frontmatter is provenance, not contract — downstream tooling consumes the IR JSON sidecar at `.designspec/last-pull.ir.json`, not the MDX frontmatter (ADR-0012 D12-03). The body sections (`## Schematic`, `## Variants`, `## Props`, `## Slots`, `## Geometry`, `## Tokens`, `## Notes`) are the single canonical surface for every structural fact.

## Reference delimiters

The body's generated region is bounded by two HTML comments (ADR-0002 + ADR-0003):

- The body opens with `<!-- designspec:reference:start -->` after the H1 component-name heading and any preserved free-form prose.
- The body closes with `<!-- designspec:reference:end -->` after the final reference section.
- Content **between** the delimiters is rewritten on every `designspec pull` — the CLI overwrites the generated region unconditionally (ADR-0003).
- Content **outside** the delimiters (above `start` or below `end`) is preserved verbatim across regenerations. This is the one extension point for hand-authored prose; it survives every subsequent pull.

```md
# Button

Primary call-to-action button.

<!-- designspec:reference:start -->

## Schematic

…generated body…

<!-- designspec:reference:end -->
```

Both delimiters are committed under semver per CON-mdx-output-format / REQ-non-functional — external tooling can rely on the literal byte sequences `<!-- designspec:reference:start -->` and `<!-- designspec:reference:end -->`. The contract is exercised by every fixture under `packages/mdx/tests/fixtures/mdx/` (search for `designspec:reference:start`).

## Body section order

Inside the delimited region, the body sections render in a fixed order: `Schematic → Variants → Props → Slots → Geometry → Tokens → Notes` (ADR-0012 D12-02). Any section with no content is omitted entirely — there are no empty headings. The minimum legal body is a lone schematic with no reference sections (see `packages/mdx/tests/fixtures/mdx/empty-component.mdx`).

| Section | Documents |
| --- | --- |
| `## Schematic` | The component's structure as an XML-shaped tree. Always present. |
| `## Variants` | VARIANT properties: axis name + allowed values + default. Omitted for atomic non-variant components. |
| `## Props` | BOOLEAN / TEXT / INSTANCE_SWAP properties with kind, default, and instance-swap default node. |
| `## Slots` | Native Figma Slots: name, preferred values, default-content flag, description. Omitted when the component has none. |
| `## Geometry` | `radius` / `padding` / `gap` / `borderWidth` (token or literal) + auto-layout shape. Single-axis variant projection or multi-axis per-cell fallback (Phase 8.6). |
| `## Tokens` | Token references on fills, strokes, effects, typography. Nested by axis for variant sets; flat bullet list for atomic components. |
| `## Notes` | Free-form prose from the Figma component description, preserved verbatim. |

## Schematic grammar

> **Grammar recorded in [ADR-0010](./adr/0010-tree-shaped-component-ir.md) (Accepted 2026-05-15).** The schematic supersedes the v1 flat-XML grammar from [ADR-0008](./adr/0008-component-spec-format.md) (D8-20..D8-26). This subsection is the canonical implementer reference; the ADR carries the rationale.

The schematic is an XML-shaped tree with four node kinds. Each node renders on its own line, indented by `2 * depth` spaces; nodes without children render in self-closing form (`<Tag />`), nodes with children render in open/close form (`<Tag>…</Tag>`).

### Element nodes

Render with the node's normalized Figma name as the tag (`<Card>`, `<HeroBlock>`, `<ItemList>`). Children render as nested XML. Auto-generated Figma names (`Frame 123`, `Group 456`) fall back to `<Region />`. Sibling collisions within a single component keep the first as-is and suffix subsequent occurrences with `-2`, `-3`, … (ADR-0010 D10-02).

At depth 0, the root element's tag is overridden to `component.name` (ADR-0012 D12-12, Phase 8.5 Plan 06) — this prevents the rendered Schematic root tag from being a variant-axis name like `<variant>` on component-set wrappers. The override fires only at depth 0; descendants named like an axis keep their raw tag.

### Text nodes

Render as `<Text characters="…" />` for static literal copy, or `<Text characters={propName} />` for content bound to a TEXT property. The `characters` attribute is always present — empty text emits `characters=""`.

### Instance nodes

Render as `<ComponentName />` where `ComponentName` is the parent COMPONENT_SET's PascalCase name (Phase 8.3 — parent-set name resolution). A `component-name="<figma-component-name>"` attribute is emitted **only** when the layer's normalized tag differs from the COMPONENT_SET name (i.e. when the rendered tag would otherwise be ambiguous about the underlying component, or the instance carries a `main-component` binding) — Phase 8.3 D8.3-10 / Q1 emission rule. When the tag already matches the COMPONENT_SET name, the attribute is suppressed as redundant (e.g. `<Button />`, not `<Button component-name="Button" />`). When an INSTANCE_SWAP override binds the instance's swap target to a parent prop, the instance also carries `main-component={propName}` recording the binding (curly-brace prop-binding form, NOT a literal string — Phase 8.4 D8.4-07 / D8.4-08; see also the attribute table below).

### Slot nodes

Render as `<Slot name="…" />` for the native Figma Slots exposed via `componentPropertyDefinitions[*].type === 'SLOT'` (ADR-0009 / `docs/v1-scope.md` § 29-35). The `name` attribute matches the slot's name in the `## Slots` table. Optional `preferred="…"` and `default` attributes surface the slot's preferred-values list and default-content flag when present. No heuristic inference of slots from auto-layout structure.

### Attribute grammar

Every schematic attribute is one of the forms below. Values are always double-quoted (literals) or wrapped in single braces (prop bindings); the always-double-quotes rule for literals is ADR-0010 D-22..D-30.

| Attribute form | Meaning | Example |
| --- | --- | --- |
| `attr="literal"` | Literal value baked at emit time | `size="s"` |
| `attr={propName}` | Binding to a component property | `characters={title}` |
| `visible-when={propName}` | Conditional rendering driven by a BOOLEAN prop | `visible-when={icon-leading}` |
| `component-name="…"` | The Figma component name backing an instance node (parent-set resolution per Phase 8.3) | `component-name="Button"` |
| `main-component={propName}` | Marker that this instance is swappable via a parent INSTANCE_SWAP prop. The brace-form value is the parent prop name (NOT a literal string, NOT the swap-target node name). | `main-component={icon}` |
| `characters="…"` / `characters={…}` | Text-node content; literal or prop-binding | `characters={title}` |

Literal attribute values containing XML metacharacters are escaped. The escape order is fixed (`&` first to avoid double-encoding):

| Source | Escape |
| --- | --- |
| `&` | `&amp;` (FIRST) |
| `<` | `&lt;` |
| `>` | `&gt;` |
| `"` | `&quot;` |

## Worked examples

Each example below is lifted verbatim from a fixture under `packages/mdx/tests/fixtures/mdx/`. The fixtures are the canonical, version-controlled examples of current MDX output; they regenerate whenever the emitter changes, so the examples here stay in sync automatically.

### Atomic component with root-tag override

The `Avatar` fixture demonstrates the depth-0 root-tag override to `<Avatar>` (component.name) and a minimal Variants + Props surface. The `<Avatar />` schematic root would otherwise render as a variant-axis name on the component-set wrapper — the override substitutes `component.name`.

````mdx
---
designspec:
  schemaVersion: 1
  generator: designspec@0.1.0
  source:
    fileId: fixture-avatar
    fileVersion: "1"
    nodeId: 1:1
component:
  name: Avatar
---

# Avatar

<!-- designspec:reference:start -->

## Schematic

```xml
<Avatar />
```

## Variants

| axis | values | default |
| --- | --- | --- |
| size | sm, md, lg | — |

## Props

| name | kind | default |
| --- | --- | --- |
| alt | text |  |
| src | text |  |

<!-- designspec:reference:end -->
````

### Atomic component with full surface

The `Button` fixture exercises every section: Variants (single-axis), Props (BOOLEAN, INSTANCE_SWAP with default, TEXT), Slots (native Figma Slot with preferred + default + description), Tokens, and Notes. The INSTANCE_SWAP `icon` prop shows the interleaved `- allowed: …` sub-bullet shape (ADR-0012 D12-05).

````mdx
---
designspec:
  schemaVersion: 1
  generator: designspec@0.1.0
  source:
    fileId: fixture-single-button
    fileVersion: "1"
    nodeId: 1:2
component:
  name: Button
---

# Button

Primary call-to-action button.

<!-- designspec:reference:start -->

## Schematic

```xml
<Button>
  <Slot name="content" preferred="IconStar" default />
  <IconArrow />
  <IconStar />
</Button>
```

## Variants

| axis | values | default |
| --- | --- | --- |
| tone | primary, secondary | — |

### Non-default combinations
- `tone=secondary` — sparse override on description

## Props

| name | kind | default |
| --- | --- | --- |
| disabled | boolean | false |
| icon | instanceSwap | — |

- allowed: IconStar, IconArrow

| name | kind | default |
| --- | --- | --- |
| label | text | Click me |

## Slots

| name | preferred | default content | description |
| --- | --- | --- | --- |
| content | IconStar | yes | Inner content of the button. |

## Tokens

- `background` → `color.brand.primary`

## Notes

- Use Title Case for button labels.

<!-- designspec:reference:end -->
````

### Composed component with instance + binding attrs

The `Section-Dark-CTA-Card` fixture demonstrates a composed tree: two `<Text>` nodes with `characters={propName}` TEXT-prop bindings followed by a `<Button>` instance carrying `component-name`-style attributes for paired instance properties (`icon-leading`, `icon-trailing`, `icon-trailing-instance`). The fixture also shows the `## Geometry` section between Slots and Tokens (Phase 8.6) and the `## Props` table without an INSTANCE_SWAP sub-bullet.

````mdx
---
designspec:
  schemaVersion: 1
  generator: designspec@0.1.0
  source:
    fileId: fixture-section-dark-cta-card
    fileVersion: "1"
    nodeId: 180:0
component:
  name: Section-Dark-CTA-Card
---

# Section-Dark-CTA-Card

<!-- designspec:reference:start -->

## Schematic

```xml
<Section-Dark-CTA-Card flow="column" gap="lg" padding="xl" background="background.section.dark">
  <Text characters={title}></Text>
  <Text characters={subtitle}></Text>
  <Button icon-leading="false" icon-trailing="true" icon-trailing-instance="icon/chevron-right" label="Jetzt Strategie festlegen" size="s" state="default" variant="primary" />
</Section-Dark-CTA-Card>
```

## Props

| name | kind | default |
| --- | --- | --- |
| subtitle | text | Nutze unsere Plattform als Wachstumsfundament für deine Vision. |
| title | text | Entwickle deine Strategie, nicht nur deine Marke. |

## Geometry

- `flow` → `column`
- `gap` → `lg`
- `padding-bottom` → `xl`
- `padding-left` → `xl`
- `padding-right` → `xl`
- `padding-top` → `xl`

## Tokens

- `background` → `background.section.dark`

<!-- designspec:reference:end -->
````

### Multi-component nesting with sibling-collision suffixing

The `Distribution-Card` fixture demonstrates how repeated children — three identically-named `Item` siblings inside `<ItemList>` — produce `Item`, `Item-2`, `Item-3` element-name suffixes (ADR-0010 D10-02). The fixture also shows multi-level nesting (`Distribution-Card` → `HeroBlock` / `ItemList` → `Item*` → `Text`) and a `## Geometry` section that captures every distinct value across the tree.

````mdx
---
designspec:
  schemaVersion: 1
  generator: designspec@0.1.0
  source:
    fileId: fixture-distribution-card
    fileVersion: "1"
    nodeId: 200:0
component:
  name: Distribution-Card
---

# Distribution-Card

<!-- designspec:reference:start -->

## Schematic

```xml
<Distribution-Card flow="column" gap="md" padding="lg" background="background.section.dark">
  <HeroBlock flow="column" gap="xs">
    <Text characters={title}></Text>
    <Text characters={value}></Text>
    <Text characters={date}></Text>
  </HeroBlock>
  <ItemList flow="column" gap="sm">
    <Item flow="row" justify="between">
      <Text characters={item-1-name}></Text>
      <Text characters={item-1-amount}></Text>
    </Item>
    <Item-2 flow="row" justify="between">
      <Text characters={item-2-name}></Text>
      <Text characters={item-2-amount}></Text>
    </Item-2>
    <Item-3 flow="row" justify="between">
      <Text characters={item-3-name}></Text>
      <Text characters={item-3-amount}></Text>
    </Item-3>
  </ItemList>
</Distribution-Card>
```

## Props

| name | kind | default |
| --- | --- | --- |
| date | text |  |
| item-1-amount | text |  |
| item-1-name | text |  |
| item-2-amount | text |  |
| item-2-name | text |  |
| item-3-amount | text |  |
| item-3-name | text |  |
| title | text |  |
| value | text |  |

## Geometry

- `flow` → `column`
- `flow` → `row`
- `gap` → `md`
- `gap` → `xs`
- `gap` → `sm`
- `justify` → `between`
- `padding-bottom` → `lg`
- `padding-left` → `lg`
- `padding-right` → `lg`
- `padding-top` → `lg`

## Tokens

- `background` → `background.section.dark`

<!-- designspec:reference:end -->
````

### Minimum legal output

The `Empty` fixture demonstrates the empty-section omission policy — a lone `<Empty />` schematic with no reference sections beyond the schematic itself. Every other body section is absent because the component has no Variants, Props, Slots, Geometry, Tokens, or Notes (ADR-0012 D12-04 / D12-08).

````mdx
---
designspec:
  schemaVersion: 1
  generator: designspec@0.1.0
  source:
    fileId: fixture-single-button
    fileVersion: "1"
    nodeId: 0:1
component:
  name: Empty
---

# Empty

<!-- designspec:reference:start -->

## Schematic

```xml
<Empty />
```

<!-- designspec:reference:end -->
````

> **Producing useful MDX requires well-structured Figma input.** See [`designer-guidelines.md`](./designer-guidelines.md) for the design conventions that make output useful.
