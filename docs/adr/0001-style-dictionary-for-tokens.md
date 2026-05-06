# ADR-0001: Wrap Style Dictionary for token output

**Status:** Accepted
**Date:** 2026-05-06

## Context

`designspec` needs to convert design tokens extracted from Figma Variables into platform-specific outputs (CSS custom properties, Tailwind config, JS modules, iOS/Android resources, etc.) at the user's discretion. Each project has different platform targets, naming conventions, and transformation needs.

We could either build the token transformation layer ourselves or wrap an existing solution.

## Options Considered

1. **Build a custom token transformation layer.** Full control over every detail, no external dependency, fits the IR cleanly.
2. **Wrap [Style Dictionary](https://styledictionary.com/).** Mature, widely adopted, has a documented transform/format/filter architecture, broad platform support, active maintenance by Amazon.
3. **Wrap [Tokens Studio's `sd-transforms`](https://github.com/tokens-studio/sd-transforms).** Specialized for Tokens Studio output; would couple us to their ecosystem.
4. **Emit raw tokens and let the user run any tool of their choice.** Minimal, but offloads the entire problem.

## Decision

Wrap **Style Dictionary** in a dedicated package, `@designspec/style-dictionary`, that implements the `Emitter` interface defined in `@designspec/core`. The CLI (`designspec`) bundles this emitter as a default in v1.

The emitter consumes the Token portion of the IR, maps it to Style Dictionary–compatible source JSON, and invokes Style Dictionary programmatically using the user's SD config. The user's SD config is always a real file on disk: `designspec init` scaffolds `style-dictionary.config.cjs` with sensible defaults (CSS custom properties output) which the user owns and edits freely thereafter. There is no in-package runtime fallback — if the configured SD config path is missing at pull time, the CLI errors out (see PRD Resolved Decision #3). Users with existing SD setups point `designspec` at their config file and get their existing outputs.

This keeps SD as one emitter among potentially many: future emitters could target Tokens Studio, raw CSS without SD, JS modules, or platform-specific formats without going through SD at all.

## Consequences

### Positive

- We avoid weeks of work reinventing transforms, formats, and platform outputs.
- Users with existing Style Dictionary investments benefit immediately.
- Style Dictionary's documentation, ecosystem, and Stack Overflow presence become assets for our users.
- We stay focused on the genuinely novel part of the project (component specs).

### Negative

- We inherit Style Dictionary's API surface and its quirks.
- Style Dictionary is a Node.js dependency; we cannot rewrite the CLI in Go or Rust later without losing this integration or maintaining a separate token path.
- If Style Dictionary takes a direction we dislike, we are forced into an awkward fork or migration.
- Some users will want to plug in alternatives (Tokens Studio's pipeline, custom tooling). v1 does not support this; revisit if demand emerges.

### Neutral

- Our token IR must be designed to map cleanly to SD source format. This is straightforward in practice.

## References

- ADR-0007: Multi-package architecture (which positions SD as one emitter)
- Style Dictionary documentation: https://styledictionary.com/
- Figma Variables API: https://www.figma.com/developers/api#variables
