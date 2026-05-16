# ADR-0008: Component spec format — hybrid frontmatter + body with schematic

**Status:** Accepted
**Date:** 2026-05-11

## Context

[ADR-0002](./0002-mdx-for-component-specs.md) established MDX as the component spec format and a frontmatter / body split, with the body containing the designer description and a generated reference section. The technical spec elaborated frontmatter shape and named body sections. v1 implementation produced specs that, on a real Figma file, were unusable.

Concrete evidence — `header-mobile.mdx` from a smoketest:

- A single variant axis named `sidebar-state` listed ~190 values that were unmistakably variants from *nested child components* (`Activity-Card`, `icon/bell`, `tertiary, size=l, state=disabled`, …). The orthogonal-axis structure was destroyed; everything flattened into one comma-soup.
- Props leaked Figma's internal node IDs as user-facing names (`title#180:0`, `subtitle#198:1`, `stat-1-label#176:3`).
- `tokensUsed` was missing entirely; the spec advertised no design-system grounding.
- The body added no value — just the frontmatter re-rendered as a Markdown table.
- No structural representation of composition (slots and sub-components had no place to relate to each other).

The format itself contributed:

- It made the descendant-leak symptom invisible — the variants list grew quietly with no shape to push back against.
- It gave the body no responsibility beyond duplicating the frontmatter.
- It had no place to express "this component composes those components", so the extractor's only choice was to absorb everything into one record.
- It exposed Figma internals in human-facing fields with no convention to clean them up.

This ADR refines the format to (a) make the spec actually answer "what is this component?" at a glance, (b) structurally enforce the scope of a single spec — own-surface only, never descendants — and (c) keep machine consumption unambiguous.

The vision principle this serves: **"Specs describe intent, not implementation."** ([vision.md](../vision.md))

## Options Considered

### Where structured data lives

1. **Frontmatter canonical, body prose only.** All structure in YAML; body is description-only. Optimizes for machine extraction; humans must read YAML.
2. **Body canonical, frontmatter minimal.** Body holds structure as Markdown tables; frontmatter only carries identity. One source of truth; agents must parse Markdown tables.
3. **Hybrid.** Frontmatter carries identity + a complete structured `component` block; body presents the same information as a readable, ordered brief — opening with a *schematic* that conveys the entire surface in one diagram, followed by detailed reference tables.

### How composition is represented

1. No composition section — slots are enough.
2. List sub-components only.
3. Indented ASCII tree.
4. **XML-shaped schematic.** Composition + variants + props + slots all expressed in a single structural diagram. Universally readable; scope-correct (sub-components appear as leaves; their internals live in their own MDX).

### How the variant matrix is shown

1. **Axes + values + sparse overrides.** Compact, scales to N axes, matches `VariantMatrix.entries` semantics directly.
2. Explicit combination table — explodes for 3+ axes.
3. TypeScript-style union signature — confusable with code, suggests a framework.

## Decision

Adopt the **hybrid format** with an **XML-shaped schematic** at the top of the body, followed by ordered reference sections for variants, props, slots, tokens, notes, and source.

The body's generated portion remains delimited by `<!-- designspec:reference:start -->` and `<!-- designspec:reference:end -->` (per ADR-0002), so users can interleave their own prose around it without losing it on regeneration.

A **scope contract** (below) is added: a component spec describes the surface of *this* component only, never any descendant. The schematic grammar is designed so that descendant-leak is structurally inexpressible.

## The Format

### Frontmatter — machine contract

**Superseded by ADR-0012 (frontmatter is provenance, body is contract).**

```yaml
---
designspec:
  schemaVersion: 1
  source:
    fileId: abc123
    fileVersion: "9876"
    nodeId: "123:456"
component:
  name: Button
  variants:
    - { name: tone, values: [primary, secondary, danger], default: primary }
    - { name: size, values: [sm, md, lg], default: md }
  props:
    - { name: disabled, kind: boolean, default: false }
    - { name: label, kind: text, default: Click me }
    - { name: leadingIcon, kind: instanceSwap, allowedComponents: [Icon] }
  slots:
    - { name: caption, preferredComponents: [], hasDefaultContent: false }
  tokensUsed:
    - { property: background, tokenName: color.surface.default }
    - { property: paddingX, tokenName: spacing.md }
  composition:
    - Icon
---
```

**Required fields:** `designspec.schemaVersion`, `designspec.source.{fileId, fileVersion, nodeId}`, `component.name`.

**Optional, omitted entirely when empty:** `component.variants`, `component.props`, `component.slots`, `component.tokensUsed`, `component.composition`. (Empty arrays are not emitted — keeps frontmatter compact and diffs meaningful.)

