# ADR-0010: Tree-shaped component IR and structural schematic

**Status:** Accepted
**Date:** 2026-05-15

## Context

[ADR-0008](./0008-component-spec-format.md) defined the v1 schematic grammar as a single root element with attribute-encoded props, plus self-closing `<Slot>` and bare-name composition leaves. `<Region>`, `<Text>`, attributes on child components, and `<Repeat>` were explicitly **Reserved for v2**.

The v1 grammar landed and is now visible in real output (`sandbox/smoketest/.designspec/specs/`). Two examples make the limitation concrete:

`section-dark-cta-card.mdx`:

```xml
<Section-Dark-CTA-Card subtitle#180:1="Nutze unsere Plattform als ..." title#180:0="Entwickle ..." />
```

`distribution-card.mdx`:

```xml
<Distribution-Card date#80:2="..." item-1-amount#80:4="4.200 €" item-1-name#80:3="The Glass House" item-2-amount#80:6="3.150€ " item-2-name#80:5="Skyline Tower" item-3-amount#80:8="5.100 €" item-3-name#80:7="Tech Hub Campus" title#80:0="Nächste Ausschüttung" value#80:1="12.450 €" />
```

The schematic flattens everything onto the root tag. A reader cannot tell:

- That the CTA card is two stacked text blocks followed by a button (vs. one paragraph, vs. three columns).
- That the distribution card is a hero block (title / value / date) followed by a list of three name/amount rows.
- Which token applies to which element. The component-level `tokensUsed` lists `color → text.inverse` five times with no anchor to a specific node. The `nodeName` field added in May 2026 disambiguates the property origin in the Tokens table but the schematic itself still has nowhere to surface that structure.
- Which sub-components are nested (`Button`, in the CTA case) — they vanish into `tokensUsed` rows like `background (Button) → action.primary.background`.

`tokensUsed` density is the symptom: information-dense in bytes, information-sparse in meaning, because there is no tree to anchor entries to. Without a structural representation, the spec cannot tell a consumer "what does this component look like and what is it made of?" — the core question the spec exists to answer.

The v1 grammar's `Reserved for v2` notes anticipated this. This ADR is that v2.

## Decision

Replace the flat schematic with a **tree-shaped IR** rendered by a structural emitter. The IR carries the component as a tree of typed nodes; the emitter serializes that tree directly. Token references, prop bindings, and layout attributes attach to the nodes they describe.

The project has not yet shipped to external users. ADR-0010 is **not** additive — it replaces the v1 schematic grammar and its supporting IR fields wholesale. There is no compatibility shim and no fallback path.

### D10-01 — Tree node on `Component`

Replace the flat structural fields (`composition: string[]`) with a `tree: TreeNode` field. `props[]`, `slots[]`, `tokensUsed[]`, `variants`, and `notes[]` retain their roles; `composition` is derived from the tree by walking and collecting `InstanceNode.componentName` values (kept in frontmatter for registry queries — D8-13 from ADR-0008 still applies).

```ts
export interface Component {
  // unchanged: id, name, description, source, props, slots, variants, notes
  tokensUsed: TokenReference[]   // KEEP — flat roll-up for the Tokens table
  tree: TreeNode                 // NEW — canonical structural representation
}

export type TreeNode = ElementNode | TextNode | InstanceNode | SlotNode

interface NodeBase {
  /** Stable id within the component, derived from the Figma node id. Used by
   *  prop bindings, token references, and (future) variant overrides. */
  id: string
  /** Normalized Figma name, post sanitization (trailing `#N:M` stripped). */
  name: string
  style?: NodeStyle
  /** Tokens bound to this node. The component-level tokensUsed[] is the roll-up. */
  tokens?: NodeTokenReference[]
}

export interface ElementNode extends NodeBase {
  kind: 'element'
  children: TreeNode[]
}

export interface TextNode extends NodeBase {
  kind: 'text'
  /** Literal content when not bound to a prop. */
  content?: string
  /** When set, this text is driven by a component prop; emitter renders `{name}`. */
  boundProp?: string  // matches a Prop.name with kind === 'text'
}

