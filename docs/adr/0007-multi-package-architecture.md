# ADR-0007: Multi-package architecture from day one

**Status:** Accepted
**Date:** 2026-05-06

## Context

`designspec` could be a single npm package with internal modules, or a multi-package monorepo with a clear public boundary between core, sources, and emitters. The choice affects:

- How easy it is to add new sources (Sketch, Penpot, Tokens Studio JSON) and new emitters (JSON, JSX, framework-specific) later.
- The user's install experience and the cognitive load of understanding the project's surface.
- Internal architecture discipline: a single package makes it easy to leak details across module boundaries; separate packages enforce real boundaries.
- Release complexity, build complexity, and contributor onboarding.

The user explicitly asked for a multi-package layout from day one.

## Options Considered

1. **Single package (`designspec`).** Everything in one publishable unit. Internal folders mirror the conceptual split. Simplest to set up. Refactoring to multi-package later is a breaking change.
2. **Three packages: `core`, `cli`, `figma`.** Captures the source/host split. Treats emitters (MDX, Style Dictionary) as part of `core`, which is fine until a second emitter or alternative output format is introduced.
3. **Five packages: `core`, `figma`, `mdx`, `style-dictionary`, `cli`.** Treats sources and emitters symmetrically. Each adapter is its own package implementing an interface from `core`. The CLI bundles the v1 defaults.
4. **Many packages with finer splits.** E.g. separate IR types from runtime helpers, separate Figma client from Figma extractor. Premature.

## Decision

**Option 3: five packages.**

| Package | Role |
|---|---|
| `@designspec/core` | IR, interfaces (`SourceAdapter`, `Emitter`), pipeline runner, built-in transforms, `defineConfig` |
| `@designspec/figma` | Figma source adapter |
| `@designspec/mdx` | MDX component emitter |
| `@designspec/style-dictionary` | Style Dictionary token emitter (wraps `style-dictionary`) |
| `designspec` | CLI binary; bundles the four above; re-exports their public APIs under subpath exports for config authors |

Single-install user experience preserved: `pnpm add -D designspec` and the user gets everything they need for v1.

## Consequences

### Positive

- Adding a new source ("`@designspec/sketch`") or emitter ("`@designspec/json-emitter`") is an additive, non-breaking change. The interfaces are stable from v1.
- Boundaries between concerns are enforced by the package layout: `@designspec/core` cannot accidentally take a dependency on Figma; the MDX emitter cannot reach into Figma internals.
- Each package has its own test suite, dependency tree, and release notes. Easier to reason about what changed.
- Users who want to drive the libraries from a custom CLI or build script install only what they need.
- Onboarding of contributors is easier: a contributor working on Figma support never needs to understand MDX serialization.

### Negative

- More boilerplate per package (tsconfig, build script, package.json fields).
- Cross-package refactoring is more work than within a single package.
- Synchronized releases (decision made for v1) mean every package version-bumps together even when nothing changed in some of them. Acceptable until release cadence diverges.
- Subpath exports (`designspec/figma`, `designspec/mdx`, `designspec/style-dictionary`) need correct `exports` field configuration in the CLI package; small but real footgun.

### Neutral

- We commit to maintaining the `SourceAdapter` and `Emitter` interfaces under semver from v1. Breaking these is a major-version change for the entire ecosystem.

## Alternatives revisited

If the marginal complexity of five packages proves to be a problem during v1 implementation, the fallback is to merge `mdx` and `style-dictionary` into `core`. This is a small refactor and would be done with a new ADR superseding this one. The Figma adapter stays separate regardless, because that boundary is the most likely to be replicated.

## References

- ADR-0001: Wrap Style Dictionary for token output (now positions SD as one emitter)
- ADR-0004: Functional pipeline (the design of the user-extensible part)
- Technical spec: Architecture overview and Project structure sections