`composition` lists every distinct sub-component name referenced in the schematic. It enables registry-style queries like "what uses Icon?" without parsing the body.

`source.pulledAt` is **never** written to the file (technical-spec.md: emitters MUST strip it).

### Body shape

**Superseded by ADR-0012 (frontmatter is provenance, body is contract).**

```md
# {Component.name}

{designer description verbatim, or this line is omitted if Component.description is missing}

<!-- designspec:reference:start -->

## Schematic

` ` `xml
{schematic per § Schematic Grammar}
` ` `

## Variants
(omitted if no variants)

| axis | values | default |
| --- | --- | --- |
| tone | primary, secondary, danger | primary |
| size | sm, md, lg | md |

### Non-default combinations
(omitted unless VariantMatrix.entries has non-default overrides)

- `tone=danger, size=lg` — uses tokens spacing.lg, color.danger.bold

## Props
(omitted if no props)

| name | kind | default | allowed |
| --- | --- | --- | --- |
| disabled | boolean | false | — |
| label | text | Click me | — |
| leadingIcon | instanceSwap | — | Icon |

## Slots
(omitted if no slots)

| name | preferred | default content | description |
| --- | --- | --- | --- |
| caption | — | no | — |

## Tokens
(omitted if no tokensUsed; grouped by token-name first segment — see § Token Grouping)

**Color**
- `background` → `color.surface.default`

**Spacing**
- `paddingX` → `spacing.md`

## Notes
(omitted if Component.notes is empty)

- Slot 'icon' is only present on variant tone=primary

## Source

- Figma file `abc123` @ version `9876`
- Node `123:456`
- Generated by `designspec` v0.1.0, schema v1

<!-- designspec:reference:end -->
```

Section ordering is fixed and deterministic. Sections without content are omitted entirely (no empty headings, no placeholder text). The `Source` section always appears last and always renders.

### Schematic Grammar

> **Superseded by [ADR-0010](./0010-tree-shaped-component-ir.md) (Accepted 2026-05-15).**
> The schematic grammar described below (D8-20 through D8-26 + the related WR-03 / CR-02
> notes) is replaced wholesale by the tree-shaped IR + structural emitter introduced in
> ADR-0010. There is no compatibility shim. The remainder of this ADR — frontmatter shape,
> Props/Tokens/Source tables, designspec-reference delimiter contract, body-section order —
> stands unchanged.

The schematic is a small XML-shaped DSL. It is **not** XML in the strict sense (it has its own attribute disambiguation rules) and it is **not** code in any framework. Render inside a fenced block with the `xml` language tag:

````
```xml
{schematic}
```
````

#### Allowed elements

Exactly four element kinds. Anything else is invalid output.

| Element | Form | Purpose |
|---|---|---|
| `<ComponentName>` | open + close, or self-closing | The component itself (root) or an instance of another design-system component (child) |
| `<Slot>` | self-closing only | A named insertion point on the component |
| `<Region>` | open + close only | A semantic grouping (Figma auto-layout frame with a meaningful name) |
| `<Text>` | open + close only, content = literal | Designer-authored hard-coded text that is *not* a text prop |

No HTML tags. No `<div>`, `<span>`, `<section>`, `<flex>`, `<grid>`. No JSX-isms (`<>...</>`, `<Fragment>`). No XML comments (`<!--…-->`).

#### Attribute grammar — root component tag

The root component tag carries its variant axes and props as attributes. Disambiguation rules, evaluated **in order**, first match wins:

| # | Pattern | Meaning | Example |
|---|---|---|---|
| 1 | `name?` (no `=`, name ends with `?`) | Boolean prop | `disabled?` |
| 2 | `name="<Comp>"` or `name="<CompA\|CompB>"` (value wrapped in `<...>`) | Instance-swap prop with allowed components | `leadingIcon="<Icon>"` |
| 3 | `name="a\|b\|c"` (value contains `\|`, not in angle brackets) | Variant axis with N values | `tone="primary\|secondary\|danger"` |
| 4 | `name="value"` (any other value, including empty `""`) | Text prop, value = inline default hint | `label="Click me"`, `subtitle=""` |

**Defaults are not encoded in the schematic** for variants or boolean props. They live in the reference tables below, which are canonical. Text props show their default inline when safe (rule 4), with the table being canonical when ambiguous.

**Edge cases:**

