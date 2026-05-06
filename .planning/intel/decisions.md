# Decisions (synthesized from ADRs)

Each entry below is one architectural decision extracted from an ADR. All seven ADRs are `Status: Accepted` and classified `locked: true`. Decisions are immutable once accepted (per `docs/adr/README.md` conventions); supersession requires a new ADR.

Source files live under `docs/adr/`.

---

## DEC-style-dictionary-emitter

- source: `/home/maurice/Projects/gherrink-designspec/docs/adr/0001-style-dictionary-for-tokens.md`
- title: ADR-0001 — Wrap Style Dictionary for token output
- status: Accepted (locked)
- decision: Wrap **Style Dictionary** in a dedicated package, `@designspec/style-dictionary`, that implements the `Emitter` interface defined in `@designspec/core`. The CLI (`designspec`) bundles this emitter as a default in v1. The emitter consumes the Token portion of the IR, maps it to Style Dictionary–compatible source JSON, and invokes Style Dictionary programmatically using the user's SD config. The user's SD config is always a real file on disk: `designspec init` scaffolds `style-dictionary.config.cjs` with sensible defaults (CSS custom properties output) which the user owns and edits freely thereafter. There is no in-package runtime fallback — if the configured SD config path is missing at pull time, the CLI errors out.
- scope: `@designspec/style-dictionary`, `@designspec/core` Emitter interface, `designspec` CLI, token transformation, Style Dictionary integration, design token IR
- cross-refs: ADR-0007, https://styledictionary.com/, https://github.com/tokens-studio/sd-transforms, https://www.figma.com/developers/api#variables

---

## DEC-mdx-component-spec-format

- source: `/home/maurice/Projects/gherrink-designspec/docs/adr/0002-mdx-for-component-specs.md`
- title: ADR-0002 — MDX as the component spec format
- status: Accepted (locked)
- decision: Use **MDX** for per-component spec files. The frontmatter (YAML) holds the structured spec (variants, props, slots, token references, source metadata). The body holds the designer's prose description plus a generated reference section delimited by HTML comments (`<!-- designspec:reference:start -->` / `<!-- designspec:reference:end -->`) so users can interleave their own content without losing it on regeneration. v1 does not commit to actual MDX runtime features (no JSX in body); files are MDX-shaped, not MDX-required.
- scope: component spec format, MDX, YAML frontmatter, emitter output, AI coding agent input
- cross-refs: ADR-0003, technical-spec MDX output format section

---

## DEC-one-way-sync

- source: `/home/maurice/Projects/gherrink-designspec/docs/adr/0003-one-way-sync.md`
- title: ADR-0003 — One-way sync only (Figma → spec → code)
- status: Accepted (locked)
- decision: **One-way sync, Figma → spec → code.** The CLI overwrites generated portions of spec files unconditionally. Drift detection is deferred to a future version. Two-way sync is rejected. To allow some user customization of MDX files without losing it on regeneration, the body has a delimited "generated reference" section bounded by HTML comments; content outside the delimiters is preserved across regenerations.
- scope: sync direction, Figma integration, spec generation, CLI regeneration, MDX preserved sections
- cross-refs: vision principle "Design is the source of truth, code is not."

---

## DEC-functional-pipeline-no-plugins

- source: `/home/maurice/Projects/gherrink-designspec/docs/adr/0004-functional-pipeline.md`
- title: ADR-0004 — Functional pipeline; no plugin system in v1
- status: Accepted (locked)
- decision: **Functional pipeline, no plugin system in v1.** Transforms are TypeScript functions of type `(ir: Ir, ctx: TransformContext) => Ir`. Users compose them in an array in `designspec.config.ts`. Built-in transforms (`filter`, `rename`, `groupVariants`, `annotate`) are exported as helpers. Custom transforms are inline functions or local imports. Distribution of community transforms is left to npm. **Async transforms are not supported in v1**; may be added in v1.x without breaking the IR contract.
- scope: pipeline, transforms, IR, designspec.config.ts, extensibility, plugin system
- cross-refs: ADR-0005, https://styledictionary.com/reference/hooks/transforms/

---

## DEC-typescript-config

- source: `/home/maurice/Projects/gherrink-designspec/docs/adr/0005-typescript-config.md`
- title: ADR-0005 — TypeScript-based config file
- status: Accepted (locked)
- decision: **TypeScript only in v1**, via `designspec.config.ts` at the project root. Loaded with `jiti`, `tsx`, or Bun's native loader if applicable. A `defineConfig` helper is exported from `@designspec/core` (and re-exported from `designspec` for convenience); it is the identity function but provides type inference. JSON/YAML config formats are not on the roadmap. `designspec.config.js` / `.mjs` may be added trivially later if requested.
- scope: configuration file format, designspec.config.ts, defineConfig helper, TypeScript loader (jiti/tsx), `@designspec/core`, transform pipeline
- cross-refs: ADR-0004, https://github.com/unjs/jiti, https://github.com/privatenumber/tsx

---

## DEC-license-mit

- source: `/home/maurice/Projects/gherrink-designspec/docs/adr/0006-license-mit.md`
- title: ADR-0006 — MIT license
- status: Accepted (locked)
- decision: **MIT** for v1. Maximum compatibility with downstream usage including commercial and closed-source projects. License decision can be revisited at the next major version with a new ADR; existing releases retain MIT.
- scope: licensing, open source, MIT, designspec
- cross-refs: https://opensource.org/license/mit/, https://choosealicense.com/

---

## DEC-multi-package-architecture

- source: `/home/maurice/Projects/gherrink-designspec/docs/adr/0007-multi-package-architecture.md`
- title: ADR-0007 — Multi-package architecture from day one
- status: Accepted (locked)
- decision: **Five npm packages from v1**:
  - `@designspec/core` — IR, interfaces (`SourceAdapter`, `Emitter`), pipeline runner, built-in transforms, `defineConfig`
  - `@designspec/figma` — Figma source adapter
  - `@designspec/mdx` — MDX component emitter
  - `@designspec/style-dictionary` — Style Dictionary token emitter (wraps `style-dictionary`)
  - `designspec` — CLI binary; bundles the four above; re-exports their public APIs under subpath exports for config authors
  Single-install user experience preserved (`pnpm add -D designspec`). Synchronized releases in v1; independent versioning is a candidate for later. The `SourceAdapter` and `Emitter` interfaces are committed under semver from v1. Fallback if marginal complexity proves problematic during v1: merge `mdx` and `style-dictionary` into `core` via a superseding ADR; `figma` always remains separate.
- scope: `@designspec/core`, `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary`, `designspec` CLI, package architecture, SourceAdapter interface, Emitter interface
- cross-refs: ADR-0001, ADR-0004, technical-spec Architecture overview and Project structure sections

---

## Locked decision count: 7

All 7 ADRs are locked and Accepted as of 2026-05-06. No ADR is `Proposed`, `Superseded`, or `Deprecated`. None contradict each other.
