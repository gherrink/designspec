---
"@designspec/core": major
"@designspec/figma": major
"@designspec/mdx": major
"@designspec/style-dictionary": major
"designspec": major
"@designspec/figma-plugin": major
---

Replace flat schematic with tree-shaped IR + structural emitter (ADR-0010).

**BREAKING:** `Component.tree: TreeNode` is now REQUIRED on every Component literal; `Component.composition: string[]` is REMOVED. The IR shape replaces the v1 flat schematic (ADR-0008 D8-20..D8-26 superseded by ADR-0010). Existing IR producers (custom source adapters) must populate `tree` for every Component or `validateIr` rejects.

**BREAKING:** `renderSchematic(component, composition)` (the body section emitter exposed via `@designspec/mdx` internals) becomes `renderSchematic(component)` — the `composition` parameter is removed; the frontmatter `composition:` array is now derived at emit time by walking `component.tree` and collecting `InstanceNode.componentName` values (alpha-sorted via Set dedup).

**BREAKING:** `defaultNormalizer(input, log)` (figma adapter normalizer) becomes `defaultNormalizer(input, log, treeOpts?: TreeNormalizerOptions)` — the optional 3rd parameter threads the user's `Config.tree` collapse-pass options.

**ADDED:** 8 new type-only exports from `@designspec/core`: `TreeNode`, `ElementNode`, `TextNode`, `InstanceNode`, `SlotNode`, `NodeStyle`, `NodeTokenReference`, `TokenOrLiteral`.

**ADDED:** 1 new runtime export from `@designspec/core`: `TreeNodeSchema` (recursive Zod schema via `z.lazy()` + `z.discriminatedUnion('kind', ...)` + prefix `z.ZodType<T>` annotation per the existing Component↔VariantMatrix recursive-cycle pattern).

**ADDED:** 1 new config-type export from `@designspec/core`: `TreeNormalizerOptions` — the `Config.tree?: TreeNormalizerOptions` field with 4 declarative knobs (`collapseSingleChildWrappers`, `keepNamedFrames`, `minMeaningfulStyles`) + a veto-only `shouldKeep` predicate. Defaults applied at the figma adapter boundary (NOT at config-resolve time).

**ADDED:** New internal modules in `@designspec/figma`: `extractor/tree.ts` (figma-node-tree → TreeNode walker) and `normalizer/tree.ts` (collapse pass with variant-union rule per D10-05). Token references now ALSO stamp `NodeTokenReference[]` onto matching `TreeNode.tokens` (per-node 2-tuple dedup, distinct from the flat `Component.tokensUsed[]` 3-tuple roll-up which keeps `nodeName` for the `## Tokens` table).

**REMOVED:** `extractComposition` + `readInstanceKey` helper functions in `packages/figma/src/normalizer/components.ts` (the standalone composition-extraction path is replaced by the tree walker).

**REMOVED:** `RESERVED_FOR_V2` markers in `packages/mdx/src/body/schematic.ts` (the v2 features — `<Region>`, `<Text>`, attributes on instance nodes — are now implemented per ADR-0010).

**INTERNAL:** `packages/mdx/src/body/schematic.ts` rewritten as a recursive tree walker (single file, named helpers per RESEARCH § Walker Code Organization). Walker output rules per D10-08: indent 2 * depth; self-closing for leaves; open/close otherwise; trailing newline = exactly one. Attribute order per D-24: layout (D10-06 order) → tokens (alpha) → prop-bound (alpha) → forwards (alpha). Text-content escape per D-26 (ampersand-first; pipe NOT escaped).

**DOCS:** ADR-0008 schematic-grammar section (D8-20..D8-26 + WR-03 / CR-02 grammar notes) marked "Superseded by ADR-0010"; rest of ADR-0008 (frontmatter shape, Props/Tokens/Source tables, designspec-reference delimiter, body-section ordering) UNCHANGED. `docs/examples/component-spec.mdx` regenerated to tree shape; `docs/technical-spec.md` schematic-grammar subsection updated inline.

See [ADR-0010](docs/adr/0010-tree-shaped-component-ir.md) for design rationale and worked examples.