- A text prop default that contains `|`, `<`, `>`, or `&` → emit `name=""` in the schematic; the real default appears in the Props table only. Reason: avoids inventing escape syntax for the schematic; the table is always canonical.
- A text prop default that contains `"` → emit as `&quot;` (standard XML entity).
- A "variant axis" with only one value is degenerate and is filtered out at the IR level — it cannot appear in the schematic.

**Attribute order on the root tag (deterministic):**

1. Variant axes — in Figma's variant-property order.
2. Boolean props — alphabetical by name (excluding the `?`).
3. Text props — alphabetical.
4. Instance-swap props — alphabetical.

#### `<Slot>` attributes

| Attribute | Required | Form | Meaning |
|---|---|---|---|
| `name` | yes | `name="title"` | Slot name (sanitized; trailing `#0:N` IDs stripped) |
| `preferred` | no | `preferred="Icon"` or `preferred="Icon\|IconLg"` | Allowed/preferred component types |
| `default` | no | bare flag `default` | Figma ships default content (`hasDefaultContent: true`) |

Always self-closing: `<Slot name="..." />`. Attribute order: `name`, `preferred`, `default`.

#### `<Region>` attributes

| Attribute | Required | Form | Meaning |
|---|---|---|---|
| `name` | yes | `name="actions"` | Semantic name from the Figma frame name |

Region names are **semantic** ("actions", "header", "footer", "meta"), never positional ("left", "top-right"). Has children, otherwise omit the Region entirely.

#### `<Text>` content

`<Text>literal</Text>`. Used only when the designer placed a text node that is *not* a text prop (rare in well-structured files). XML-escape `&`, `<`, `>` in the content as `&amp;`, `&lt;`, `&gt;`.

#### Nested component instances

When this component composes another design-system component, list it as a child: `<ChildComponent />`. **No attributes are allowed on nested instances in v1.** Instance overrides are not flattened per [v1-scope.md](../v1-scope.md): "Instance overrides as first-class data: we record their existence but do not flatten them in v1." The composed component's full surface lives in *its own* MDX file.

#### Reserved for v2 (must not appear in v1 output)

- `<Repeat name="..." of="..." count="N" />` — variable-count collections. Held until Figma exposes a native concept; same rationale as native-Slots-only (no heuristic inference).
- Attributes on nested `<ComponentName />` — for instance-override flattening when v2 lifts the no-flatten rule.

#### Formatting & whitespace

| Rule | Value |
|---|---|
| Indent | 2 spaces |
| Self-closing form | ` />` (space before slash) |
| Code-fence language tag in MDX | `xml` (renders cleanly on GitHub; not framework-loaded like `jsx`) |
| Trailing newline inside fence | exactly one |
| Attribute quoting | always double quotes |
| Empty element with no attrs/children | `<Name />` |
| Children order | Figma's natural reading order (top-to-bottom in auto-layout, left-to-right within a row) |

### Scope contract

A component spec describes the surface of *this* component only:

- its own variants
- its own props
- its own slots
- its own token bindings
- which design-system components it composes (by name, in `composition` and as nested tags in the schematic)

It does **not** include any descendant component's variants, props, slots, or tokens. A nested instance appears in the schematic as `<ChildComponent />`; the child's surface lives in `child-component.mdx`.

This contract is enforceable from the format side: the schematic grammar disallows attributes on nested instances and offers no place to inline descendant detail. The descendant-leak symptom that motivated this ADR is structurally inexpressible in the new format.

### Token grouping

In the body's `## Tokens` section, group tokens by the first segment of `tokenName`:

| First segment of `tokenName` | Group label |
|---|---|
| `color`, `colour` | Color |
| `spacing`, `space` | Spacing |
| `typography`, `font`, `text` | Typography |
| `radius`, `border` | Border |
| `shadow`, `effect` | Effect |
| anything else | Other |

Within a group, sort entries alphabetically by `property`.

The frontmatter `tokensUsed` array does **not** carry the group label — grouping is a presentation concern derived deterministically from the token name.

### Determinism rules (carry-forward + new)

- No timestamps in emitted output (carry-forward from technical-spec.md).
- Top-level frontmatter keys appear in this order: `designspec`, `component`. Within `designspec`: `schemaVersion`, `source`. Within `source`: `fileId`, `fileVersion`, `nodeId`. Within `component`: `name`, `variants`, `props`, `slots`, `tokensUsed`, `composition`.
- Inside arrays of objects (`variants`, `props`, `slots`, `tokensUsed`), each object emits its fields in the order shown in the example above.
- `variants` array preserves Figma's variant-property order. `props`, `slots`, `tokensUsed`, `composition` are sorted alphabetically by `name` / `property` / element.
- Schematic root-tag attribute order is per § Attribute grammar above.
- Body section order is fixed: Schematic → Variants → Props → Slots → Tokens → Notes → Source. Empty sections are omitted.
- The only field that may differ between two runs against an unchanged Figma file is `source.fileVersion`, and only when Figma itself reports a new version.

