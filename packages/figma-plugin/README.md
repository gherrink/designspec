# @designspec/figma-plugin

> Export Figma component / node trees and Variables to on-disk artifacts that `designspec` consumes locally — bypassing REST API budget and Enterprise-plan limits.

The plugin runs inside Figma and writes three JSON files into your project's `.designspec/figma/` directory. The CLI's `figmaSource` adapter reads those artifacts when configured with `source: { file: 'plugin' }` or `source: { variables: 'plugin' }`. See [ADR-0009](../../docs/adr/0009-figma-plugin-and-source-artifacts.md) for the rationale.

## Install

v1 distributes the plugin via local manifest import (Figma Community submission is v1.x).

1. Clone or download this repository.
2. Build the plugin: `pnpm --filter @designspec/figma-plugin build`.
3. In Figma desktop, open **Plugins → Development → Import plugin from manifest…**
4. Select `packages/figma-plugin/dist/manifest.json` from the build output.
5. The plugin is now available under **Plugins → Development → designspec — Export**.

Requires Figma desktop (the **Plugins → Development** menu is desktop-only).

## Usage

Open the plugin from inside any Figma file you want to export. The plugin UI offers three export modes.

### Everything

Exports both `file.json` and `variables.json` in one run.

Use this when both artifacts are configured `'plugin'` in `designspec.config.ts` — typical for air-gapped or fully reproducible setups where REST is never called.

### File only

Exports `file.json` (the component / node tree).

Use when `source.file: 'plugin'` and `source.variables: 'rest'` — e.g., your file body is too large for the REST `/v1/files/:id` budget but Variables fits under the REST budget.

### Variables only

Exports `variables.json` (collections, modes, variables).

Use when `source.variables: 'plugin'` and `source.file: 'rest'` — the typical case, since the REST `/v1/files/:id/variables/local` endpoint is Figma-Enterprise-only.

## What it writes to disk

Three JSON files live under `<artifactsDir>` (default `./.designspec/figma/`, resolved against the directory containing `designspec.config.ts`). The plugin and the REST adapter share the same on-disk shape — same files, same contract — so switching `source.file` or `source.variables` between `'plugin'` and `'rest'` does not change what the rest of the pipeline sees.

| File | Contents |
|------|----------|
| `file.json` | Body of `GET /v1/files/:id` (or the plugin-side equivalent). |
| `variables.json` | Body of `GET /v1/files/:id/variables/local` (or the plugin-side equivalent). |
| `source.meta.json` | Provenance manifest: `designspecArtifactSchemaVersion`, `fileId`, per-artifact `{ source: 'rest' \| 'plugin', fetchedAt, pluginVersion? }`. Never holds auth tokens or REST request bodies. |

ADR-0009 is the authoritative source for the artifact schema and the provenance contract — see [ADR-0009](../../docs/adr/0009-figma-plugin-and-source-artifacts.md).

## Consuming the artifacts in designspec.config.ts

In your `designspec.config.ts`, set `source.file` and/or `source.variables` to `'plugin'` to read from the on-disk artifacts produced by this plugin. The CLI's `figmaSource` adapter loads `file.json` and `variables.json` from `<artifactsDir>` and merges them as if they had come from the REST API.

```ts
import { defineConfig } from 'designspec'
import { figmaSource } from 'designspec/figma'

export default defineConfig({
  source: figmaSource({
    fileId: 'M1PCTMbRgNB4oKSki0ZS0b',
    source: {
      file: 'plugin',
      variables: 'plugin',
    },
  }),
  // …pipeline, emitters, outDir
})
```

For the full configuration surface (other source options, pipeline, emitters, `init` flow), see [`docs/configuration.md`](../../docs/configuration.md).

## See also

- [`../../README.md`](../../README.md) — project root README with quickstart.
- [`../cli/README.md`](../cli/README.md) — CLI command / flag / exit-code reference.
- [`../../docs/configuration.md`](../../docs/configuration.md) — `designspec.config.ts` field reference.
- [`../../docs/adr/0009-figma-plugin-and-source-artifacts.md`](../../docs/adr/0009-figma-plugin-and-source-artifacts.md) — ADR carrying the artifact-model rationale.
