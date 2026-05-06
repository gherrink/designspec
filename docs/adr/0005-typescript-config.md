# ADR-0005: TypeScript-based config file

**Status:** Accepted
**Date:** 2026-05-06

## Context

The configuration file is the primary user interface for `designspec`. It declares the Figma file ID, output paths, Style Dictionary integration, and the transform pipeline. The pipeline is the most complex piece — it benefits significantly from type safety and IDE autocomplete because users compose functions over a non-trivial IR.

Common config formats are: JSON, YAML, TOML, JavaScript, TypeScript.

## Options Considered

1. **JSON** — universal, declarative, dead simple. Cannot express functions, so the entire pipeline would need to be expressed as data and interpreted by us, which means inventing a DSL inside JSON.
2. **YAML** — slightly nicer for humans than JSON, same fundamental limitation regarding functions.
3. **JavaScript (`designspec.config.js`)** — supports functions, no compilation step needed. No type safety unless users opt into JSDoc.
4. **TypeScript (`designspec.config.ts`)** — supports functions, full type safety, IDE autocomplete on the IR and built-in transforms.
5. **All of the above with a precedence order** — added complexity for marginal benefit; common in tools (Vite, ESLint flat config) but not necessary for v1.

## Decision

**TypeScript only in v1**, via `designspec.config.ts` at the project root. Loaded with one of the established loaders (`jiti`, `tsx`, or Bun's native loader if running under Bun).

A `defineConfig` helper is exported from `@designspec/core` (and re-exported from `designspec` for convenience). It is the identity function but provides type inference at the call site:

```ts
import { defineConfig } from 'designspec';
import { figmaSource } from 'designspec/figma';
import { mdxEmitter } from 'designspec/mdx';

export default defineConfig({
  source: figmaSource({ /* fully typed */ }),
  emitters: [mdxEmitter({ /* fully typed */ })],
  pipeline: [],
});
```

## Consequences

### Positive

- Users compose transforms with full IDE support: autocomplete on `Ir` shape, on transform helpers, on configuration fields.
- No DSL invention. The pipeline is just code.
- Refactoring across the IR is safe because TypeScript catches mismatches.
- Aligns with established frontend-tool conventions (Vite, Vitest, Astro, Storybook all support TS configs).

### Negative

- Adds a TypeScript loader dependency. Modern loaders (`jiti`, `tsx`) are mature, so this is low risk.
- A user without TypeScript experience faces a higher initial barrier than they would with a JSON config. Mitigation: the `designspec init` scaffold is a fully working config that requires only path edits to start using.
- Locks us out of users who want a purely declarative, language-agnostic config (e.g. for cross-language pipelines). Acceptable given the target audience is frontend developers.

### Neutral

- We may add `designspec.config.js` and `designspec.config.mjs` support trivially if requested. JSON/YAML are not on the roadmap.

## References

- ADR-0004: Functional pipeline (the decision that makes TS config compelling)
- jiti: https://github.com/unjs/jiti
- tsx: https://github.com/privatenumber/tsx