export interface InstanceNode extends NodeBase {
  kind: 'instance'
  /** Resolved Component.name of the sub-component. */
  componentName: string
  /** Override values: prop name on the child → literal or forwarded prop. */
  overrides?: Record<string, string | { prop: string }>
  /** Set when this instance is swappable via a parent instanceSwap prop. */
  boundProp?: string
}

export interface SlotNode extends NodeBase {
  kind: 'slot'
  slotName: string  // matches a Slot.name in the component-level slots[]
}

/** A token reference attached to a specific node — no nodeName needed since
 *  position in the tree disambiguates. The component-level TokenReference type
 *  keeps `nodeName` for the flat Tokens table roll-up. */
export interface NodeTokenReference {
  property: string
  tokenName: string
}
```

### D10-02 — Element tag is the normalized Figma name

A surviving `ElementNode` is rendered with its **normalized Figma name** as the tag (e.g. `<HeroBlock>`, `<ItemList>`, `<CardBody>`). This surfaces designer intent in the output and reads more naturally than a generic `<Region>` everywhere.

Fallback rules:

- Unnamed survivors (Figma's auto-generated `Frame 123`, `Group 456`) render as `<Region />`.
- Name collisions within a single component (two siblings normalized to the same name) keep the first as-is and suffix subsequent occurrences with `-2`, `-3`, … — collisions are recorded as `info`-tagged Issues during emit.

Component names and element names share the same normalization function (the one already used for `Component.name`).

### D10-03 — Text nodes use child-placeholder syntax for prop binding

Text content renders inside an open `<Text>` element:

- Bound to a prop: `<Text>{title}</Text>` — the prop name appears unquoted between curly braces.
- Literal content: `<Text>Hello world</Text>` — verbatim.
- Empty / undefined: `<Text></Text>`.

Escape rules in text-content position (extends D8-23):

- `{` and `}` in literal content → `&#123;` / `&#125;` (avoid being mistaken for a prop binding).
- `<`, `>`, `&` → standard XML escape.
- Pipe (`|`) is **not** structural in text-content position; emit verbatim.
- Multi-line literal content collapses to a single line for the schematic; the Props table keeps the canonical value.

The Props table remains canonical for default text values — the schematic shows the binding, the table shows the content.

### D10-04 — Token references attach to nodes; roll-up stays at the component

Each `TreeNode` carries an optional `tokens: NodeTokenReference[]`. The emitter renders them as attributes on the node tag (in the same line as layout attributes):

```xml
<HeroBlock background="background.section.dark">
  <Text color="text.inverse">{title}</Text>
</HeroBlock>
```

Attribute order on any node tag (fixed for determinism):

1. Layout attributes (D10-06 order).
2. Token-bound attributes (alphabetical by property name).
3. Prop-bound attributes (`text="..."`, `icon="..."` on instance nodes — alphabetical).
4. Instance forwards (`text={parentProp}` style — alphabetical).

`Component.tokensUsed[]` (with `nodeName`) is derived from the tree at emit time and continues to feed the `## Tokens` table. The walker is the single source of truth; the flat roll-up is a view.

### D10-05 — Collapse rules: declarative knobs + predicate hook

Pruning the Figma tree happens in `packages/figma/src/normalizer/tree.ts` (new), **not** in the emitter. The emitter sees an already-pruned tree.

A node is collapsible (replaced by its single child, or removed if it has no children worth keeping) when **all** of the following are true:

- It is an `element` (text, instance, slot nodes are never collapsed).
- It has zero or one child.
- It has no tokens attached.
- Its `NodeStyle` is empty after the meaning filter (D10-06).
- It has no name worth keeping (auto-generated names like `Frame N`, `Group N`).

Declarative knobs in `designspec.config.ts`:

```ts
{
  tree: {
    /** Default: true. */
    collapseSingleChildWrappers: boolean
    /** Default: true. Named frames survive even if otherwise styleless. */
    keepNamedFrames: boolean
    /** Default: 1. Style keys required to keep an otherwise-collapsible node. */
    minMeaningfulStyles: number
    /** Optional predicate. Runs AFTER declarative rules; veto-only —
     *  returning true forces keep, returning false defers to declarative result. */
    shouldKeep?: (node: TreeNode, ctx: { componentName: string }) => boolean
  }
}
```

