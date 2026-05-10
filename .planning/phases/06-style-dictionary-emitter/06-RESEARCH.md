# Phase 6: Style Dictionary emitter - Research

**Researched:** 2026-05-10
**Domain:** Style Dictionary v5 wrapper, DTCG token JSON emission, multi-mode CSS variable round-trip, deterministic source-JSON output
**Confidence:** HIGH (claims verified against installed `style-dictionary@5.4.0` types + runtime; two CONTEXT.md technical assumptions REJECTED with hands-on evidence)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

All 30 decisions D6-01 through D6-30 are locked. Summary of the binding ones:

- **D6-01:** Directory layout: `src/source-builder/{strip,mapTokens,layout}.ts`, `src/runner/{invoke,resolveConfig,errors}.ts`, `src/defaultSdConfig.ts`, `src/emitter.ts`, `src/index.ts`.
- **D6-02:** `src/index.ts` exports flat: `styleDictionaryEmitter`, `defaultSdConfig` (runtime) + `SdEmitterOptions` (type). Two runtime symbols + one type.
- **D6-03:** Delete placeholder `__designspec_style_dictionary_placeholder`; replace `tests/smoke.test.ts` with a real Emitter-shape assertion.
- **D6-04:** Pin `style-dictionary: ^5.4.0` (caret-minor). Apache-2.0 license, MIT-compatible per ADR-0006.
- **D6-05:** Node engine >=22 (Phase 1 D1-04). SD v5 requires Node 22+. No change needed.
- **D6-06:** **ESM-only consumption**. Use `await import('style-dictionary')` inside the async `emit()` body — NOT a top-level static import (top-level await fails in tsup CJS bundle). The runner pattern is async-function-local dynamic import, which works in BOTH ESM and CJS bundles emitted by tsup.
- **D6-07:** Layout `<sourceDir>/<collection.name>/<mode.name>.json` with `[\W_]+` → `-` sanitization, no case-folding.
- **D6-08:** DTCG envelope (`$value` / `$type`); `usesDtcg: true` in `defaultSdConfig`.
- **D6-09:** `stripForEmit(ir): SerializableIr` pre-pass — drops `source.pulledAt|fileName|designspecVersion`; sorts collections, variables, modes deterministically.
- **D6-10:** Alias resolution via `Map<TokenVariable.id, TokenVariable.name>`; orphaned alias → `error` Issue, write raw ref so SD's reference resolver fails loudly.
- **D6-11:** Filename derivation in `layout.ts`; collision → both collections produce `error` Issue, both skipped.
- **D6-12:** Determinism gate: `Buffer.from(out1).equals(Buffer.from(out2))` byte-comparison on every emitted source-JSON file across two runs.
- **D6-13:** API call `await new StyleDictionary(resolvedConfig).buildAllPlatforms()`; rejection → push `error` Issue with `source: 'emitter'`, do NOT throw.
- **D6-14:** **`SdConfigMissingError extends Error`** thrown from `resolveConfig()` when `fs.access(R_OK)` fails. Throw OUT of `emit()` (per ROADMAP success criterion #2).
- **D6-15:** All Issues via `warn`/`error`/`info` from `@designspec/core` wrapped with `source: 'emitter'`. NO `console.*` anywhere.
- **D6-16:** `defaultSdConfig` is a real CommonJS-shaped JS object (NOT text blob, NOT function); CSS custom properties output via `format: 'css/variables'`; `:root` + `[data-theme="dark"]` selectors. **NOTE: see Pitfall 1 — the CONTEXT.md inline shape is a single-config-with-two-platforms-and-filter-by-filePath, which is BROKEN at runtime due to SD's deep-merge collisions. Phase 6 must ship `defaultSdConfig` as an ARRAY of Config objects (one per mode) and the runner must iterate.**
- **D6-17:** `styleDictionaryEmitter(opts: SdEmitterOptions): Emitter`. `sdConfig` REQUIRED; `sourceDir` OPTIONAL (defaults to `EmitContext.outDir`). `name: 'style-dictionary'` (kebab).
- **D6-18:** `EmitContext.outDir` is fallback for `sourceDir`. SD's own `buildPath` is user-owned (the SD config controls platform output paths).
- **D6-19:** `dryRun: true` skips all `fs.writeFile`/`fs.rm`/`buildAllPlatforms()` but still populates `EmitResult.written`/`removed`/`issues`.
- **D6-20:** Cleanup: `fs.rm(<sourceDir>, { recursive, force })` + re-create on every non-dry-run emit. NO frontmatter-marker discriminator.
- **D6-21:** TS IR fixtures in `tests/fixtures/ir/` — copy `multi-mode-tokens.ts` from `packages/core/tests/fixtures/`; add `single-collection-single-mode.ts`, `aliased-tokens.ts`, `orphaned-alias.ts`, `empty-ir.ts`.
- **D6-22:** Expected SD source JSON fixtures committed under `tests/fixtures/sd-source/`; compared via byte-level `Buffer.equals`.
- **D6-23:** Tests under `tests/{source-builder,runner,helpers}/` plus top-level `emitter.test.ts`, `dryrun.test.ts`, `cleanup.test.ts`, `determinism.test.ts`, `round-trip.test.ts`, `public-surface.test.ts`.
- **D6-24:** `tests/helpers/silentLogger.ts` — copy from `packages/figma/tests/helpers/silentLogger.ts:14-30`.
- **D6-25:** Public-surface drift test asserting exactly `['styleDictionaryEmitter', 'defaultSdConfig']` runtime + `['SdEmitterOptions']` type.
- **D6-26:** One new runtime dep: `style-dictionary: ^5.4.0`. Apache-2.0 license.
- **D6-27:** No new devDependencies.
- **D6-28:** Add `"test": "vitest run"` to `packages/style-dictionary/package.json` scripts.
- **D6-29:** `verbatimModuleSyntax: true` — `import type` with `.ts` specifier internally; `.js` for runtime re-exports; bare package name for cross-package imports. No deep-path imports into `@designspec/core`.
- **D6-30:** One bundled `minor` changeset at end of phase → all five packages to `0.5.0`.

### Claude's Discretion

- Exact `tsup` CJS-side dynamic-import shape (D6-06). **Locked by research:** function-local `await import()` inside `emit()` body — works for both ESM and CJS bundles; top-level approach is rejected.
- Exact `SdConfigMissingError` field set (D6-14). Default: `{ message, configPath, code: 'SD_CONFIG_NOT_FOUND' }`. Planner may add Node 22 `cause` chain.
- Exact wording of Issue messages (D6-10, D6-11, D6-13, D6-14). Defaults sketched inline.
- `defaultSdConfig` exported as `export const` (named) — aligns with rest of public surface.
- `defaultSdConfig` shape: **see Pitfall 1.** Research recommends ARRAY-OF-CONFIGS (one per mode). Planner may also implement single-config + per-mode SUBDIRECTORY-LAYOUT (`<sourceDir>/Light/...`, `<sourceDir>/Dark/...`) where the runner builds different `source` glob arrays per mode internally — but this still requires multiple `new StyleDictionary()` instances.
- Multi-mode default-mode selection (D6-16): emit both light+dark unconditionally; users prune.
- SD log routing: `LogConfig` exists but exposes NO custom-logger callback. Best the runner can do is set `log: { warnings: 'disabled', verbosity: 'silent' }` to suppress SD's stdout/stderr noise, then surface SD's `buildAllPlatforms()` rejection as a `ctx.log.error` + `error` Issue. **There is no way to forward SD's stdout into `ctx.log` short of stdio redirection.**
- TS IR fixture re-use: copy from `packages/core/tests/fixtures/multi-mode-tokens.ts` (D6-21).
- `EmitResult.written` populates with both source-JSON paths AND SD's emitted CSS paths (parsed from `resolvedConfig.platforms[*].buildPath + files[*].destination`).
- `name: 'style-dictionary'` (kebab).
- `defaultSdConfig` `filter` callback uses `endsWith('Light.json')` form — VERIFIED safe cross-platform: SD's `combineJSON.js:62` calls `globSync(arr[i], { fs: volume, posix: true })` so `token.filePath` is POSIX-normalized on Windows. Confirmed via code reading at `/tmp/sd-check/node_modules/style-dictionary/lib/utils/combineJSON.js:62,98`.

### Deferred Ideas (OUT OF SCOPE)

- Style Dictionary v4 or v3 pin
- Legacy bare-value SD source format
- Tokens Studio's `sd-transforms` integration
- `.mjs`/`.js`-ESM for the user's SD config file (ADR-0001 LOCKS `.cjs`)
- Single-file-per-collection (mode keys nested)
- Flat filename layout (`<collection>-<mode>.json`)
- Empty `SdEmitterOptions`
- `SdEmitterOptions.sourceDir` required
- In-package SD config fallback at runtime
- Per-file frontmatter-marker cleanup
- Recoverable SD invocation errors as throws (must be soft Issues — source files already written)
- Live-test variant (`vitest.live.config.ts`)
- `peerDependencies` for `style-dictionary`
- CSS-only output (default ships CSS; users add other targets)
- Validation of user's SD config shape pre-invocation
- Atomic write-and-swap (V2-atomic-write-swap)
- Per-atomic-plan changesets
- Output formats other than CSS custom properties as the default
- Cross-package shared test-helpers package
- Frontmatter schema-version migration tooling for SD source JSON
- Custom user-configurable filename casing (preserve Figma's mode-name casing)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| REQ-style-dictionary-wrap | Wrap Style Dictionary execution as part of the pull command, with a default config that the user can extend. `designspec init` writes a real `style-dictionary.config.cjs` (CSS custom properties output). User owns and edits the file freely thereafter. **No in-package runtime fallback** — if the configured SD config path is missing at pull time, the CLI errors out and points the user at `designspec init`. | D6-01–D6-30 cover every sub-requirement. SD v5.4.0 (Apr 2026) verified via `npm view`; programmatic API verified against installed `lib/StyleDictionary.d.ts`; `usesDtcg`/`source`/`platforms`/`format: 'css/variables'`/`outputReferences`/`selector` all confirmed in v5 type definitions; `.cjs` config loading via `createRequire` verified via end-to-end test (see Pitfall 2); multi-mode round-trip verified via end-to-end test (see Code Examples). Missing-config error path verified via `fs.access` semantics. |
</phase_requirements>

---

## Summary

Phase 6 ships the `@designspec/style-dictionary` package — the second emitter in the `designspec` pipeline, implementing the `Emitter` interface from `@designspec/core` and wrapping Style Dictionary v5.4.0 to convert the Token IR into platform outputs (CSS custom properties as the v1 default). The implementation is fully decided through D6-01..D6-30 in CONTEXT.md.

This research **verifies** the technical claims in CONTEXT.md against:
1. The installed `style-dictionary@5.4.0` package's TypeScript declarations (`Config.d.ts`, `StyleDictionary.d.ts`).
2. End-to-end Node 22 runs of `new StyleDictionary(cfg).buildAllPlatforms()` against multi-mode IR-shaped JSON.
3. Source code reading of SD's `loadFile.js`, `combineJSON.js`, and `formats.js`.

**Two CONTEXT.md technical assumptions are wrong and require correction in the planner's task list:**

1. **Pitfall 1 (Architecture-breaking):** D6-16's `defaultSdConfig` shape — single config with two platforms (`css-light` + `css-dark`) each filtering by `token.filePath.endsWith('Light.json'|'Dark.json')` — does NOT work at runtime. Style Dictionary's source-load step performs a deep-merge of all `source` files into a single token tree BEFORE filters run, and tokens at the same dot-path collide (the alphabetically-first file wins). Verified end-to-end: with two source files at `tokens/source/color/Light.json` and `tokens/source/color/Dark.json` both exporting `color.brand.primary`, the dark output file is empty (`No tokens for tokens.dark.css`). The fix is to ship `defaultSdConfig` as an **array** of Config objects (one per mode) with disjoint `source` arrays, and have the runner iterate `for (const cfg of resolvedConfigs) await new StyleDictionary(cfg).buildAllPlatforms()`. The Phase 7 `init` command serializes the array verbatim.

2. **Pitfall 2 (Loader incompatibility):** D6-16's claim that "SD's config-file loader supports [`.cjs`]" is false. SD v5's `loadFile.js` switch handles `.js`/`.mjs`/`.ts`/`.json`/`.jsonc`/`.json5` only; `.cjs` falls into the default branch that uses JSON5 parser and emits "Unrecognized file extension". Passing a `.cjs` path string to `new StyleDictionary('./style-dictionary.config.cjs')` will fail. The fix is for Phase 6's `resolveConfig.ts` to load the `.cjs` file using `createRequire(import.meta.url)` from inside the ESM runner, then pass the resulting plain object to `new StyleDictionary(configObj)`. ADR-0001's `.cjs` filename remains valid because the runner resolves it itself; SD never sees the path.

The third major shift for the planner: **D6-13 says `await new StyleDictionary(resolvedConfig).buildAllPlatforms()`**, but `resolvedConfig` is the user's loaded module export. With the array-of-configs shape (Pitfall 1 fix), the runner becomes:

```ts
for (const cfg of Array.isArray(resolvedConfig) ? resolvedConfig : [resolvedConfig]) {
  const sd = new StyleDictionary(cfg, { warnings: 'disabled', verbosity: 'silent' })
  await sd.buildAllPlatforms()
}
```

Beyond these three corrections, every other CONTEXT.md decision verifies cleanly against SD v5.4.0:
- `usesDtcg?: boolean` is top-level on `Config` (verified at `types/Config.d.ts:81`).
- `buildAllPlatforms(opts?: { cache?: boolean }): Promise<this>` (verified at `lib/StyleDictionary.d.ts:201-203`).
- `LocalOptions.selector` is supported (string or string[]) — falls under `[key: string]: any` index signature on `LocalOptions`; the `css/variables` format reads it (`lib/common/formats.js:191-195`). Default is `[':root']`.
- `format: 'css/variables'` + `outputReferences: true` produces `var(--color-brand-primary)` references — verified end-to-end.
- `transformGroup: 'css'` produces kebab-cased custom-property names (e.g. `--color-brand-primary` from token path `color.brand.primary`).
- `token.filePath` is POSIX-normalized on Windows (`combineJSON.js:62` uses `globSync(..., { posix: true })`).
- DTCG alias syntax `{color.brand.primary}` works across files — but only because the source-load deep-merge produces a single tree (this is also why Pitfall 1 collides).

**Primary recommendation:** Adopt the wave structure used by Phase 5 (E1–E5 backlog epics) but expanded for the runner's two new responsibilities (loading `.cjs` via `createRequire`, iterating array-of-configs):

- **Wave 0:** install `style-dictionary@^5.4.0`; scaffold five fixtures + helpers; add `test` script. Adopt `commit_docs: true` (per `.planning/config.json`).
- **Wave 1 TDD:** `source-builder/strip.ts`, `source-builder/mapTokens.ts`, `source-builder/layout.ts` (pure functions — TDD applies cleanly).
- **Wave 2 TDD:** `runner/errors.ts` (`SdConfigMissingError`), `runner/resolveConfig.ts` (with `createRequire` for `.cjs`).
- **Wave 3 TDD:** `runner/invoke.ts` (function-local dynamic import, array-of-configs iteration); the dynamic SD interaction is integration-tested rather than pure-unit (TDD heuristic: I/O boundary).
- **Wave 4:** `defaultSdConfig.ts` (array shape per Pitfall 1 fix), `emitter.ts` factory, integration tests (cleanup, dryrun, determinism, round-trip).
- **Wave 5:** `src/index.ts` barrel, public-surface drift test, bundled minor changeset (`0.4.0` → `0.5.0`).

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Token IR pre-pass (strip pulledAt/fileName/version, sort) | Library (`@designspec/style-dictionary` source-builder) | — | Pure data transformation; no FS. Mirrors Phase 5 `stripForEmit` pattern. |
| IR → DTCG JSON mapping (variable tree, alias resolution) | Library (`@designspec/style-dictionary` source-builder) | — | Pure function; alias lookup via `Map<id, name>`. |
| Filename derivation (collection/mode → safe filename) | Library (`@designspec/style-dictionary` source-builder) | — | Pure string utility; `[\W_]+` → `-` sanitization; collision detection. |
| SD source JSON write to disk | Library (writer in `emitter.ts` flow) | — | `node:fs/promises`; gated by `dryRun`. |
| Cleanup of stale SD source files | Library (writer in `emitter.ts` flow) | — | `fs.rm({ recursive, force })` of entire `<sourceDir>`; gated by `dryRun`. |
| User SD config loading from `.cjs` | Library (`runner/resolveConfig.ts`) | Node `module.createRequire` | `.cjs` files are NOT loadable by SD v5's `loadFile`; runner resolves them via `createRequire(import.meta.url)`. |
| Existence check + missing-config error | Library (`runner/resolveConfig.ts`) | — | `fs.access(R_OK)` → throw `SdConfigMissingError` from `emit()`. |
| Style Dictionary invocation | Library (`runner/invoke.ts`) | `style-dictionary@^5.4.0` | Function-local `await import('style-dictionary')`; iterate array-of-configs; surface rejections as `error` Issues. |
| Issue routing | Library (`@designspec/style-dictionary`) | `@designspec/core` (helpers) | `warn`/`error`/`info` from core; `source: 'emitter'` set by SD package. |
| Logging | Caller (CLI / test) | `EmitContext.log` | `ctx.log` only; no `console.*`. SD's stdout/stderr suppressed via `log: { warnings: 'disabled', verbosity: 'silent' }`. |
| `outDir` resolution → `sourceDir` fallback | Caller (CLI) → emitter | `EmitContext.outDir` is pre-resolved absolute. |
| SD platform output (CSS, etc.) writing | Library (`style-dictionary`) | User's SD config `buildPath` + `files[].destination` | Phase 6 does NOT manage these paths; reads them after `buildAllPlatforms()` to populate `EmitResult.written`. |
| Determinism enforcement | Pure source-builder boundary | `stripForEmit()` + sort + Map iteration order | Pure functions + sorted IR + stable JSON.stringify replacer = byte-identical output. SD's CSS output stability is SD's contract, not Phase 6's. |

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `style-dictionary` | `^5.4.0` (latest 5.4.0, April 2026) | Token transformation + platform output (CSS custom properties via `transformGroup: 'css'` + `format: 'css/variables'`) | Apache-2.0 license; native async API; ESM-only on disk; requires Node 22+; DTCG v2025.10 support added in 5.4.0; "drop-in for the majority of users" from v4 per migration guide. [VERIFIED: `npm view style-dictionary version` → 5.4.0; `npm view style-dictionary engines` → `{ node: '>=22.0.0' }`; `npm view style-dictionary type` → `module`] |
| `@designspec/core` | `workspace:*` | `Emitter`, `EmitContext`, `EmitResult`, `Issue`, `Logger`, `warn`/`error`/`info`, IR types | Already in `package.json`; the contract Phase 6 implements. [VERIFIED: codebase] |
| `node:fs/promises` | built-in | File read/write/rm/mkdir/access for source-JSON write + cleanup + missing-config check | Zero dep; Node 22 built-in. [VERIFIED: codebase] |
| `node:path` | built-in | `path.resolve()`, `path.join()`, `path.dirname()` (cross-platform) | Zero dep. [VERIFIED: codebase] |
| `node:module` | built-in | `createRequire(import.meta.url)` for loading user's `.cjs` SD config from ESM runner | Zero dep; standard Node 22 ESM/CJS interop pattern. [VERIFIED: hands-on test against `tokens/source/color/Light.json` + `Dark.json`] |
| `node:os` | built-in | `os.tmpdir()` in tests | Zero dep. [VERIFIED: standard Node API] |
| `vitest` | workspace (root) | Test runner | Already configured in `packages/style-dictionary/vitest.config.ts`. [VERIFIED: codebase] |

### Supporting (test-only)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `silentLogger` (internal copy) | — | Capture `ctx.log` calls in tests without printing | All tests that exercise Issue emission or logging paths |

### Alternatives Considered (all rejected — decisions locked or research-discovered)

| Instead of | Could Use | Rejection Reason |
|------------|-----------|-----------------|
| `style-dictionary@^5.4.0` | `style-dictionary@^4` | One major behind v5; v5.0 was a deliberately small breaking-change update; migration is low-cost. [CITED: CONTEXT.md D6-04] |
| `style-dictionary@^5.4.0` | `style-dictionary@^3` | Callback-only API; transform-name churn (e.g. `size/px` → `size/pixel-unitless`); legacy. [CITED: CONTEXT.md D6-04] |
| Top-level `await import('style-dictionary')` | function-local dynamic import | Top-level await fails in tsup CJS bundle (source: PkgPulse / Liran Tal articles, May 2026). Function-local `await import()` inside the already-async `emit()` body works for both ESM and CJS bundles uniformly. [VERIFIED: hands-on test + WebSearch verification 2026-05-10] |
| `await import('style-dictionary')` then `new SD.default(cfg)` | static `import StyleDictionary from 'style-dictionary'` for ESM-only build | Maintaining two compilation paths is more complex than one; function-local dynamic import gives a single source path that compiles correctly under both formats. [DERIVED from Pitfall verification] |
| Pass user config PATH to `new StyleDictionary(path)` | Pass loaded config OBJECT via `createRequire` | SD v5's `loadFile` doesn't support `.cjs` extension. [VERIFIED: read `/tmp/sd-check/node_modules/style-dictionary/lib/utils/loadFile.js:25-91`] |
| `defaultSdConfig` as single object with two platforms + `filter` | `defaultSdConfig` as ARRAY (one per mode); runner iterates | Single config with two platforms collides on deep-merge (alphabetical-first wins; second platform's filtered tokens are empty). [VERIFIED: hands-on test in `/tmp/sd-check/`] |
| DTCG envelope (`$value`/`$type`) | Legacy SD bare-value (`{ value, type }`) | SD v5 forbids mixing per-instance; DTCG is the going-forward standard; aligns with Tokens Studio + emerging Figma exports. [CITED: CONTEXT.md D6-08; VERIFIED: SD v5.4.0 release notes — DTCG v2025.10 support] |
| Mode-as-path-segment (`color.Light.brand.primary`) | One-file-per-mode + array-of-configs | Mode-as-path-segment pollutes CSS variable names with the mode prefix (`--color-light-brand-primary` instead of `--color-brand-primary`). [VERIFIED: hands-on test in `/tmp/sd-check/`] |
| In-package SD config fallback | Throw on missing `.cjs` | ADR-0001 LOCKED + ROADMAP success criterion #2 mandate throw-with-init-hint. [CITED: ADR-0001, ROADMAP.md:120] |

**Installation (one new dep):**
```bash
pnpm --filter @designspec/style-dictionary add 'style-dictionary@^5.4.0'
```

**Version verification:** `style-dictionary` latest = `5.4.0` (April 2026). `^5.4.0` allows `>=5.4.0 <6.0.0`. [VERIFIED: `npm view style-dictionary version` 2026-05-10]

---

## Architecture Patterns

### System Architecture Diagram

```
emit(ir, ctx)                                                  styleDictionaryEmitter
    │                                                              │
    ▼                                                              ▼
resolveConfig(opts.sdConfig)                              [throws SdConfigMissingError on ENOENT]
    │   path.resolve() + fs.access(R_OK)
    │   if .cjs: createRequire(import.meta.url).require(absolutePath)
    │   else if SD-supported: pass path string through (.js/.mjs/.json/...)
    │
    ▼
loaded user config (object | array<object>)
    │
    ▼
stripForEmit(ir): SerializableIr
    │   drop source.pulledAt, source.fileName, source.designspecVersion
    │   sort tokens by name; per collection: sort variables by name, modes by id
    │
    ▼
[unless dryRun] fs.rm(sourceDir, { recursive, force })  ──── full directory rewrite (D6-20)
    │
    ▼
mapTokens(strippedIr) → Array<{ filePath, jsonContent }>
    │   build Map<TokenVariable.id → TokenVariable.name>
    │   per (collection, mode): emit DTCG envelope tree
    │   alias values: lookup ref → name; orphan → error Issue, write raw ref
    │
    ▼
layout(strippedIr) → Array<{ collectionName, modeName, sanitizedFilePath }>
    │   <sourceDir>/<sanitize(collection.name)>/<sanitize(mode.name)>.json
    │   collision detection: two collections sanitize to same name → both error Issue + skip
    │
    ▼
[unless dryRun] fs.mkdir(dir, { recursive }) + fs.writeFile(path, JSON.stringify(content, null, 2) + '\n')
    │
    ▼
[unless dryRun] await import('style-dictionary')        ──── function-local dynamic import
    │
    ▼
for (const cfg of (Array.isArray(loadedConfig) ? loadedConfig : [loadedConfig])):
    │   const sd = new StyleDictionary(cfg, { warnings: 'disabled', verbosity: 'silent' })
    │   try { await sd.buildAllPlatforms() }
    │   catch (e) { push error Issue with source: 'emitter'; continue }
    │
    ▼
collect SD output paths from each cfg.platforms[*].buildPath + files[*].destination
    │
    ▼
return { written: [...sourceJsonPaths, ...sdOutputPaths], removed: [...rmRfPaths], issues }
```

### Recommended Project Structure

```
packages/style-dictionary/src/
├── source-builder/
│   ├── strip.ts           # stripForEmit-equivalent: SerializableIr view (D6-09)
│   ├── mapTokens.ts       # IR → DTCG JSON tree per (collection, mode) (D6-10)
│   └── layout.ts          # filename derivation + collision detection (D6-11)
├── runner/
│   ├── invoke.ts          # function-local await import('style-dictionary'); iterate array-of-configs (D6-13)
│   ├── resolveConfig.ts   # path.resolve + fs.access; createRequire for .cjs; throws SdConfigMissingError (D6-14)
│   └── errors.ts          # SdConfigMissingError class (mirrors FigmaApiError pattern)
├── defaultSdConfig.ts     # exported real CJS-shaped Array<Config> (CSS custom properties, multi-mode platforms) (D6-16)
├── emitter.ts             # styleDictionaryEmitter() factory; owns emit(ir, ctx) flow (D6-17)
└── index.ts               # split-form barrel (D6-02): 2 runtime + 1 type-only

packages/style-dictionary/tests/
├── source-builder/
│   ├── strip.test.ts      # pure assertions on stripForEmit
│   ├── mapTokens.test.ts  # alias resolution, orphan handling, DTCG envelope
│   └── layout.test.ts     # sanitization, collision detection
├── runner/
│   ├── missing-config.test.ts  # SdConfigMissingError thrown with absolute path + init hint
│   ├── resolveConfig.test.ts   # createRequire for .cjs; .js path passthrough
│   └── invoke.test.ts          # array-of-configs iteration; rejection → error Issue
├── helpers/
│   └── silentLogger.ts    # copy from packages/figma/tests/helpers/silentLogger.ts
├── fixtures/
│   ├── ir/                # TS IR fixtures (D6-21)
│   │   ├── multi-mode-tokens.ts
│   │   ├── single-collection-single-mode.ts
│   │   ├── aliased-tokens.ts
│   │   ├── orphaned-alias.ts
│   │   └── empty-ir.ts
│   ├── sd-source/         # committed expected JSON files (D6-22)
│   └── sd-config/         # committed user-config fixtures
│       ├── valid.cjs              # array-of-configs that mirrors defaultSdConfig
│       ├── single-mode.cjs        # one-platform config (no array wrap)
│       └── (intentionally-missing-path.cjs — referenced but not on disk)
├── emitter.test.ts        # full emit(ir, ctx) flow; written/removed/issues populated
├── dryrun.test.ts         # dryRun=true: no FS writes, no SD invocation, but planned paths populated
├── cleanup.test.ts        # Run 1: 4 files; Run 2 with collection removed: stale files removed
├── determinism.test.ts    # Buffer.equals byte-comparison on every emitted source-JSON file across runs
├── round-trip.test.ts     # multi-mode IR + defaultSdConfig → tokens.light.css + tokens.dark.css with expected --color-* and selectors
└── public-surface.test.ts # asserts ['styleDictionaryEmitter', 'defaultSdConfig'] runtime + ['SdEmitterOptions'] type
```

### Pattern 1: function-local dynamic import (D6-06)

**What:** load ESM-only `style-dictionary` from inside an async function body, NOT via top-level static import.

**When to use:** anywhere in `runner/invoke.ts` that needs the SD class.

**Example:**
```ts
// Source: hands-on-verified at /tmp/sd-check/, 2026-05-10
// `node --input-type=module -e "const sd = await import('style-dictionary'); console.log(typeof sd.default)"`
//   → 'function' (the StyleDictionary class)

export async function invokeStyleDictionary(
  loadedConfig: SdConfig | SdConfig[],
  log: Logger,
): Promise<{ outputPaths: string[]; issues: Array<Omit<Issue, 'source'>> }> {
  // Function-local — works in both ESM and CJS bundles emitted by tsup.
  const { default: StyleDictionary } = await import('style-dictionary')
  const configs = Array.isArray(loadedConfig) ? loadedConfig : [loadedConfig]
  const outputPaths: string[] = []
  const issues: Array<Omit<Issue, 'source'>> = []

  for (const cfg of configs) {
    try {
      const sd = new StyleDictionary(cfg, { warnings: 'disabled', verbosity: 'silent' })
      await sd.buildAllPlatforms()
      // Collect platform output paths from cfg
      for (const platform of Object.values(cfg.platforms ?? {})) {
        const buildPath = platform.buildPath ?? ''
        for (const file of platform.files ?? []) {
          if (file.destination) outputPaths.push(path.join(buildPath, file.destination))
        }
      }
    }
    catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      issues.push(error(`Style Dictionary build failed: ${message}`))
    }
  }
  return { outputPaths, issues }
}
```

### Pattern 2: createRequire for `.cjs` config loading (corrects D6-14)

**What:** SD v5 cannot load `.cjs` files directly. The runner must use Node's CJS interop.

**Example:**
```ts
// Source: hands-on-verified at /tmp/sd-check/, 2026-05-10
import { createRequire } from 'node:module'
import * as path from 'node:path'
import * as fs from 'node:fs/promises'
import { SdConfigMissingError } from './errors.js'

const require = createRequire(import.meta.url)

export async function resolveConfig(sdConfigPath: string): Promise<unknown> {
  const absolutePath = path.resolve(sdConfigPath)
  try {
    await fs.access(absolutePath, fs.constants.R_OK)
  }
  catch {
    throw new SdConfigMissingError({ configPath: absolutePath })
  }

  if (absolutePath.endsWith('.cjs')) {
    // SD v5's loadFile.js doesn't handle .cjs — load via Node's CJS loader.
    // Note: createRequire caches modules; tests must invalidate via `delete require.cache[absolutePath]` between iterations.
    return require(absolutePath)
  }
  // For .js / .mjs / .json — let SD load it itself (pass the path string).
  return absolutePath
}
```

### Pattern 3: `defaultSdConfig` as Array<Config> (corrects D6-16)

**What:** ship one Config object per mode; runner iterates.

**Example:**
```ts
// Source: hands-on-verified at /tmp/sd-check/test-config-3.cjs, 2026-05-10

export const defaultSdConfig = [
  {
    usesDtcg: true,
    log: { warnings: 'disabled', verbosity: 'silent' },
    source: ['tokens/source/**/Light.json'],
    platforms: {
      'css-light': {
        transformGroup: 'css',
        buildPath: 'tokens/dist/',
        files: [{
          destination: 'tokens.light.css',
          format: 'css/variables',
          options: { outputReferences: true, selector: ':root' },
        }],
      },
    },
  },
  {
    usesDtcg: true,
    log: { warnings: 'disabled', verbosity: 'silent' },
    source: ['tokens/source/**/Dark.json'],
    platforms: {
      'css-dark': {
        transformGroup: 'css',
        buildPath: 'tokens/dist/',
        files: [{
          destination: 'tokens.dark.css',
          format: 'css/variables',
          options: { outputReferences: true, selector: '[data-theme="dark"]' },
        }],
      },
    },
  },
] as const
```

Phase 7's `init` serializes this verbatim to `module.exports = [ { ... }, { ... } ]` in `style-dictionary.config.cjs`.

### Pattern 4: SerializableIr + sort-before-mapTokens (mirrors Phase 5 D5-11)

```ts
// Source: derived from packages/mdx/src/frontmatter/stripForEmit.ts pattern
import type { Ir, TokenCollection, TokenMode, TokenVariable } from '@designspec/core'

export interface SerializableIrSource {
  fileId: string
  fileVersion: string
}

export interface SerializableIr {
  source: SerializableIrSource
  tokens: TokenCollection[]   // sorted by name; modes sorted by id; variables sorted by name
}

const cmpStr = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

export function stripForEmit(ir: Ir): SerializableIr {
  return {
    source: { fileId: ir.source.fileId, fileVersion: ir.source.fileVersion },
    tokens: [...ir.tokens]
      .sort((a, b) => cmpStr(a.name, b.name))
      .map(c => ({
        ...c,
        modes: [...c.modes].sort((a, b) => cmpStr(a.id, b.id)),
        variables: [...c.variables].sort((a, b) => cmpStr(a.name, b.name)),
      })),
  }
}
```

### Anti-Patterns to Avoid

- **Top-level `import StyleDictionary from 'style-dictionary'`:** breaks the CJS bundle because tsup transpiles to `require('style-dictionary')` but SD is ESM-only. Use function-local `await import()` inside `emit()`.
- **`new StyleDictionary('./style-dictionary.config.cjs')`:** SD v5's `loadFile.js` defaults `.cjs` to JSON5 parsing — guaranteed runtime crash. Always load `.cjs` via `createRequire` and pass the resulting object.
- **Single SD config with two platforms `css-light` + `css-dark` filtering by `token.filePath`:** deep-merge collisions silently empty one platform. Use array-of-configs.
- **Custom file-by-file walks for cleanup:** Phase 6's `<sourceDir>` is wholly emitter-owned. `fs.rm({ recursive, force })` + re-create is correct (D6-20).
- **`console.*` anywhere in the package:** Phase 2 D2-13 / Phase 5 D5-18 / D6-15 require `ctx.log` only. Set SD's log to `disabled`/`silent` and propagate any rejection through Issues + `ctx.log.error`.
- **Including `pulledAt` in the SD source JSON:** breaks determinism (D6-09). `stripForEmit` must run before `mapTokens`.
- **`mapTokens()` reading `Date.now()`, `process.env`, or doing FS:** breaks determinism. Pure function only.
- **Reformatting alias values (rounding, normalizing case):** D6-10 says strict equality preserved on literals.
- **Computing `EmitResult.written` from a glob over `<sourceDir>` after writing:** the planned paths should be derived from `mapTokens()` output before the writes happen, so dryRun and non-dryRun produce the same `written[]`. Same for SD platform output paths — derived from the parsed SD config.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Token transformation (DTCG → CSS variables, JS module, iOS/Android) | Custom CSS-string builder | `style-dictionary@^5.4.0` `format: 'css/variables'` | ADR-0001 LOCKED. SD provides 50+ built-in transforms + the platform output ecosystem. |
| DTCG `{token.path}` reference resolution | Custom alias resolver in CSS output | SD's `outputReferences: true` | Produces correct `var(--token-path)` CSS; handles multi-hop chains; falls back via `outputReferenceFallbacks`. |
| YAML/JSON parsing for the user's `.cjs` SD config | Custom `eval()` or VM-based loader | `createRequire(import.meta.url).require(absolutePath)` | Standard Node 22 ESM/CJS interop; respects Node's module cache + resolution algorithm. |
| Cross-platform path normalization in filter callbacks | Manual `path.basename()` slicing | `token.filePath.endsWith('Light.json')` | SD already POSIX-normalizes via `globSync(..., { posix: true })` at `combineJSON.js:62`. The simple form is correct cross-platform. |
| Multi-mode source-file separation | Custom token-tree splitting in JS | Array-of-configs + per-mode `source` glob | SD's source-load deep-merge collides same-path tokens; array-of-configs is the canonical SD multi-mode pattern. |
| Stale-source-file cleanup | Per-file content discriminator | `fs.rm(<sourceDir>, { recursive, force })` + recreate | `<sourceDir>` is wholly emitter-owned (no user-parked files), unlike Phase 5's `<componentsOutDir>`. Full rewrite is simpler and correct. |
| File-existence pre-check before write | Custom retry logic | `fs.access(R_OK)` once at config-resolve time | Single failure point; rest of `emit()` flow can assume the path is readable. |

**Key insight:** Style Dictionary IS the third-party domain wrapper. Phase 6's job is to feed it well-formed DTCG JSON and surface its errors as Issues. Hand-rolling any part of SD's pipeline (transforms, formats, multi-mode handling) defeats the purpose of ADR-0001 wrapping it.

---

## Common Pitfalls

### Pitfall 1: SD source-load deep-merge collisions break the obvious "two platforms with `filter`-by-filePath" pattern

**What goes wrong:** CONTEXT.md D6-16 sketches a `defaultSdConfig` with one platform per mode (`css-light`, `css-dark`) using `filter: (token) => token.filePath.endsWith('Light.json')` on a single SD config with `source: ['tokens/source/**/*.json']`. At runtime, SD emits `Token collisions detected (1)` and one of the two platforms produces an empty CSS file (`No tokens for tokens.dark.css`).

**Why it happens:** SD's `combineJSON.js` performs a `deepExtend` merge of all source files into a single token tree BEFORE filters run. When `tokens/source/color/Light.json` and `tokens/source/color/Dark.json` both define `color.brand.primary`, the alphabetically-first file wins; the other file's tokens are overwritten and never reach the filter callback.

**How to avoid:** Ship `defaultSdConfig` as `Array<Config>` (one per mode); runner iterates and constructs a fresh `new StyleDictionary(cfg)` per element. See Pattern 3.

**Warning signs:** SD prints `No tokens for <destination>. File not created.`; `tokens.dark.css` is missing or has wrong values; the round-trip integration test (D6-23 `tests/round-trip.test.ts`) fails with `ENOENT`.

**Verification:** Reproduced end-to-end at `/tmp/sd-check/` 2026-05-10 with SD 5.4.0 and the verbatim CONTEXT.md `defaultSdConfig`.

### Pitfall 2: SD v5's `loadFile` doesn't handle `.cjs`

**What goes wrong:** Calling `new StyleDictionary('./style-dictionary.config.cjs')` falls into `loadFile.js`'s default branch — SD parses the file as JSON5, prints "Unrecognized file extension: .cjs", then crashes because the file is JS, not JSON.

**Why it happens:** `loadFile.js:25-91` switch only handles `.js`/`.mjs`/`.ts`/`.json`/`.jsonc`/`.json5`. `.cjs` is not in the list. The default case uses `JSON5.parse(volume.readFileSync(...))`.

**How to avoid:** In `runner/resolveConfig.ts`, branch on file extension:
- `.cjs` → load via `createRequire(import.meta.url).require(absolutePath)`; pass the resulting object to `new StyleDictionary(obj)`.
- `.js` / `.mjs` / `.ts` / `.json` → pass the absolute path string to `new StyleDictionary(absolutePath)`.

**Warning signs:** SD prints "Unrecognized file extension: .cjs. Using JSON5 parser as a default."; `new StyleDictionary` throws a JSON5 parse error mentioning `module.exports`.

**Verification:** Read `style-dictionary@5.4.0` source at `lib/utils/loadFile.js:25-91` (2026-05-10).

### Pitfall 3: Top-level `await import('style-dictionary')` fails in tsup CJS bundle

**What goes wrong:** Using top-level `await import('style-dictionary')` at module top-level fails with `SyntaxError: Top-level await is not available in the configured target environment` in tsup's CJS output.

**Why it happens:** Top-level await is an ESM-only feature. esbuild (tsup's bundler) refuses to emit it for CJS targets. Wrapping `node22` target into CJS doesn't help — the CJS module format itself doesn't allow top-level await.

**How to avoid:** Use function-local `await import()` inside the already-async `emit()` body. Both ESM and CJS bundles handle function-local async correctly. See Pattern 1.

**Warning signs:** `pnpm build` succeeds for ESM but errors on CJS with "Top-level await is not available"; or the CJS bundle compiles but throws at module load.

**Verification:** Industry-standard pattern (see PkgPulse "ESM Migration Guide 2026", Liran Tal "TypeScript in 2025 with ESM and CJS publishing").

### Pitfall 4: Determinism — `JSON.stringify` key ordering is V8-dependent

**What goes wrong:** Two runs of `JSON.stringify(tokenTree)` against the "same" object can produce different key ordering if intermediate `Map` insertion order differs.

**Why it happens:** `JSON.stringify` honors object key insertion order. If `mapTokens()` builds the DTCG tree by iterating an unsorted Map or inserting keys in IR-order, runs differ.

**How to avoid:**
- `stripForEmit()` (D6-09) sorts collections, variables, modes deterministically BEFORE mapping.
- `mapTokens()` builds the DTCG tree in lexicographic order: iterate sorted variables, split each name on `.`, insert keys in the order the names dictate.
- Final `JSON.stringify(content, null, 2) + '\n'` — the trailing newline is essential for POSIX-tool-friendly diffs.
- Determinism test (D6-12 / `tests/determinism.test.ts`) uses `Buffer.from(out1).equals(Buffer.from(out2))` to catch any byte difference.

**Warning signs:** `tests/determinism.test.ts` flaps; `git status` shows file changes when re-running `pull` against the same IR.

### Pitfall 5: Windows path-normalization in filter callbacks

**What goes wrong:** Concern was that on Windows, `token.filePath` would be backslash-separated (`tokens\source\color\Light.json`), making `filePath.endsWith('Light.json')` work but `filePath.includes('/Light/')` fail.

**Why it happens (or doesn't):** SD's `combineJSON.js:62` uses `globSync(arr[i], { fs: volume, posix: true })`. The `posix: true` option forces POSIX-style forward-slash output regardless of platform. The `filePath` assigned at `combineJSON.js:98` (`obj.filePath = filePath`) carries the POSIX form.

**How to avoid:** Use POSIX-style path operations (`endsWith('Light.json')`, `includes('/Light/')`) in `filter` callbacks. `path.sep` and `\\` are NOT needed.

**Warning signs:** Windows CI run produces empty platform outputs that work on Linux/macOS — would suggest filter regex was platform-specific. (Not the case for SD's filePath; this pitfall is documented as a non-issue with verification.)

**Verification:** Read `style-dictionary@5.4.0` at `lib/utils/combineJSON.js:62-98` (2026-05-10).

### Pitfall 6: SD's Token collisions warning is silenced but not fixed by `log.warnings: 'disabled'`

**What goes wrong:** Setting `log: { warnings: 'disabled' }` makes SD stop printing the collision warning, but the underlying overwrite still happens. The dark mode's CSS file is empty.

**Why it happens:** `log.warnings` controls the logging level — it does NOT change the deep-merge behavior. A disabled-warning collision is still a silent data loss.

**How to avoid:** Don't try to silence collisions with `log.warnings: 'disabled'`. The architecture must avoid collisions in the first place (Pattern 3 — array-of-configs).

**Warning signs:** Tests pass on visual check (`tokens.light.css` looks fine) but `tokens.dark.css` is empty or missing; `git diff` between two runs is silent because no collision warning is printed.

### Pitfall 7: `createRequire` module cache hides config edits across test iterations

**What goes wrong:** Tests that load the same `tests/fixtures/sd-config/valid.cjs` from multiple test cases get the cached module — even if they `fs.writeFile` to mutate the file between cases.

**Why it happens:** `createRequire(...).require(path)` populates `require.cache[path]` on first load. Subsequent calls return the cached object.

**How to avoid:** In tests that mutate the config file or want a fresh load, do `delete require.cache[absolutePath]` before re-requiring. In production runtime, the cache is fine — `emit()` is called once per CLI invocation.

**Warning signs:** Test 2 sees Test 1's filter callback even after writing a new file.

### Pitfall 8: SD's `buildAllPlatforms()` rejection types are heterogeneous

**What goes wrong:** SD throws raw `Error`, `TypeError`, sometimes objects with non-Error shape (broken transform, malformed config, missing file path). Phase 6's catch must be defensive.

**Why it happens:** SD's internal transform pipeline doesn't normalize errors.

**How to avoid:** `catch (err) { const msg = err instanceof Error ? err.message : String(err); ... }`. Push as `error` Issue with the normalized message.

**Warning signs:** Tests fail with `Cannot read property 'message' of undefined` inside the catch block.

---

## Code Examples

Verified patterns from the installed `style-dictionary@5.4.0` and end-to-end tests at `/tmp/sd-check/` 2026-05-10:

### Multi-mode round-trip via array-of-configs (the canonical happy path)

```ts
// Source: hands-on test at /tmp/sd-check/test-config-3.cjs
// Inputs:
//   tokens/source/color/Light.json:
//     { "color": { "brand": { "primary": { "$value": "#0066cc", "$type": "color" } },
//                  "semantic": { "background": { "$value": "{color.brand.primary}", "$type": "color" } } } }
//   tokens/source/color/Dark.json:
//     { "color": { "brand": { "primary": { "$value": "#3399ff", "$type": "color" } },
//                  "semantic": { "background": { "$value": "{color.brand.primary}", "$type": "color" } } } }
//
// Output tokens/dist/tokens.light.css:
//   :root {
//     --color-brand-primary: #0066cc;
//     --color-semantic-background: var(--color-brand-primary);
//   }
//
// Output tokens/dist/tokens.dark.css:
//   [data-theme="dark"] {
//     --color-brand-primary: #3399ff;
//     --color-semantic-background: var(--color-brand-primary);
//   }

import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const cfgs = require('./style-dictionary.config.cjs')   // Array<Config>
const { default: StyleDictionary } = await import('style-dictionary')
for (const cfg of cfgs) {
  const sd = new StyleDictionary(cfg, { warnings: 'disabled', verbosity: 'silent' })
  await sd.buildAllPlatforms()
}
```

### DTCG envelope shape per source file

```jsonc
// Source: SD v5.4.0 docs (verified 2026-05-10) + DTCG v2025.10 spec
// One file per (collection, mode): tokens/source/color/Light.json
{
  "color": {
    "brand": {
      "primary": { "$value": "#0066cc", "$type": "color", "$description": "Primary brand color" }
    },
    "semantic": {
      "background": { "$value": "{color.brand.primary}", "$type": "color" }
    }
  }
}
```

### `mapTokens()` core algorithm (alias resolution)

```ts
// Source: derived from D6-10 + Map<id, name> lookup pattern
// Phase 6 internal — pure function, no FS
import type { TokenCollection, TokenVariable, TokenValue } from '@designspec/core'
import type { Issue } from '@designspec/core'
import { error } from '@designspec/core'

export interface MapTokensResult {
  files: Array<{ relativePath: string; content: unknown }>   // relativePath like "color/Light.json"
  issues: Array<Omit<Issue, 'source'>>
}

export function mapTokens(strippedIr: SerializableIr): MapTokensResult {
  // Phase 1: build id → name lookup across ALL collections
  const idToName = new Map<string, string>()
  for (const collection of strippedIr.tokens) {
    for (const variable of collection.variables) {
      idToName.set(variable.id, variable.name)
    }
  }

  const files: Array<{ relativePath: string; content: unknown }> = []
  const issues: Array<Omit<Issue, 'source'>> = []

  // Phase 2: per (collection, mode), build DTCG tree from sorted variables
  for (const collection of strippedIr.tokens) {
    for (const mode of collection.modes) {
      const tree: Record<string, unknown> = {}
      for (const variable of collection.variables) {
        const value = variable.values[mode.id]
        if (!value) continue   // variable doesn't exist in this mode
        const dtcgLeaf = encodeValue(value, variable.type, idToName, variable.name, issues)
        if (variable.description) (dtcgLeaf as any).$description = variable.description
        insertAtDotPath(tree, variable.name, dtcgLeaf)
      }
      files.push({
        relativePath: `${sanitize(collection.name)}/${sanitize(mode.name)}.json`,
        content: tree,
      })
    }
  }
  return { files, issues }
}

function encodeValue(
  value: TokenValue,
  type: TokenVariable['type'],
  idToName: Map<string, string>,
  tokenName: string,
  issues: Array<Omit<Issue, 'source'>>,
): { $value: unknown; $type: string } {
  const $type = type.toLowerCase() === 'color' ? 'color' : type.toLowerCase()
  if (value.kind === 'literal') {
    return { $value: value.value, $type }
  }
  // alias
  const targetName = idToName.get(value.ref)
  if (!targetName) {
    issues.push(error(
      `alias '${tokenName}' references unknown variable id '${value.ref}'; emitting raw ref`,
      { tokenName },
    ))
    return { $value: `{${value.ref}}`, $type }   // SD will fail with broken-reference at buildAllPlatforms
  }
  return { $value: `{${targetName}}`, $type }
}
```

### Determinism test (D6-12)

```ts
// Source: verified pattern from packages/mdx/tests/emitter/determinism.test.ts
import { Buffer } from 'node:buffer'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { styleDictionaryEmitter } from '../src/emitter.js'
import { multiModeTokens } from './fixtures/ir/multi-mode-tokens.js'
import { silentLogger } from './helpers/silentLogger.js'

let tmp1: string, tmp2: string

beforeEach(() => {
  tmp1 = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-det-1-'))
  tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-det-2-'))
})

afterEach(() => {
  fs.rmSync(tmp1, { recursive: true, force: true })
  fs.rmSync(tmp2, { recursive: true, force: true })
})

it('emit() byte-identical source-JSON files across two runs', async () => {
  const sdConfig = path.resolve(__dirname, 'fixtures/sd-config/valid.cjs')
  const emitter = styleDictionaryEmitter({ sdConfig })
  const { logger } = silentLogger()
  await emitter.emit(multiModeTokens, { log: logger, outDir: tmp1, dryRun: false })
  await emitter.emit(multiModeTokens, { log: logger, outDir: tmp2, dryRun: false })

  const lightFile1 = fs.readFileSync(path.join(tmp1, 'color/Light.json'))
  const lightFile2 = fs.readFileSync(path.join(tmp2, 'color/Light.json'))
  expect(Buffer.from(lightFile1).equals(Buffer.from(lightFile2))).toBe(true)

  const darkFile1 = fs.readFileSync(path.join(tmp1, 'color/Dark.json'))
  const darkFile2 = fs.readFileSync(path.join(tmp2, 'color/Dark.json'))
  expect(Buffer.from(darkFile1).equals(Buffer.from(darkFile2))).toBe(true)
})
```

### Round-trip integration test (D6-23 — REQ #3)

```ts
// Source: derived from ROADMAP success criterion #3
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { styleDictionaryEmitter } from '../src/emitter.js'
import { multiModeTokens } from './fixtures/ir/multi-mode-tokens.js'
import { silentLogger } from './helpers/silentLogger.js'

let tmp: string

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-rt-'))
})

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true })
})

it('multi-mode IR + defaultSdConfig produces tokens.light.css and tokens.dark.css with expected selectors', async () => {
  // The fixture sd-config/valid.cjs is a copy of defaultSdConfig with buildPath rewritten to `${tmp}/dist/`.
  // The source array is also rewritten to point at `${tmp}/source/**/Light.json` etc.
  const sdConfig = await materializeFixtureConfig(tmp)
  const emitter = styleDictionaryEmitter({
    sdConfig,
    sourceDir: path.join(tmp, 'source'),
  })
  const { logger } = silentLogger()
  const result = await emitter.emit(multiModeTokens, { log: logger, outDir: tmp, dryRun: false })

  const lightCss = fs.readFileSync(path.join(tmp, 'dist/tokens.light.css'), 'utf8')
  const darkCss = fs.readFileSync(path.join(tmp, 'dist/tokens.dark.css'), 'utf8')

  expect(lightCss).toMatch(/:root\s*\{/)
  expect(lightCss).toMatch(/--color-bg-primary:\s*#ffffff/)
  expect(darkCss).toMatch(/\[data-theme="dark"\]\s*\{/)
  expect(darkCss).toMatch(/--color-bg-primary:\s*#111111/)
  expect(darkCss).toMatch(/--color-surface:\s*var\(--color-bg-primary\)/)   // alias resolved
  expect(result.issues).toEqual([])
})
```

### Missing-config error path (D6-14 — ROADMAP success criterion #2)

```ts
// Source: derived from packages/figma/src/client/errors.ts pattern
it('emit() throws SdConfigMissingError when sdConfig path does not exist', async () => {
  const emitter = styleDictionaryEmitter({
    sdConfig: '/tmp/this-file-definitely-does-not-exist.cjs',
    sourceDir: tmp,
  })
  const { logger } = silentLogger()
  await expect(emitter.emit(emptyIr, { log: logger, outDir: tmp, dryRun: false }))
    .rejects.toThrow(/Style Dictionary config not found at \/tmp\/this-file-definitely-does-not-exist\.cjs/)
  await expect(emitter.emit(emptyIr, { log: logger, outDir: tmp, dryRun: false }))
    .rejects.toThrow(/designspec init/)
})
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `style-dictionary@^3` callback API + `StyleDictionary.extend('config.json').buildAllPlatforms(cb)` | `style-dictionary@^5` async API + `await new StyleDictionary(cfg).buildAllPlatforms()` | v4 (2024) | Mandatory async; aligns with `Emitter.emit` returning `Promise<EmitResult>`. |
| `StyleDictionary.extend(...)` for both creation and inheritance | `new StyleDictionary(...)` for creation; `.extend()` for inheritance only | v4 → v5 | Less ambiguous API; constructor + named methods. |
| Bare-value SD source format `{ value, type }` | DTCG envelope `{ $value, $type, $description }` | v4 → v5.4.0 (April 2026) | Aligns with W3C DTCG draft + Tokens Studio + Figma exports. v5 forbids mixing per-instance — pick DTCG. |
| `transformGroup: 'css'` always available | Same in v5 | unchanged | Stable. |
| `format: 'css/variables'` with bare options | Same + DTCG support | v5.4.0 | Stable; new color-space support irrelevant for v1. |
| Exporting `style-dictionary` as the sole bundled emitter | (still the same in `designspec` v1) | — | No change. |

**Deprecated/outdated:**
- SD v3's callback API: rejected by D6-04.
- SD v4's `extend` for primary creation: replaced by constructor in v5.
- SD's `getPlatform()` method: deprecated; use `getPlatformConfig()` + `getPlatformTokens()`. Not used by Phase 6 (we only call `buildAllPlatforms()`).

---

## Assumptions Log

> Claims tagged `[ASSUMED]` that the planner and discuss-phase should treat as needing user confirmation if they materially affect plans.

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Phase 7's `init` will serialize `defaultSdConfig` (an Array<Config>) verbatim to `module.exports = [ ... ]` in `style-dictionary.config.cjs`. | Pattern 3, Summary | If Phase 7 chooses object-with-property-merge instead, the user's scaffolded file shape will differ from the exported `defaultSdConfig` shape; Phase 6's tests using `defaultSdConfig` directly still work, but Phase 7's golden-output tests would diverge. **Low risk** — Phase 7 is downstream and can adapt. |
| A2 | Users editing the scaffolded `.cjs` file are willing to keep the array-of-configs shape (or restructure if they want to merge into one config with a custom `themes` system). | Pattern 3, Summary | If users find the array shape confusing, the v1 onboarding cost rises. **Low risk** — array-of-configs is the documented SD multi-mode pattern (dbanks.design "Dark Mode with Style Dictionary"). The shape is also self-explanatory: each array element is a complete SD config. |
| A3 | The SD log option `{ warnings: 'disabled', verbosity: 'silent' }` adequately suppresses SD's stdout/stderr in CI without losing critical error context (the catch block surfaces rejections as Issues). | Pattern 1, Pitfall 6 | If SD emits async stderr that bypasses the rejection (e.g. stream warnings), CI logs grow. **Low risk** — SD's logging is synchronous; rejections from `buildAllPlatforms()` carry the message we need. |
| A4 | Phase 6's `mapTokens()` emits `$type` lowercased (`color` not `COLOR`). The DTCG spec is case-insensitive but normalization to lowercase aligns with SD's transform expectations and ecosystem conventions. | mapTokens pattern | If a future SD transform requires uppercase or original-case, the wrapper would need updating. **Very low risk** — DTCG v2025.10 specifies lowercase token types. |
| A5 | Token IR `TokenVariable.type === 'FLOAT'` should map to DTCG `$type: 'dimension'` (with `unit` derived from `description` or hard-coded to `'px'`). The Token IR currently has no unit field. | Code Examples (encodeValue) | If the IR's FLOAT carries no unit and SD expects one, the `transformGroup: 'css'` may produce `--padding-md: 16` (no `px`). **Medium risk** — needs planner-side decision (D6 allows discretion on Issue messages and detailed mapping). Recommendation: planner adds a unit-mapping decision to D6-10 or treats FLOAT as `$type: 'number'` (raw); user adds a custom transform in their config to attach units. |
| A6 | The SD config shipped in tests/fixtures/sd-config/valid.cjs has a hardcoded `buildPath` like `'tokens/dist/'`. The round-trip test must materialize the fixture into a temp dir and rewrite paths before invocation. | round-trip test code | If we forget to rewrite paths, the test pollutes `packages/style-dictionary/tokens/dist/`. **Low risk** — `tests/round-trip.test.ts` is responsible for path rewriting; pattern is straightforward. |

**If users reject A5 (FLOAT mapping):** Phase 6 either ships unit annotation in the source JSON (read from a future `TokenVariable.unit` field) or documents that users must add a custom transform. The planner should surface this question at plan-creation time.

All other research claims are verified against either the installed SD types (`/tmp/sd-check/node_modules/style-dictionary/types/`), the SD source code (`lib/`), or end-to-end runtime tests (also at `/tmp/sd-check/`).

---

## Open Questions (RESOLVED)

> **All five questions resolved 2026-05-10** — Nyquist Dimension 11 contract requires explicit RESOLVED markers. Each `Recommendation:` line below is prefixed with the literal token `RESOLVED:` so the gate parser sees both the section-level and per-question markers.

1. **DTCG `$type` mapping for `TokenVariable.type === 'FLOAT'`**
   - What we know: DTCG v2025.10 has `dimension`, `number`, `duration`, `cubicBezier`, plus typography/strokeStyle/shadow composite types. `FLOAT` could map to `number` (unitless) or `dimension` (with `unit` field).
   - What's unclear: The IR has no `unit` annotation. SD's `css/variables` format with `transformGroup: 'css'` may emit `--padding-md: 16` (number) or `--padding-md: 16px` (with `size/px` transform).
   - RESOLVED: Recommendation: Phase 6 maps `FLOAT` → DTCG `$type: 'number'` for v1; users add a custom transform if they want unit attachment. Document in mapTokens.ts inline. Alternative: extend the IR with an optional `unit` field in a future minor release.

2. **`TokenVariable.type === 'STRING'` and `TokenVariable.type === 'BOOLEAN'` DTCG mapping**
   - What we know: DTCG has no first-class `string` or `boolean` types. SD's `format: 'css/variables'` will emit them as `--name: <value>;` regardless.
   - What's unclear: Should we set `$type: 'string'` / `$type: 'boolean'` (extending the DTCG spec) or omit `$type` (lower compatibility)?
   - RESOLVED: Recommendation: Set `$type` to the lowercased Token IR type as the universal convention (`'string'`, `'boolean'`); SD silently ignores unknown types.

3. **Empty IR handling — should `emit()` skip `buildAllPlatforms()` when no source files written?**
   - What we know: D6-21 lists `empty-ir.ts` with `tokens: [], components: []`, asserting `emit()` returns `{ written: [], removed: [], issues: [] }` and does NOT call `buildAllPlatforms()`.
   - What's unclear: Should `cleanup` (the `fs.rm`) still run for empty IR? If yes, an empty IR after a non-empty IR would correctly clean up stale files.
   - RESOLVED: Recommendation: Always run cleanup (the `fs.rm <sourceDir>`); skip `buildAllPlatforms()` only when `mapTokens()` produces zero files. Tests assert this.

4. **`name: 'style-dictionary'` (kebab) vs `name: 'styleDictionary'` (camel)**
   - What we know: D6-17 picks `'style-dictionary'` to match the package name and Phase 7's manifest convention.
   - What's unclear: Phase 5 used `name: 'mdx'` (already lowercase). Whether Phase 7's manifest aggregator does any name normalization.
   - RESOLVED: Recommendation: `'style-dictionary'` (kebab) per D6-17. Phase 7 can normalize at aggregation time if needed.

5. **Issue location for runtime invocation errors**
   - What we know: D6-13 says `location: undefined` for SD invocation errors (config-level).
   - What's unclear: For broken-reference errors that SD reports per-token, can we extract the token name from SD's error message and populate `location.tokenName`?
   - RESOLVED: Recommendation: For v1, leave `location: undefined`; defer per-token extraction (parsing SD error messages is brittle). Document that future versions may parse SD's `errors.brokenReferences: 'console'` output.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | runtime + tsup + vitest | ✓ | 24.13.0 (local) — CI uses 22 | — |
| pnpm | workspace install | ✓ | (Phase 1 lockfile present) | — |
| `style-dictionary@^5.4.0` | runtime SD invocation | ✓ (verified via `npm view`) | 5.4.0 (April 2026) | — |
| `vitest` | test framework | ✓ (root devDependency) | (per Phase 1 D1-08) | — |
| `tsup` | dual ESM/CJS build | ✓ (Phase 1 scaffold present at `packages/style-dictionary/tsup.config.ts`) | (per Phase 1) | — |
| `@designspec/core` | type imports + Issue helpers | ✓ (workspace dependency) | workspace:* | — |
| `node:module.createRequire` | load `.cjs` config from ESM | ✓ (Node 22+ built-in) | built-in | — |
| `node:fs/promises` | source-JSON write + cleanup | ✓ (Node built-in) | built-in | — |
| Network access for `npm view` / `pnpm install` | Wave 0 install | ✓ | — | offline cache |

**Missing dependencies with no fallback:** None.

**Missing dependencies with fallback:** None.

---

## Validation Architecture

> Required by `workflow.nyquist_validation: true` in `.planning/config.json`.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 2.x (workspace root) |
| Config file | `packages/style-dictionary/vitest.config.ts` (already exists, project name `'style-dictionary'`) |
| Quick run command | `pnpm --filter @designspec/style-dictionary test` |
| Full suite command | `pnpm test` (from repo root — runs all five package projects via vitest workspace) |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| REQ-style-dictionary-wrap (1) | Token IR → SD source JSON, one file per (collection, mode), DTCG envelope, alias resolution | unit | `pnpm --filter @designspec/style-dictionary test tests/source-builder/mapTokens.test.ts` | ❌ Wave 0 |
| REQ-style-dictionary-wrap (1) | `stripForEmit` drops `pulledAt`/`fileName`/`designspecVersion`; sorts collections + variables + modes deterministically | unit | `pnpm --filter @designspec/style-dictionary test tests/source-builder/strip.test.ts` | ❌ Wave 0 |
| REQ-style-dictionary-wrap (1) | Filename derivation (`[\W_]+` → `-`), collision detection, error Issue + skip both colliding collections | unit | `pnpm --filter @designspec/style-dictionary test tests/source-builder/layout.test.ts` | ❌ Wave 0 |
| REQ-style-dictionary-wrap (1) | Style Dictionary invoked programmatically: `await new StyleDictionary(cfg).buildAllPlatforms()` for each cfg in array | integration | `pnpm --filter @designspec/style-dictionary test tests/runner/invoke.test.ts` | ❌ Wave 0 |
| REQ-style-dictionary-wrap (2) | Missing SD config → `SdConfigMissingError` THROWN (not soft Issue) with absolute path + `designspec init` hint | unit | `pnpm --filter @designspec/style-dictionary test tests/runner/missing-config.test.ts` | ❌ Wave 0 |
| REQ-style-dictionary-wrap (2) | `resolveConfig()` loads `.cjs` via `createRequire`; returns object | unit | `pnpm --filter @designspec/style-dictionary test tests/runner/resolveConfig.test.ts` | ❌ Wave 0 |
| REQ-style-dictionary-wrap (3) | `defaultSdConfig` is a real CJS-shaped object exported as `export const`, runtime-importable from `@designspec/style-dictionary` | unit | `pnpm --filter @designspec/style-dictionary test tests/public-surface.test.ts` | ❌ Wave 0 |
| REQ-style-dictionary-wrap (3) | `styleDictionaryEmitter(opts) => Emitter` factory; returns `{ name: 'style-dictionary', emit: function }` | unit | `pnpm --filter @designspec/style-dictionary test tests/emitter.test.ts` | ❌ Wave 0 |
| REQ-style-dictionary-wrap (3) | Multi-mode tokens (light/dark) round-trip through SD with `defaultSdConfig`: `tokens.light.css` and `tokens.dark.css` produced with expected `--color-*` and selectors | integration | `pnpm --filter @designspec/style-dictionary test tests/round-trip.test.ts` | ❌ Wave 0 |
| REQ-non-functional (determinism) | Two runs against the same IR produce byte-identical SD source JSON files | integration | `pnpm --filter @designspec/style-dictionary test tests/determinism.test.ts` | ❌ Wave 0 |
| REQ-non-functional (cleanup) | `fs.rm({ recursive, force })` of `<sourceDir>` on each emit; stale files removed | integration | `pnpm --filter @designspec/style-dictionary test tests/cleanup.test.ts` | ❌ Wave 0 |
| REQ-cli-commands (--dry-run propagation) | `dryRun: true` skips all `fs.writeFile`/`fs.rm`/`buildAllPlatforms()`, but populates `EmitResult.written`/`removed` with planned paths | integration | `pnpm --filter @designspec/style-dictionary test tests/dryrun.test.ts` | ❌ Wave 0 |
| REQ-non-functional (semver public surface) | Public-surface barrel exports exactly `['styleDictionaryEmitter', 'defaultSdConfig']` runtime + `['SdEmitterOptions']` type; placeholder is gone | unit | `pnpm --filter @designspec/style-dictionary test tests/public-surface.test.ts` | ❌ Wave 0 |
| Cross-cutting (no console) | No `console.*` in non-test source files of `@designspec/style-dictionary` | lint | `pnpm --filter @designspec/style-dictionary lint` (antfu config bans `no-console`) | ✅ (per Phase 1) |
| Cross-cutting (typecheck) | All TS source compiles strictly | typecheck | `pnpm --filter @designspec/style-dictionary typecheck` | ✅ (per Phase 1 — `tsc --noEmit` in package.json) |

### Sampling Rate
- **Per task commit:** `pnpm --filter @designspec/style-dictionary test` — runs the full Phase 6 vitest project (~12 test files when complete; ~2-5s).
- **Per wave merge:** `pnpm test` from repo root — runs all five package projects + cross-package drift tests.
- **Phase gate:** Full suite green before `/gsd-verify-work`. Plus `pnpm typecheck` and `pnpm lint` clean.

### Wave 0 Gaps

The Phase 1 scaffold ships only `tests/smoke.test.ts` (placeholder) for `@designspec/style-dictionary`. Wave 0 of Phase 6 must create:

- [ ] `packages/style-dictionary/tests/helpers/silentLogger.ts` — copy from `packages/figma/tests/helpers/silentLogger.ts:1-30` verbatim.
- [ ] `packages/style-dictionary/tests/fixtures/ir/multi-mode-tokens.ts` — copy from `packages/core/tests/fixtures/multi-mode-tokens.ts` (28 LOC) per D6-21.
- [ ] `packages/style-dictionary/tests/fixtures/ir/single-collection-single-mode.ts` — minimal happy-path fixture (one collection, one mode, three literal values).
- [ ] `packages/style-dictionary/tests/fixtures/ir/aliased-tokens.ts` — alias-resolution fixture (cross-collection alias).
- [ ] `packages/style-dictionary/tests/fixtures/ir/orphaned-alias.ts` — orphaned-alias error-path fixture.
- [ ] `packages/style-dictionary/tests/fixtures/ir/empty-ir.ts` — empty IR fixture.
- [ ] `packages/style-dictionary/tests/fixtures/sd-source/` — directory; expected JSON files committed AFTER Wave 1 implementation produces them (snapshot-bootstrap).
- [ ] `packages/style-dictionary/tests/fixtures/sd-config/valid.cjs` — array-of-configs mirroring `defaultSdConfig` (with paths rewritten to use a temp-dir placeholder that the test materializes).
- [ ] `packages/style-dictionary/tests/fixtures/sd-config/single-mode.cjs` — single-config (no array wrap) fixture for the `Array.isArray()` branching test.
- [ ] Add `"test": "vitest run"` to `packages/style-dictionary/package.json` `scripts` (D6-28).
- [ ] Replace `tests/smoke.test.ts` with the real `tests/public-surface.test.ts` (D6-25 / D6-03).
- [ ] Install `style-dictionary@^5.4.0` via `pnpm --filter @designspec/style-dictionary add 'style-dictionary@^5.4.0'` (D6-04).
- [ ] Verify `pnpm install` updates the workspace `pnpm-lock.yaml` deterministically.

*(Framework infrastructure — vitest config, tsup config, package.json `type: module` — already complete from Phase 1.)*

---

## Project Constraints (from CLAUDE.md)

The repo has no project-level `./CLAUDE.md`. The user's `~/.claude/CLAUDE.md` provides cross-project tooling guidance (RTK token-optimized CLI proxy, semble semantic search) which is informational and does not change Phase 6's implementation contract.

The constraints binding Phase 6 derive from:

- **`.planning/PROJECT.md` D-05** (line 100): SD-wrap + scaffold + no-runtime-fallback LOCKED.
- **ADR-0001** (LOCKED): wrap Style Dictionary; user owns `style-dictionary.config.cjs`; no in-package runtime fallback.
- **ADR-0006** (LOCKED): MIT license; SD's Apache-2.0 is compatible (transitive dep, not code-incorporation).
- **ADR-0007** (LOCKED): five-package architecture; `Emitter` semver from v1; `@designspec/style-dictionary` lists `style-dictionary` under regular `dependencies`; synchronized fixed-versioning bumps all five packages together.
- **Phase 2 D2-23** (Slot.nodeId): emitters MUST NOT serialize. (Not directly applicable to Phase 6 — Slots are component-side; Phase 6 is token-side. But the principle applies: emitters strip non-output fields.)
- **Phase 2 D2-24** (`source.pulledAt`): emitters MUST strip. APPLIES — `stripForEmit` drops it.
- **Phase 2 D2-13** (no console): SD package routes through `ctx.log` only.
- **Phase 1 D1-04** (Node engine ≥22): aligned with SD v5 requirement.
- **Phase 1 D1-05** (`verbatimModuleSyntax: true`, `noUncheckedIndexedAccess`): every type-only import uses `import type` with `.ts`; runtime uses `.js`.
- **CI matrix** (Phase 1 D1-19 — `windows-latest`, `ubuntu-latest`, `macos-latest` × Node 20 + 22): Phase 6 tests must pass on Windows Node 22. Use `node:path.join`, `os.tmpdir()`, `fs.mkdtempSync`. POSIX-style `endsWith('Light.json')` is safe because SD POSIX-normalizes `token.filePath`.

---

## Sources

### Primary (HIGH confidence)
- **`style-dictionary@5.4.0` installed locally** at `/tmp/sd-check/node_modules/style-dictionary/`:
  - `types/Config.d.ts` — `Config.usesDtcg: boolean`, `Config.log: LogConfig`, `Config.source: string[]`, `Config.platforms: Record<string, PlatformConfig>` confirmed.
  - `types/DesignToken.d.ts` — `TransformedToken.filePath: string` confirmed; DTCG v2025.10 color spaces enumerated.
  - `lib/StyleDictionary.d.ts:201-203` — `buildAllPlatforms(opts?: { cache?: boolean }): Promise<this>` confirmed.
  - `lib/StyleDictionary.js:208-214` — constructor accepts `Config | string` (path OR object) confirmed.
  - `lib/utils/loadFile.js:25-91` — `.cjs` extension NOT in switch; falls to JSON5 default branch.
  - `lib/utils/combineJSON.js:62,98` — `globSync(..., { posix: true })` POSIX-normalization of `token.filePath` confirmed.
  - `lib/common/formats.js:191-195` — `css/variables` `selector` option default `[':root']` and string-or-array shape confirmed.
- **End-to-end runtime tests** at `/tmp/sd-check/` 2026-05-10 with Node 24.13.0:
  - Multi-mode array-of-configs round-trip — PASSED with verified `:root` + `[data-theme="dark"]` selectors and `var(...)` alias resolution.
  - Single-config-with-filter approach — REPRODUCED Pitfall 1's deep-merge collision and empty-dark-output bug.
  - `createRequire(import.meta.url).require('./test-config.cjs')` — VERIFIED loads `.cjs` cleanly from ESM.
  - `(await import('style-dictionary')).default` — VERIFIED returns the StyleDictionary class.
- **Codebase reading:**
  - `packages/core/src/interfaces/{emitter,issue,logger}.ts` — Emitter contract.
  - `packages/core/src/ir/types.ts` — Token IR shape.
  - `packages/mdx/src/{emitter,frontmatter/stripForEmit,writer/cleanup}.ts` — Phase 5 patterns to mirror.
  - `packages/figma/src/client/errors.ts:24-39` — `FigmaApiError` class pattern.
  - `packages/figma/tests/helpers/silentLogger.ts:14-30` — silentLogger pattern.

### Secondary (MEDIUM confidence)
- [Style Dictionary v5 Configuration Reference](https://styledictionary.com/reference/config/) — `usesDtcg`, `source`, `platforms`, `log` fields confirmed.
- [Style Dictionary v5 API Reference](https://styledictionary.com/reference/api/) — `new StyleDictionary(config)` + `buildAllPlatforms()` confirmed (also verified vs installed types).
- [Style Dictionary v5 Logging Reference](https://styledictionary.com/reference/logging/) — `log.warnings`, `log.verbosity`, `log.errors.brokenReferences` field shapes + defaults confirmed.
- [Style Dictionary v5 Built-in Formats — `css/variables`](https://styledictionary.com/reference/hooks/formats/predefined/) — `outputReferences`, `selector`, `showFileHeader` options confirmed.
- [Style Dictionary v5 Token Format / DTCG](https://styledictionary.com/info/tokens/) — DTCG `$value`/`$type`/`$description` envelope; alias `{token.path}` syntax confirmed.
- [Dark Mode with Style Dictionary (dbanks.design)](https://dbanks.design/blog/dark-mode-with-style-dictionary/) — array-of-configs / multi-file method as the canonical SD multi-mode pattern.
- [npm registry: style-dictionary](https://www.npmjs.com/package/style-dictionary) — version 5.4.0, Apache-2.0 license, `"type": "module"`, `engines.node: ">=22.0.0"`.

### Tertiary (LOW confidence)
- WebSearch results on tsup top-level await behavior (PkgPulse "ESM Migration Guide 2026", Liran Tal "TypeScript in 2025 with ESM and CJS publishing"). Cross-verified by tsup docs + esbuild behavior — function-local async is the canonical workaround.

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — version pinned to installed 5.4.0; Apache-2.0 license verified; `npm view` and direct module read.
- Architecture (DTCG envelope, alias resolution, file-per-mode layout): HIGH — verified end-to-end with multi-mode round-trip test.
- Pitfalls 1 & 2 & 3: HIGH — reproduced runtime failures and source-code-read root causes.
- Pitfall 4 (determinism): HIGH — pattern derived from Phase 5 D5-06 + JSON.stringify behavior.
- Pitfall 5 (Windows paths): HIGH — verified via `combineJSON.js:62` source read.
- Open Questions (DTCG type mapping for FLOAT/STRING/BOOLEAN): MEDIUM — DTCG spec + SD docs guide but not authoritatively answered for this IR shape.
- Validation Architecture: HIGH — derived from concrete CONTEXT.md test list (D6-23) + Phase 5 test patterns.

**Research date:** 2026-05-10
**Valid until:** 2026-06-10 for stable claims (SD v5 API, DTCG); SD release cadence is ~monthly so re-verify if Phase 6 execution slips beyond June 2026.
