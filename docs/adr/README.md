# Architecture Decision Records

Each ADR captures one significant decision: the context that forced it, the options considered, the choice made, and the consequences (good and bad). ADRs are immutable once accepted; if a decision is reversed, a new ADR supersedes the old one.

Format follows a lightweight version of [Michael Nygard's template](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions).

## Index

- [ADR-0001: Wrap Style Dictionary for token output](./0001-style-dictionary-for-tokens.md)
- [ADR-0002: MDX as the component spec format](./0002-mdx-for-component-specs.md)
- [ADR-0003: One-way sync only (Figma → spec → code)](./0003-one-way-sync.md)
- [ADR-0004: Functional pipeline; no plugin system in v1](./0004-functional-pipeline.md)
- [ADR-0005: TypeScript-based config file](./0005-typescript-config.md)
- [ADR-0006: MIT license](./0006-license-mit.md)
- [ADR-0007: Multi-package architecture from day one](./0007-multi-package-architecture.md)
- [ADR-0008: Component spec format — hybrid frontmatter + body with schematic](./0008-component-spec-format.md)
- [ADR-0009: Figma plugin as a first-class data source; on-disk artifact model](./0009-figma-plugin-and-source-artifacts.md)

## Status legend

- **Proposed** — under discussion, not committed.
- **Accepted** — committed; implementation may proceed.
- **Superseded by ADR-XXXX** — replaced by a newer decision.
- **Deprecated** — no longer relevant but kept for history.
