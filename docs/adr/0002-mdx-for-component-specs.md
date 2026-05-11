# ADR-0002: MDX as the component spec format

**Status:** Accepted
**Date:** 2026-05-06

## Context

Each Figma component is emitted as one file per component, capturing its variants, props, slots, token usage, and designer-authored description. These files are the input to AI coding agents and human developers. The format must be:

- Readable and editable by humans without special tooling.
- Parseable for tooling.
- Diff-friendly under version control.
- Rich enough to convey structured metadata (variants, props, slots, token references) and prose (designer's description, optional accessibility notes).
- Framework-agnostic — usable by projects using any frontend stack or none.

## Options Considered

1. **JSON.** Easy to parse, no ambiguity, terrible for prose content and human review.
2. **YAML.** Good for structured data and tolerable for prose, but indentation-sensitive editing is fragile and large YAML documents are hard to read.
3. **Pseudo-JSX/TSX.** Familiar to frontend developers and natively understood by LLMs. Looks framework-specific even when intended to be agnostic; mixes structure and prose awkwardly.
4. **Custom XML schema.** Maximum control. Yet another format to learn; tooling is sparse.
5. **MDX (Markdown with embedded structured frontmatter and optional component blocks).** Clear separation of structured metadata (frontmatter) and prose (body). Renders nicely on GitHub. Familiar to frontend developers. Easy to extend.

## Decision

Use **MDX**. The frontmatter (YAML) holds the structured spec. The body holds the designer's prose description plus a generated reference section delimited by HTML comments so users can interleave their own content without losing it on regeneration.

## Consequences

### Positive

- Frontend developers already know MDX from documentation tools (Storybook, Docusaurus, Astro, etc.).
- AI coding agents handle MDX well — it is mostly Markdown.
- Frontmatter keeps the machine-readable contract clear and easy to extract without parsing the whole document.
- Allows mixing generated and human-authored content via the delimiter convention.
- Renders readably in any Markdown viewer, including GitHub PR diffs.

### Negative

- Two formats inside one file (YAML + Markdown) means two parsers and two sets of validation rules.
- The "MDX" branding may suggest we expect users to render these files with an MDX runtime; we do not. They are MDX-shaped, not MDX-required.
- Diff-friendliness depends on us being disciplined about stable key ordering and formatting. We must enforce this in the emitter.

### Neutral

- We are not committing to support actual MDX features (JSX in body) in v1. The body is plain Markdown plus our generated section. We can opt into JSX components later if needed.

## Alternatives revisited

If practical experience shows MDX is the wrong fit (e.g. agents struggle, diffs are noisy), revisit with a follow-up ADR. The IR is the source of truth and is format-independent; switching emitters is a contained change.

## References

- ADR-0003: One-way sync (downstream consumer of these files)
- Technical spec: MDX output format section
- Refined by [ADR-0008: Component spec format — hybrid frontmatter + body with schematic](./0008-component-spec-format.md). ADR-0008 specifies the body's structured shape that this ADR left abstract; the choice of MDX, the frontmatter / body split, and the delimited generated section all stand.
