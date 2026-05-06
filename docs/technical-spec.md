# Technical Specification

This document describes how `designspec` is built. It is intended to be specific enough that a coding agent can implement against it given the backlog. Decisions explained here are summarized; rationale lives in the ADRs.

## Architecture Overview

`designspec` is split into a source-agnostic core, pluggable adapters for sources and emitters, and a CLI that wires them together.

The packages in v1:

| Package | Role | Depends on |
|---|---|---|
| `@designspec/core` | IR types, IR validators, source/emitter interfaces, pipeline runner, built-in transforms, `defineConfig` helper | (none) |
| `@designspec/figma` | Figma source adapter: REST client, extractor, normalizer | `@designspec/core` |
| `@designspec/mdx` | Component emitter: MDX serializer + file writer | `@designspec/core` |
| `@designspec/style-dictionary` | Token emitter: maps Token IR to SD source and runs SD | `@designspec/core`, `style-dictionary` |
| `designspec` | The CLI binary; loads config, orchestrates source → pipeline → emitters | all of the above |

The user installs one package: `designspec`. Their config imports `defineConfig` and the adapters they want to use; in v1 those imports are just re-exports from `designspec` so first-time users do not need to reason about the package layout.

### Conceptual flow

```mermaid
flowchart LR
    A[Figma File] --> B["@designspec/figma<br/>(SourceAdapter)"]
    B -->|Ir| C["@designspec/core<br/>Pipeline (transforms)"]
    C -->|Ir| D1["@designspec/mdx<br/>(Emitter)"]
    C -->|Ir| D2["@designspec/style-dictionary<br/>(Emitter)"]
    D1 --> E1[Component MDX Files]
    D2 --> E2[Style Dictionary Source + Output Files]
```

The orchestration — config loading, command parsing, error reporting — happens in the `designspec` CLI package. Everything else is library code, individually unit-testable, and importable in non-CLI contexts (e.g. a programmatic build script).

### Source and emitter interfaces

`@designspec/core` defines two interfaces. They are the contract between the core and the adapter packages.

```ts
// @designspec/core
export type SourceAdapter = {
  name: string;                     // for logging and config reflection
  pull: (ctx: SourceContext) => Promise<Ir>;
};

export type SourceContext = {
  log: Logger;
  cacheDir?: string;                // adapters may cache; optional
};

export type Emitter = {
  name: string;
  emit: (ir: Ir, ctx: EmitContext) => Promise<EmitResult>;
};

export type EmitContext = {
  log: Logger;
  outDir: string;                   // resolved by CLI from config
  dryRun: boolean;
};

export type EmitResult = {
  written: string[];                // file paths
  removed: string[];                // file paths cleaned up
  warnings: Warning[];
};
```

A source adapter is a factory that returns an object implementing `SourceAdapter`; the same for emitters. Adapter packages export the factory:

```ts
// @designspec/figma
export const figmaSource = (opts: FigmaSourceOptions): SourceAdapter => ({ ... });

// @designspec/mdx
export const mdxEmitter = (opts: MdxEmitterOptions): Emitter => ({ ... });

// @designspec/style-dictionary
export const styleDictionaryEmitter = (opts: SdEmitterOptions): Emitter => ({ ... });
```

## Data Flow

1. CLI loads `designspec.config.ts` and validates it (config schema lives in `@designspec/core`).
2. CLI invokes the configured source adapter's `pull()`. For v1 this is `figmaSource(...).pull()`, which fetches and normalizes the Figma file into an IR.
3. CLI runs the configured pipeline of transforms over the IR. Pipeline runner lives in `@designspec/core`.
4. CLI iterates configured emitters, calling each emitter's `emit(ir, ctx)`. In v1: `mdxEmitter` writes component MDX files; `styleDictionaryEmitter` writes SD source then runs SD.
5. CLI aggregates the per-emitter `EmitResult`s into a summary (counts, warnings, paths) and exits with a code reflecting success or partial failure.

## Intermediate Representation (IR)