## Worked Examples

**Atomic — `Spinner` (variants only):**

```xml
<Spinner size="sm|md|lg" tone="neutral|brand" />
```

**Leaf with slots and props — `Button`:**

```xml
<Button tone="primary|secondary|danger" size="sm|md|lg" disabled? loading? leadingIcon="<Icon>">
  <Slot name="label" />
</Button>
```

**Slot-rich, no children — `Card`:**

```xml
<Card elevation="low|mid|high">
  <Slot name="image" preferred="Image" />
  <Slot name="title" default />
  <Slot name="body" />
  <Slot name="actions" preferred="Button" />
</Card>
```

**Composing — `HeaderMobile` (the case the smoketest got wrong):**

```xml
<HeaderMobile sidebar="open|close" size="s|l" state="default|hover">
  <LogoWrapperMobile />
  <Slot name="title" />
  <Region name="actions">
    <IconButton />
    <IconButton />
  </Region>
</HeaderMobile>
```

The corresponding `composition` field in frontmatter:

```yaml
composition:
  - IconButton
  - LogoWrapperMobile
```

**With literal text — `LegalFooter`:**

```xml
<LegalFooter>
  <Text>© 2026 Acme Inc.</Text>
  <Slot name="links" preferred="Link" />
</LegalFooter>
```

**Pure-prop atomic — `Avatar`:**

```xml
<Avatar size="sm|md|lg" alt="" src="" />
```

## Consequences

### Positive

- The schematic answers "what is this component?" in seconds, replacing 200+ lines of unusable mush with ~5–15 lines of structure.
- The scope contract is structurally enforced; the descendant-leak bug from the smoketest is impossible to express in the new format.
- Frontmatter remains machine-extractable; tooling can read the surface without parsing Markdown.
- Body is genuinely useful to a human reviewer — the designer description has a place, the schematic anchors the page, and reference tables back it up.
- Sub-component composition becomes visible. An agent reading `header-mobile.mdx` sees `<IconButton />` and knows to also read `icon-button.mdx`.
- Frontmatter `composition` enables registry-style queries ("what uses Icon?") without rendering or parsing bodies.
- The format gives the extractor a clear signal of overreach: if it fills `<HeaderMobile>` with hundreds of icon variants, the structural mismatch is immediately visible.

### Negative

- Larger spec format = more emitter logic and more snapshot tests. Mitigated by deterministic rendering rules and a reference grammar.
- Two representations of the same data (frontmatter + body) means two render paths that must stay in sync. Mitigated by deriving the body deterministically from the same IR + frontmatter source; covered by snapshot tests on both.
- The schematic grammar is custom — implementers must read this ADR to render or consume it correctly. Mitigated by complete grammar tables, deterministic ordering rules, and worked examples in this document.

### Neutral

- The schematic visually resembles JSX. We accept that risk and counter it with strict rules (no HTML tags, no styling, no nested attributes in v1) plus the explicit framing throughout the docs that the schematic is a *spec diagram*, not source code. This mirrors the risk ADR-0002 noted with MDX itself ("MDX-shaped, not MDX-required").
- `<Repeat>` and instance-override flattening are deliberately deferred. Both are additive when added — they extend the grammar, they don't change anything that exists.

## Alternatives Revisited

If practical experience shows the schematic confuses agents (they treat it as code, copy attributes literally into JSX, hallucinate framework semantics), revisit by either (a) changing the fence language tag to deny syntax-highlighting cues, (b) replacing XML-shaped syntax with a custom DSL, or (c) dropping the schematic and falling back to tables only. The IR is the canonical source of truth and is format-independent — switching the body's presentation is a contained change.

## References

- Refines [ADR-0002: MDX as the component spec format](./0002-mdx-for-component-specs.md). This ADR specifies the body's structured shape that ADR-0002 left abstract; ADR-0002's choice of MDX, the frontmatter / body split, and the delimited generated section all stand.
- [vision.md](../vision.md) — "Specs describe intent, not implementation"; the failure-mode warning about indistinguishability from Locofy / Anima / Code Connect.
- [v1-scope.md](../v1-scope.md) — `## MDX output` section to be updated to reference this ADR.
- [technical-spec.md](../technical-spec.md) — `## MDX Output Format` section to be updated to inline the format from this ADR (or to point at it).
