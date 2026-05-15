# Technical Specification

This document describes how `designspec` is built. It is intended to be specific enough that a coding agent can implement against it given the backlog. Decisions explained here are summarized; rationale lives in the ADRs.

## Architecture Overview

`designspec` is split into a source-agnostic core, pluggable adapters for sources and emitters, and a CLI that wires them together.

The packages in v1:

| Package | Role | Depends on |
|---|---|---|
| `@designspec/core` | IR types, IR validators, source/emitter interfaces, pipeline runner, built-in transforms, `defineConfig` helper | (none) |
| `@designspec/figma` | Figma source adapter: REST client, extractor, normalizer | `@designspec/core` |
| `@designspec/mdx` | Component emitter: MDX serializer + file writer | `@designspec/core` |
| `@designspec/style-dictionary` | Token emitter: maps Token IR to SD source and runs SD | `@designspec/core`, `style-dictionary` |
| `designspec` | The CLI binary; loads config, orchestrates source → pipeline → emitters | all of the above |

The user installs one package: `designspec`. Their config imports `defineConfig` and the adapters they want to use; in v1 those imports are just re-exports from `designspec` so first-time users do not need to reason about the package layout.

### Conceptual flow

```mermaid
flowchart LR
    A[Figma File] --> B["@designspec/figma<br/>(SourceAdapter)"]
    B -->|Ir| C["@designspec/core<br/>Pipeline (transforms)"]
    C -->|Ir| D1["@designspec/mdx<br/>(Emitter)"]
    C -->|Ir| D2["@designspec/style-dictionary<br/>(Emitter)"]
    D1 --> E1[Component MDX Files]
    D2 --> E2[Style Dictionary Source + Output Files]
```

The orchestration — config loading, command parsing, error reporting — happens in the `designspec` CLI package. Everything else is library code, individually unit-testable, and importable in non-CLI contexts (e.g. a programmatic build script).

### Source and emitter interfaces

`@designspec/core` defines two interfaces. They are the contract between the core and the adapter packages.

```ts
// @designspec/core
export type SourceAdapter = {
  name: string;                     // for logging and config reflection
  pull: (ctx: SourceContext) => Promise<Ir>;
};

export type SourceContext = {
  log: Logger;
  cacheDir?: string;                // adapters may cache; optional
};

export type Emitter = {
  name: string;
  emit: (ir: Ir, ctx: EmitContext) => Promise<EmitResult>;
};

export type EmitContext = {
  log: Logger;
  outDir: string;                   // resolved by CLI from config
  dryRun: boolean;
};

export type EmitResult = {
  written: string[];                // file paths
  removed: string[];                // file paths cleaned up
  issues: Issue[];                  // accumulated issues (warnings, info, errors) — see "CLI Surface" for the Issue shape
};
```

A source adapter is a factory that returns an object implementing `SourceAdapter`; the same for emitters. Adapter packages export the factory:

```ts
// @designspec/figma
export const figmaSource = (opts: FigmaSourceOptions): SourceAdapter => ({ ... });

// @designspec/mdx
export const mdxEmitter = (opts: MdxEmitterOptions): Emitter => ({ ... });

// @designspec/style-dictionary
export const styleDictionaryEmitter = (opts: SdEmitterOptions): Emitter => ({ ... });
```

## Data Flow

1. CLI loads `designspec.config.ts` and validates it (config schema lives in `@designspec/core`).
2. CLI invokes the configured source adapter's `pull()`. For v1 this is `figmaSource(...).pull()`, which fetches and normalizes the Figma file into an IR.
3. CLI runs the configured pipeline of transforms over the IR. Pipeline runner lives in `@designspec/core`.
4. CLI iterates configured emitters, calling each emitter's `emit(ir, ctx)`. In v1: `mdxEmitter` writes component MDX files; `styleDictionaryEmitter` writes SD source then runs SD.
5. CLI aggregates the per-emitter `EmitResult`s into a summary (counts, paths, `Issue[]`) and exits with a code reflecting success or partial failure.

## Source acquisition

The Figma source adapter is *disk-mediated*: every pull serializes the upstream Figma data into a small set of on-disk artifacts, then re-reads those artifacts as the canonical input to the normalizer. This holds whether the bytes arrived from the Figma REST API or from the `@designspec/figma-plugin` browser plugin. ADR-0009 captures the rationale; this section summarizes the contract.

### On-disk artifact model

Three JSON files live under `<artifactsDir>` (default `./.designspec/figma/`, resolved against `ctx.configDir`):

| File | Contents |
|------|----------|
| `file.json` | Body of `GET /v1/files/:id` (or the plugin-side equivalent). |
| `variables.json` | Body of `GET /v1/files/:id/variables/local` (or the plugin-side equivalent). |
| `source.meta.json` | Provenance manifest: `designspecArtifactSchemaVersion`, `fileId`, per-artifact `{ source: 'rest' \| 'plugin', fetchedAt, pluginVersion? }`. Never holds auth tokens or REST request bodies. |

The artifacts are *human-readable diff anchors*: they are pretty-printed with 2-space indent and a trailing newline so they review well in pull requests, and they are committed to git when the user opts in via `designspec init` (`commitArtifacts: 'yes'`).

### Zod schemas

Three schemas, all `z.looseObject`-based for forward compatibility with new Figma fields, are exported from the `@designspec/figma/artifact-schemas` sub-export:

- `fileArtifactSchema` — guards `file.json` at the REST-write boundary and the disk-read boundary.
- `variablesArtifactSchema` — same, for `variables.json`.
- `sourceMetaSchema` — strict on the `designspecArtifactSchemaVersion` + per-artifact provenance shape; tolerates additional artifacts via the loose-object base. A `superRefine` enforces that plugin-sourced artifacts carry a `pluginVersion`.

