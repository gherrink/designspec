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

For backfill — when you have a token mapping you'd like to apply post-hoc — `transforms.inferTokens()` is an **opt-in** transform that maps raw values to token paths via a value→token dictionary. See [`transforms.md`](./transforms.md) for the call signature. It is opt-in — the default normalizer does **not** infer.

> designspec will not infer tokens from raw values. The spec's `## Tokens` section will be empty (and therefore omitted). To fix it: bind the property to a Figma Variable, or opt in to `transforms.inferTokens()` in your `designspec.config.ts`.
