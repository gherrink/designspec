---
"@designspec/mdx": minor
---

Lean MDX output — frontmatter is provenance, body is the contract. See [ADR-0012](../docs/adr/0012-lean-mdx-output.md).

- **Frontmatter shrink** — `designspec.{schemaVersion, generator, source}` + `component.name` only. `component.props`, `component.variants`, `component.slots`, `component.tokensUsed`, `component.composition` dropped from frontmatter (still rendered in body sections; available in the IR JSON sidecar for structured-data consumers).
- **Generator consolidation** — `designspec.generator: designspec@<version>` (single string in frontmatter). The body `## Source` block is removed; its content is now solely in the frontmatter.
- **Body section order locked** — Schematic → Variants → Props → Slots → Tokens → Notes. Empty sections omitted. `## Source` removed entirely.
- **Schematic root-tag override** — When a component-set wrapper's root `ElementNode.name` (lowercased) matches a variant-axis name (lowercased), the root tag is substituted with `component.name`. Depth-0 only; the override flows through the same `sanitizeTagName` JSXIdentifier-safe pipeline as the regular path. ADR-0010 grammar unchanged.
- **Tokens compaction** — Atomic components emit a flat list (no `**Color**` / `**Spacing**` / `**Typography**` / `**Border**` / `**Effect**` / `**Other**` buckets). Variant-set components suppress no-info axes from the hierarchy, calling them out once via `*Tokens do not vary by \`A\`.*`.
- **Props table reshape** — 4-column → 3-column (`| name | kind | default |`; `allowed` column dropped). Non-empty `allowedComponents` surface as an interleaved `- allowed: foo, bar` sub-bullet directly under the row, with break-resume table layout.
- **`#nodeId` strip** — Prop names in the body Props table are bare. Node IDs remain accessible through the IR JSON sidecar.
- **Cosmetic fixes** — Trailing whitespace trimmed on text-default cells; uninformative `instanceSwap` rows (no `allowedComponents`, no `default`) suppressed via strict triple-conjunction.

Public package surface (`mdxEmitter`, `MdxEmitterOptions`) is unchanged — only the bytes the emitter writes change. Pre-release: no consumers depend on the prior frontmatter shape, so no defensive migration treatment.
