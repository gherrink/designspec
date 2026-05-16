---
"@designspec/core": minor
"@designspec/figma": minor
"@designspec/mdx": minor
---

Instance & layer bindings — close the `componentPropertyReferences` loop (ADR-0010 follow-up).

**`@designspec/core`** — additive IR-shape change: `NodeBase` gains one new optional field `visibleBoundProp?: string` (extracted from Figma's `componentPropertyReferences.visible`). Applies to all four node kinds (`TextNode`, `InstanceNode`, `ElementNode`, `SlotNode`). The new field is additive and optional; the Zod schema and `validateIr` accept the existing IR shape unchanged. Public surface is unchanged (`NodeBase` remains un-exported).

**`@designspec/figma`** — extractor producer now wires Figma's `componentPropertyDefinitions` (on COMPONENT_SETs) and `componentPropertyReferences` (on layers inside variant trees) through to the IR:
- COMPONENT_SET prop pull-through — `normalizeComponent` threads the parent set's `componentPropertyDefinitions` into `extractProps` for variant children.
- `buildComponentKeyToName` gains a secondary node-id → name index so in-file INSTANCEs (which carry `componentId` but no `componentKey` in REST) resolve to the actual component name.
- Walker populates `InstanceNode.overrides` from `node.componentProperties` (TEXT / BOOLEAN-as-string-literal / INSTANCE_SWAP-resolved-to-component-path / VARIANT).
- Walker populates `InstanceNode.boundProp` from `componentPropertyReferences.mainComponent`.
- Walker populates `TextNode.boundProp` from `componentPropertyReferences.characters` (closes the explicit Phase 8.2 deferral at `tree.ts:224-227`).
- Walker populates `NodeBase.visibleBoundProp` from `componentPropertyReferences.visible` on every node kind.

**`@designspec/mdx`** — schematic emitter renders four new attribute categories with kebab-case Figma-source terminology; literals as `attr="value"`, prop bindings as `attr={propName}`:
- `visible-when="<propName>"` (all kinds) — conditional-rendering binding.
- `component-name="<resolved>"` (InstanceNode) — emitted when the resolved component name differs from the layer name OR when a `main-component` binding is present.
- `main-component={<propName>}` (InstanceNode) — instanceSwap prop binding.
- `characters={<propName>}` (TextNode) — coexists with literal body content.
- `InstanceNode.overrides` literals → `<k>="<value>"`; forwards → `<k>={<propName>}` (existing behaviour preserved).

Other emitter changes:
- Strict instance-tokens drop — `InstanceNode` does NOT render its resolved `tokens[]` as attrs in the parent schematic; tokens belong in the child component's own spec.
- Verbose VARIANT-axis serialization — every VARIANT axis selection is emitted on every instance, including values that match the child's defaults.
- Attribute ordering: visibility → identity → bindings → overrides; alpha-sort within each category. Preserves CON-mdx-stability-rules byte-identical determinism.
- WR-02 warn-Issue removed — `TextNode` with both `boundProp` and non-empty `content` is now the normal path.

This is the producer + emitter wiring half of ADR-0010 (Phase 8.2 shipped the tree-shaped IR + structural emitter).

**Phase 08.4 follow-up — close the three smoketest divergences identified during 08.3 human-verify:**

- **D8.4-01** (`@designspec/figma`) — `buildComponentKeyToName`'s node-id branch now walks `meta.componentSetId` to the parent COMPONENT_SET's name when the resolved component is itself a variant cell. Three downstream consumers (`tree.ts` INSTANCE branch, `resolveSwapValue`, and `extractProps.preferredValues`) consume the rewritten lookup transparently — INSTANCE references to variant cells now resolve to `"Button"` instead of `"variant=primary, size=s, state=default"`. Silent fallback when `componentSetId` is absent or the parent name is empty (no new Issue category).
- **D8.4-02** (`@designspec/mdx`) — `renderInstanceOverrideAttrs` prepends a suppression filter: when both `<base>` (BOOLEAN, literal `"false"`) and `<base>-instance` (INSTANCE_SWAP) are present in `InstanceNode.overrides`, the `<base>-instance` entry is suppressed in the emitted schematic. The `<base>` BOOLEAN attr is preserved. Forward-bound BOOLEAN values (`{ prop }`) never trigger suppression (runtime decides truthiness); forward-bound `-instance` entries are subject to suppression iff paired with literal-`"false"` BOOLEAN.
- **D8.4-03** (`@designspec/figma` + `@designspec/core` + `@designspec/mdx`) — `extractProps` projects `defaultValue` for INSTANCE_SWAP kinds, resolved via the same `componentKeyToName` lookup. Additive optional field on the IR: `Prop.instanceSwap.default?: string` (type + Zod schema). Frontmatter `props:` table emits `name → kind → default? → allowedComponents` per Pattern S5 conditional spread. Body props table renders `escapeCell(p.default)` when set, else em-dash. Delimiter scan extends to cover `instanceSwap.default`.

Public surface drift: `Prop` is a discriminated-union type with an additive optional variant field — public-surface drift count unchanged (Pattern from 08.3's `NodeBase.visibleBoundProp`). Bundled with the same MINOR release family as 08.3 — no new changeset entry.
