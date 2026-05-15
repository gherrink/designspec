---
"@designspec/core": minor
"@designspec/figma": minor
"@designspec/mdx": minor
"@designspec/style-dictionary": minor
"designspec": minor
"@designspec/figma-plugin": minor
---

Add optional `nodeName?: string` to `TokenReference`. The figma normalizer
stamps the originating descendant node's `name` on bindings that live below
the COMPONENT root; root-level bindings carry no `nodeName`. MDX `## Tokens`
renders descendant bindings as ``- `{property}` (`{nodeName}`) → `{tokenName}` ``
to disambiguate same-property bindings across siblings (e.g. button outer
`border` vs descendant `shape` strokes both labeled `border`). Dedup tuples
in `extractTokenRefs` and `groupVariants` merge extend to
`(property, tokenName, nodeName)`; `stripForEmit` sort gains a tertiary key
on `nodeName ?? ''`. Additive — no breaking changes for existing producers
or consumers.