The IR is the single most important contract in the system. It lives in `@designspec/core` and is the only payload exchanged between sources, the pipeline, and emitters. It is defined in TypeScript and validated at runtime with Zod (or equivalent). The schema is exported from the `@designspec/core` public API.

### Top-level shape

```ts
type Ir = {
  source: {
    fileId: string;
    fileName: string;
    fileVersion: string;       // Figma file version ID
    pulledAt: string;          // ISO timestamp
    designspecVersion: string;
  };
  tokens: TokenCollection[];
  components: Component[];
};
```

### Tokens

```ts
type TokenCollection = {
  id: string;                  // stable, derived from Figma collection key
  name: string;
  modes: TokenMode[];
  variables: TokenVariable[];
};

type TokenMode = {
  id: string;
  name: string;                // e.g. "Light", "Dark"
};

type TokenVariable = {
  id: string;
  name: string;                // dot-path normalized: "color.brand.primary"
  type: 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN';
  values: Record<string /* modeId */, TokenValue>;
  description?: string;
};

type TokenValue =
  | { kind: 'literal'; value: string | number | boolean }
  | { kind: 'alias'; ref: string /* TokenVariable.id */ };
```

### Components

```ts
type Component = {
  id: string;                  // stable, derived from Figma component key
  name: string;                // normalized PascalCase
  description?: string;        // verbatim from Figma component description
  source: {
    figmaKey: string;
    figmaName: string;         // original Figma name before normalization
    nodeId: string;
  };
  props: Prop[];
  slots: Slot[];
  tokensUsed: TokenReference[];
  variants: VariantMatrix | null;
  notes: string[];             // accumulated by transforms (e.g. lint warnings)
};

type Prop =
  | { kind: 'variant'; name: string; values: string[]; default?: string }
  | { kind: 'boolean'; name: string; default: boolean }
  | { kind: 'text'; name: string; default?: string }
  | { kind: 'instanceSwap'; name: string; allowedComponents: string[] /* IDs */ };

type Slot = {
  name: string;                      // from the SLOT property name
  description?: string;              // from the SLOT property description (Figma supports this on slots only)
  preferredComponents: string[];     // resolved IR IDs from Figma's preferredValues
  hasDefaultContent: boolean;        // whether the slot ships with default content in Figma
};

type TokenReference = {
  property: string;            // e.g. "background", "padding.x", "typography.heading"
  tokenId: string;
};

type VariantMatrix = {
  axes: { name: string; values: string[] }[];
  // Entries are sparse: only present when distinct from the default
  entries: Record<string /* "size=md,tone=primary" */, Partial<Component>>;
};
```

The IR is **not** trying to capture everything in Figma. It captures what the spec needs. Information not represented in the IR is, by design, lost.

## Token Pipeline

Token-side responsibility is split: `@designspec/figma` produces the Token IR; `@designspec/style-dictionary` consumes it.

In `@designspec/figma`:

1. Fetch all variable collections via `GET /v1/files/:file_key/variables/local`.
2. Map each collection, mode, and variable to the IR token types above.
3. Resolve alias references to internal IR IDs.

The pipeline (in `@designspec/core`) then applies user transforms (filter, rename) over the Token IR.

In `@designspec/style-dictionary`:

4. Map filtered Token IR to Style Dictionary source JSON: one file per collection, with mode handling per Style Dictionary's documented patterns.
5. Invoke Style Dictionary programmatically with the user's SD config (or a default if none).

The default SD config emits CSS custom properties. Users with different needs replace the SD config; we do not try to expose every SD feature through our config.

## Component Pipeline

Component-side responsibility is split: `@designspec/figma` produces the Component IR; `@designspec/mdx` consumes it.

In `@designspec/figma`:

1. Walk the Figma document tree to find all `COMPONENT` and `COMPONENT_SET` nodes.
2. For each component set: read variant property definitions; for each component within: read property values.
3. For each component (or component set as a single parametric component): read fills, strokes, effects, and typography. Detect token references where Figma reports an explicit variable binding.
4. Read component properties from `componentPropertyDefinitions`, mapping by `type`: `BOOLEAN`/`TEXT`/`INSTANCE_SWAP` become `Prop`s; `VARIANT` feeds the `VariantMatrix`; `SLOT` becomes a `Slot` (see "Slot extraction" below).
5. Read the component description (Figma's "description" field on the component) and store it verbatim.
6. Run transforms (in `@designspec/core`).
7. `@designspec/mdx` emits one MDX file per top-level component (not per variant).

### Slot extraction

Figma's native Slots feature (open beta) exposes slots as a component property type. Each slot property in `componentPropertyDefinitions` with `type: 'SLOT'` becomes one `Slot` in the IR:

- The property name is the slot name (sanitized; trailing `#0:N` identifiers are stripped).
- The slot's `description`, when set in Figma, populates `Slot.description`.
- The slot's `preferredValues` populate `preferredComponents` (resolved to IR component IDs where the referenced component is also in scope; references to out-of-scope components are dropped with a warning).
- `hasDefaultContent` is `true` when the slot's `SlotNode` in the main component contains any children at extraction time.

We do **not** infer slots from auto-layout structure or naming conventions. If a designer hasn't migrated to native slots, the resulting spec lists no slots; the `validate` command reports likely-slot candidates as warnings to nudge migration. This is a deliberate v1 simplification — heuristic inference produced unreliable output and pushed complexity onto users to clean up via transforms; native slots solve the problem upstream.

## MDX Output Format

Each component is emitted to `<componentsOutDir>/<kebab-name>.mdx`. The file has two parts: frontmatter (YAML) and body (Markdown + MDX).

### Frontmatter schema

```yaml
---
designspec:
  schemaVersion: 1
  generatedAt: 2026-05-06T12:00:00Z
  source:
    fileId: abc123
    fileVersion: 9876
    nodeId: "123:456"
component:
  name: Button
  variants:
    - name: tone
      values: [primary, secondary, danger]
      default: primary
    - name: size
      values: [sm, md, lg]
      default: md
  props:
    - name: disabled
      kind: boolean
      default: false
    - name: leadingIcon
      kind: instanceSwap
      allowedComponents: [Icon]
  slots:
    - name: label
      preferredComponents: []
      hasDefaultContent: false
    - name: leadingIcon
      description: Optional icon shown before the label.
      preferredComponents: [Icon]
      hasDefaultContent: false
  tokensUsed:
    - property: background
      tokenId: color.brand.primary
    - property: paddingX
      tokenId: spacing.md
---
```

### Body

The body contains:

1. The verbatim Figma component description (designer-authored prose).
2. A generated `## Reference` section with: variants table, props table, slots table, tokens table.
3. Optional sections added by transforms (e.g. `## Accessibility notes` injected by an `annotate` transform).

The body's generated portion is delimited by `<!-- designspec:reference:start -->` and `<!-- designspec:reference:end -->` so users can add their own prose around it without losing it on regeneration.

### Stability rules

- Keys in YAML are sorted alphabetically except for the explicit ordering above.
- Arrays are sorted by `name` where applicable; variant value order preserves Figma's order.
- Timestamps are not used for diffing — only `fileVersion` should change between runs against an unchanged file. (Optionally: omit `generatedAt` from frontmatter and put it in a sidecar log instead.)

## Transforms

A transform is a pure function:

```ts
type Transform = (ir: Ir, ctx: TransformContext) => Ir;

type TransformContext = {
  config: ResolvedConfig;
  warn: (message: string, target?: { componentId?: string; tokenId?: string }) => void;
};
```

Built-in transforms in v1:

- `filter({ components?: (c: Component) => boolean; tokens?: (t: TokenVariable) => boolean })`
- `rename({ components?: (name: string) => string; tokens?: (path: string) => string })`
- `groupVariants(opts)` — collapses Figma variant components into a single parametric Component (this is also part of the default normalizer; the transform is for custom regrouping).
- `annotate({ components: Record<string, { description?: string; slotHints?: Record<string, string> }> })`

Users add their own transforms in the config. Transforms run in order; each receives the output of the previous.

## Configuration File

`designspec.config.ts` at the project root.

```ts
import { defineConfig, transforms } from 'designspec';
import { figmaSource } from 'designspec/figma';
import { mdxEmitter } from 'designspec/mdx';
import { styleDictionaryEmitter } from 'designspec/style-dictionary';

export default defineConfig({
  source: figmaSource({
    fileId: process.env.FIGMA_FILE_ID!,
    token: process.env.FIGMA_TOKEN!,
  }),
  emitters: [
    mdxEmitter({
      outDir: 'specs/components',
    }),
    styleDictionaryEmitter({
      sourceDir: 'tokens/source',
      sdConfig: './style-dictionary.config.cjs',
    }),
  ],
  pipeline: [
    transforms.filter({
      components: (c) => !c.source.figmaName.startsWith('_'),
    }),
    transforms.rename({
      components: (n) => n.replace(/^Btn\//, 'Button'),
    }),
    transforms.annotate({
      components: {
        Button: {
          slotHints: { label: 'Use Title Case for button labels.' },
        },
      },
    }),
  ],
});
```

`defineConfig` is an identity function used purely for type inference. It lives in `@designspec/core` and is re-exported from `designspec` so users do not have to install or import core directly.

The CLI re-exports the v1-bundled adapters under subpaths (`designspec/figma`, `designspec/mdx`, `designspec/style-dictionary`) so a typical user installs a single package. Power users who want to author a custom CLI or use the libraries programmatically can install `@designspec/core` and the adapter packages directly.

## CLI Surface

Library: `commander` (mature, low-magic). Output formatting via `chalk` and `ora`.

```
designspec init
designspec pull [--dry-run]
designspec pull tokens [--dry-run]
designspec pull components [--dry-run]
designspec validate
designspec --help
designspec --version
```

`init` writes a default `designspec.config.ts` and an example agent prompt (`AGENT.md`) to the project root. It does not overwrite existing files; it warns and exits non-zero.

`pull` performs both token and component pulls. Failure of one does not silently skip the other; both run, and the exit code reflects whether any failed.

`validate` performs the same Figma fetch as `pull` but writes nothing. It reports issues in a structured format suitable for both human and machine consumption (text by default, `--json` flag for machine).

## Error Handling

- Auth failures: clear message naming the env var that was missing or invalid. Exit code 2.
- Figma API errors: surface the status code and Figma's error body. Exit code 3.
- Rate limit (429): exponential backoff with jitter, up to 3 retries. After that, exit code 4 with retry guidance.
- Config errors: schema validation messages with the path to the offending field. Exit code 5.
- IR / transform errors: include the transform name and the IR target (component or token ID). Exit code 6.
- Emitter errors (filesystem, MDX serialization): include the target path. Exit code 7.

Generic exit code 1 is reserved for unexpected internal errors.

## Project Structure

```
designspec/
├── packages/
│   ├── core/                      # @designspec/core
│   │   ├── src/
│   │   │   ├── ir/                # IR types + Zod schemas + helpers
│   │   │   ├── interfaces/        # SourceAdapter, Emitter, Logger, contexts
│   │   │   ├── pipeline/          # runner + Transform type
│   │   │   ├── transforms/        # built-in transforms
│   │   │   ├── config/            # Config types + defineConfig
│   │   │   └── index.ts
│   │   ├── tests/
│   │   └── package.json
│   ├── figma/                     # @designspec/figma
│   │   ├── src/
│   │   │   ├── client/            # REST client
│   │   │   ├── extractor/
│   │   │   ├── normalizer/        # → Token IR + Component IR
│   │   │   └── index.ts           # exports figmaSource()
│   │   ├── tests/
│   │   │   └── fixtures/          # captured Figma API responses
│   │   └── package.json
│   ├── mdx/                       # @designspec/mdx
│   │   ├── src/
│   │   │   ├── frontmatter/
│   │   │   ├── body/
│   │   │   ├── writer/
│   │   │   └── index.ts           # exports mdxEmitter()
│   │   ├── tests/
│   │   └── package.json
│   ├── style-dictionary/          # @designspec/style-dictionary
│   │   ├── src/
│   │   │   ├── source-builder/    # Token IR → SD source JSON
│   │   │   ├── runner/            # invokes SD
│   │   │   └── index.ts           # exports styleDictionaryEmitter()
│   │   ├── tests/
│   │   └── package.json
│   └── cli/                       # `designspec` (the binary)
│       ├── src/
│       │   ├── cli/               # command definitions
│       │   ├── config-loader/
│       │   └── index.ts           # re-exports for config authors
│       ├── bin/
│       │   └── designspec.mjs
│       ├── tests/
│       └── package.json
├── examples/
│   └── basic/                     # the end-to-end example project
├── docs/
└── README.md
```

The `cli` package is published as `designspec` (no scope) for the user-facing install. Internal packages use the `@designspec/*` scope.

### Inter-package dependencies

- `@designspec/figma` depends on `@designspec/core` (peer + dev dep, runtime via cli bundle).
- `@designspec/mdx` depends on `@designspec/core` (same).
- `@designspec/style-dictionary` depends on `@designspec/core` (same) and `style-dictionary` (runtime).
- `designspec` depends on all four as runtime deps and re-exports their public APIs under subpath exports.

Cycles are forbidden. Core never imports from any other internal package.

## Testing Strategy

- **Unit tests** for normalizers, transforms, emitters, against captured Figma API fixtures.
- **Snapshot tests** for MDX output. Fixtures stored alongside tests; reviewer scrutinizes any snapshot changes.
- **Integration tests** that run the full pipeline against a small fixture file.
- **No live Figma API tests in CI.** A separate manual `pnpm test:live` target hits a known Figma file with credentials available locally.
- Test framework: Vitest.

## Build & Release

- Build: `tsup` per package to ESM + CJS + `.d.ts`.
- Release: `changesets` for versioning and changelog. Packages are released together at the same version in v1 (synchronized). Independent versioning is a candidate for later if release cadence diverges.
- Distribution: npm. The `designspec` package is the user-facing install; `@designspec/*` packages are published in parallel for users who want them directly.
- Node version: support active LTS only (currently Node 20+).

## Change Manifest

After every successful `pull`, the CLI writes `.designspec/last-pull.json` at the project root summarizing what changed across all emitters. Two consumers benefit:

- **Developers** scan it (or its stdout summary) to see what shifted before reviewing diffs.
- **AI coding agents** read it to know which components and tokens need updates in code.

Schema:

```json
{
  "designspec": {
    "schemaVersion": 1,
    "pulledAt": "2026-05-06T12:00:00Z",
    "source": {
      "name": "figma",
      "fileId": "abc123",
      "fileVersion": "9876"
    }
  },
  "components": {
    "added": ["Toast"],
    "modified": ["Button", "Card"],
    "removed": ["LegacyAlert"]
  },
  "tokens": {
    "added": ["color.brand.accent"],
    "modified": ["spacing.md"],
    "removed": ["color.brand.legacy"]
  },
  "warnings": [
    { "severity": "warn", "target": "Card", "message": "Slot 'header' has no preferred components" }
  ]
}
```

The manifest overwrites on each run; git provides historical record. The `.designspec/` directory should be committed (so agents working from a fresh clone can read the latest manifest) but only `last-pull.json` lives in it for v1.

## Open Technical Questions

1. ~~Slot inference is the most uncertain part.~~ **Resolved:** v1 reads native Figma Slot properties from `componentPropertyDefinitions` instead of inferring. No heuristics. See "Slot extraction" above.
2. ~~How aggressively should the normalizer detect token references on properties Figma doesn't natively bind?~~ **Resolved:** explicit `boundVariables` only, strict matching, no value-based inference. Inference is available later as the opt-in `transforms.inferTokens()` if real users need it.
3. How should we handle Figma component sets that are not consistent across variants (e.g. one variant has an extra slot)? Default: emit the union and mark inconsistent slots in `notes`.
4. Should `pull` write to a temp location and atomically swap? Probably yes for v1.1; v1 can write directly and rely on the user having clean Git state.
5. Should the IR include the original Figma node ID per slot for deep-linking back to Figma? Useful for `validate` output but adds noise. Default: yes, hidden behind a frontmatter `designspec.debug` field that can be omitted.