### Loader resolution algorithm

`figmaSource.pull(ctx)` follows the same algorithm for `'rest'` and `'plugin'` modes; the only difference is whether the REST writer runs first (per RESEARCH §10.4):

1. **Token gate.** Resolve `FIGMA_TOKEN` from env (or `opts.token`). Required iff any artifact uses `'rest'`.
2. **Resolve `artifactsDir`.** Default `'.designspec/figma'` joined to `ctx.configDir`.
3. **Construct `FigmaClient`** (lazily; pure-plugin mode skips network entirely).
4. **REST writes** (parallel per artifact, each guarded by `opts.source.<artifact>`): fetch → Zod-validate → atomic write to `<artifact>.json` → update `source.meta.json` provenance block. `402/403` on the Variables endpoint throws `RestEntitlementGapError` (replaces the legacy warn-soft empty-fallback).
5. **Disk read** (single path for both modes): re-read and Zod-validate `file.json`, `variables.json`, `source.meta.json`. Missing files produce `ArtifactNotFoundError` with an actionable migration hint; corrupted files produce `ArtifactInvalidError`.
6. **Cross-checks** (BEFORE normalization): `meta.fileId === opts.fileId` (else `ArtifactFileIdMismatchError`), `meta.designspecArtifactSchemaVersion` strict-major match, per-plugin-sourced-artifact `pluginVersion` strict-major match (else `SchemaVersionError`).
7. **Normalize** via the unchanged `defaultNormalizer` interface.

### Freshness threshold

`designspec validate` reads `source.meta.json` after running its hygiene checks and emits a warning for every artifact whose `fetchedAt` is older than the configured threshold.

- **Config key:** `validate.freshnessDays`.
- **Default:** 30 days (per ADR-0009).
- **Surface:** non-blocking warning on stderr; the artifact stays usable. Action prompt: re-run the plugin (or set `source.<artifact>: 'rest'` and re-pull).

### Plugin field mappings

The browser plugin emits artifacts whose top-level shape matches the REST responses field-for-field, so the normalizer cannot tell `'rest'` from `'plugin'` input downstream of the disk read. The canonical mapping table — which Figma plugin API calls feed which JSON fields — lives in [ADR-0009 § "The artifacts"](./adr/0009-figma-plugin-and-source-artifacts.md#the-artifacts).

## Intermediate Representation (IR)

The IR is the single most important contract in the system. It lives in `@designspec/core` and is the only payload exchanged between sources, the pipeline, and emitters. It is defined in TypeScript and validated at runtime with Zod (or equivalent). The schema is exported from the `@designspec/core` public API.

### Top-level shape

```ts
type Ir = {
  source: {
    fileId: string;
    fileName: string;
    fileVersion: string;       // Figma file version ID
    pulledAt: string;          // ISO timestamp; consumed by the change manifest only — emitters MUST strip it before writing
    designspecVersion: string;
  };
  tokens: TokenCollection[];
  components: Component[];
};
```

### Tokens

```ts
type TokenCollection = {
  id: string;                  // stable, derived from Figma collection key
  name: string;
  modes: TokenMode[];
  variables: TokenVariable[];
};

type TokenMode = {
  id: string;
  name: string;                // e.g. "Light", "Dark"
};

type TokenVariable = {
  id: string;
  name: string;                // dot-path normalized: "color.brand.primary"
  type: 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN';
  values: Record<string /* modeId */, TokenValue>;
  description?: string;
};

type TokenValue =
  | { kind: 'literal'; value: string | number | boolean }
  | { kind: 'alias'; ref: string /* TokenVariable.id */ };
```

### Components

```ts
type Component = {
  id: string;                  // stable, derived from Figma component key
  name: string;                // normalized PascalCase
  description?: string;        // verbatim from Figma component description
  source: {
    figmaKey: string;
    figmaName: string;         // original Figma name before normalization
    nodeId: string;
  };
  props: Prop[];
  slots: Slot[];
  tokensUsed: TokenReference[];   // flat roll-up; derived from tree at emit time, materialized for the `## Tokens` table
  variants: VariantMatrix | null;
  notes: string[];             // human-readable annotations that belong in the emitted spec (rendered into MDX body); see "notes vs. report" below
  tree: TreeNode;              // REQUIRED tree-shape representation introduced by ADR-0010 (D10-01); drives the schematic walker
};

type Prop =
  | { kind: 'boolean'; name: string; default: boolean }
  | { kind: 'text'; name: string; default?: string }
  | { kind: 'instanceSwap'; name: string; allowedComponents: string[] /* Component.name values */ };

// Variant properties never appear in `Prop[]`; they always feed the `VariantMatrix`.

type Slot = {
  name: string;                      // from the SLOT property name
  description?: string;              // from the SLOT property description (Figma supports this on slots only)
  preferredComponents: string[];     // Component.name values resolved from Figma's preferredValues
  hasDefaultContent: boolean;        // whether the slot ships with default content in Figma
  nodeId?: string;                   // Figma node ID of the SlotNode in the main component; consumed by `validate` for deep-linking. Emitters MUST NOT serialize this field.
};

type TokenReference = {
  property: string;            // e.g. "background", "padding.x", "typography.heading"
  tokenName: string;           // dot-path matching TokenVariable.name, e.g. "color.brand.primary"
  nodeName?: string;           // optional disambiguator for the `## Tokens` table when multiple nodes bind the same property
};

