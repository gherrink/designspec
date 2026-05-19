# Designer guidelines

> **Garbage in, garbage out — and we say so.** A messy Figma file produces messy specs. The tool documents the design conventions that make output useful and refuses to paper over structural problems.

This document is what you need to know to produce useful component specs. If you follow these conventions, `designspec pull` produces specs your developers and AI coding agents can actually read. If you don't, the tool surfaces the problem rather than guessing — that's the deal.

## Naming

Component-sets and atomic components: **PascalCase**. `Button`, `Card`, `Section/Hero` (slash separators preserved as substructure).

designspec's MDX emitter uses the **COMPONENT_SET name** (not a variant cell name) as the root tag. Phase 8.3 closed the parent-set resolution loop — an instance of any variant cell of `Button` always renders as `<Button>`, not `<variant=primary, size=l, state=default>`. The variant axes live in the `## Variants` block; they no longer pollute the schematic root tag.

Sibling collisions get **numeric suffixes** (`Item`, `Item-2`, `Item-3`). Name your peers distinctly if you want stable diffs across pulls — `Item` followed by a rename of one sibling reshuffles every suffix. See `packages/mdx/tests/fixtures/mdx/distribution-card.mdx` for what sibling-collision suffixing looks like in real output (`Item`, `Item-2`, `Item-3` inside an `ItemList`).

## Slots — native only

designspec recognizes **only** native Figma Slots — the ones you create via the Figma component properties panel with type `Slot`. It does **not** infer slots from auto-layout structure (no "this frame looks slot-shaped, so it's a slot" guesswork).

The canonical statement from `docs/v1-scope.md` (lines 29–35):

> - Fetch components and component sets.
> - Extract component properties: variant properties, boolean properties, text properties, instance swap properties, and **slot properties** (native Figma Slots, exposed via the REST API as `componentPropertyDefinitions[*].type === 'SLOT'`).
> - Group Figma variant components into a single parametric Component IR entry.
> - Detect token references on fills, strokes, effects, and typography.
> - Read each native slot's name, description, and preferred values into the Slot IR; record whether the slot has default content. No heuristic inference of slots from auto-layout structure.
> - Read the Figma component description as the spec's prose body, verbatim and unmodified (English-default; language-aware processing is a v2 concern).

> designspec will not infer slots from auto-layout structure. The spec will simply omit the `## Slots` section. To fix it: add a native Slot via the Figma properties panel.

## Tokens — boundVariables required

designspec detects token references on **fills, strokes, effects, and typography** ONLY when those properties are bound to Figma Variables via `boundVariables`. Raw hex colors and unbound numeric values do not become token references.

For backfill — when you have a token mapping you'd like to apply post-hoc — the `inferTokens()` transform (`import { inferTokens } from 'designspec/figma'`) is an **opt-in** transform that maps raw values to token paths via a value→token dictionary. See [`transforms.md`](./transforms.md) for the call signature. It is opt-in — the default normalizer does **not** infer.

> designspec will not infer tokens from raw values. The spec's `## Tokens` section will be empty (and therefore omitted). To fix it: bind the property to a Figma Variable, or opt in to `inferTokens()` (from `designspec/figma`) in your `designspec.config.ts`.

## Variant properties

VARIANT properties are Figma's first-class variant axes. designspec reads `componentPropertyDefinitions[*].type === 'VARIANT'` and groups variant cells under one parametric component.

Name variant property keys in **lowercase** (`variant`, `size`, `state`) and variant values in **lowercase or kebab-case** (`primary`, `secondary`, `dark-mode`). The MDX output preserves your casing verbatim.

Multi-axis variants are supported (Phase 8.3 / quick-260515-cfa) — one `## Variants` axis block per VARIANT property, listed alphabetically by axis name.

**Parent-set resolution (Phase 8.3).** Instance tags carry the COMPONENT_SET name, not the variant cell name. If you have a `Button` component-set, every cell renders as `<Button>` when used elsewhere — never `<variant=primary, size=l, state=default>`. The variant axes show up in the `## Variants` block, not on the schematic root tag.

See `packages/mdx/tests/fixtures/mdx/header-mobile.mdx` for multi-axis variants (three axes: `sidebar`, `size`, `state`) and `packages/mdx/tests/fixtures/mdx/single-button.mdx` for a full variant + props surface.

