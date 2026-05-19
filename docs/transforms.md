# Writing transforms

Transforms are the user-extension point of the designspec pipeline. Each transform is a pure function over the IR; the runner threads each transform's output into the next. Use them to filter components, rename tokens, group variants differently, or attach hand-authored annotations.

> **Pipeline shape recorded in [ADR-0004](./adr/0004-functional-pipeline.md) (Functional pipeline; no plugin system in v1).** Transforms are plain functions composed in a `pipeline: Transform[]` array. There is no plugin lifecycle, no priority/ordering metadata, no transform registration. This document is the canonical implementer reference; the ADR carries the rationale.

## The contract

```ts
type Transform = (ir: Ir, ctx: TransformContext) => Ir

interface TransformContext {
  config: ResolvedConfig
  report: (issue: Omit<Issue, 'source'>) => void
  log: Logger
}
```

The convenience helpers `warn(msg, loc?)` / `error(msg, loc?)` / `info(msg, loc?)` are exported from `@designspec/core` alongside the `Issue` type. Each returns an `Omit<Issue, 'source'>` ready to hand to `ctx.report(...)`; the pipeline runner stamps `source: 'transform'` for you.

A transform takes an `Ir` (the in-memory intermediate representation) and a `TransformContext` (the resolved config plus an issue reporter), and returns a new `Ir`. The runner applies each transform in order; the output of transform N is the input to transform N+1.

The v1 constraints on every transform:

