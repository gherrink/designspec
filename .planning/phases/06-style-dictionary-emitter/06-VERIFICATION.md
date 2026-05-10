---
phase: 06-style-dictionary-emitter
verified: 2026-05-10T10:10:00Z
re_verified: 2026-05-10T10:18:00Z
status: passed
score: 4/4 must-haves verified
overrides_applied: 0
fix_applied:
  - issue: "CJS bundle crashed on require()-load due to tsup transpiling top-level createRequire(import.meta.url) → createRequire(undefined)"
    fix: "Enabled `shims: true` in packages/style-dictionary/tsup.config.ts; tsup now rewrites import.meta.url in the CJS bundle to require('url').pathToFileURL(__filename).toString()"
    commit: "fix(06): enable tsup shims so CJS bundle's createRequire(import.meta.url) works post-transpile"
    verified: "node -e \"const m = require('./packages/style-dictionary/dist/index.cjs'); console.log(Object.keys(m).sort())\" → ['defaultSdConfig', 'styleDictionaryEmitter']"
---

# Phase 6: Style Dictionary emitter — Verification Report

**Phase Goal (ROADMAP):** `@designspec/style-dictionary` consumes the Token IR, writes SD-compatible source JSON, and invokes Style Dictionary against the user's on-disk SD config — with no runtime fallback.

**Verified:** 2026-05-10T10:10:00Z (initial — human_needed)
**Re-verified:** 2026-05-10T10:18:00Z (after CJS fix — passed)
**Status:** passed

---

## Goal Achievement

### Observable Truths (ROADMAP Success Criteria + REQ)

| #   | Truth                                                                                                                                                                                                                                | Status     | Evidence                                                                                                                                                                                                                                                                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | SC#1: Emitter maps filtered Token IR to SD source JSON (one file per (collection, mode)) AND invokes Style Dictionary programmatically against the user's SD config                                                                  | VERIFIED   | `src/source-builder/{strip,layout,mapTokens}.ts` produce DTCG-shaped JSON per (collection, mode) under `<sourceDir>/<collection>/<mode>.json`. `src/runner/invoke.ts:95-113` calls `new StyleDictionary(cfg).buildAllPlatforms()` per array element. `src/emitter.ts:115-180` composes the full pipeline. `tests/emitter.test.ts` (8 cases) + `tests/round-trip.test.ts` exercise it end-to-end and pass. |
| 2   | SC#2: No in-package runtime fallback — when SD config path is missing at emit time, emitter raises a clear error pointing at `designspec init`                                                                                       | VERIFIED   | `src/runner/errors.ts:20-32` defines `SdConfigMissingError` with `code: 'SD_CONFIG_NOT_FOUND'` and message containing "designspec init". `src/runner/resolveConfig.ts:40-45` throws on `fs.access` failure. `src/emitter.ts:119` calls `resolveConfig` BEFORE any FS mutation. `tests/runner/missing-config.test.ts` (4 cases) confirms the throw contract — message contains absolute path + init hint. |
| 3   | SC#3a: `defaultSdConfig` exported as a real CommonJS configuration object (CSS custom properties output) that Phase 7's `init` can scaffold; `styleDictionaryEmitter(opts) => Emitter` factory exported                              | VERIFIED   | `src/index.ts:17-21` exports both runtime symbols + `SdEmitterOptions` type-only. `tests/public-surface.test.ts` confirms exactly `['styleDictionaryEmitter', 'defaultSdConfig']` runtime exports + factory shape `{ name: 'style-dictionary', emit: function }`. Built dist `dist/index.mjs` exports same set (verified via `node -e`).                                                                  |
| 4   | SC#3b: Multi-mode tokens (light/dark) round-trip through SD with the default config                                                                                                                                                  | VERIFIED   | `tests/round-trip.test.ts` materializes `defaultSdConfig` into a tmp `.cjs`, runs `multi-mode-tokens` IR through `emit()`, and asserts `tokens.light.css` (`:root` + `--color-bg-primary: #ffffff`) and `tokens.dark.css` (`[data-theme="dark"]` + `--color-bg-primary: #111111`) appear with `outputReferences` aliases. Test passes.                                                                    |

**Score: 4/4 truths verified**

---

## RESEARCH Corrections (Critical Code-level Fixes)

Three corrections from `06-RESEARCH.md` overrode CONTEXT.md decisions. Each is verified embedded in the implementation:

