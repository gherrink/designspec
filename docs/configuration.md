# Configuration

`designspec.config.ts` declares your source adapter, transform pipeline, and emitters. The CLI (`designspec init`) scaffolds a working template; this document is the field-by-field reference for the values you can put in it.

> **Configuration surface recorded in [ADR-0005](./adr/0005-typescript-config.md) (TypeScript-only config; no JSON/YAML in v1), [ADR-0004](./adr/0004-functional-pipeline.md) (functional pipeline; no plugin system in v1), and [ADR-0009](./adr/0009-figma-plugin-and-source-artifacts.md) (per-artifact source resolution; on-disk artifact model).** This document is the canonical implementer reference; the ADRs carry the rationale.

## The scaffolded template

The example below is the literal file that `designspec init` writes — re-read it whenever this document feels abstract.

```ts
import { defineConfig, transforms } from 'designspec'
import { figmaSource } from 'designspec/figma'
import { mdxEmitter } from 'designspec/mdx'
import { styleDictionaryEmitter } from 'designspec/style-dictionary'

export default defineConfig({
  source: figmaSource({
    fileId: '<resolved-file-id>',
    source: {
      file: 'rest',
      variables: 'rest',
    },
  }),
  pipeline: [
    // Add transforms here. Built-ins available via the imported `transforms`:
    //   transforms.filter({ components: c => c.name !== 'Internal/Wip' }),
    //   transforms.rename({ tokens: t => t.replace(/^color\./, 'colors.') }),
    //   transforms.groupVariants({}),
    //   transforms.annotate({ components: { Button: { description: 'Primary action.' } } }),
  ],
  emitters: [
    mdxEmitter({}),
    styleDictionaryEmitter({
      sdConfig: './style-dictionary.config.cjs',
    }),
  ],
  outDir: './.designspec',
})
```

`<resolved-file-id>` is the bare Figma file id `designspec init` writes in place of the placeholder — either from the interactive prompt or from `--file-id <id|url>`. The two `'rest'` strings under `source` are likewise driven by the answers to the `init` questions (see [`## The init flow`](#the-init-flow) below).

## `defineConfig`

`defineConfig` is exported from `designspec` (and re-exported from `@designspec/core`).

- **Signature.** `defineConfig(config: Config): Config` — identity helper for type-inference at the call site. There is no runtime behavior; the function returns its argument unchanged.
- **Argument.** A single positional `Config` object whose shape is documented in the sections below (`source`, `pipeline`, `emitters`, `outDir`).
- **Why use it.** Calling `defineConfig({ … })` instead of `export default { … } satisfies Config` gives users autocomplete and inline errors on the IR types, the four built-in transforms, and every factory's option object — without a `satisfies` annotation at the call site.

## Source

The `source` field accepts the return value of a source-adapter factory. For v1 there is one adapter: `figmaSource()` from `designspec/figma`.

```ts
import { figmaSource } from 'designspec/figma'

source: figmaSource({
  fileId: '<bare-figma-id>',
  source: {
    file: 'rest',
    variables: 'plugin',
  },
}),
```

- **`fileId`** (required) — Figma file id. Accepts a bare id or a full Figma URL; `designspec init` resolves URLs to bare ids before writing the config (see [quick-260513-l2q](../.planning/quick/260513-l2q-cli-init-should-ask-for-the-figma-file-i/260513-l2q-SUMMARY.md) for the resolution rule). The id is **not** a secret — it is interpolated into the scaffolded TypeScript file as a single-quoted literal.
- **`source.file`** — `'rest'` (default) or `'plugin'` (Phase 8.1, [ADR-0009](./adr/0009-figma-plugin-and-source-artifacts.md)). Selects whether the component / node tree comes from the Figma REST API (`GET /v1/files/:id`) or from the on-disk artifact `.designspec/figma/file.json` written by `@designspec/figma-plugin`.
- **`source.variables`** — `'rest'` or `'plugin'`. Selects whether design tokens come from the Figma REST API (`GET /v1/files/:id/variables/local`, which is **Enterprise-plan-only**) or from `.designspec/figma/variables.json` written by the plugin. For the typical non-Enterprise case, this is `'plugin'`.

`FIGMA_TOKEN` is read from the environment; it is never written to disk and never appears in log metadata (REQ-constraints). It is the Figma personal access token the REST client authenticates with — set it once in your shell (or your CI secrets store); never paste it into `designspec.config.ts`.

For the plugin-side artifact production flow, see [`packages/figma-plugin/README.md`](../packages/figma-plugin/README.md).

## Pipeline

`pipeline` is a `Transform[]` — an ordered array of transform functions applied to the IR after the source adapter produces it and before the emitters consume it.

```ts
type Transform = (ir: Ir, ctx: TransformContext) => Ir
```

Each transform is pure and synchronous: it receives the IR, returns a new IR, and the runner threads each transform's output into the next. The order in your `pipeline` array is the execution order.

Four built-ins are exported from `designspec`'s `transforms` namespace:

- `transforms.filter({ components?, tokens? })`
- `transforms.rename({ components?, tokens? })`
- `transforms.groupVariants(opts)`
- `transforms.annotate({ components })`

This document owns the **shape** of `pipeline: Transform[]`. For the contract, the four built-in signatures, worked examples, and authoring your own transforms, see [`docs/transforms.md`](./transforms.md).

## Emitters

`emitters` is an `Emitter[]` — an ordered array of emitter factories. v1 ships two:

- **`mdxEmitter(options?)`** from `designspec/mdx`. Writes one MDX file per top-level component under `<outDir>/specs/<kebab-name>.mdx`. v1 has no required options; the empty-object form `mdxEmitter({})` in the scaffolded template is the canonical call.

- **`styleDictionaryEmitter({ sdConfig })`** from `designspec/style-dictionary`. Writes Style Dictionary source JSON under `<outDir>/tokens/source/**/*.json`, then runs Style Dictionary against the user-supplied SD config file. `sdConfig` defaults to `'./style-dictionary.config.cjs'`.

  Per [ADR-0001](./adr/0001-style-dictionary-for-tokens.md), there is **no runtime fallback**: the SD config file at `sdConfig` MUST exist on disk; the emitter does NOT auto-generate one. The `designspec init` scaffolder writes a template `style-dictionary.config.cjs` for you — that is a one-time scaffold step, not a runtime fallback. If the file is missing at `pull` time, the emitter exits with `SdConfigMissingError` (exit code 7).

Emitters run sequentially under partial-failure semantics — if one emitter throws, the others still run, and the exit code reflects the highest-priority error category. For the full exit-code matrix, see [`packages/cli/README.md#designspec-pull`](../packages/cli/README.md#designspec-pull).