type VariantMatrix = {
  axes: { name: string; values: string[] }[];
  // Entries are sparse: only present when distinct from the default
  entries: Record<string /* "size=md,tone=primary" */, Partial<Component>>;
};

// Tree IR (introduced by ADR-0010 D10-01; see § MDX Output Format ↳ Schematic Grammar
// for the walker contract). The tree walker is the single source of truth for the
// schematic block; the flat `Component.tokensUsed[]` is a derived view of the tree.
type TreeNode = ElementNode | TextNode | InstanceNode | SlotNode;

interface NodeBase {
  id: string;                       // Figma node ID, file-local form e.g. "180:1"
  name: string;                     // normalized Figma name (post sanitization)
  style?: NodeStyle;                // 7-key layout vocabulary (D10-06)
  tokens?: NodeTokenReference[];    // tokens bound to THIS node (flat roll-up is at component level)
}

interface ElementNode extends NodeBase { kind: 'element'; children: TreeNode[]; }
interface TextNode extends NodeBase {
  kind: 'text';
  content?: string;                 // literal content when not bound to a prop
  boundProp?: string;               // matches a Prop.name with kind === 'text'; emitter renders `{name}`
}
interface InstanceNode extends NodeBase {
  kind: 'instance';
  componentName: string;            // resolved Component.name of the sub-component
  overrides?: Record<string, string | { prop: string }>;
  boundProp?: string;               // set when this instance is swappable via a parent instanceSwap prop
}
interface SlotNode extends NodeBase { kind: 'slot'; slotName: string; }

interface NodeStyle {
  flow?: 'row' | 'column' | 'wrap';
  gap?: TokenOrLiteral;
  padding?: { top?: TokenOrLiteral; right?: TokenOrLiteral; bottom?: TokenOrLiteral; left?: TokenOrLiteral };
  align?: 'start' | 'center' | 'end' | 'stretch' | 'baseline';
  justify?: 'start' | 'center' | 'end' | 'between' | 'around' | 'evenly';
  radius?: TokenOrLiteral;
  size?: { width?: TokenOrLiteral | 'fill' | 'hug'; height?: TokenOrLiteral | 'fill' | 'hug' };
}

type TokenOrLiteral = { token: string } | { value: number | string };

// Per-node token reference — no `nodeName` here; tree position disambiguates.
// The component-level TokenReference keeps `nodeName` for the flat `## Tokens` table roll-up.
interface NodeTokenReference { property: string; tokenName: string; }
```

The IR is **not** trying to capture everything in Figma. It captures what the spec needs. Information not represented in the IR is, by design, lost.

`Component.composition` is no longer carried as a separate IR field; it is **derived** at emit time by walking `Component.tree` and collecting `InstanceNode.componentName` values (deduplicated, alpha-sorted). The frontmatter `composition:` array continues to appear, unchanged. ADR-0010 (D-32) records the migration.

### `Component.notes` vs. `ctx.report` — when to use which

Transforms and the source adapter have two channels for surfacing observations. They are not interchangeable:

- **`Component.notes`** is part of the IR. Entries are rendered into the emitted MDX body (so they reach the agent and the developer reading the file). Use it for things that should travel with the spec: variant inconsistencies (Resolved Q3), accessibility annotations attached by an `annotate` transform, anything an agent should see when it reads the spec in isolation.
- **`ctx.report(issue)`** raises an `Issue` at runtime. Issues land in the change manifest's `issues` array and the CLI summary, but **never** in the emitted spec. Use it for things the developer/agent needs to know about *this run*: a dropped slot reference, an unsupported variable type, a transform that found a problem worth flagging but doesn't change the spec output.

Rule of thumb: if removing the observation from the spec file would lose information the agent needs months later, use `notes`. If the observation describes something about the pull itself (warnings, dropped data, recoverable errors), use `ctx.report`.

## Token Pipeline

Token-side responsibility is split: `@designspec/figma` produces the Token IR; `@designspec/style-dictionary` consumes it.

In `@designspec/figma`:

1. Fetch all variable collections via `GET /v1/files/:file_key/variables/local`.
2. Map each collection, mode, and variable to the IR token types above.
3. Resolve alias references to internal IR IDs.

The pipeline (in `@designspec/core`) then applies user transforms (filter, rename) over the Token IR.

In `@designspec/style-dictionary`:

4. Map filtered Token IR to Style Dictionary source JSON: one file per collection, with mode handling per Style Dictionary's documented patterns.
5. Invoke Style Dictionary programmatically with the user's SD config (always present at the path declared in `designspec.config.ts`; `init` scaffolds it on first run).

The scaffolded SD config emits CSS custom properties as a starting point. Users own and edit the file freely after `init`. There is no in-package runtime fallback — if the configured SD config path is missing at pull time, the CLI errors out and points the user at `designspec init` (or at fixing the path in their config). See PRD Resolved Decision #3.

## Component Pipeline

Component-side responsibility is split: `@designspec/figma` produces the Component IR; `@designspec/mdx` consumes it.

In `@designspec/figma`:

1. Walk the Figma document tree to find all `COMPONENT` and `COMPONENT_SET` nodes.
2. For each component set: read variant property definitions; for each component within: read property values.
3. For each component (or component set as a single parametric component): read fills, strokes, effects, and typography. Detect token references where Figma reports an explicit variable binding.
4. Read component properties from `componentPropertyDefinitions`, mapping by `type`: `BOOLEAN`/`TEXT`/`INSTANCE_SWAP` become `Prop`s; `VARIANT` feeds the `VariantMatrix`; `SLOT` becomes a `Slot` (see "Slot extraction" below).
5. Read the component description (Figma's "description" field on the component) and store it verbatim.
6. Run transforms (in `@designspec/core`).
7. `@designspec/mdx` emits one MDX file per top-level component (not per variant).

### Slot extraction

Figma's native Slots feature (open beta) exposes slots as a component property type. Each slot property in `componentPropertyDefinitions` with `type: 'SLOT'` becomes one `Slot` in the IR:

- The property name is the slot name (sanitized; trailing `#0:N` identifiers are stripped).
- The slot's `description`, when set in Figma, populates `Slot.description`.
- The slot's `preferredValues` populate `preferredComponents` (resolved to `Component.name` values where the referenced component is also in scope; references to out-of-scope components are dropped with a warning).
- `hasDefaultContent` is `true` when the slot's `SlotNode` in the main component contains any children at extraction time.
- `nodeId` is set to the `SlotNode`'s Figma node ID. This field exists for the `validate` command's deep-linking; the MDX emitter omits it from frontmatter.