| #   | Correction                                                                                                                            | Status   | Evidence                                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R1  | Pitfall 1: `defaultSdConfig` ships as `Array<Config>` (one per mode), NOT single config with two filtered platforms                   | VERIFIED | `src/defaultSdConfig.ts:40-73` exports `[ {Light cfg}, {Dark cfg} ] as const` with disjoint `source` globs (`Light.json`, `Dark.json`). `tests/defaultSdConfig.test.ts` (11 cases including "Array.isArray", "no filter callback") asserts the shape. |
| R2  | Pitfall 2: `.cjs` configs loaded via `createRequire(import.meta.url).require(absolutePath)` (NOT passed as path string to SD)         | VERIFIED | `src/runner/resolveConfig.ts:30,35,49`: `import { createRequire } from 'node:module'` + `const require = createRequire(import.meta.url)` + branch `if (absolutePath.endsWith('.cjs')) return require(absolutePath)`. `tests/runner/resolveConfig.test.ts` covers `.cjs`-load + path-passthrough. |
| R3  | Pitfall 3: `(await import('style-dictionary')).default` is **function-local** inside `emit()` body (NOT top-level static import)      | VERIFIED | `src/runner/invoke.ts:95` inside async `invokeStyleDictionary()`: `const { default: StyleDictionary } = await import('style-dictionary')`. No top-level `import StyleDictionary from 'style-dictionary'` anywhere in src. |

---

## Required Artifacts

| Artifact                                              | Expected                                                          | Status     | Details                                                                                  |
| ----------------------------------------------------- | ----------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------- |
| `src/source-builder/strip.ts`                         | Pure pre-pass dropping pulledAt/fileName/designspecVersion + sort | VERIFIED   | 68 LOC; tested by `tests/source-builder/strip.test.ts`                                   |
| `src/source-builder/mapTokens.ts`                     | Token IR → DTCG envelope; alias resolution; orphan handling       | VERIFIED   | 163 LOC; tested by `tests/source-builder/mapTokens.test.ts`                              |
| `src/source-builder/layout.ts`                        | Filename derivation + collision detection                         | VERIFIED   | 133 LOC; tested by `tests/source-builder/layout.test.ts`                                 |
| `src/runner/errors.ts`                                | `SdConfigMissingError extends Error` w/ code + configPath         | VERIFIED   | 32 LOC; tested in `tests/runner/resolveConfig.test.ts` + `missing-config.test.ts`        |
| `src/runner/resolveConfig.ts`                         | path-resolve + `fs.access` + `.cjs` createRequire branch          | VERIFIED   | 55 LOC; RESEARCH Pitfall 2 fix embedded                                                  |
| `src/runner/invoke.ts`                                | function-local SD import + array-of-configs iteration             | VERIFIED   | 127 LOC; RESEARCH Pitfalls 1 + 3 + 8 fixes embedded                                      |
| `src/defaultSdConfig.ts`                              | `Array<Config>` (one per mode), CSS custom properties output      | VERIFIED   | 73 LOC; RESEARCH Pitfall 1 fix embedded                                                  |
| `src/emitter.ts`                                      | `styleDictionaryEmitter(opts) => Emitter` factory                 | VERIFIED   | 185 LOC; full pipeline composition                                                       |
| `src/index.ts`                                        | Split-form barrel: 2 runtime + 1 type export                      | VERIFIED   | 21 LOC; placeholder gone (D6-03)                                                         |
| `tests/source-builder/{strip,mapTokens,layout}.test.ts` | Unit tests per source-builder module                              | VERIFIED   | 146 + 263 + 240 LOC                                                                      |
| `tests/runner/{resolveConfig,invoke,missing-config}.test.ts` | Unit + integration tests per runner module                  | VERIFIED   | 133 + 185 + 62 LOC                                                                       |
| `tests/{emitter,defaultSdConfig,dryrun,cleanup,determinism,round-trip,public-surface}.test.ts` | Top-level integration tests                | VERIFIED   | 153/79/86/96/78/108/56 LOC                                                               |
| `tests/helpers/silentLogger.ts`                       | Test logger helper copy                                           | VERIFIED   | 34 LOC; mirrors figma version                                                            |
| `tests/fixtures/ir/*.ts`                              | 5 IR fixtures (multi-mode, single, aliased, orphaned, empty)      | VERIFIED   | All 5 present                                                                            |
| `tests/fixtures/sd-config/{valid,single-mode}.cjs`    | Array + single-config fixtures for branching tests                | VERIFIED   | Both present                                                                             |
| `tests/smoke.test.ts`                                 | REMOVED per D6-03                                                 | VERIFIED   | File absent (`ls` fails); replaced by `public-surface.test.ts`                           |
| `package.json` `dependencies.style-dictionary`        | `^5.4.0`                                                          | VERIFIED   | `package.json:34` → `"style-dictionary": "^5.4.0"`                                       |
| `package.json` `scripts.test`                         | `vitest run`                                                      | VERIFIED   | `package.json:30` → `"test": "vitest run"`                                               |
| `.changeset/phase-06-style-dictionary-emitter.md`     | Bundled minor changeset bumping all 5 packages                    | VERIFIED   | All 5 packages listed at minor; `pnpm changeset status` confirms                         |

