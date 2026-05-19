# MDX Output Format

Each component is emitted to `.designspec/specs/<kebab-name>.mdx`. The file has two parts: frontmatter (YAML) and body (Markdown). The body opens with a *schematic* — an XML-shaped diagram that conveys the component's surface in a single block — and is followed by ordered reference sections delimited by `<!-- designspec:reference:start -->` and `<!-- designspec:reference:end -->`.

> **Format contract recorded in [ADR-0010](./adr/0010-tree-shaped-component-ir.md) and [ADR-0012](./adr/0012-lean-mdx-output.md) (both Accepted).** This document is the canonical implementer reference; the ADRs carry the rationale, alternatives, and consequences. Sections of [ADR-0008](./adr/0008-component-spec-format.md) superseded by ADR-0010/0012 are referenced via their inline supersession markers, never duplicated.

## Frontmatter

Frontmatter is the spec's provenance block. It carries exactly four keys (per ADR-0012 D12-01):

- `designspec.schemaVersion` (string, e.g. `"1"`) — major version of the spec format. Bumped only on a breaking change to the body contract or the frontmatter shape.
- `designspec.generator` (string) — verbatim passthrough of `source.designspecVersion` (e.g. `designspec@0.1.0`). Records which emitter version wrote this file (D8.5-09 / D8.5-10).
- `designspec.source` (object) — provenance triple identifying the design back at the source: `{ fileId, fileVersion, nodeId }`. The Figma source adapter also writes a `fetchedAt` field on the underlying artifact, but the emitted frontmatter strips timestamps to preserve byte-determinism (CON-mdx-stability-rules).
- `component.name` (string) — the component's PascalCase name, as resolved by the parent-set walker (Phase 8.3 — instance tags carry the COMPONENT_SET name, not a variant cell name).

```yaml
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
```

Frontmatter is provenance, not contract — downstream tooling consumes the IR JSON sidecar at `.designspec/last-pull.ir.json`, not the MDX frontmatter (ADR-0012 D12-03). The body sections (`## Schematic`, `## Variants`, `## Props`, `## Slots`, `## Geometry`, `## Tokens`, `## Notes`) are the single canonical surface for every structural fact.

## Reference delimiters

The body's generated region is bounded by two HTML comments (ADR-0002 + ADR-0003):

- The body opens with `<!-- designspec:reference:start -->` after the H1 component-name heading and any preserved free-form prose.
- The body closes with `<!-- designspec:reference:end -->` after the final reference section.
- Content **between** the delimiters is rewritten on every `designspec pull` — the CLI overwrites the generated region unconditionally (ADR-0003).
- Content **outside** the delimiters (above `start` or below `end`) is preserved verbatim across regenerations. This is the one extension point for hand-authored prose; it survives every subsequent pull.

```md
# Button

Primary call-to-action button.

<!-- designspec:reference:start -->

## Schematic

…generated body…

<!-- designspec:reference:end -->
```

Both delimiters are committed under semver per CON-mdx-output-format / REQ-non-functional — external tooling can rely on the literal byte sequences `<!-- designspec:reference:start -->` and `<!-- designspec:reference:end -->`. The contract is exercised by every fixture under `packages/mdx/tests/fixtures/mdx/` (search for `designspec:reference:start`).

## Body section order

Inside the delimited region, the body sections render in a fixed order: `Schematic → Variants → Props → Slots → Geometry → Tokens → Notes` (ADR-0012 D12-02). Any section with no content is omitted entirely — there are no empty headings. The minimum legal body is a lone schematic with no reference sections (see `packages/mdx/tests/fixtures/mdx/empty-component.mdx`).

| Section | Documents |
| --- | --- |
| `## Schematic` | The component's structure as an XML-shaped tree. Always present. |
| `## Variants` | VARIANT properties: axis name + allowed values + default. Omitted for atomic non-variant components. |
| `## Props` | BOOLEAN / TEXT / INSTANCE_SWAP properties with kind, default, and instance-swap default node. |
| `## Slots` | Native Figma Slots: name, preferred values, default-content flag, description. Omitted when the component has none. |
| `## Geometry` | `radius` / `padding` / `gap` / `borderWidth` (token or literal) + auto-layout shape. Single-axis variant projection or multi-axis per-cell fallback (Phase 8.6). |
| `## Tokens` | Token references on fills, strokes, effects, typography. Nested by axis for variant sets; flat bullet list for atomic components. |
| `## Notes` | Free-form prose from the Figma component description, preserved verbatim. |
