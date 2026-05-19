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