We do **not** infer slots from auto-layout structure or naming conventions. If a designer hasn't migrated to native slots, the resulting spec lists no slots; the `validate` command reports likely-slot candidates as warnings to nudge migration. This is a deliberate v1 simplification — heuristic inference produced unreliable output and pushed complexity onto users to clean up via transforms; native slots solve the problem upstream.

## MDX Output Format

Each component is emitted to `<componentsOutDir>/<kebab-name>.mdx`. The file has two parts: frontmatter (YAML) and body (Markdown). The body opens with a *schematic* — an XML-shaped diagram that conveys the component's surface in a single block — and is followed by ordered reference sections.

> **Format decision recorded in [ADR-0008](./adr/0008-component-spec-format.md).** This section is the canonical implementer reference; the ADR carries the rationale, alternatives, and consequences.

### Frontmatter — machine contract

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

`composition` lists every distinct sub-component name referenced in the schematic (alphabetical). It enables registry-style queries like "what uses Icon?" without parsing the body.

`source.pulledAt` is **never** written to the file — emitters MUST strip it.

### Body shape

```md
# {Component.name}

{designer description verbatim, or this line is omitted if Component.description is missing}

<!-- designspec:reference:start -->

## Schematic

` ` `xml
{schematic per § Schematic Grammar below}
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
(omitted if no tokensUsed; grouped by token-name first segment — see § Token Grouping below)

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

Section ordering is fixed and deterministic. Sections without content are omitted entirely (no empty headings, no placeholder text). The `Source` section always renders and always appears last. Transforms may inject additional sections (e.g. `## Accessibility notes` from an `annotate` transform) — these appear after `## Notes` and before `## Source`.

The body's generated portion is delimited by `<!-- designspec:reference:start -->` and `<!-- designspec:reference:end -->` so users can interleave their own prose around it without losing it on regeneration.

### Schematic Grammar

> **Format change recorded in [ADR-0010](./adr/0010-tree-shaped-component-ir.md) (Accepted 2026-05-15).**
> The grammar below supersedes the v1 flat-XML grammar from [ADR-0008](./adr/0008-component-spec-format.md) (D8-20..D8-26 + WR-03 / CR-02 grammar notes).
> This subsection is the canonical implementer reference; the ADR carries the rationale, alternatives, and consequences.

The schematic is a tree-shape diagram emitted by walking `Component.tree` (a `TreeNode` discriminated union — see § IR ↳ Components for the type). Each node renders as a tag; tag attributes carry layout style and token bindings; child nodes nest under open/close tags. It is **not** XML in the strict sense and **not** code in any framework. Render inside a fenced block with the `xml` language tag.

#### IR shape (D10-01)

`Component.tree: TreeNode` is REQUIRED. The discriminated union has four `kind` values:

| `kind` | Type | Renders as |
|---|---|---|
| `'element'` | `ElementNode` | A Figma frame / group / shape that survived the collapse pass |
| `'text'` | `TextNode` | A designer-placed text node, optionally bound to a `Prop.kind === 'text'` |
| `'instance'` | `InstanceNode` | A reference to another design-system component (`componentName`) |
| `'slot'` | `SlotNode` | A named insertion point matching `Component.slots[].name` |

Every `TreeNode` carries `id` (Figma node ID), `name` (normalized Figma name), optional `style: NodeStyle`, and optional `tokens: NodeTokenReference[]`. The flat `Component.tokensUsed[]` is derived at emit time by walking the tree (still feeds the `## Tokens` table). The `composition: string[]` field is **derived from the tree** by walking and collecting `InstanceNode.componentName` values; it is no longer carried as a separate IR field.

#### Element-name rules (D10-02)

- A surviving `ElementNode` renders with its **normalized Figma name** as the tag (e.g. `<HeroBlock>`, `<ItemList>`, `<CardBody>`). Component names and element names share the same normalization function.
- Auto-generated Figma names (`Frame 123`, `Group 456`, `Rectangle 789`, etc., per the regex `/^(?:Frame|Group|Rectangle|Ellipse|Line|Vector|Star|Polygon|Slice|Boolean Operation)\s+\d+$/`) render as `<Region />` when they survive collapse via `shouldKeep`.
- Sibling-name collisions within a single parent's children: keep the first as-is, suffix subsequent occurrences with `-2`, `-3`, … (e.g. three sibling `Item` elements render as `<Item>`, `<Item-2>`, `<Item-3>`). Collisions emit `info`-tagged Issues with `source: 'emitter'`.

#### Text-node syntax (D10-03)

Three `TextNode` shapes, walker-rendered:

- Bound to a `Prop.kind === 'text'` named `<propName>`: `<Text>{propName}</Text>` — the prop name appears unquoted between curly braces.
- Literal content: `<Text>literal</Text>` — verbatim with the escape rules below.
- Empty / undefined: `<Text></Text>`.