- **Pure.** Same input → same output. No reading from disk, no network, no shared mutable state. A transform is a pure function over the IR.
- **Synchronous.** A transform returns `Ir`, not `Promise<Ir>`. Async transforms are V2 (see [`## Async transforms`](#async-transforms) below).
- **No direct console / log side-effects.** Use `ctx.report(...)` with `warn(...)` / `error(...)` / `info(...)` from `@designspec/core` for diagnostic surfaces consumers can act on — the CLI's structured output and the change manifest both read from the issue stream, not from stdout. For per-run debug / trace output use `ctx.log` (the `Logger` field on `TransformContext`) — the implementation is supplied by the CLI (the structured logger is the v1 default). Direct `console.log` is forbidden: it bypasses the project's structured-log channel and won't appear in `validate` output.
- **No FS or network.** If your transform needs data from disk or an API, resolve it in the config module scope before `defineConfig(...)` runs and close over it.

The "pure function over the IR" framing is load-bearing: it is what lets `designspec` test transforms in isolation, run them in any order the user composes, and keep `pull` deterministic across runs.

## Built-in transforms

The `transforms` namespace exported from `designspec` (and re-exported from `@designspec/core`) provides four ready-to-use transforms. Each is a pure function returning a `Transform`.

### `filter`

```ts
filter(opts: {
  components?: (c: Component) => boolean
  tokens?: (t: TokenVariable) => boolean
}): Transform
```

Example (from the scaffolded `designspec.config.ts` template):

```ts
transforms.filter({ components: (c) => c.name !== 'Internal/Wip' }),
```

**When to use:** drop components or tokens from the IR before downstream transforms or emitters see them. Common cases: skip work-in-progress components, exclude internal scaffolding, narrow the spec set for a doc preview. `filter` also cleans up IR-internal references on the surviving components — dropped names disappear from `Prop.allowedComponents` and `Slot.preferredComponents`, and `tokensUsed[]` entries pointing at dropped tokens are removed. Each cleanup raises an `info` issue so `validate` can surface it.

### `rename`

```ts
rename(opts: {
  components?: (name: string) => string
  tokens?: (path: string) => string
}): Transform
```

Example (from the template):

```ts
transforms.rename({ tokens: (t) => t.replace(/^color\./, 'colors.') }),
```

**When to use:** translate naming conventions between Figma and your codebase. Common cases: prefix changes (`Btn/` → `Button`), casing changes, namespace normalization on the token dot-paths. References to renamed components in `Prop.allowedComponents` / `Slot.preferredComponents` and references to renamed tokens in `tokensUsed[].tokenName` are rewritten in the same pass. Two distinct old names collapsing to the same new name raises a `warn` — collisions belong in the mapper, not in last-writer-wins behavior.

### `groupVariants`

```ts
groupVariants(opts: {
  match: (c: Component) => boolean
  into: {
    name: string
    axes: Array<{
      name: string
      axisKey: string
      valueFromName: (c: Component) => string
      defaultValue?: string
    }>
  }
}): Transform
```

The template ships a commented-out placeholder because the default normalizer already handles native Figma component sets:

```ts
// transforms.groupVariants({}),
```

That commented-out form is intentionally a **non-runnable placeholder** — `groupVariants({})` is not a valid call because the `match` predicate and the `into.axes` array are required (see the signature above). If you uncomment it without filling in the options the call will fail TypeScript with `Property 'match' is missing in type '{}'`. Replace it with the realistic call form below — supply `match` (which loose components belong in the merged set), `into.name` (the merged component name), and one or more axes describing how to derive each axis's value from a member component:

```ts
transforms.groupVariants({
  match: (c) => /^Button(?:Primary|Secondary)$/.test(c.name),
  into: {
    name: 'Button',
    axes: [{
      name: 'variant',
      axisKey: 'Variant',
      valueFromName: (c) => c.name.replace(/^Button/, '').toLowerCase(),
    }],
  },
}),
```

**Note:** `groupVariants` also runs implicitly inside the default Figma normalizer (`@designspec/figma`); the standalone transform exists for custom regrouping when the default axis selection doesn't fit your component model. When fewer than two components match, `groupVariants` returns the input IR unchanged and reports an `info` issue.

**When to use:** re-group variant cells by a different axis, or apply custom dedup/merge logic to variants the default normalizer didn't handle.

### `annotate`

```ts
annotate(opts: {
  components: Record<string, {
    description?: string
    slotHints?: Record<string, string>
  }>
}): Transform
```

Example (from the template):

```ts
transforms.annotate({
  components: {
    Button: { description: 'Primary action.' },
  },
}),
```

**When to use:** attach prose annotations (descriptions, slot hints) that Figma doesn't carry. Common cases: components whose Figma description is empty or wrong-language, components needing developer-facing slot guidance. `description` overrides the verbatim Figma description on the named component; `slotHints` entries are appended to `Component.notes[]` formatted as `"<slotName>: <hint>"`. Keys that don't match any component raise an `info` issue per unmatched key.

## Authoring your own transform

Most transforms in practice are inline arrow functions in `designspec.config.ts`. Reach for a named export only when you want to test or reuse the transform across configs.

```ts
// Skip components prefixed with "_" or "." — treat them as Figma-internal scaffolding.
transforms.filter({
  components: (c) => !/^[._]/.test(c.source.figmaName),
}),
```

The inline comment explains intent; the regex predicate explains the mechanic. Note the access pattern: `c.source.figmaName` reads the original Figma name BEFORE any `rename` transform earlier in the pipeline has run. Use `c.name` if you want post-rename matching.

For anything more involved, write a named `Transform` and pass it into `pipeline` by reference. The `Transform` type is exported from `@designspec/core`:

```ts
import type { Transform } from '@designspec/core'

/**
 * Re-tag any component whose name starts with `Legacy/` with a deprecation note.
 * Pure function; no I/O.
 */
const markLegacyDeprecated: Transform = (ir, ctx) => ({
  ...ir,
  components: ir.components.map((c) =>
    c.name.startsWith('Legacy/')
      ? { ...c, description: `[DEPRECATED] ${c.description ?? ''}`.trim() }
      : c,
  ),
})

// Then in defineConfig:
//   pipeline: [markLegacyDeprecated, transforms.filter({ /* ... */ })]
```

Checklist before adding a transform to your `pipeline` array:

- **Pure?** No `await`, no `fs.*`, no `fetch`, no module-level state that mutates per call.
- **Returns `Ir`?** Construct a new object — do not mutate `ir` in place. Use spread or `structuredClone` for deep updates. The IR helpers `mapComponents` / `mapTokens` exported from `@designspec/core` preserve structural sharing for you.
- **Reports issues via `ctx`?** Build the issue with `warn(msg, loc?)` for soft problems, `error(msg, loc?)` for hard ones, `info(msg, loc?)` for diagnostics (all from `@designspec/core`), then hand the result to `ctx.report(...)`. Never `console.log`.

## Async transforms

Async transforms (`(ir, ctx) => Promise<Ir>`) are **V2-async-transforms**; v1 transforms are synchronous. If your transform needs async work, do it outside the pipeline — resolve the data in the config file's module scope before `defineConfig(...)` runs, and close over the resolved value:

```ts
import { readFile } from 'node:fs/promises'
import { defineConfig, transforms } from 'designspec'

// Resolved at config-load time, before defineConfig runs:
const overrides = JSON.parse(await readFile('./overrides.json', 'utf-8'))

export default defineConfig({
  // ...
  pipeline: [
    transforms.annotate({ components: overrides }),
  ],
})
```

Top-level `await` requires Node 22+ with ESM (the supported `designspec` runtime). The V2-async-transforms deferral is tracked in [`backlog.md`](./backlog.md) — until it lands, keep all I/O outside the pipeline so the IR contract stays a pure function over the IR.

## See also

- [`configuration.md`](./configuration.md) — the `pipeline: Transform[]` call site and full config surface.
- [`mdx-format.md`](./mdx-format.md) — what the MDX output looks like after your transforms run.
- [`designer-guidelines.md`](./designer-guidelines.md) — `inferTokens()` (from `designspec/figma`) opt-in for token backfill (designer-side context).
- [`adr/0004-functional-pipeline.md`](./adr/0004-functional-pipeline.md) — rationale for the no-plugin functional pipeline.
- [`backlog.md`](./backlog.md) — V2-async-transforms and other deferred features.