## Component property kinds

Figma has five component property kinds. Each surfaces in MDX differently:

| Figma property kind | MDX surface | Example |
|---|---|---|
| VARIANT | `## Variants` axis row + schematic `attr="value"` literals | `variant="primary"` |
| BOOLEAN | `## Props` row (`kind: boolean`) + schematic `visible-when={propName}` for visibility-driven children | `<Icon visible-when={icon-leading} />` |
| TEXT | `## Props` row (`kind: text`) + schematic `<Text characters={propName} />` binding | `<Text characters={title} />` |
| INSTANCE_SWAP | `## Props` row with `instanceSwap.default` + schematic `component-name="…"` (when emitted) + optional `main-component={propName}` brace-form prop binding when the instance is bound to a parent INSTANCE_SWAP prop | `<Icon component-name="icon/chevron-right" main-component={icon} />` |
| SLOT (native) | `## Slots` section row (name + description + default presence) | `name: leading, description: "Leading icon"` |

Each row references how the property kind shows up in real MDX. The schematic grammar (the XML-shaped block) is the place to look first when you want to see how a property surfaces — see [`mdx-format.md`](./mdx-format.md) for the full grammar.

## The description field

designspec reads each component's `description` field from Figma and emits it verbatim as the prose body of the MDX file, immediately under the `# ComponentName` heading. The description is **preserved across regenerations** — designspec is a one-way sync **into** the spec, not out of it (see [ADR-0003](./adr/0003-one-way-sync.md)).

Anything you put outside the `<!-- designspec:reference:start -->` / `<!-- designspec:reference:end -->` delimiters in the MDX file is yours and survives every `designspec pull`. The delimited reference block is the part designspec rewrites — see [`mdx-format.md`](./mdx-format.md) for the full body-section grammar and the delimiter contract.

Language-aware processing (translation, summarization) is a v2 concern. English-default in v1.

## Good input, good output

Concrete examples drawn from the public test fixtures in `packages/mdx/tests/fixtures/mdx/`. These files are committed and regenerated whenever the emitter changes — the doc stays in sync automatically.

### Atomic component (Avatar)

An atomic component with one variant axis (`size`) and two text props (`alt`, `src`). No children, no slots, no tokens — the simplest useful spec shape. In Figma: one component-set named `Avatar` with three variant cells (`size=sm`, `size=md`, `size=lg`) and two TEXT properties.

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

### Atomic component with full surface (Button)

A button with variants, BOOLEAN + TEXT + INSTANCE_SWAP props, one native Slot, a token-bound fill, and a description. In Figma: one component-set named `Button`, one VARIANT axis (`tone`), `disabled` BOOLEAN prop, `icon` INSTANCE_SWAP prop allowing `IconStar` or `IconArrow`, `label` TEXT prop, one native Slot named `content`, and the `background` fill bound to a `color.brand.primary` Variable.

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

### Composed component (Section-Dark-CTA-Card)

A composed component: two `<Text>` nodes (bound to `title` and `subtitle` TEXT props) followed by a `<Button>` instance. The geometry block captures the auto-layout flow and padding; the `background` token is bound at the root. In Figma: a `Section-Dark-CTA-Card` component containing two TEXT layers and one Button instance, with auto-layout column-flow + xl padding + a `background.section.dark` Variable on the fill.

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

### Multi-component nesting (Distribution-Card)

A `Distribution-Card` containing a `HeroBlock` (title / value / date) above an `ItemList` of three named rows. Sibling-collision suffixing surfaces here — three `Item` peers become `Item`, `Item-2`, `Item-3` in the schematic. In Figma: name the row children distinctly if you want stable diffs across pulls; the suffixes are derived deterministically by emit-time order.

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

## See also

- [`mdx-format.md`](./mdx-format.md) — MDX output format reference (developer / agent audience).
- [`configuration.md`](./configuration.md) — configuring the pipeline (developer audience).
- [`transforms.md`](./transforms.md) — writing pipeline transforms, including `inferTokens()` for token backfill.
- [`v1-scope.md`](./v1-scope.md) — v1 acceptance criteria and scope.
