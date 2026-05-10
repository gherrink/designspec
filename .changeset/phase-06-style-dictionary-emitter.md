---
"@designspec/core": minor
"@designspec/figma": minor
"@designspec/mdx": minor
"@designspec/style-dictionary": minor
"designspec": minor
---

Phase 6: Style Dictionary emitter — `@designspec/style-dictionary` ships its first real release.

- Token IR → DTCG-shaped SD source JSON, one file per (collection, mode) under `<sourceDir>/<collection>/<mode>.json` (D6-08); dot-paths preserved structurally via `mapTokens()` with explicit collision detection at filename-derivation time (D6-11).
- Default `style-dictionary.config.cjs` shipped as `defaultSdConfig` (Array<Config>): one CSS-custom-properties platform per mode (`:root` for Light, `[data-theme="dark"]` for Dark) with `outputReferences: true` and DTCG mode (`usesDtcg: true`). The Array<Config> shape is mandatory per RESEARCH Pitfall 1 — single-config-with-filtered-platforms shape is broken at runtime because SD's `combineJSON.js` deep-merges all `source` files BEFORE per-platform filters run, so two modes with disjoint globs but shared dot-paths collide (alphabetically-first wins, the second mode's CSS file is empty). The runner iterates the array with `new StyleDictionary(cfg)` per element, building each mode's tree independently.
- SD invocation wrapper using `style-dictionary@^5.4.0` (Apache-2.0); function-local dynamic `await import('style-dictionary')` per RESEARCH Pitfall 3 — top-level static import breaks the tsup CJS bundle because tsup transpiles to `require()` but SD v5 is ESM-only. Function-local dynamic import works uniformly in both ESM and CJS bundles.
- `.cjs` config files loaded via `createRequire(import.meta.url)` (RESEARCH Pitfall 2 — corrects SD v5's `loadFile.js` not handling `.cjs`). For `.js / .mjs / .ts / .json / .jsonc / .json5`, the resolver returns the absolute path string and SD loads it natively.
- `styleDictionaryEmitter(opts) => Emitter` factory composes the full pipeline (D6-17): resolveConfig → strip → layout → mapTokens → cleanup (`fs.rm({ recursive, force })` of `<sourceDir>` per D6-20) → write source JSON → invoke SD. Issues stamped with `source: 'emitter'` per D6-15 / D5-17.
- Missing SD config raises `SdConfigMissingError` (NOT a soft Issue) per ROADMAP success criterion #2 / ADR-0001 LOCKED no-magic-fallback contract. Recoverable SD invocation errors (heterogeneous error shapes from SD's pipeline — see RESEARCH Pitfall 8) surface as `error`-severity Issues with `source: 'emitter'` via the pure `formatSdError()` helper.
- Determinism: byte-identical SD source JSON across runs against the same IR (T-06-determinism).
- Multi-mode round-trip: `multi-mode-tokens` IR + `defaultSdConfig` produces `tokens.light.css` (`:root` + `--color-bg-primary: #ffffff`) and `tokens.dark.css` (`[data-theme="dark"]` + `--color-bg-primary: #111111`) with aliases preserved as `var(--…)` references (ROADMAP success criterion #3, observable in `tests/round-trip.test.ts`).
- Cleanup: full `fs.rm({ recursive, force })` of `<sourceDir>` on each non-dryRun emit (D6-20 — directory wholly emitter-owned; `pull` is regenerative not additive).
- Per-package public-surface drift test (D6-25) mirrors Phase 2/3/4/5 exactly — runtime exports are exactly `['styleDictionaryEmitter', 'defaultSdConfig']` and the type-only `SdEmitterOptions` is reachable via the package barrel; Phase 1 placeholder `__designspec_style_dictionary_placeholder` is gone (D6-03).
- All five packages bump 0.4.0 → 0.5.0 under fixed-versioning (ADR-0007 / D6-30); only `@designspec/style-dictionary` actually changed in this phase.
