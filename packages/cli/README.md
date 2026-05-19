# designspec

Capture design intent as structured, diff-friendly specs that AI coding agents can act on — and stop one step short of code generation.

`designspec` pulls components and design tokens from a design source (Figma in v1; the core is source-agnostic), runs them through a configurable functional pipeline, and emits MDX component specs together with Style Dictionary token output. It is built for frontend developers and AI coding agents who need structured design intent — what a component is, what it varies along, what tokens it consumes — rather than generated code or screenshots.

## Install

```sh
pnpm add -D designspec
```

Requires Node.js >= 22.

The `designspec` package bundles `@designspec/core`, `@designspec/figma`, `@designspec/mdx`, and `@designspec/style-dictionary` behind a single-install developer experience (ADR-0007). Subpath imports (`designspec/figma`, `designspec/mdx`, `designspec/style-dictionary`) re-export the per-package public surface for use inside `designspec.config.ts`.

## Quickstart

```sh
export FIGMA_TOKEN=fig_pat_…
pnpm designspec init
pnpm designspec pull
```

`designspec init` resolves the Figma file id interactively (or accepts `--file-id <id|url>` on non-TTY) and writes it as a single-quoted literal into the scaffolded `designspec.config.ts` — the id is not a secret. Only `FIGMA_TOKEN` is read from the environment at `pull` time (REQ-constraints: token never written to disk).

`designspec init` writes three files into the current directory:

- `designspec.config.ts` — your TypeScript pipeline config (`source`, `pipeline`, `emitters`, `outDir`).
- `style-dictionary.config.cjs` — a CommonJS Style Dictionary config you own and edit (CSS custom properties, one platform per mode).
- `AGENT.md` — a human/agent-readable overview of the project's design system.

Each file is overwrite-refused independently. If `designspec.config.ts` already exists, `init` skips it with a warning and proceeds with the other two. Use `--force` to overwrite all three.

