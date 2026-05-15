# ADR-0011: Variant tree diffs

**Status:** Proposed — **Blocked on ADR-0010 calibration**
**Date:** 2026-05-15

## Context

[ADR-0010](./0010-tree-shaped-component-ir.md) introduces a tree-shaped IR for components. `Component.tree` stores the **default variant's** tree. Per D10-07, variant cells that would require a structural difference from the default tree (not just attribute overrides) currently emit a `warn` Issue and fall back to attribute-only overrides on the default tree.

That fallback is a known gap. Real component sets in design systems frequently differ structurally between variants, not just by token value:

- `Button(tone=danger)` adds an alert icon before the label that `tone=primary` doesn't have.
- `Card(state=loading)` replaces the body subtree with a skeleton group.
- `Tabs(orientation=vertical)` reorders or re-flows children.

`VariantMatrix.entries` today stores `Partial<Component>` per cell — a shape designed for the flat IR. With a tree, the natural extension is some form of **tree diff** per cell: insert this node, swap that subtree, override these attributes. That extension is materially harder than the rest of D10 — it touches node identity across variants, sparse-vs-replace semantics, merge order, and the interaction with D10-05's collapse rules.

This ADR exists to **pin the problem and its constraints now**, while D10's design is fresh, without committing to a design that would have to guess at data we don't yet have.

## Why this ADR is a stub

We have roughly 30% of what a real ADR needs:

- The **problem** is clear (variants can diverge structurally).
- The **constraints** the solution must respect are clear (round-trip with the tree, determinism, frontmatter unchanged).

What we lack:

- Concrete examples from real Figma component sets. The smoketest fixtures (`sandbox/smoketest/.designspec/specs/`) contain components with variant axes, but until D10's normalizer runs against them we don't know what actually diverges and how often.
- Empirical answer to how Figma exposes variant data — whether a component set is best read as N independent trees, as a base tree + delta sets, or some mix. The Figma REST API returns each variant as a separate `ComponentNode`; whether they share node ids or not in practice drives the diff representation.
- Interaction with D10-05's collapse rules. A wrapper that collapses in one variant but not another would create a *phantom* diff that isn't a real structural difference. Until calibration on real data reveals how often that happens, designing around it is guesswork.

Shipping a real grammar without that grounding repeats the v1 schematic mistake (ADR-0008 context): design in the abstract, then watch it crumble on first contact with real components. The remediation cost — a third ADR superseding this one — exceeds the cost of waiting.

## Constraints (locked-in)

Whatever the eventual design, it MUST satisfy:

- **C1 — Tree round-trip.** The merge of a variant cell's diff onto `Component.tree` produces a valid `TreeNode` per D10-01. Diffs cannot introduce node types or attributes outside the D10 grammar.
- **C2 — Determinism.** Merge order is fixed and pure (D5-10 / D8-43). Two consumers merging the same diffs against the same default tree produce byte-identical trees.
- **C3 — Frontmatter unchanged.** The `variants` axes / values shape stays as ADR-0008 D8-09 / D8-13 defines it. Diff representation is internal to the IR; it does not surface as new frontmatter keys.
- **C4 — Stable node identity.** Diffs reference nodes by `TreeNode.id` (D10-01). Node ids must remain stable across variants when the underlying Figma node is the same. The Figma → IR normalizer is responsible for ensuring this.
- **C5 — Collapse-rule consistency.** Collapse decisions (D10-05) are made *once* against the union of all variants' node sets, not per-variant, so a node never appears in one variant's tree and silently vanishes from another's. This is a normalizer obligation, not a diff-format obligation.
- **C6 — Falls back gracefully.** When a tool consuming the IR doesn't understand variant diffs, reading only `Component.tree` (the default) is a correct lossy view. No tool is forced to implement the diff merger to get useful output.

## Decision points (deferred)

To be resolved by the follow-up ADR once D10 has run against real data:

- **D11-?? — Diff representation.** Patch-list (JSON-Patch-style ops keyed by node id) vs. full alternate tree per cell vs. sparse `Partial<TreeNode>` keyed by node id vs. a hybrid. Each has tradeoffs around verbosity, merge complexity, and how it surfaces in serialized form.
- **D11-?? — Node identity scheme.** Figma node id verbatim vs. structural path vs. content-derived hash. C4 mandates stability; the implementation mechanism is open.
- **D11-?? — Operation set.** What can a diff do? Insert child, remove child, replace subtree, override attributes, override tokens. Each operation expands the merge implementation; minimum viable set TBD.
- **D11-?? — Merge order.** When multiple axes apply (e.g. `tone=danger` AND `size=lg`), what order are the diffs applied in, and how are conflicts resolved? Figma's order vs. axis declaration order vs. alphabetical.
- **D11-?? — Collapse interaction.** Confirms how C5 is enforced in practice — does the normalizer compute the collapse decision against the union tree before generating diffs, or after?
- **D11-?? — Emitter rendering.** Does the schematic show only the default tree (current D10-09 behavior), one schematic block per variant, or a single schematic with inline annotation? The Props/Variants tables already cover the matrix; the schematic's role under variant diffs is open.

## Unblocking criteria

This ADR moves from `Proposed — Blocked` to `Accepted` once:

1. ADR-0010's normalizer has run against `sandbox/smoketest` and produced trees for at least one component set with multiple variants.
2. We have observed at least two distinct structural variant patterns (e.g. additive child + subtree swap) in real data, OR confirmed that no smoketest component diverges structurally and the gap remains theoretical.
3. The Figma data shape question (whether variants share node ids in practice) has an empirical answer from the normalizer's output, not a guess.

Until then, D10-07's `warn` fallback stands.

## Consequences

### Positive

- The gap has a permanent home in the ADR sequence — it won't be forgotten or rediscovered as a surprise.
- The constraints are locked in now, while context is fresh. The follow-up ADR cannot accidentally violate C1–C6.
- D10 ships without being blocked on a problem that benefits from D10 being shipped first.

### Negative

- Components with structurally divergent variants emit `warn` Issues and produce lossy specs until this ADR is resolved. For systems that lean heavily on structural variants, this period is materially incomplete.
- "Stub ADR" is an unusual artifact. Readers may mistake `Proposed — Blocked` for indecision rather than deliberate sequencing. Mitigated by the explicit `## Why this ADR is a stub` section.

### Neutral

- The constraints section is small but load-bearing. If a constraint turns out to be wrong, the follow-up ADR must either supersede this one or amend the constraint explicitly — not silently relax it.

## References

- [ADR-0010](./0010-tree-shaped-component-ir.md) — introduces the tree IR and defers variant tree diffs to this ADR (D10-07).
- [ADR-0008](./0008-component-spec-format.md) — frontmatter `variants` shape (D8-09 / D8-13) that C3 preserves.
- `packages/core/src/ir/types.ts` — `VariantMatrix` shape that this ADR will eventually extend.