---

## Key Link Verification

| From                  | To                              | Via                                                              | Status   | Details                                                                                       |
| --------------------- | ------------------------------- | ---------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------- |
| `emitter.ts`          | `resolveConfig`                 | `await resolveConfig(opts.sdConfig)` first call                  | WIRED    | `emitter.ts:119`; throws BEFORE FS mutation per ROADMAP SC#2                                  |
| `emitter.ts`          | `stripForEmit`                  | `stripForEmit(ir)` after resolve                                  | WIRED    | `emitter.ts:122`                                                                              |
| `emitter.ts`          | `layoutFor` + `mapTokens`       | called on stripped IR                                            | WIRED    | `emitter.ts:129,132`; issues source-tagged via `tagEmitter`                                   |
| `emitter.ts`          | `invokeStyleDictionary`         | `await invokeStyleDictionary(resolvedConfig, ctx.log)`           | WIRED    | `emitter.ts:168`; gated by `dryRun` and empty-IR check (line 166)                             |
| `invoke.ts`           | `style-dictionary` package      | `(await import('style-dictionary')).default`                     | WIRED    | Function-local dynamic import per RESEARCH Pitfall 3 (`invoke.ts:95`)                         |
| `resolveConfig.ts`    | Node `node:module.createRequire`| `const require = createRequire(import.meta.url)`                 | WIRED in ESM; ⚠ NOT WIRED in CJS bundle | See WARNING below                                                                |
| `defaultSdConfig.ts`  | `Array<Config>` shape           | `export const defaultSdConfig = [ ... ] as const` (length 2)     | WIRED    | `defaultSdConfig.ts:40-73`; runner iterates                                                   |
| `index.ts`            | factory + default config        | `export { styleDictionaryEmitter }` + `export { defaultSdConfig }`| WIRED   | `index.ts:17-19`; verified at compiled-ESM dist via `node -e`                                 |

---

## Data-Flow Trace (Level 4)

| Artifact          | Data Variable                          | Source                                                              | Produces Real Data | Status   |
| ----------------- | -------------------------------------- | ------------------------------------------------------------------- | ------------------ | -------- |
| `emitter.ts`      | `written[]` / `removed[]` / `issues[]` | populated from `mapResult.files` + `invokeResult.outputPaths`        | YES — round-trip test reads real CSS files generated by SD | FLOWING  |
| `defaultSdConfig.ts` | exported `Array<Config>`             | hard-coded literal (intentional — it IS the data)                    | YES — non-empty, structurally valid SD config                | FLOWING  |
| `resolveConfig.ts` | return value                           | `path.resolve` + (optionally) `createRequire(...).require(path)`     | YES — returns either absolute path or loaded `.cjs` object   | FLOWING  |

---

## Behavioral Spot-Checks

| Behavior                                                                          | Command                                                                                                     | Result                                                                  | Status |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------ |
| Package test suite                                                                | `pnpm --filter @designspec/style-dictionary test`                                                          | 13 files / 95 tests passed                                              | PASS   |
| Repo test suite                                                                   | `pnpm test`                                                                                                | 57 files / 446 tests passed                                             | PASS   |
| TypeScript compiles strictly                                                      | `pnpm --filter @designspec/style-dictionary typecheck`                                                     | "TypeScript: No errors found"                                           | PASS   |
| ESLint clean                                                                      | `pnpm lint`                                                                                                | exit 0 (no output)                                                      | PASS   |
| Build produces ESM + CJS dist                                                     | `pnpm --filter @designspec/style-dictionary build`                                                         | "Build success" for ESM/CJS/DTS; index.d.ts → index.d.mts post-rename ok | PASS   |
| Public surface (ESM dist runtime)                                                 | `node -e "(async () => { const m = await import('./packages/style-dictionary/dist/index.mjs'); console.log(JSON.stringify(Object.keys(m).sort())) })()"` | `["defaultSdConfig","styleDictionaryEmitter"]`                          | PASS   |
| Changeset bundle                                                                  | `pnpm changeset status`                                                                                    | All 5 packages listed at minor                                          | PASS   |
| Placeholder removed                                                               | `grep -r "__designspec_style_dictionary_placeholder" packages/style-dictionary/src/`                         | no matches                                                              | PASS   |
| RESEARCH correction R1 (Array<Config>)                                            | `grep -E "^export const defaultSdConfig = \[" defaultSdConfig.ts`                                            | line 40 matches                                                         | PASS   |
| RESEARCH correction R2 (createRequire)                                            | `grep -n "createRequire" resolveConfig.ts`                                                                  | line 30 (import) + line 35 (call site)                                  | PASS   |
| RESEARCH correction R3 (function-local SD await import)                           | `grep -n "await import.*style-dictionary" invoke.ts`                                                        | line 95 inside async `invokeStyleDictionary`                            | PASS   |
| Public surface (CJS dist runtime)                                                 | `node -e "const m = require('./packages/style-dictionary/dist/index.cjs'); ..."`                            | **FAIL: ERR_INVALID_ARG_VALUE in createRequire on module load**          | FAIL   |

