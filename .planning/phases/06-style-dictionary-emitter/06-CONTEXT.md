# Phase 6: Style Dictionary emitter - Context

**Gathered:** 2026-05-10 (assumptions mode)
**Status:** Ready for planning

<domain>
## Phase Boundary

`@designspec/style-dictionary` consumes the Token IR produced by Phase 4's `figmaSource().pull()` (after the user-configured pipeline runs), maps it to Style Dictionary–compatible source JSON, and invokes Style Dictionary programmatically against the user's on-disk SD config — with NO in-package runtime fallback. Implements `Emitter` from `@designspec/core`.

In scope (Epic F — backlog stories F1-F4):
- **Source builder** (`src/source-builder/`) — Token IR → DTCG-shaped JSON (`$value`/`$type` envelope), one file per `(collection.name, mode.name)` combination under `<sourceDir>/<collection>/<mode>.json`. Aliases emit as `"{dot.path.to.target}"` reference syntax. Pre-pass mirrors Phase 5's `stripForEmit` for determinism.
- **SD invocation runner** (`src/runner/`) — programmatic `await new StyleDictionary(resolvedConfig).buildAllPlatforms()`; resolves `opts.sdConfig` to absolute path; throws `SdConfigMissingError` on missing config (parallels `FigmaApiError`); recoverable SD invocation errors (broken transform, malformed user config) → `EmitResult.issues` as `error`-severity Issues stamped `source: 'emitter'`.
- **`defaultSdConfig`** — exported real CommonJS configuration object (CSS custom properties output via `format: 'css/variables'`, one platform per mode with filter-by-filePath + per-mode `selector`, `usesDtcg: true`). Phase 7's `init` scaffolds this verbatim into `style-dictionary.config.cjs`.
- **`styleDictionaryEmitter(opts)` factory** (`src/emitter.ts`) — exports `Emitter`; composes source-builder + runner; `emit(ir, ctx)` returns `Promise<EmitResult>`.
- **Determinism enforcement** — pure source-builder boundary; `source.pulledAt` stripped, no timestamps in source JSON, byte-identical SD source files across runs against same IR (SD's actual platform output is SD's contract, not Phase 6's).
- **Cleanup**: full `fs.rm(<sourceDir>, { recursive, force })` followed by re-creation on each emit, gated by `ctx.dryRun`. NO frontmatter-marker discriminator — no user content lives in `<sourceDir>`.
- **Test fixtures** (`tests/fixtures/{ir,sd-source}/`) — TS IR fixtures (per D2-26) copied from `packages/core/tests/fixtures/`; committed expected SD source JSON text files; missing-config fixture pair; round-trip-through-SD integration test using `defaultSdConfig`; public-surface drift test.

Out of scope for this phase:
- The CLI (`designspec init`, `pull`, `validate`) — Phase 7 wires `styleDictionaryEmitter()` into `pull` flow and ships the `init` command that writes `style-dictionary.config.cjs` from `defaultSdConfig`.
- The MDX emitter — Phase 5 (already shipped).
- The Figma source adapter — Phase 4 (already shipped).
- The change manifest writer (`.designspec/last-pull.json`) — Phase 7 owns the manifest; the emitter's `EmitResult.{written,removed,issues}` is the contract Phase 7 consumes.
- `validate`-side hygiene reporting — Phase 7's `validate` command consumes the IR + Issues directly; the SD emitter does not run during `validate`.
- User-authored `style-dictionary.config.cjs` content beyond `defaultSdConfig` — users own that file after `init` per ADR-0001.
- Tokens Studio's `sd-transforms` integration — not needed for the IR-driven path; users with Tokens Studio JSON exports use `sd-transforms` themselves.
- Multi-emitter coordination (atomic write-and-swap across emitters) — V2-atomic-write-swap; v1 writes directly per technical-spec Resolved Q#4.
</domain>

<decisions>
## Implementation Decisions

### Internal directory layout & public surface (F1, F2, F3, F4 + technical-spec lines 455-461)

- **D6-01:** Adopt the layout sketched in `docs/technical-spec.md:455-461`:
  ```
  packages/style-dictionary/src/
  ├── source-builder/
  │   ├── strip.ts           # stripForEmit-equivalent: drops Slot.nodeId / source.pulledAt / source.fileName / source.designspecVersion (D6-09)
  │   ├── mapTokens.ts       # IR variables → DTCG-shaped JSON; alias resolution against TokenVariable.id → name lookup (D6-10)
  │   └── layout.ts          # one-file-per-(collection,mode) filename derivation; sanitize [\W_] → '-' (D6-11)
  ├── runner/
  │   ├── invoke.ts          # programmatic SD entrypoint: `await new StyleDictionary(cfg).buildAllPlatforms()` (D6-13)
  │   ├── resolveConfig.ts   # path-resolve + fs.access; throws SdConfigMissingError on ENOENT (D6-14)
  │   └── errors.ts          # SdConfigMissingError class (parallels packages/figma/src/client/errors.ts:24-39)
  ├── defaultSdConfig.ts     # exported real CJS object (CSS custom properties, multi-mode platforms) (D6-16)
  ├── emitter.ts             # styleDictionaryEmitter() factory; owns emit(ir, ctx) flow (D6-17)
  └── index.ts               # split-form barrel: 3 symbols total (D6-02)
  ```
- **D6-02:** `src/index.ts` exports flat (per Phase 2 D2-21 + Phase 4 D4-07 + Phase 5 D5-02 split-form precedent):
  ```ts
  // Emitter — runtime
  export { styleDictionaryEmitter } from './emitter.js'
  export { defaultSdConfig } from './defaultSdConfig.js'
  // Emitter — types
  export type { SdEmitterOptions } from './emitter.ts'
  ```
  Two runtime symbols + one type-only export. Public-surface drift test (D6-23) asserts exactly `['styleDictionaryEmitter', 'defaultSdConfig']` runtime + `['SdEmitterOptions']` type-only.
- **D6-03:** Delete the placeholder `__designspec_style_dictionary_placeholder = 'phase-1-scaffold'` from `packages/style-dictionary/src/index.ts` and replace `tests/smoke.test.ts` with a real test asserting `styleDictionaryEmitter({ sdConfig: '/tmp/test.cjs', sourceDir: '/tmp/source' })` returns an `Emitter`-shaped object (`{ name: 'style-dictionary', emit: function }`).

### Style Dictionary library — pin v5 (`style-dictionary: ^5.4.0`)

- **D6-04:** Add `style-dictionary: ^5.4.0` to `packages/style-dictionary/package.json` `dependencies`. Apache-2.0 license (MIT-compatible per ADR-0006). Verified 2026-05-10: latest stable is 5.4.0 (April 2026), v4 is one major behind, v3 is legacy. **Reject v3** — callback-only API forces Promise wrappers; transform-name churn (e.g. `size/px` → `size/pixel-unitless`). **Reject v4** — one major behind v5; 5.0 was a deliberately small breaking-change update so migration is low-cost. **Caret-minor (`^5.4.0`)** chosen over patch-only (`~5.4.0`) because v5 is fast-evolving (5.0.0 → 5.4.0 in months) and the wrapper is shielded by the determinism + integration tests.
- **D6-05:** Node engine floor stays `>=22` (already declared in `packages/style-dictionary/package.json:engines.node` per Phase 1 D1-04). SD v5 requires Node 22+; aligned. **No change to root `engines` needed** — already `>=22` everywhere.
- **D6-06:** **ESM-only consumption** — SD v5 is `"type": "module"` on disk. Phase 6's `src/runner/invoke.ts` uses `import StyleDictionary from 'style-dictionary'` (ESM source). `tsup` produces ESM + CJS dual builds; the CJS bundle's invoke.ts compilation must preserve a dynamic `await import('style-dictionary')` path so the CJS variant still works. **Verify** in the planner's first task that the `tsup` config for this package handles SD as ESM-only correctly — may need `noExternal: false` (default) + a CJS-side dynamic-import shim or document that Phase 6 ships ESM-only and CJS users must consume `@designspec/style-dictionary` via dynamic import. Default: ship dual ESM+CJS as the rest of the monorepo does; add a single dynamic-import line in `invoke.ts` to handle both module systems uniformly (top-level await is supported in Node 22+).

### Token IR → SD source JSON mapping — DTCG envelope, one file per (collection, mode)

- **D6-07:** **Layout**: `<sourceDir>/<collection.name>/<mode.name>.json` (e.g. `tokens/source/color/Light.json`, `tokens/source/color/Dark.json`). Filename sanitization: replace `[\W_]+` with `-`, no case transformation (preserve Figma's `Light` not `light` for round-trip clarity). Subdirectory per collection ensures no collision when different collections share mode names (e.g. `Light` appearing in both `color` and `spacing`).
- **D6-08:** **DTCG envelope** for every token leaf:
  ```json
  {
    "color": {
      "brand": {
        "primary": { "$value": "#0066cc", "$type": "color" }
      }
    }
  }
  ```
  Aliases emit as `{ "$value": "{color.brand.primary}", "$type": "color" }` with the dot-path resolved from the alias's `ref` (an internal `TokenVariable.id`) to the target's `TokenVariable.name`. **Set `usesDtcg: true` in `defaultSdConfig`** (D6-16). DTCG rationale: SD v5.4.0 (Apr 2026) added DTCG v2025.10 support, signaling DTCG is the going-forward standard; aligns with Tokens Studio + emerging Figma exports; cleaner separation of value/type/description than legacy bare-value format. **Reject legacy bare-value format** — pinned a one-format-per-instance constraint per SD v5 docs; mixing is impossible; choose DTCG to align with the ecosystem direction.
- **D6-09:** **`stripForEmit(ir): SerializableIr` pre-pass** at `src/source-builder/strip.ts` (mirrors Phase 5 D5-11 — `packages/mdx/src/frontmatter/stripForEmit.ts`). Drops:
  - `source.pulledAt`, `source.fileName`, `source.designspecVersion` (D2-24 invariant — emitters MUST strip).
  - Sorts `tokens` (collections) by `name` (lexicographic, ASCII).
  - Per-collection: sorts `variables` by `name`, sorts `modes` by `id` (deterministic; mode display order is not user-meaningful at the SD-source layer — the user's SD config controls platform output ordering).
  - Returns a typed view (TS structural type, not a class). Source-builder consumes pre-stripped data; no conditional logic inside the builder.
- **D6-10:** **Alias resolution** (in `src/source-builder/mapTokens.ts`):
  - Build `Map<TokenVariable.id, TokenVariable.name>` (a single pass over all collections' variables).
  - For each token value where `kind === 'alias'`: resolve `ref` (an internal id) to the target's `name`. If the id is not found in the lookup (orphaned alias — Phase 4 D4-12 emits a `warn` Issue at pull time, but the IR may still carry such refs), emit `error` Issue (`source: 'emitter'`, `location: { tokenName }`, message: `"alias '<tokenName>' references unknown variable id '<ref>'; emitting raw ref"`) and write the raw `ref` as the SD reference value (will fail SD's reference resolver loudly at `buildAllPlatforms()` time — surfaced via D6-13 try/catch). Strict equality preserved on literals (no rounding/reformatting).
- **D6-11:** **Filename derivation** (in `src/source-builder/layout.ts`):
  - Replace `[\W_]+` → `-` in `collection.name` and `mode.name` separately.
  - Trim leading/trailing hyphens.
  - Edge case: collision (two collections sanitize to the same filename, e.g. `Color/` and `Color_` both become `color/`) — emit `error` Issue (`source: 'emitter'`, `location: undefined` since collection-scoped collisions are global, message: `"collection '<a>' and '<b>' both produce sanitized name '<sanitized>'; rename to disambiguate"`), skip BOTH collections, do NOT include in `EmitResult.written`. Surface via `EmitResult.issues`.
- **D6-12:** **Determinism gate**: byte-identical SD source JSON across two runs against same IR. Test in `tests/determinism.test.ts`: call `mapTokens(strippedIr)` twice on the same input; `Buffer.from(out1).equals(Buffer.from(out2))` MUST be true for every emitted file. **SD's actual platform output (CSS, etc.) is SD's contract, not Phase 6's** — Phase 6's determinism scope ends at the source-JSON files it writes.

### SD invocation wrapper + missing-config error path

- **D6-13:** **API call shape** in `src/runner/invoke.ts`:
  ```ts
  const sd = new StyleDictionary(resolvedConfig)
  await sd.buildAllPlatforms()
  ```
  Wrap in `try/catch`; rejection → push `error`-severity Issue with `source: 'emitter'`, `location: undefined` (config-level error, not token-scoped), message: `"Style Dictionary build failed: <err.message>"` and DO NOT throw out of `emit()` (the source files were already written; user can inspect them). The CLI's exit-code mapping (Phase 7) treats `EmitResult.issues` containing any `error`-severity entry as exit code 7 (emitter). **Reject `StyleDictionary.extend()`** — removed in v4+. **No sync API exists in v4+** — async is mandatory; aligns with `Emitter.emit` returning `Promise<EmitResult>`.
- **D6-14:** **Config resolution + missing-config error path** in `src/runner/resolveConfig.ts`:
  - At `emit(ir, ctx)` entry: call `resolveConfig(opts.sdConfig)` which `path.resolve()`s the path (relative paths resolved against `process.cwd()` — Phase 7's CLI is responsible for ensuring paths reaching `emit()` are absolute, but the runner defends against relative fallthrough).
  - `await fs.access(resolvedPath, fs.constants.R_OK)` — if it throws, throw a typed `SdConfigMissingError extends Error` (parallel to `FigmaApiError` at `packages/figma/src/client/errors.ts:24-39`) with message: `"Style Dictionary config not found at <absolute-path>. Run \`designspec init\` to scaffold a default style-dictionary.config.cjs."`.
  - **The error is THROWN out of `emit()` (NOT returned via `EmitResult.issues`)** — Phase 7's CLI catches it and maps to exit code 7 (emitter) per `docs/technical-spec.md:419`. ROADMAP success criterion #2 ("emitter raises a clear error") explicitly mandates throw, not soft-Issue.
- **D6-15:** **Issue surfacing convention** (cross-cutting — confirms Phase 4/5 patterns):
  - All Issues constructed via `warn`/`error`/`info` helpers from `@designspec/core` (which return `Omit<Issue, 'source'>` per `packages/core/src/interfaces/issue.ts:42-52`). The SD emitter wraps each with `source: 'emitter'` before adding to `EmitResult.issues`.
  - NO `console.*` anywhere in `@designspec/style-dictionary` (per Phase 2 D2-13 + Phase 5 D5-18). All runtime logging routes through `ctx.log` (the `Logger` from `EmitContext`). Test setup uses `silentLogger` (D6-22 helper).

### `defaultSdConfig` shape — CommonJS object, multi-mode CSS custom properties

- **D6-16:** **`defaultSdConfig`** is a real CommonJS-shaped JS object (NOT a text blob, NOT a function — per ROADMAP success criterion #3 "real CommonJS configuration object"). Lives at `src/defaultSdConfig.ts`; exports as `export const defaultSdConfig = { ... }`. Shape:
  ```ts
  export const defaultSdConfig = {
    usesDtcg: true,
    source: ['tokens/source/**/*.json'],
    platforms: {
      'css-light': {
        transformGroup: 'css',
        buildPath: 'tokens/dist/',
        files: [{
          destination: 'tokens.light.css',
          format: 'css/variables',
          filter: (token) => token.filePath.endsWith('Light.json'),
          options: { outputReferences: true, selector: ':root' },
        }],
      },
      'css-dark': {
        transformGroup: 'css',
        buildPath: 'tokens/dist/',
        files: [{
          destination: 'tokens.dark.css',
          format: 'css/variables',
          filter: (token) => token.filePath.endsWith('Dark.json'),
          options: { outputReferences: true, selector: '[data-theme="dark"]' },
        }],
      },
    },
  } as const
  ```
  The user's scaffolded `style-dictionary.config.cjs` (written by Phase 7's `init`) is the **rendered CommonJS form** of this object — Phase 7 serializes the object to a `module.exports = { ... }` literal. Phase 6 ships the object; Phase 7 owns the serialization step.

  **`.cjs` vs `.mjs` for the user's SD config file**: ADR-0001 and ROADMAP success criterion #3 LOCK `style-dictionary.config.cjs`. SD v5 prefers `.mjs`/`.js`-ESM in its docs, but `.cjs` still works (SD's config-file loader supports it). **Default: keep `.cjs` per ADR-0001.** A future ADR could supersede if v5 ecosystem makes `.cjs` painful in practice.

  The `filter` callback referencing `token.filePath` requires the user's config file to use functions, not plain JSON — confirmed safe in `.cjs`. If Phase 7 later switches to `.mjs`, the same callback works.

### `styleDictionaryEmitter()` factory + public API

- **D6-17:** `styleDictionaryEmitter(opts: SdEmitterOptions): Emitter` factory at `packages/style-dictionary/src/emitter.ts`:
  ```ts
  export interface SdEmitterOptions {
    /** Path to the user's SD config file. Resolved by Phase 7's CLI to absolute before emit() is called. */
    sdConfig: string
    /** Optional — defaults to EmitContext.outDir. Where Phase 6 writes SD source JSON. Resolved absolute by emit time. */
    sourceDir?: string
  }

  export function styleDictionaryEmitter(opts: SdEmitterOptions): Emitter {
    return {
      name: 'style-dictionary',
      async emit(ir, ctx) {
        const resolvedConfig = await resolveConfig(opts.sdConfig)  // throws SdConfigMissingError on ENOENT
        const sourceDir = opts.sourceDir ?? ctx.outDir
        const stripped = stripForEmit(ir)
        // 1. Cleanup: rm-rf sourceDir (gated by ctx.dryRun)
        // 2. Build & write source JSON files
        // 3. Invoke SD: await new StyleDictionary(resolvedConfig).buildAllPlatforms()
        // 4. Aggregate written paths + SD-output paths into EmitResult.written
        // 5. Surface SD invocation errors as Issues
        return { written, removed, issues }
      },
    }
  }
  ```
  - **`SdEmitterOptions.sdConfig` is REQUIRED** (no default — must be explicit; aligns with `docs/examples/designspec.config.ts:18`).
  - **`SdEmitterOptions.sourceDir` is OPTIONAL** with fallback to `EmitContext.outDir` — aligns with `docs/examples/designspec.config.ts:17` showing it as explicit, but supports the simpler case where users want all emitter outputs under one root.
  - `name: 'style-dictionary'` is the documented stable string — used by Phase 7's `EmitResult` aggregation and the change manifest's per-emitter accounting.
- **D6-18:** **`EmitContext.outDir` semantics for Phase 6**: `outDir` is the **fallback** for `sourceDir` (where Phase 6 writes SD source JSON). The user's SD config (`buildPath` field) controls where SD itself writes platform output (CSS, etc.) — Phase 6 does NOT manage that path. Phase 6 lists SD's output paths in `EmitResult.written` by reading the SD config's resolved `buildPath` + `files[].destination` after `buildAllPlatforms()` succeeds.
- **D6-19:** **`dryRun: true` semantics**: skip ALL `fs.writeFile`, `fs.rm`, and `await sd.buildAllPlatforms()` calls, but still populate `EmitResult.written` (planned source-JSON paths AND planned SD output paths derived from the parsed config) and `EmitResult.removed` (planned deletions of stale source files). Issues are still emitted. The CLI's `--dry-run` flag flows through unchanged.

### Cleanup semantics — full rewrite, no discriminator

- **D6-20:** **Cleanup**: at the start of every non-dry-run `emit()`, call `await fs.rm(sourceDir, { recursive: true, force: true })` to delete the entire source directory, then re-create it before writing fresh files. This ensures stale files from a previous IR (e.g. a removed `Spacing` collection) don't survive across runs — preserves byte-identical determinism. **Reject Phase 5 D5-13's frontmatter-marker discriminator pattern** — SD source JSON has no analog of user-parked `.mdx` files; the directory is wholly emitter-owned. **Document the directory contract**: Phase 6 owns `<sourceDir>/`; users MUST NOT place files there manually. `EmitResult.removed` lists every file Phase 6 deleted; `EmitResult.written` lists every file freshly written.

### Test fixture strategy

- **D6-21:** **TS IR fixtures** under `packages/style-dictionary/tests/fixtures/ir/` (mirrors Phase 5 D5-19):
  - `multi-mode-tokens.ts` — copy from `packages/core/tests/fixtures/multi-mode-tokens.ts` (NOT cross-package import — copy because cross-package test-internal imports break package encapsulation per D2-26). Provides canonical (color, Light, Dark) coverage with both literal and alias values.
  - `single-collection-single-mode.ts` — minimal case (one collection, one mode, three literal values). Asserts the simplest happy-path source build.
  - `aliased-tokens.ts` — variant with cross-collection alias (e.g. `color.semantic.background` → `{color.brand.primary}`). Asserts D6-10 alias resolution.
  - `orphaned-alias.ts` — alias whose `ref` is not in the IR's variable lookup. Asserts D6-10 error-Issue path.
  - `empty-ir.ts` — `tokens: [], components: []`. Asserts emit returns `{ written: [], removed: [], issues: [] }` and does NOT call `buildAllPlatforms()` (skip SD invocation when zero source files).
- **D6-22:** **Expected SD source JSON fixtures** under `packages/style-dictionary/tests/fixtures/sd-source/` — committed `.json` files that snapshot tests `fs.readFileSync` and compare to `mapTokens()` + write output. NOT inline template literals (whitespace bugs invisible), NOT Vitest auto-snapshots. One expected JSON per IR fixture above. Cross-platform: `node:path.join` used everywhere; no hard-coded `/tmp` paths; `fs.mkdtempSync(os.tmpdir() + '/sd-')` for ephemeral dirs.
- **D6-23:** **Test files** under `packages/style-dictionary/tests/`:
  - `tests/source-builder/strip.test.ts` — pure assertions on `stripForEmit()`. Drops `source.pulledAt`/`source.fileName`/`source.designspecVersion`; sorts collections + variables + modes deterministically.
  - `tests/source-builder/mapTokens.test.ts` — pure assertions on `mapTokens()`: literal values → DTCG envelope; aliases resolved to dot-path; orphaned aliases → error Issue; strict equality preserved.
  - `tests/source-builder/layout.test.ts` — D6-11 cases: filename sanitization, mode-name preservation, collection-name collisions.
  - `tests/runner/missing-config.test.ts` — assert `emit()` throws `SdConfigMissingError` when `opts.sdConfig` points at a non-existent file. Verify error message contains absolute path and `designspec init` hint.
  - `tests/runner/invoke.test.ts` — integration: provide a valid SD config + IR fixture, run `emit()` end-to-end, assert SD source JSON files written + SD output (CSS files) produced.
  - `tests/emitter.test.ts` — full `emit(ir, ctx)` flow: source files written, SD invoked, `EmitResult.written/removed/issues` populated correctly, `name: 'style-dictionary'` set.
  - `tests/dryrun.test.ts` — call `emit(ir, { ...ctx, dryRun: true })`. Assert no files written/deleted; assert `EmitResult.written` populated with planned paths.
  - `tests/cleanup.test.ts` — Run 1: emit IR with `color` + `spacing` collections → 4 files. Run 2: emit IR with only `color` → assert `spacing/` files removed, `color/` files freshly rewritten.
  - `tests/determinism.test.ts` — call `mapTokens()` twice on the same input; `Buffer.equals` MUST be true. Repeat with `emit()` end-to-end into two separate temp dirs; compare each pair of source-JSON files byte-for-byte. **SD's CSS output is NOT byte-compared** (SD's output stability is SD's contract, not Phase 6's).
  - `tests/round-trip.test.ts` — feed `multi-mode-tokens` IR through `emit()` using `defaultSdConfig`; assert SD produces a non-empty `tokens.light.css` AND `tokens.dark.css` with the expected `--color-brand-primary` custom properties scoped under `:root` and `[data-theme="dark"]` respectively. **This is ROADMAP success criterion #3** ("multi-mode tokens round-trip through SD with the default config").
  - `tests/public-surface.test.ts` — mirrors `packages/figma/tests/public-surface.test.ts` exactly: `Object.keys(import('@designspec/style-dictionary'))` is exactly `['styleDictionaryEmitter', 'defaultSdConfig']`; type-only exports cover `SdEmitterOptions`; placeholder constant is gone.
- **D6-24:** Helper `tests/helpers/silentLogger.ts` — copy from `packages/figma/tests/helpers/silentLogger.ts:14-30` (per Phase 4 + Phase 5 D5-22 precedent). Captures `log.{debug,info,warn,error}` calls into an array for test assertion without printing.

### Public-surface drift test (Phase 6 ships its own)

- **D6-25:** Add `packages/style-dictionary/tests/public-surface.test.ts` mirroring the Phase 2 / 3 / 4 / 5 pattern. Asserts the runtime exports are exactly `['styleDictionaryEmitter', 'defaultSdConfig']` and the type-only exports cover `SdEmitterOptions`. Asserts `__designspec_style_dictionary_placeholder` is gone.

### Dependencies + package.json updates

- **D6-26:** **One new runtime dependency**: `style-dictionary: ^5.4.0` added to `packages/style-dictionary/package.json` `dependencies`. Apache-2.0 license (MIT-compatible per ADR-0006). Justified above (D6-04). Caret-minor pin chosen over patch-only because v5 is fast-evolving; determinism + integration tests catch any minor-release drift before it ships.
- **D6-27:** No new devDependencies. Vitest, tsup, TypeScript already available via root workspace. `@types/node` already a root devDependency.
- **D6-28:** `packages/style-dictionary/package.json` `scripts` section gains:
  - `"test": "vitest run"` (verify against current package.json — currently only `build` and `typecheck`; if absent, add).
- **D6-29:** Source files use the established type-import + `.js` runtime convention (Phase 1 D1-05 / Phase 2 D2-08 — `verbatimModuleSyntax: true`). Type imports from `@designspec/core` use the package's barrel: `import type { Ir, TokenCollection, TokenVariable, TokenValue, Emitter, EmitContext, EmitResult, Issue } from '@designspec/core'`. Runtime imports: `import { warn, error, info } from '@designspec/core'`. **No deep-path imports** into `@designspec/core`'s internals. SD import: `import StyleDictionary from 'style-dictionary'` (ESM); the CJS bundle's compiled form must work via dynamic-import shim (D6-06).

### Changeset + version bump

- **D6-30:** ONE bundled changeset at end of phase. Bump type: **`minor`** (additive surface — first real `styleDictionaryEmitter` shipped). Under fixed-versioning (Phase 1 D1-14 + ADR-0007), all five packages bump to `0.5.0` even though only `@designspec/style-dictionary` actually changed. Synchronized release. Narrative: one paragraph summarizing "Phase 6: Style Dictionary emitter — Token IR → DTCG SD source JSON, default CSS-custom-properties config, SD v5 invocation wrapper, `styleDictionaryEmitter()` factory, multi-mode round-trip via per-mode platforms."

### Folded Todos

None — `gsd-sdk query todo.match-phase 6` returned `todo_count: 0`.

### Claude's Discretion

- **Exact `tsup` CJS-side dynamic-import shape for SD v5 ESM consumption** (D6-06). Default: top-level `await import('style-dictionary')` in `invoke.ts` (Node 22+ supports it natively). Planner may switch to a synchronous lazy-require shim if `tsup`'s CJS bundling breaks the dynamic-import path.
- **Exact `SdConfigMissingError` field set** (D6-14). Default: `{ message, configPath, code: 'SD_CONFIG_NOT_FOUND' }`. Planner may add a `cause` field per Node 22's Error cause chain.
- **Exact wording of Issue messages** (D6-10, D6-11, D6-13, D6-14). Planner picks. Defaults sketched inline above.
- **Whether `defaultSdConfig` is exported as `export const` vs `export default`** (D6-16). Default `export const` (named) — aligns with the rest of the public surface being named exports; `export default` would force users to use unnamed import which is less discoverable. Planner picks.
- **Whether the `filter` callbacks in `defaultSdConfig` use `endsWith('Light.json')` vs a more robust `path.basename(filePath, '.json') === 'Light'`** (D6-16). Default `endsWith` for simplicity in the scaffolded config; `path.basename` would be safer on Windows but `filePath` from SD is already POSIX-normalized. Planner verifies.
- **Multi-mode default-mode selection** (D6-16). Currently the default config emits BOTH light and dark CSS files unconditionally. Alternative: detect a single-mode collection and emit only one platform (skipping `[data-theme="dark"]`). Default: emit both unconditionally; users editing the config file post-`init` can prune unused platforms. Planner picks.
- **Whether to explicitly set SD's `log.warnings` / `log.verbosity` config options** (D6-13). Default: leave SD's defaults; route SD's stderr/stdout through `ctx.log` if SD exposes a logger hook in v5. Planner verifies via SD v5 API.
- **TS IR fixture re-use**: copy from `packages/core/tests/fixtures/multi-mode-tokens.ts` (recommended per D6-21) vs synthesize fresh. Default copy. Planner picks.
- **Whether `emit()` populates `EmitResult.written` with SD's CSS output paths in addition to the SD source JSON paths** (D6-18). Default YES — Phase 7's CLI summary needs both for the user-facing "files written" report. Planner picks the exact mechanism (parse `resolvedConfig.platforms[*].buildPath + files[*].destination` after `buildAllPlatforms()`).
- **Whether the `name: 'style-dictionary'` string is hyphenated or `'styleDictionary'`** (D6-17). Default `'style-dictionary'` (kebab — matches package name + Phase 7's change-manifest per-emitter accounting convention). Planner picks.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `docs/technical-spec.md` — **Architecture diagram (lines ~50-95)**, **IR shape — Token IR (lines 110-136)**, **Emitter interface (lines 60-80)**, **Token Pipeline split (lines 195-212)**, **Configuration File / `styleDictionaryEmitter({ sourceDir, sdConfig })` example (lines 333-347)**, **Project Structure / `packages/style-dictionary/src/` layout (lines 455-461)**, **Inter-package dependencies (lines 478-485)**, **Error Handling exit codes — emitter=7 (line 419)**, **Resolved Technical Question #4 — direct write, no atomic swap (line 556)**.
- `docs/backlog.md` — **Epic F (lines 319-353)**: F1 (Token IR → SD source format), F2 (Default SD config), F3 (SD invocation wrapper), F4 (`styleDictionaryEmitter()` factory).
- `docs/adr/0001-style-dictionary-for-tokens.md` — Confirms wrapping SD; default scaffolded config; **no in-package runtime fallback**; `style-dictionary.config.cjs` filename LOCKED.
- `docs/adr/0004-functional-pipeline.md` — Confirms the IR shape Phase 6 receives is post-pipeline.
- `docs/adr/0006-license-mit.md` — Project is MIT; SD's Apache-2.0 is compatible (transitive dep, not code-incorporation).
- `docs/adr/0007-multi-package-architecture.md` — `Emitter` semver-committed from v1; `@designspec/core` is regular `dependencies`; **`@designspec/style-dictionary` lists `style-dictionary` under `dependencies`** (line 481); synchronized fixed-versioning means Phase 6's bundled changeset bumps all five packages to `0.5.0`.
- `docs/examples/designspec.config.ts` — User-facing `styleDictionaryEmitter({ sourceDir, sdConfig })` import shape Phase 6 must satisfy verbatim (lines 16-19).
- `docs/prd.md` — **Resolved Decision #3** (line 127): "Default Style Dictionary config — `designspec init` writes a real `style-dictionary.config.cjs` to the project root using sensible defaults (CSS custom properties output). The user owns and edits that file from the start; no in-package magic fallback."
- `.planning/PROJECT.md` — Constraints (lines 70-84) for tech-stack lockings (Node ≥22, MIT license); `<decisions>` block for the seven LOCKED ADR decisions; **D-05 (line 100)** locks SD-wrap + scaffold + no-runtime-fallback.
- `.planning/REQUIREMENTS.md` — REQ-style-dictionary-wrap (full requirement, line 27), REQ-token-extract (Phase 4 produces what Phase 6 consumes), REQ-non-functional (determinism + stability), REQ-constraints (cross-cutting).
- `.planning/ROADMAP.md` — Phase 6 entry (lines 117-122) for the goal statement and three success criteria; depends on Phase 3 (IR shape from `core`).
- `.planning/phases/01-repo-scaffolding/01-CONTEXT.md` — D1-04 (`workspace:*`), D1-05 (`verbatimModuleSyntax: true`, `noUncheckedIndexedAccess`), D1-08 (root vitest `projects`), D1-11/D1-12 (package.json shape + types-first exports), D1-14 (fixed-versioning Changesets).
- `.planning/phases/02-core-ir-interfaces/02-CONTEXT.md` — D2-08 (split-form barrels under `verbatimModuleSyntax`), D2-13 (no console in non-CLI packages), D2-21 (flat top-level exports), **D2-23 (`Slot.nodeId` invariant — emitters MUST NOT serialize)**, **D2-24 (`source.pulledAt` invariant — emitters MUST strip)**, D2-25/D2-26 (test layout + TS-IR-fixture conventions).
- `.planning/phases/03-pipeline-built-in-transforms/03-CONTEXT.md` — D3-27 (Issue construction via `warn`/`error`/`info` helpers), D3-28 (no console in transforms — same applies to SD emitter), D3-33 (one-bundled-changeset-per-phase precedent).
- `.planning/phases/04-figma-source-adapter/04-CONTEXT.md` — D4-07 (split-form public-surface barrel pattern), D4-12 (alias-ref shape — `TokenValue.alias.ref` is `TokenVariable.id`, NOT `name`), D4-22 (per-package public-surface drift test pattern), D4-25 (fixture strategy: TS for IR), D4-29 (Issue source-tag wrapping), D4-30 (no console; `ctx.log` only), D4-31 (one bundled minor changeset bumping all five packages).
- `.planning/phases/05-mdx-emitter/05-CONTEXT.md` — **D5-02** (split-form barrel: factory + Options type), **D5-10/D5-11** (pure render boundary; `stripForEmit` pre-pass — Phase 6 mirrors this for source-builder), D5-15 (`EmitContext.outDir` documented absolute; trust the contract), D5-17/D5-18 (Issue conventions; no console), **D5-19/D5-20** (TS IR fixtures copied from core; expected outputs as committed text), D5-21 (test layout under `tests/<concept>/`), D5-22 (silentLogger helper copied per package), D5-23 (public-surface drift test mandatory), **D5-28** (one bundled minor changeset bumping all five packages 0.4.0 → 0.5.0 precedent).
- **Source files Phase 6 imports from**:
  - `packages/core/src/ir/types.ts` — full IR shape; lines 23-28 `pulledAt` doc comment; lines 110-136 Token IR (`TokenCollection`, `TokenMode`, `TokenVariable`, `TokenValue`).
  - `packages/core/src/interfaces/emitter.ts` — `Emitter`, `EmitContext`, `EmitResult` contracts.
  - `packages/core/src/interfaces/issue.ts` — `Issue`, `IssueLocation`, `warn`/`error`/`info` helpers.
  - `packages/core/src/interfaces/logger.ts` — `Logger` interface.
  - `packages/core/src/index.ts` — public surface to import from (`@designspec/core` barrel).
  - `packages/core/tests/fixtures/multi-mode-tokens.ts` — IR fixture to COPY into Phase 6's tests/fixtures/ir/.
- **Phase-5 patterns to mirror exactly**:
  - `packages/mdx/src/index.ts` — split-form public-surface barrel (D5-02).
  - `packages/mdx/src/frontmatter/stripForEmit.ts` — pre-pass pattern (D5-11) — Phase 6's source-builder/strip.ts mirrors.
  - `packages/mdx/src/emitter.ts` — factory composition pattern (D5-16) — Phase 6's emitter.ts mirrors.
  - `packages/mdx/tests/public-surface.test.ts` — drift-test pattern (D5-23).
  - `packages/figma/src/client/errors.ts:24-39` — typed error class pattern (D6-14).
  - `packages/figma/tests/helpers/silentLogger.ts:14-30` — test logger pattern.
- **External references** (verified 2026-05-10):
  - `https://www.npmjs.com/package/style-dictionary` — `style-dictionary` v5.4.0 latest stable (April 2026), Apache-2.0 license.
  - `https://styledictionary.com/versions/v5/migration/` — v5 migration guide; "drop-in for the majority of users."
  - `https://styledictionary.com/reference/api/` — programmatic API: `new StyleDictionary(config)` + `await sd.buildAllPlatforms()`.
  - `https://styledictionary.com/reference/config/` — config reference; `usesDtcg`, `source`, `platforms`, `transformGroup: 'css'`, `format: 'css/variables'`.
  - `https://styledictionary.com/reference/hooks/formats/` — format reference; `outputReferences`, `selector`, `showFileHeader` options.
  - `https://styledictionary.com/info/tokens/` — DTCG `$value`/`$type` envelope; alias syntax `{token.path}`.
  - `https://github.com/style-dictionary/style-dictionary/blob/main/LICENSE` — Apache-2.0 confirmed.
- `.planning/intel/SYNTHESIS.md`, `.planning/intel/decisions.md`, `.planning/intel/constraints.md` — Pre-roadmap synthesis cross-references.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

Phase 1 + 2 + 3 + 4 + 5 shipped most of what Phase 6 consumes:

- **`Emitter` + `EmitContext` + `EmitResult` interfaces** (`packages/core/src/interfaces/emitter.ts`): committed under semver from v1. `Emitter = { name: string; emit: (ir: Ir, ctx: EmitContext) => Promise<EmitResult> }`. `EmitContext = { log: Logger; outDir: string; dryRun: boolean }` — `outDir` is documented absolute. `EmitResult = { written: string[]; removed: string[]; issues: Issue[] }`.
- **Token IR types** (`packages/core/src/ir/types.ts`): `Ir`, `TokenCollection`, `TokenMode`, `TokenVariable` (with `id`, `name`, `type: 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN'`, `values: Record<modeId, TokenValue>`, `description?`), `TokenValue` (literal `{ kind: 'literal', value }` or alias `{ kind: 'alias', ref: TokenVariable.id }`). Phase 4 D4-12 confirmed `ref` is the internal id, NOT name — Phase 6's mapTokens.ts must do its own lookup to resolve to dot-path names.
- **`Issue` + `IssueLocation` + `warn`/`error`/`info` helpers** (`packages/core/src/interfaces/issue.ts`): Phase 6 wraps every emitter-side issue with `source: 'emitter'` (per Phase 5 D5-17 precedent).
- **`Logger` interface + `consoleLogger` reference impl** (`packages/core/src/interfaces/logger.ts`): synchronous; methods `debug | info | warn | error`. Phase 6 routes ALL logging through `ctx.log` (per Phase 2 D2-13).
- **`packages/style-dictionary/` scaffolding** (Phase 1):
  - `package.json` — declares `@designspec/core: workspace:*`, `engines.node: ">=22"`, `sideEffects: false`, `type: "module"`, types-first exports. Phase 6 adds `style-dictionary: ^5.4.0` to `dependencies` and a `scripts.test` line.
  - `tsup.config.ts` — already wired with `outExtension` callback + post-build `index.d.ts → index.d.mts` rename script. Phase 6 inherits unchanged BUT may need a CJS-side dynamic-import shim for SD v5 (D6-06).
  - `vitest.config.ts` — defines the `style-dictionary` test project. Phase 6 inherits unchanged. No `vitest.live.config.ts` — Phase 6 has no live-test variant (no external API; SD itself is local).
  - `src/index.ts` — single placeholder export `__designspec_style_dictionary_placeholder = 'phase-1-scaffold'`. Phase 6 deletes the placeholder and ships the real public-surface barrel.
  - `tests/smoke.test.ts` — placeholder asserting the constant. Phase 6 replaces with a real test asserting `styleDictionaryEmitter()` returns an Emitter-shaped object.
- **TS IR fixtures** (`packages/core/tests/fixtures/`): `multi-mode-tokens.ts` (canonical color/Light/Dark coverage with literal + alias values), plus others. Phase 6 COPIES (not imports) the relevant ones into `packages/style-dictionary/tests/fixtures/ir/` per D6-21.
- **`silentLogger` test helper** (`packages/figma/tests/helpers/silentLogger.ts:14-30`): captures Logger calls without printing. Phase 6 COPIES this helper into `packages/style-dictionary/tests/helpers/silentLogger.ts` per D6-24.
- **`SdConfigMissingError` precedent** (`packages/figma/src/client/errors.ts:24-39`): typed error class pattern Phase 6's runner/errors.ts mirrors (constructor signature, fields, name).
- **Phase-5 `stripForEmit` precedent** (`packages/mdx/src/frontmatter/stripForEmit.ts`): pure-function pre-pass that returns a typed view of the IR. Phase 6's `source-builder/strip.ts` mirrors but for the Token-IR slice (drops `pulledAt`/`fileName`/`designspecVersion`, sorts collections + variables + modes).

### Established Patterns

These Phase 1+2+3+4+5 patterns constrain Phase 6:

- **`verbatimModuleSyntax: true`** (D1-05): every type-only import uses `import type` with `.ts` specifier (when crossing internal package files); runtime uses `.js`. Cross-package imports use the bare package name (`'@designspec/core'`) — the package.json `exports` field handles resolution.
- **Split-form barrels** (D2-08, D4-07, D5-02): when a barrel exports both types and runtime values, two separate `export type { ... }` + `export { ... }` lines.
- **Flat top-level exports, no namespacing** (D2-21 / D2-06 / D4-07 / D5-02): Phase 6's `src/index.ts` exports `styleDictionaryEmitter`, `defaultSdConfig` flat; type-only `SdEmitterOptions`. No `styleDictionaryEmitter.options` or similar nesting.
- **No `console.*` in non-CLI packages** (D2-13, D4-30, D5-18): `ctx.log` is the only logging channel.
- **Tests live under `packages/<pkg>/tests/<concept>/`** (D1-08, D2-25, D4 layout, D5-21): Phase 6 adds `tests/{source-builder,runner,helpers,fixtures}/` plus top-level test files (`emitter.test.ts`, `dryrun.test.ts`, `cleanup.test.ts`, `determinism.test.ts`, `round-trip.test.ts`, `public-surface.test.ts`).
- **TS fixtures for IR; committed text fixtures for emitted artifacts** (D2-26 / D4-25 / D5-19/D5-20): IR inputs typed (TS catches drift); expected outputs as committed `.json` text (snapshot diffing).
- **One bundled changeset per phase, minor bump** (D2-28, D3-33, D4-31, D5-28 precedent): Phase 6 follows; `0.4.0` → `0.5.0` across all five packages.
- **Public-surface drift test per package** (D2-21 / D4-22 / D5-23 pattern): each package gets its own `tests/public-surface.test.ts`.
- **Per-package test helpers via copy** (D4 / D5 precedent): `silentLogger` lives in each package's `tests/helpers/` — no shared test-helpers package yet.
- **Typed error classes for hard failures** (`packages/figma/src/client/errors.ts:24-39` pattern): `SdConfigMissingError` follows the `FigmaApiError` shape — constructor signature, `extends Error`, `code` field for programmatic discrimination.

### Integration Points

- **Phase 4 (`@designspec/figma`)** is the source-side producer; its `figmaSource().pull()` returns the `Ir` Phase 6 emits. Phase 4 D4-09 step 7 stamps `Ir.source.pulledAt`; Phase 6 D6-09 strips it. Phase 4 D4-12 produces `TokenValue.alias.ref` as `TokenVariable.id` (NOT name); Phase 6 D6-10 resolves via internal lookup.
- **Phase 5 (`@designspec/mdx`)** is parallel — runs against the same `Ir` post-pipeline. The two emitters do not interact directly. Phase 7's CLI invokes them in sequence.
- **Phase 7 (`designspec` CLI)** consumes `styleDictionaryEmitter()` per `designspec.config.ts`, calls `emit(ir, ctx)`, aggregates `EmitResult` into the change manifest (`.designspec/last-pull.json` → `tokens.{added,removed,renamed,modified}` and `issues[]`). Phase 7's `init` command writes `style-dictionary.config.cjs` from `defaultSdConfig`. The SD emitter's `EmitResult.removed` flows into `tokens.removed` ONLY for SD-side accounting; Phase 7's CLI cross-correlates with the IR's token identity.
- **`packages/core/tests/public-surface.test.ts`** — Phase 6 does NOT modify this file. Phase 6's own drift test lives at `packages/style-dictionary/tests/public-surface.test.ts` (D6-25).
- **No live-test contract** — Phase 6 has no external service to hit (unlike Phase 4's Figma API). All tests run on `pnpm test`. No `vitest.live.config.ts` for `@designspec/style-dictionary`.
- **CI matrix** (D1-19 — `windows-latest`, `ubuntu-latest`, `macos-latest` × Node 20 + 22; SD v5 requires Node 22+): Phase 6's tests MUST work on Windows Node 22. Use `node:path.join` (cross-platform), `os.tmpdir()` for temp dirs, `fs.mkdtempSync` (cross-platform). Filter callbacks in `defaultSdConfig` use `endsWith('Light.json')` — SD's `token.filePath` is POSIX-normalized so this works cross-platform; verify in test.
</code_context>

<specifics>
## Specific Ideas

- **Pin `style-dictionary: ^5.4.0`** (D6-04). Verified 2026-05-10: latest stable 5.4.0 (April 2026), Apache-2.0 license, native async API, ESM-only on disk, requires Node 22+. Caret-minor pin (not patch-only) because v5 is fast-evolving; integration + determinism tests catch minor-release drift.
- **DTCG envelope (`$value`/`$type`) as the SD source format** (D6-08). Set `usesDtcg: true` in `defaultSdConfig`. SD v5.4.0 added DTCG v2025.10 support; aligns with Tokens Studio + emerging Figma exports. Reject legacy bare-value format — SD v5 docs forbid mixing per-instance, and DTCG is the going-forward standard.
- **One file per (collection, mode)** under `<sourceDir>/<collection>/<mode>.json` (D6-07). Filename neutral to SD; user's config uses `filter: (token) => token.filePath.endsWith('Light.json')` to scope per-mode platforms. Subdirectory per collection prevents mode-name collisions across collections.
- **`defaultSdConfig` ships one platform per mode** (D6-16): `css-light` and `css-dark`, each with its own `selector` (`:root` vs `[data-theme="dark"]`) and `destination` (`tokens.light.css` vs `tokens.dark.css`). User edits the scaffolded `style-dictionary.config.cjs` to tune.
- **Async-only API consumption** (D6-13). `await new StyleDictionary(cfg).buildAllPlatforms()`. No sync option exists in v4+. `StyleDictionary.extend()` is removed in v4+. Top-level dynamic `await import('style-dictionary')` for the CJS bundle (D6-06).
- **Throw on missing config; surface SD invocation errors as Issues** (D6-13, D6-14). ROADMAP success criterion #2 mandates "raises a clear error" → throw. SD invocation errors (broken transform, malformed user config) are recoverable in the sense that Phase 6 already wrote source files; surface as `error`-Issues so Phase 7's CLI maps to exit code 7 without losing the source-file output context.
- **Full rewrite of `<sourceDir>` on each emit** (D6-20). `fs.rm({ recursive, force })` followed by re-creation, gated by `ctx.dryRun`. No frontmatter-marker discriminator (Phase 5 D5-13's pattern doesn't apply — SD source JSON has no analog of user-parked `.mdx` files).
- **Pure source-builder boundary at `src/source-builder/`** (D6-09). Mirrors Phase 5 D5-10/D5-11. `stripForEmit(ir)` pre-pass produces a `SerializableIr` view; `mapTokens(strippedIr)` is pure (zero FS, zero env reads, zero Date.now). Determinism gate: byte-identical SD source JSON across runs.
- **TS IR fixture re-use via copy** (D6-21). `packages/core/tests/fixtures/multi-mode-tokens.ts` → `packages/style-dictionary/tests/fixtures/ir/multi-mode-tokens.ts` copy (NOT cross-package import per D2-26). Plus three new fixtures (`single-collection-single-mode.ts`, `aliased-tokens.ts`, `orphaned-alias.ts`, `empty-ir.ts`).
- **One new runtime dep: `style-dictionary`. Zero new devDeps.** (D6-26, D6-27). Apache-2.0 license; MIT-compatible. Maintains the Phase 5 precedent of one dep per phase when justified by determinism + interop guarantees.
- **`.cjs` for the user's SD config file (per ADR-0001 LOCKED)** (D6-16). SD v5 prefers `.mjs`/`.js`-ESM in docs but `.cjs` still works. ADR-0001 locks the filename; deviation requires a superseding ADR. Function `filter` callbacks work fine in `.cjs`.
- **Cross-platform tests** (CI matrix Node 22 × {linux, mac, windows}): `node:path.join`, `os.tmpdir()`, `fs.mkdtempSync`. SD's `token.filePath` is POSIX-normalized so `endsWith('Light.json')` filters work cross-platform.
</specifics>

<deferred>
## Deferred Ideas

- **Style Dictionary v4 or v3 pin** — rejected (D6-04). v5 is canonical in 2026; v4 is one major behind; v3 is legacy with callback-only API.
- **Legacy bare-value SD source format** — rejected (D6-08). SD v5 forbids mixing formats per-instance; DTCG is the going-forward standard.
- **Tokens Studio's `sd-transforms` integration** — out of scope. Phase 6's IR-driven path bypasses sd-transforms entirely. Users with Tokens Studio JSON exports use sd-transforms themselves in their own config.
- **`.mjs` or `.js`-ESM for the user's SD config file** — rejected for v1 (D6-16). ADR-0001 LOCKS `.cjs`. Future ADR could supersede if v5 ecosystem makes `.cjs` painful in practice.
- **Single-file-per-collection (with mode keys nested inside)** — rejected (D6-07). Requires custom SD parser; `defaultSdConfig` becomes user-hostile.
- **Flat filename layout (`tokens/source/<collection>-<mode>.json`)** — rejected (D6-07). Filenames awkward when collection or mode names contain hyphens; harder to scan visually. Marginal — could revisit if subdirectory creation introduces test fragility.
- **Empty `SdEmitterOptions` (mirroring Phase 5 D5-16)** — rejected (D6-17). SD needs a `sdConfig` path; there's no other channel to pass it.
- **`SdEmitterOptions.sourceDir` required (no default)** — rejected (D6-17). Falling back to `EmitContext.outDir` is more ergonomic; `docs/examples/designspec.config.ts:17` shows it as explicit, but optional reduces user-config noise.
- **In-package SD config fallback (default config used at pull time when user's `.cjs` is missing)** — rejected by ADR-0001 LOCKED + ROADMAP success criterion #2. The `defaultSdConfig` export is for Phase 7's `init` to scaffold INTO a user-owned file, NOT for runtime fallback.
- **Per-file frontmatter-marker cleanup** (Phase 5 D5-13 pattern) — rejected (D6-20). SD source JSON has no analog of user-parked `.mdx` files; full rewrite is simpler and correct.
- **Recoverable SD invocation errors as throws (instead of Issues)** — rejected (D6-13). Source files were already written; throwing loses that context. Soft-Issue lets Phase 7's CLI map to exit code 7 while preserving the partial-success state.
- **Live-test variant** (`vitest.live.config.ts`) — Phase 6 has no external service (SD itself is local). No live test needed; integration tests cover the full SD invocation path.
- **`peerDependencies` for `style-dictionary`** — rejected (D6-26). ADR-0007 + technical-spec line 481 mandate regular `dependencies`; synchronized fixed-versioning means `defaultSdConfig` can ship transform names tied to a specific SD major without per-user version mismatches.
- **CSS-only output (no Tailwind config / no JS module / no platform output)** — rejected (D6-16). `defaultSdConfig` ships CSS custom properties as the *starter*; users edit the scaffolded `.cjs` to add Tailwind / JS / iOS / Android targets. Phase 6 doesn't ship those non-default outputs.
- **Validation of the user's SD config shape before invocation** — out of scope. SD itself validates at `new StyleDictionary(cfg)` time and throws on malformed config; Phase 6 catches and surfaces as Issues. Pre-validating in Phase 6 would duplicate SD's own checks.
- **Atomic write-and-swap** for SD source files — V2-atomic-write-swap per REQUIREMENTS.md. v1 writes directly per technical-spec Resolved Q#4.
- **Per-atomic-plan changesets** — rejected per Phase 2 D2-28 / Phase 3 D3-33 / Phase 4 D4-31 / Phase 5 D5-28 precedent; one bundled changeset at end of phase.
- **Output formats other than CSS custom properties as the default** — out of scope. CSS variables is the documented v1 default per ADR-0001 + PRD Resolved Decision #3. Users add their own formats post-`init`.
- **Cross-package shared test-helpers package** (`@designspec/test-helpers`) — out of scope. Phase 4 / 5 set the per-package-copy precedent for the ~30-LOC `silentLogger`; defer until 4+ packages duplicate the same helper.
- **Frontmatter schema-version migration tooling** for SD source JSON — out of scope. v1 SD source format is DTCG; future versioning is a future ADR's problem.
- **Custom user-configurable SD source filename casing** (e.g. `light.json` vs `Light.json`) — out of scope. Preserve Figma's mode-name casing; deviation requires an option Phase 6 doesn't ship in v1.

### Reviewed Todos (not folded)

None — `gsd-sdk query todo.match-phase 6` returned `todo_count: 0`.
</deferred>