`designspec pull` then fetches Figma, runs your pipeline, and emits MDX (one file per top-level component, written under `outDir`) plus Style Dictionary source JSON (one file per `(collection, mode)`, written under the SD `sourceDir`). After a successful `pull`, a change manifest is written to `.designspec/last-pull.json` (see [Change Manifest](#change-manifest) below).

## Commands

### `designspec init [--force] [--config <path>]`

Scaffolds `designspec.config.ts`, `style-dictionary.config.cjs`, and `AGENT.md` in the current directory.

- **Per-file overwrite refusal.** Each of the three files is treated independently. If a file already exists, `init` writes the others and reports "N files written, M skipped" on stderr. Exit code is `0` when all three are written or when `--force` was used; exit code is `1` when any file was skipped without `--force` (REQ-cli-commands criterion: refusing to overwrite is a non-success outcome).
- **`--force`** overwrites every file unconditionally.
- **`--config <path>`** is honored at the global level for symmetry, but `init` does not need an existing config to scaffold one. The flag is silently accepted.

### `designspec pull [--dry-run] [--config <path>]`

Fetches IR from the configured source, runs the pipeline, and invokes every configured emitter.

- **Source.** `defineConfig({ source })` — typically `figmaSource({ fileId })` reading `FIGMA_TOKEN` from the env var. The token is never written to disk and never reaches log metadata (REQ-constraints).
- **Pipeline.** Each `Transform` is `(ir, ctx) => ir`, applied in the order declared in `defineConfig({ pipeline })`. Built-ins available via `transforms.{filter, rename, groupVariants, annotate}`.
- **Emitters.** Run sequentially under partial-failure semantics (REQ-cli-commands criterion 6). If `mdxEmitter` throws, `styleDictionaryEmitter` still runs (and vice versa). The change manifest still records what got emitted; the exit code reflects the highest-priority error category encountered (see [Exit Codes](#exit-codes)).
- **Change manifest.** `.designspec/last-pull.json` is written after every successful `pull` with the 4-bucket diff against the previous run's IR (see [Change Manifest](#change-manifest)).
- **`--dry-run`** runs the full source → pipeline → emitter flow but writes nothing to disk. The change manifest is also not written. Use it to verify a config change before committing.
- **`--config <path>`** overrides the default upward walk-up for `designspec.config.{ts,js,mjs,cjs}` and points directly at a file. Useful in monorepos with multiple specs.

### `designspec pull tokens [--dry-run] [--config <path>]`

Same as `designspec pull` but filters the emitters list to those with `Emitter.name === 'style-dictionary'`. The pipeline still runs once. MDX emitter is skipped.

### `designspec pull components [--dry-run] [--config <path>]`

Same as `designspec pull` but filters the emitters list to those with `Emitter.name === 'mdx'`. The pipeline still runs once. Style Dictionary emitter is skipped.

### `designspec validate [--json] [--config <path>]`

Same Figma fetch + pipeline path as `pull`, but invokes no emitters and writes nothing.

`validate` reports an `Issue[]` covering:

- **Source-adapter warnings** — anything `figmaSource` flagged with `source: 'source'`.
- **Transform issues** — anything a pipeline transform stamped with `source: 'transform'`.
- **Validate-side hygiene checks** — naming-convention violations (e.g. PascalCase enforced; dot-paths require lowercase segments), slots without `preferredComponents`, and unresolved token references. Stamped with `source: 'validate'`.

Each issue carries a deep link (`figmaUrl`) built from `Slot.nodeId` / `Component.source.nodeId` so click-throughs go directly to the offending element in Figma.

- **Default text output** groups issues by source: `source -> transform -> validate`, with severity, message, and `figmaUrl` per row.
- **`--json`** emits `{ issues: Issue[] }` to stdout (one JSON object on stdout, nothing else; exit code unchanged).
- **`--config <path>`** as above.
- **Exit code.** `0` if no `error`-severity issues; `6` if any `error`-severity issue is present (`warn`/`info` do not fail the command).

## Exit Codes

The exit-code contract is committed under semver from v1 (CON-error-handling). CI scripts can branch on the numeric code without parsing stderr text.

| Code | Category    | Triggered by                                                                                              |
| ---- | ----------- | --------------------------------------------------------------------------------------------------------- |
| 0    | success     | Command completed without errors and no `severity: 'error'` issues.                                       |
| 1    | generic     | Unknown error, OR `init` skipped one or more files without `--force`.                                     |
| 2    | auth        | Figma API returned `401` or `403`. Check `FIGMA_TOKEN`.                                                   |
| 3    | figma-api   | Figma API returned a non-auth, non-rate-limit error (5xx, transient 429 within retry budget, etc.).       |
| 4    | rate-limit  | Figma API returned `429` and the 3 retries with exponential backoff + jitter were exhausted.              |
| 5    | config      | `designspec.config.{ts,js,mjs,cjs}` not found, failed to load, or failed schema validation.               |
| 6    | ir/transform | A pipeline transform threw, OR `validate` found one or more `error`-severity issues.                     |
| 7    | emitter     | An emitter threw (e.g. `SdConfigMissingError` when `style-dictionary.config.cjs` is missing).             |

**Priority hierarchy.** When multiple categories of errors co-occur in a single run, the highest-priority (lowest-numbered, except `1`) code wins. Priority hierarchy: `2 > 3 > 4 > 5 > 6 > 7 > 1`. Auth failures win over emitter failures because the auth failure is the upstream cause; the emitter failure is the downstream symptom — fix the token first, then retry, then deal with emitter config. Generic (`1`) is the explicit fallback only when nothing more specific is observed.

## Change Manifest

After every successful (non-dry-run) `pull`, `designspec` writes `.designspec/last-pull.json` describing what changed since the previous run. The schema is committed under semver from v1 (CON-change-manifest-schema); breaking changes require a major version bump.

```jsonc
{
  "schemaVersion": 1,
  "pulledAt": "2026-05-10T12:34:56.000Z",
  "source": { "kind": "figma", "fileId": "FIGMA_FILE_KEY" },
  "components": {
    "added": ["NewlyAddedComponent"],
    "removed": ["DeletedComponent"],
    "renamed": [{ "from": "OldName", "to": "NewName" }],
    "modified": ["ChangedComponent"]
  },
  "tokens": {
    "added": ["color.brand.primary"],
    "removed": [],
    "renamed": [{ "from": "color.bg.main", "to": "color.bg.primary" }],
    "modified": []
  },
  "issues": []
}
```

- **Identity matching uses stable Figma keys** (`Component.id`, `TokenVariable.id`) — not `name`. A component renamed from `OldName` → `NewName` appears in `renamed` as `{ from, to }`, NOT as a remove + add.
- **Renamed AND modified** items appear in the `renamed` bucket only (the rename is the more informative signal; downstream tooling can still re-hash to detect content drift if needed).
- **`pulledAt`** is the only non-deterministic field. Emitter outputs strip it (CON-mdx-stability-rules); two runs against the same Figma file version produce byte-identical MDX + SD source.
- **TypeScript type.** The `ChangeManifest` type is exported from the package barrel:

  ```ts
  import type { ChangeManifest } from 'designspec'
  ```

`--dry-run` does NOT write the manifest (it writes nothing).

## Programmatic API

The single-install package exposes the canonical config shape. The four runtime symbols below are the v1 surface for `designspec.config.ts`:

```ts
import { defineConfig, transforms } from 'designspec'
import { figmaSource } from 'designspec/figma'
import { mdxEmitter } from 'designspec/mdx'
import { styleDictionaryEmitter } from 'designspec/style-dictionary'

export default defineConfig({
  source: figmaSource({
    fileId: '<your-figma-file-id>',
    source: {
      file: 'rest',
      variables: 'rest',
    },
  }),
  pipeline: [
    // Add transforms here — see docs/transforms.md for the four built-ins and
    // their full signatures. Example:
    //   transforms.filter({ components: c => c.name !== 'Internal/Wip' }),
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

The `fileId` is interpolated as a single-quoted literal at `init` time — only `FIGMA_TOKEN` is read from the environment at `pull` time (REQ-constraints; token never written to disk). `defineConfig` is an identity helper for type-inference at the call site — no runtime behavior. For the canonical config example (the file `designspec init` scaffolds) see [`packages/cli/src/templates/designspec.config.template.ts`](src/templates/designspec.config.template.ts). For the field-by-field reference see [`docs/configuration.md`](../../docs/configuration.md).

The `Config` and `ResolvedConfig` types are also exported from `designspec` for users who need to type a config-loader wrapper.

## See also

- Worked example MDX output: [`packages/mdx/tests/fixtures/mdx/`](../mdx/tests/fixtures/mdx/) — committed, version-controlled MDX fixtures covering every supported component shape (atomic, composed, multi-axis variants, sibling collisions). The deferred runnable worked example at `examples/basic/` is post-v1.
- MDX format reference (frontmatter schema, body delimiters, round-trip rules): see CON-mdx-output-format and ADR-0002.
- Configuration reference (full `Config` schema): see `@designspec/core`'s `ConfigSchema`.

## License

MIT