---

## Requirements Coverage

| Requirement              | Source Plans                | Description                                                                                                                                                | Status      | Evidence                                                                                                  |
| ------------------------ | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------- |
| REQ-style-dictionary-wrap | 06-01 through 06-07         | Wrap SD execution; default config user can extend; `init` writes `style-dictionary.config.cjs` (CSS custom props); no runtime fallback; missing-config errors with `designspec init` hint | SATISFIED   | All 3 ROADMAP success criteria VERIFIED above (the `init` command itself is Phase 7; emitter side complete) |

REQUIREMENTS.md table (line 99) shows REQ-style-dictionary-wrap mapped to Phase 6 with status "Complete". No additional orphaned requirement IDs map to Phase 6.

---

## Anti-Patterns Found

| File                                              | Line | Pattern                                                                                | Severity | Impact                                                                                                                                  |
| ------------------------------------------------- | ---- | -------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `dist/index.cjs` (built artifact)                 | 140-141 | `var import_meta = {}; var require2 = createRequire(import_meta.url);` — `import.meta.url` becomes `undefined` after tsup CJS transpile | WARNING | CJS bundle crashes on `require()`-load with `ERR_INVALID_ARG_VALUE`. Source code is correct; tsup does not auto-shim `import.meta.url` for CJS. The other packages' CJS bundles work because they don't use `createRequire`. |

No TODO / FIXME / HACK / placeholder / empty-impl markers in any `src/` file. No `console.*` calls. No hardcoded-empty-data anti-patterns.

---

## Human Verification Required

### 1. CJS bundle runtime regression

**Test:** Decide whether to fix-now or accept-and-defer the CJS-bundle load failure.

```bash
# Reproduce:
pnpm --filter @designspec/style-dictionary build
node -e "const m = require('./packages/style-dictionary/dist/index.cjs')"
# → TypeError [ERR_INVALID_ARG_VALUE]: ... at createRequire ... at dist/index.cjs:141
```

**Expected behavior:** Either (a) human accepts that v0.5.0 ships ESM-practical-only since the consumer set is the monorepo CLI (`type: module`) + ESM users (`tests/round-trip.test.ts` exercises the ESM path end-to-end and produces real CSS); deviation tracked for v0.6+, OR (b) human directs a follow-up fix — easiest options are:
- Add `shims: true` to `packages/style-dictionary/tsup.config.ts` (tsup will inject a `createRequire` shim for `import.meta.url`).
- Move the top-level `const require = createRequire(import.meta.url)` into the `if (absolutePath.endsWith('.cjs'))` branch inside `resolveConfig()` (deferred lazy creation; only runs in real Node calls, not during module import).
- Add `banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" }` for CJS only.

**Why human:** This is a contract drift between `package.json` (advertises `require` exports condition pointing at the broken `dist/index.cjs`) and runtime behavior. The ROADMAP success criteria do NOT mention CJS distribution and `tests/round-trip.test.ts` (the integration test for SC#3b) consumes the source via Vitest's ESM path, so all programmatic-pass criteria are met. The decision is a release-scope call: ship as-is and document, or block on fix.

---

## Gaps Summary

**Per-must-have status: 4/4 ROADMAP success criteria + REQ-style-dictionary-wrap fully VERIFIED.**

The only finding requiring escalation is the CJS bundle warning (above). It does NOT invalidate any ROADMAP success criterion — those are all met via the working ESM bundle and via the Vitest test suite (which loads source directly, not the dist CJS bundle). The full pipeline including multi-mode round-trip through real SD v5.4.0 produces correct `tokens.light.css` and `tokens.dark.css` with the expected selectors and custom properties.

All three RESEARCH corrections (Pitfalls 1, 2, 3) are correctly embedded in source. All 13 test files / 95 tests in the package pass; full repo suite of 446 tests passes; typecheck clean; lint clean; build succeeds with the post-build `index.d.ts → index.d.mts` rename. The bundled minor changeset bumps all 5 packages from `0.4.0` → `0.5.0` per fixed-versioning (ADR-0007).

---

_Verified: 2026-05-10T10:10:00Z_
_Verifier: Claude (gsd-verifier, goal-backward stance)_