Escape order in text-content position (ampersand-FIRST to avoid double-escape):

| Source | Escape |
|---|---|
| `&` | `&amp;` (FIRST) |
| `<` | `&lt;` |
| `>` | `&gt;` |
| `{` | `&#123;` (avoids prop-binding ambiguity) |
| `}` | `&#125;` |

Pipe (`|`) is intentionally **not** escaped in text-content position. Multi-line literal content collapses to a single line via `.replace(/\s+/g, ' ').trim()`; the Props table stays canonical for the original value.

#### Token-on-node attachment (D10-04)

Each `TreeNode` carries an optional `tokens: NodeTokenReference[]` (`{ property, tokenName }` — no `nodeName`; the position in the tree disambiguates). The walker renders them as attributes on the node tag:

```xml
<HeroBlock background="background.section.dark">
  <Text color="text.inverse">{title}</Text>
</HeroBlock>
```

The flat `Component.tokensUsed[]` (with `nodeName`) is derived from the tree at emit time and continues to feed the `## Tokens` table. **The walker is the single source of truth; the flat roll-up is a view.**

#### Attribute order (D10-04 + D10-06)

Per node tag, fixed for determinism:

1. **Layout attributes** in the D10-06 key order (see § NodeStyle vocabulary below): `flow`, `gap`, `padding`, `align`, `justify`, `radius`, `size`. Composite `padding` emits shorthand (`padding="lg"`) when all four sides resolve to the same single token; expanded per-edge attrs (`padding-bottom="md" padding-left="sm" padding-right="sm" padding-top="md"` in alpha edge order) otherwise. Composite `size` always emits per-axis (no shorthand), in alpha order (`height`, `width`).
2. **Token-bound attributes** alphabetical by `property` name (`background="..."`, `border="..."`, `color="..."` — these come from `tokens[]`, never from `style`).
3. **Prop-bound override literals** alphabetical by override key (`text="..."`, `icon="..."` on instance nodes).
4. **Instance forwards** alphabetical by parent-prop name (`text={parentTitle}` style).

#### NodeStyle vocabulary (D10-06)

`NodeStyle` is **exactly** seven keys:

```ts
interface NodeStyle {
  flow?: 'row' | 'column' | 'wrap'
  gap?: TokenOrLiteral
  padding?: { top?: TokenOrLiteral; right?: TokenOrLiteral; bottom?: TokenOrLiteral; left?: TokenOrLiteral }
  align?: 'start' | 'center' | 'end' | 'stretch' | 'baseline'
  justify?: 'start' | 'center' | 'end' | 'between' | 'around' | 'evenly'
  radius?: TokenOrLiteral
  size?: { width?: TokenOrLiteral | 'fill' | 'hug'; height?: TokenOrLiteral | 'fill' | 'hug' }
}

type TokenOrLiteral = { token: string } | { value: number | string }
```

`background`, `border`, and `color` are **not** `NodeStyle` keys — they always route through `tokens: NodeTokenReference[]`. Literal (non-tokenized) `background`/`border`/`color` (a Figma fill/stroke without `boundVariables`) emits an `info`-tagged Issue (`source: 'source'`) and is **dropped from the schematic** — the spec describes intent, not pixel-accurate visual.

A `NodeStyle` key is emitted only when its value differs from Figma's inherited default (the meaning filter — "default values are not noise, they are silence"). The vocabulary is intentionally narrow: new keys land via ADR-0010 amendment, not ad-hoc extension.

#### Walker output rules (D10-08)

- Indent: `2 * depth` spaces (depth = nesting level from the root, root is depth 0).
- Self-closing form `<Foo ... />` when the node has no children.
- Open/close form `<Foo ...>\n{children}\n{indent}</Foo>` when the node has children.
- Trailing newline inside the fence: exactly one.
- Atomic component (root node with no children) renders as a single self-closing root tag — single-tag form is preserved for components that have nothing structural to add.

#### `<Slot>` rendering

A `SlotNode` whose `slotName` matches a `Component.slots[]` entry renders as the existing self-closing `<Slot ... />` form (preserved from v1):

| Attribute | Required | Form | Meaning |
|---|---|---|---|
| `name` | yes | `name="title"` | Slot name (sanitized) |
| `preferred` | no | `preferred="Icon"` or `preferred="Icon\|IconLg"` | Allowed/preferred component types (pipe-joined) |
| `default` | no | bare flag `default` | Figma ships default content (`hasDefaultContent: true`) |

Always self-closing. Attribute order: `name`, `preferred`, `default`.

#### Variant deferral (D10-07)

The default variant's tree is the one stored on `Component.tree` and the one rendered. Per-variant cells in `VariantMatrix.entries` that would require structural tree diffs (cell tree differs in node-ID set from the default tree) emit a `warn`-tagged Issue with `source: 'emitter'` and the message `variant cell '{cellKey}' on '{componentName}' requires structural tree diff; rendering as default tree with attribute-only overrides (ADR-0011 not yet implemented)`. Cells fall back to attribute-only overrides on the default tree. Per-variant tree diffs are tracked by [ADR-0011](./adr/0011-tree-shaped-variant-diffs.md) (stub).

#### Determinism contract

Pure function of inputs. No FS, no `Date.now()`, no `process.env`, no `console.*`. Two runs over the same IR produce byte-identical bytes. Issues are emitted in DFS pre-order (D-33 warns first, then collision info Issues per parent-scope).

#### Formatting & whitespace

