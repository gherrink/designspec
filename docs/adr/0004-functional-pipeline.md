# ADR-0004: Functional pipeline; no plugin system in v1

**Status:** Accepted
**Date:** 2026-05-06

## Context

The pipeline is the user-extensible part of `designspec`. Users will need to filter components, rename them, group variants, attach annotations, and otherwise customize how the IR flows from Figma to disk.

The two natural approaches are:

1. **A plugin system.** Users install plugins (npm packages), register them in config, plugins receive lifecycle hooks. Examples: ESLint, PostCSS, Babel.
2. **A functional pipeline.** The user's config exports an array of pure functions over the IR. Built-in transforms are provided as helpers; custom transforms are just functions. Example: Style Dictionary's transforms, RxJS operators.

## Options Considered

1. Full plugin architecture from day one (lifecycle hooks, plugin discovery, plugin metadata).
2. Functional pipeline only.
3. Functional pipeline with the option to add a plugin layer later if demand emerges.

## Decision

**Functional pipeline, no plugin system in v1.** Transforms are TypeScript functions of type `(ir: Ir, ctx: TransformContext) => Ir`. Users compose them in an array in `designspec.config.ts`.

Built-in transforms (`filter`, `rename`, `groupVariants`, `annotate`) are exported from the package as helpers. Users can write their own transforms inline in the config or import them from local files.

Distribution of community transforms is left to npm: anyone can publish `designspec-transform-x` and users `import` it like any other module.

## Consequences

### Positive

- The mental model fits in one sentence: a transform is a function `Ir → Ir`.
- No plugin loader, no discovery mechanism, no version compatibility matrix, no plugin metadata schema.
- Custom transforms are normal TypeScript with full type safety and IDE support.
- Testing transforms is trivial: call the function with an IR fixture, assert on the output.
- Distribution still works via npm; we just don't pretend to own the namespace.

### Negative

- No way to enforce contracts on third-party transforms beyond TypeScript types.
- Users with very complex needs (e.g. transforms that need lifecycle awareness, async I/O during transformation) will hit limits.
- We give up the marketing benefit of a "plugin ecosystem" page.

### Neutral

- Async transforms are not supported in v1. If a transform needs to make a network call (e.g. enrich components with data from Notion), it must be done outside the pipeline. We may add async support in v1.x if the need emerges; the IR contract does not preclude it.

## References

- ADR-0005: TypeScript-based config file (which makes the functional pipeline practical to author)
- Style Dictionary's transforms as design influence: https://styledictionary.com/reference/hooks/transforms/