Ship sensible defaults; the predicate is the escape hatch. The predicate is **veto-only** (it can force keep, not force collapse) so the declarative rules remain the floor.

**Variant-union rule (forward-compat for ADR-0011 C5).** For components with variants, the collapse decision is computed **once** against the *union* of all variants' node sets — never per-variant. A node that exists in two variants must either be kept in both or collapsed in both. If a wrapper carries meaningful styles in one variant and is empty in another, it survives in both; the empty-variant copy renders with no styles but keeps the structural position. This avoids phantom structural diffs between variants that are not real (a node that exists physically in both Figma trees but disappears from one collapse pass and not the other). The normalizer in `packages/figma/src/normalizer/tree.ts` owns this — the predicate hook sees the union view, not the per-variant view.

### D10-06 — Style vocabulary: only what carries layout meaning

`NodeStyle` keys, version 1:

```ts
export interface NodeStyle {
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

Meaning filter — a `NodeStyle` key is emitted only when its value differs from the inherited default (Figma's frame defaults for `flow`/`align`/`justify`; `0` for gap/padding; etc.). Default values are not noise — they are silence.

`background`, `border`, and `color` are **not** in `NodeStyle` — they almost always resolve to tokens and live in `tokens: NodeTokenReference[]` instead. Literal (non-tokenized) colors emit as an `info`-tagged Issue ("unbound color — consider adding a token") and are dropped from the schematic; the visual properties are out of scope for a spec that exists to describe intent.

The vocabulary is intentionally narrow. New keys are added by amendment to this ADR, not by ad-hoc extension; each addition requires (a) a real component that needs it and (b) a normalized representation that does not leak Figma-specific names.

#### D10-06 amendment — Phase 08.6 (2026-05-18): `borderWidth` added

`NodeStyle` is extended to 8 keys with `borderWidth?: TokenOrLiteral`:

```ts
borderWidth?: TokenOrLiteral
```

D-20's original spirit (no `background` / `border-COLOR` / `fill` in NodeStyle — those route through `tokens` only) is preserved. `borderWidth` is added as a **structural measurement**, not a color: it parallels `radius` (also a measurement) and is produced from Figma's uniform `strokeWeight` only when `strokes.length > 0` (per Phase 08.6 SPEC req 3). Border-color remains routed through `tokens[]`.

See `.planning/phases/08.6-capture-geometry-properties-radius-padding-gap-border-width-/` for the full amendment context.

### D10-07 — Variants deferred

`VariantMatrix` continues to operate on `Partial<Component>` per cell. The **default** variant's tree is the one stored on `Component.tree`. Per-variant tree diffs (e.g. "in `tone=danger`, swap the icon and re-color the background") are deferred to a follow-up ADR; until then, variant cells that would require a structural diff record a `warn`-tagged Issue and fall back to attribute-only overrides on the existing tree.

Rationale: tree-diff is materially harder than the rest of D10 (node identity across variants, sparse-vs-replace semantics, merge order). Shipping the tree IR without solving variant diffs unblocks 90% of the value. Solving variant diffs without the tree IR is impossible. Order matters.

### D10-08 — Emitter responsibility split

`packages/mdx/src/body/schematic.ts` is rewritten as a tree walker. The current `buildRootAttrs` / flat-prop-iteration path is deleted. Tests under `packages/mdx/tests/body/` are rewritten against the new fixtures; `RESERVED_FOR_V2` notes in the schematic module header are removed.

The walker rules:

- Each node renders on its own line, indented by `2 * depth` spaces.
- Self-closing form when the node has no children (`<Button text="..." />`).
- Open/close form otherwise (`<HeroBlock>...</HeroBlock>`).
- A trailing newline after the closing root tag (unchanged from D8-26).

Determinism contract (D5-10 / D8-43) is unchanged: pure function of inputs, no FS / time / env / log.

### D10-09 — Worked examples

**`section-dark-cta-card.mdx`** (replaces the current single-tag flat form):

```xml
<Section-Dark-CTA-Card flow="column" gap="lg" padding="xl" background="background.section.dark">
  <Text color="text.inverse">{title}</Text>
  <Text color="text.inverse-muted">{subtitle}</Text>
  <Button text="Jetzt Strategie festlegen" icon="chevron-left" background="action.primary.background" />
