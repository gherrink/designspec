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
- **No log side-effects.** Use `ctx.report(...)` with `warn(...)` / `error(...)` / `info(...)` from `@designspec/core`. Direct `console.log` is not the path — the CLI's structured output and the change manifest both read from the issue stream, not from stdout.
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

Example (from the template — commented out because the default normalizer already does this for native Figma component sets):

```ts
// transforms.groupVariants({}),
```

A realistic call supplies `match` (which loose components belong in the merged set), `into.name` (the merged component name), and one or more axes describing how to derive each axis's value from a member component:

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

**Note:** `groupVariants` is also part of the default Figma normalizer (Phase 4, [ADR-0011](./adr)); the transform exists for custom regrouping when the default axis selection doesn't fit your component model. When fewer than two components match, `groupVariants` returns the input IR unchanged and reports an `info` issue.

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
