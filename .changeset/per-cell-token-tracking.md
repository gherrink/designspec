---
"@designspec/core": minor
"@designspec/figma": minor
"@designspec/mdx": minor
"@designspec/style-dictionary": minor
"designspec": minor
"@designspec/figma-plugin": minor
---

Ship per-cell token tracking so MDX `## Tokens` relates tokens to variant slots.

**ADDED:** `groupVariantsHelper` now populates
`VariantMatrix.entries[cellKey].tokensUsed` during the multi-axis variant
merge — one `Partial<Component>` per sorted sibling, keyed by the cellKey
format `${axis.name}=${axis.value}` joined by `,` (no spaces) in
`opts.into.axes` order. The atomic-Component path is unchanged; the
existing `Component.tokensUsed` Set-dedup union is preserved unchanged
(consumers like `filter`/`rename`/frontmatter/style-dictionary still read
the top-level union).

**ADDED:** The MDX emitter's `## Tokens` section now branches on whether
`variants.entries` carries populated per-cell tokens. Variant-set
Components with at least one populated cell render nested-by-axis
headings (`### {axes[0].name}={value}` → `#### {axes[1].name}={value}` →
…) with a flat ASCII-sorted bullet list of
`` - `{property}` → `{tokenName}` `` at each leaf. Atomic Components and
variant-set Components with all-empty per-cell entries continue to
render the legacy `groupTokens()` Color/Spacing/Border/… buckets — the
existing `single-button.mdx` snapshot stays byte-identical.

**ADDED:** The WR-04 delimiter-substring scan in `composeBody` now walks
`c.variants?.entries[*].tokensUsed` alongside top-level `tokensUsed`;
`renderNonDefaultCombinations` filters out entries whose only override
field is `tokensUsed` so the `### Non-default combinations` subsection
does not balloon for variant-set Components.

Additive across all packages — no public-surface drift (no new exported
types or runtime symbols). Schema version stays at 1; per-cell entries
are body-only and do not surface in frontmatter.

Bundled MINOR across all 6 packages per ADR-0007 fixed-versioning.