| Rule | Value |
|---|---|
| Indent | 2 spaces per level |
| Self-closing form | ` />` (space before slash) |
| Code-fence language tag | `xml` |
| Trailing newline inside fence | exactly one |
| Attribute quoting | always double quotes |
| Empty element with no attrs/children | `<Name />` (atomic) |
| Children order | Figma's natural reading order (top-to-bottom in auto-layout, left-to-right within a row) |

See [ADR-0010](./adr/0010-tree-shaped-component-ir.md) for design rationale and worked examples beyond what is reproduced inline above.

### Scope contract

A component spec describes the surface of *this* component only:

- its own variants, props, slots, and token bindings;
- which design-system components it composes (by name, in `composition` and as nested tags in the schematic).

It does **not** include any descendant component's variants, props, slots, or tokens. A nested instance appears in the schematic as `<ChildComponent />`; the child's surface lives in `child-component.mdx`.

This is enforceable from the format: the schematic grammar disallows attributes on nested instances and offers no place to inline descendant detail. Descendant-leak is structurally inexpressible.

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

Within a group, sort alphabetically by `property`. The frontmatter `tokensUsed` array does **not** carry the group label — grouping is a presentation concern derived deterministically from the token name.

### Worked examples

These examples are reproduced from [ADR-0010 § D10-09](./adr/0010-tree-shaped-component-ir.md#d10-09--worked-examples). Variant axes and prop names appear in the `## Variants` and `## Props` tables (per ADR-0008's body shape, unchanged); the schematic itself emits only what the tree walker produces (layout + tokens + structure).

**Composing leaf — `Section-Dark-CTA-Card`** (root + 2 Texts + 1 Instance):

```xml
<Section-Dark-CTA-Card flow="column" gap="lg" padding="xl" background="background.section.dark">
  <Text>{title}</Text>
  <Text>{subtitle}</Text>
  <Button background="action.primary.background" icon="chevron-left" text="Jetzt Strategie festlegen" />
</Section-Dark-CTA-Card>
```

**Nested structure — `Distribution-Card`** (HeroBlock + ItemList with sibling-collision suffixing):

```xml
<Distribution-Card flow="column" gap="md" padding="lg" background="background.section.dark">
  <HeroBlock flow="column" gap="xs">
    <Text>{title}</Text>
    <Text>{value}</Text>
    <Text>{date}</Text>
  </HeroBlock>
  <ItemList flow="column" gap="sm">
    <Item flow="row" justify="between">
      <Text>{item-1-name}</Text>
      <Text>{item-1-amount}</Text>
    </Item>
    <Item-2 flow="row" justify="between">
      <Text>{item-2-name}</Text>
      <Text>{item-2-amount}</Text>
    </Item-2>
    <Item-3 flow="row" justify="between">
      <Text>{item-3-name}</Text>
      <Text>{item-3-amount}</Text>
    </Item-3>
  </ItemList>
</Distribution-Card>
```

**Atomic — `Avatar`** (no children, no structure to add):

```xml
<Avatar />
```

The atomic form is a single self-closing root tag carrying whatever layout / tokens the tree's root node has (none in this Avatar example). Variant axes (`size="sm|md|lg"`) and prop attributes (`alt`, `src`) live in the `## Variants` and `## Props` tables — not on the schematic root in the tree-walker model. See the canonical [`docs/examples/component-spec.mdx`](./examples/component-spec.mdx) (regenerated from the `Section-Dark-CTA-Card` walker output) for a full self-contained spec file.

### Determinism rules

- **No timestamps in emitted output.** The IR carries `source.pulledAt` so the change manifest can record when the pull happened, but emitters MUST strip it before writing. Frontmatter does not include `generatedAt`. The only field that may differ between two runs against an unchanged Figma file is `source.fileVersion`, and only when Figma itself reports a new version.
- Top-level frontmatter keys appear in this order: `designspec`, `component`. Within `designspec`: `schemaVersion`, `source`. Within `source`: `fileId`, `fileVersion`, `nodeId`. Within `component`: `name`, `variants`, `props`, `slots`, `tokensUsed`, `composition`.
- Inside arrays of objects (`variants`, `props`, `slots`, `tokensUsed`), each object emits its fields in the order shown in the example above.
- `variants` array preserves Figma's variant-property order. `props`, `slots`, `tokensUsed`, `composition` are sorted alphabetically by `name` / `property` / element.
- Schematic root-tag attribute order is per § Attribute grammar.
- Body section order is fixed: Schematic → Variants → Props → Slots → Tokens → Notes → (transform-injected sections) → Source. Empty sections are omitted.

## Transforms

A transform is a pure function:

```ts
type Transform = (ir: Ir, ctx: TransformContext) => Ir;

type TransformContext = {
  config: ResolvedConfig;
  report: (issue: Omit<Issue, 'source'>) => void;   // adds an Issue with source: 'transform'; convenience helpers `warn(msg, loc?)` / `error(msg, loc?)` / `info(msg, loc?)` are exported alongside.
};
```

Built-in transforms in v1:

- `filter({ components?: (c: Component) => boolean; tokens?: (t: TokenVariable) => boolean })`
- `rename({ components?: (name: string) => string; tokens?: (path: string) => string })`
- `groupVariants(opts)` — collapses Figma variant components into a single parametric Component (this is also part of the default normalizer; the transform is for custom regrouping).
- `annotate({ components: Record<string, { description?: string; slotHints?: Record<string, string> }> })`

Users add their own transforms in the config. Transforms run in order; each receives the output of the previous.

## Configuration File

`designspec.config.ts` at the project root.

```ts
import { defineConfig, transforms } from 'designspec';
import { figmaSource } from 'designspec/figma';
import { mdxEmitter } from 'designspec/mdx';
import { styleDictionaryEmitter } from 'designspec/style-dictionary';

export default defineConfig({
  source: figmaSource({
    fileId: process.env.FIGMA_FILE_ID!,
    token: process.env.FIGMA_TOKEN!,
  }),
  emitters: [
    mdxEmitter({
      outDir: 'specs/components',
    }),
    styleDictionaryEmitter({
      sourceDir: 'tokens/source',
      sdConfig: './style-dictionary.config.cjs',
    }),
  ],
  pipeline: [
    transforms.filter({
      components: (c) => !c.source.figmaName.startsWith('_'),
    }),
    transforms.rename({
      components: (n) => n.replace(/^Btn\//, 'Button'),
    }),
    transforms.annotate({
      components: {
        Button: {
          slotHints: { label: 'Use Title Case for button labels.' },
        },
      },
    }),
  ],
});
```

`defineConfig` is an identity function used purely for type inference. It lives in `@designspec/core` and is re-exported from `designspec` so users do not have to install or import core directly.

The CLI re-exports the v1-bundled adapters under subpaths (`designspec/figma`, `designspec/mdx`, `designspec/style-dictionary`) so a typical user installs a single package. Power users who want to author a custom CLI or use the libraries programmatically can install `@designspec/core` and the adapter packages directly.

## CLI Surface

Library: `commander` (mature, low-magic). Output formatting via `chalk` and `ora`.

```
designspec init
designspec pull [--dry-run]
designspec pull tokens [--dry-run]
designspec pull components [--dry-run]
designspec validate
designspec --help
designspec --version
```

`init` writes a default `designspec.config.ts` and an example agent prompt (`AGENT.md`) to the project root. It does not overwrite existing files; it warns and exits non-zero.

`pull` performs both token and component pulls. Failure of one does not silently skip the other; both run, and the exit code reflects whether any failed.

`validate` performs the same Figma fetch as `pull` but writes nothing. It reports issues in a structured format suitable for both human and machine consumption (text by default, `--json` flag for machine).

`validate` reports `Issue` records, the same type used everywhere else a problem is reported (transform warnings, emitter warnings, change-manifest warnings). It is defined in `@designspec/core` and is the single contract for "something has a problem":

```ts
type Issue = {
  severity: 'error' | 'warn' | 'info';
  message: string;
  source: 'source' | 'transform' | 'emitter' | 'validate';   // who raised it
  location?: IssueLocation;                                  // optional — some issues are global
};

type IssueLocation = {
  componentName?: string;       // Component.name when the issue scopes to a component
  slotName?: string;            // Slot.name when the issue scopes to a slot within that component
  tokenName?: string;           // TokenVariable.name (dot-path) when the issue scopes to a token
  figmaNodeId?: string;         // Figma node ID at the most precise level available (slot > component > none)
  figmaUrl?: string;            // Pre-built deep link, e.g. https://www.figma.com/file/<fileId>/?node-id=<encoded-nodeId>
};
```

The `--json` output emits `{ issues: Issue[] }` (filtered to `source: 'validate'` plus any source-adapter issues raised during the fetch). The default text output renders one issue per line, prefixed by severity and ending with the deep link when available. `figmaNodeId` is sourced from `Component.source.nodeId` for component-scoped issues and from the optional `Slot.nodeId` (added under Resolved Question #5) for slot-scoped ones.

## Error Handling

- Auth failures: clear message naming the env var that was missing or invalid. Exit code 2.
- Figma API errors: surface the status code and Figma's error body. Exit code 3.
- Rate limit (429): exponential backoff with jitter, up to 3 retries. After that, exit code 4 with retry guidance.
- Config errors: schema validation messages with the path to the offending field. Exit code 5.
- IR / transform errors: include the transform name and the IR target (component name or token name). Exit code 6.
- Emitter errors (filesystem, MDX serialization): include the target path. Exit code 7.

Generic exit code 1 is reserved for unexpected internal errors.

## Project Structure

```
designspec/
├── packages/
│   ├── core/                      # @designspec/core
│   │   ├── src/
│   │   │   ├── ir/                # IR types + Zod schemas + helpers
│   │   │   ├── interfaces/        # SourceAdapter, Emitter, Logger, contexts
│   │   │   ├── pipeline/          # runner + Transform type
│   │   │   ├── transforms/        # built-in transforms
│   │   │   ├── config/            # Config types + defineConfig
│   │   │   └── index.ts
│   │   ├── tests/
│   │   └── package.json
│   ├── figma/                     # @designspec/figma
│   │   ├── src/
│   │   │   ├── client/            # REST client
│   │   │   ├── extractor/
│   │   │   ├── normalizer/        # → Token IR + Component IR
│   │   │   └── index.ts           # exports figmaSource()
│   │   ├── tests/
│   │   │   └── fixtures/          # captured Figma API responses
│   │   └── package.json
│   ├── mdx/                       # @designspec/mdx
│   │   ├── src/
│   │   │   ├── frontmatter/
│   │   │   ├── body/
│   │   │   ├── writer/
│   │   │   └── index.ts           # exports mdxEmitter()
│   │   ├── tests/
│   │   └── package.json
│   ├── style-dictionary/          # @designspec/style-dictionary
│   │   ├── src/
│   │   │   ├── source-builder/    # Token IR → SD source JSON
│   │   │   ├── runner/            # invokes SD
│   │   │   └── index.ts           # exports styleDictionaryEmitter()
│   │   ├── tests/
│   │   └── package.json
│   └── cli/                       # `designspec` (the binary)
│       ├── src/
│       │   ├── cli/               # command definitions
│       │   ├── config-loader/
│       │   └── index.ts           # re-exports for config authors
│       ├── bin/
│       │   └── designspec.mjs
│       ├── tests/
│       └── package.json
├── examples/
│   └── basic/                     # the end-to-end example project
├── docs/
└── README.md
```

The `cli` package is published as `designspec` (no scope) for the user-facing install. Internal packages use the `@designspec/*` scope.

### Inter-package dependencies

- `@designspec/figma`, `@designspec/mdx`, and `@designspec/style-dictionary` each declare `@designspec/core` as a regular `dependencies` entry. `@designspec/style-dictionary` also lists `style-dictionary` under `dependencies`.
- `designspec` (the CLI) lists all four `@designspec/*` packages under `dependencies` and re-exports their public APIs under subpath exports.
- Synchronized releases (ADR-0007) keep adapter packages and `@designspec/core` on the same version, so duplicated installs cannot drift; this is why `core` is a regular `dependencies` entry rather than a peer dep. A power user installing `@designspec/figma` standalone gets a working, self-contained tree without having to provide `core` themselves.

Cycles are forbidden. Core never imports from any other internal package.

## Testing Strategy

- **Unit tests** for normalizers, transforms, emitters, against captured Figma API fixtures.
- **Snapshot tests** for MDX output. Fixtures stored alongside tests; reviewer scrutinizes any snapshot changes.
- **Integration tests** that run the full pipeline against a small fixture file.
- **No live Figma API tests in CI.** A separate manual `pnpm test:live` target hits a known Figma file with credentials available locally.
- Test framework: Vitest.

## Build & Release

- Build: `tsup` per package to ESM + CJS + `.d.ts`.
- Release: `changesets` for versioning and changelog. Packages are released together at the same version in v1 (synchronized). Independent versioning is a candidate for later if release cadence diverges.
- Distribution: npm. The `designspec` package is the user-facing install; `@designspec/*` packages are published in parallel for users who want them directly.
- Node version: support active LTS only (currently Node 20+).

## Change Manifest

After every successful `pull`, the CLI writes `.designspec/last-pull.json` at the project root summarizing what changed across all emitters. Two consumers benefit:

- **Developers** scan it (or its stdout summary) to see what shifted before reviewing diffs.
- **AI coding agents** read it to know which components and tokens need updates in code.

**Identity matching across runs.** Components and tokens are matched between the previous and current pull by their stable, source-derived IDs (`Component.id` from the Figma component key; `TokenVariable.id` from the Figma variable key). This makes renames detectable: same id + different name = a `renamed` entry, not a removed-and-added pair. An agent reading the manifest can then update code references rather than deleting and re-creating implementations.

Schema:

```json
{
  "designspec": {
    "schemaVersion": 1,
    "pulledAt": "2026-05-06T12:00:00Z",
    "source": {
      "name": "figma",
      "fileId": "abc123",
      "fileVersion": "9876"
    }
  },
  "components": {
    "added": ["Toast"],
    "modified": ["Button", "Card"],
    "renamed": [{ "from": "OldHeader", "to": "PageHeader" }],
    "removed": ["LegacyAlert"]
  },
  "tokens": {
    "added": ["color.brand.accent"],
    "modified": ["spacing.md"],
    "renamed": [{ "from": "color.brand.primary", "to": "color.brand.accent" }],
    "removed": ["color.brand.legacy"]
  },
  "issues": [
    {
      "severity": "warn",
      "source": "emitter",
      "message": "Slot 'header' has no preferred components",
      "location": { "componentName": "Card", "slotName": "header" }
    }
  ]
}
```

The manifest overwrites on each run; git provides historical record. The `.designspec/` directory should be committed (so agents working from a fresh clone can read the latest manifest) but only `last-pull.json` lives in it for v1.

## Resolved Technical Questions

All technical questions raised during planning have been resolved. New questions arising during implementation should be raised as ADRs (or as issues against the relevant document) rather than appended here.

1. ~~Slot inference is the most uncertain part.~~ **Resolved:** v1 reads native Figma Slot properties from `componentPropertyDefinitions` instead of inferring. No heuristics. See "Slot extraction" above.
2. ~~How aggressively should the normalizer detect token references on properties Figma doesn't natively bind?~~ **Resolved:** explicit `boundVariables` only, strict matching, no value-based inference. Inference is available later as the opt-in `transforms.inferTokens()` if real users need it.
3. ~~How should we handle Figma component sets that are not consistent across variants (e.g. one variant has an extra slot)?~~ **Resolved:** emit the union of slots and props at the parametric component level, and append a human-readable entry to `Component.notes` for each non-universal member, e.g. `"Slot 'icon' is only present on variant tone=primary"`. The IR stays simple; agents reading the spec see the full surface plus notes about edge cases. A future enhancement (tracked as a v2 candidate) is to encode presence per variant in `VariantMatrix.entries` so it is machine-checkable; that is additive over the current shape.
4. ~~Should `pull` write to a temp location and atomically swap?~~ **Resolved:** v1 writes directly. The user is expected to be in a Git working tree and to review the diff before committing — the same recovery story already used for component deletions (see ADR-0003 and PRD Resolved Decision #2). Atomic swap is recorded as a v2 candidate; revisit if real users hit partial-write hazards (e.g. crashes mid-pull leaving inconsistent files).
5. ~~Should the IR include the original Figma node ID per slot for deep-linking back to Figma?~~ **Resolved:** the IR carries `Slot.nodeId` (optional) so `validate` can deep-link to Figma at slot precision. Emitters do **not** serialize this field — the MDX schema stays clean and slot-level links live only in `validate` output. Component-level deep-links continue to use the existing `Component.source.nodeId`.