</Section-Dark-CTA-Card>
```

**`distribution-card.mdx`** (replaces 9 prop attributes on a single tag):

```xml
<Distribution-Card flow="column" gap="md" padding="lg" background="background.section.dark">
  <HeroBlock flow="column" gap="xs">
    <Text color="text.inverse">{title}</Text>
    <Text color="text.inverse">{value}</Text>
    <Text color="text.inverse-muted">{date}</Text>
  </HeroBlock>
  <ItemList flow="column" gap="sm">
    <Item flow="row" justify="between">
      <Text color="text.inverse-muted">{item-1-name}</Text>
      <Text color="text.inverse">{item-1-amount}</Text>
    </Item>
    <Item flow="row" justify="between">
      <Text color="text.inverse-muted">{item-2-name}</Text>
      <Text color="text.inverse">{item-2-amount}</Text>
    </Item>
    <Item flow="row" justify="between">
      <Text color="text.inverse-muted">{item-3-name}</Text>
      <Text color="text.inverse">{item-3-amount}</Text>
    </Item>
  </ItemList>
</Distribution-Card>
```

**Atomic component — `Avatar`** (no children, no structure to add):

```xml
<Avatar size="sm|md|lg" alt="" src="" />
```

Single-tag form is preserved for genuinely atomic components — D10 does not add structure for its own sake.

## Consequences

### Positive

- The schematic answers "what does this component look like?" in a glance instead of a wall of attributes.
- Tokens attach to the elements they affect — `color → text.inverse` is no longer a five-line list of identical strings disconnected from layout.
- Sub-components (e.g. `Button` inside `Section-Dark-CTA-Card`) become visible in the schematic instead of leaking into `tokensUsed` rows.
- Designer intent surfaces through element names (`HeroBlock`, `ItemList`) — the spec rewards naming the source.
- The IR shape mirrors the rendered structure 1:1, so the emitter stays simple and other consumers (validators, future code-gen) get the same tree.
- The collapse rule is a named, testable function — pinned in normalizer code, configurable per-project, and not hidden inside the emitter.

### Negative

- The IR grows materially. More fixtures, more snapshot tests, more code paths in the normalizer. Mitigated by keeping the style vocabulary narrow (D10-06) and the variant problem deferred (D10-07).
- Collapse rules are taste, not logic. There is no universal right answer for "is this frame meaningful?" — the declarative defaults will need tuning against real components. Mitigated by the predicate-hook escape valve and by treating the smoketest fixtures as the calibration set.
- Variant support is now incomplete. Components whose variants differ structurally produce `warn` Issues until a follow-up ADR addresses tree diffs.
- The schematic looks even more like JSX than the v1 grammar did. ADR-0008's mitigations (framing as a *spec diagram*, no styling, deterministic rendering) still apply; the new rules add their own framing in this ADR's grammar notes.

### Neutral

- `Component.composition: string[]` is derived from the tree rather than carried as a separate field. Frontmatter stays the same; the source of truth moves.
- Literal (non-tokenized) colors are dropped from the schematic by design (D10-06). Projects that want them visible can surface them via the predicate hook on a follow-up version, but this ADR does not invite that.

## Supersession

This ADR supersedes the **Schematic grammar** section of [ADR-0008](./0008-component-spec-format.md) (D8-20 through D8-26 and the related WR-03 / CR-02 grammar notes). The rest of ADR-0008 — frontmatter shape, Props / Tokens / Source tables, the designspec-reference delimiter, body-section ordering — stands unchanged.

The `RESERVED_FOR_V2` notes in `packages/mdx/src/body/schematic.ts` and ADR-0008's `## Alternatives Revisited` are resolved by this ADR.

## References

- Supersedes the Schematic section of [ADR-0008](./0008-component-spec-format.md).
- Builds on [ADR-0002: MDX as the component spec format](./0002-mdx-for-component-specs.md) — the body-format split is unchanged.
- [vision.md](../vision.md) — "Specs describe intent, not implementation"; the tree IR is what makes that visible at the structure level, not just the prop level.
- Concrete v1 outputs that motivated this change: `sandbox/smoketest/.designspec/specs/section-dark-cta-card.mdx`, `sandbox/smoketest/.designspec/specs/distribution-card.mdx`.
