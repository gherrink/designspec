# Phase 6: Style Dictionary emitter - Discussion Log (Assumptions Mode)

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions captured in CONTEXT.md — this log preserves the analysis.

**Date:** 2026-05-10
**Phase:** 06-style-dictionary-emitter
**Mode:** assumptions
**Calibration tier:** full_maturity (thorough-evaluator vendor philosophy)
**Areas analyzed:** Internal layout & public surface; SD library version pin; SD wrapper API + ESM consumption; Token IR → SD source mapping (DTCG envelope, multi-mode layout); `defaultSdConfig` shape; `SdEmitterOptions` shape; Missing-config error path + Issue surfacing; Cleanup semantics; Test fixture strategy + dependencies + changeset

## Assumptions Presented

### Internal directory layout & public surface
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Adopt `docs/technical-spec.md:455-461` layout: `src/{source-builder,runner}/`, `defaultSdConfig.ts`, `emitter.ts`; public surface = 2 runtime + 1 type (`styleDictionaryEmitter`, `defaultSdConfig`, `SdEmitterOptions`) | Confident | `docs/technical-spec.md:79,455-461,481`; ROADMAP success criterion #3; Phase 5 D5-02/D5-23 split-form barrel + drift-test precedent |

### Style Dictionary library version pin
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Pin `style-dictionary: ^5.4.0` (was Likely v4 → resolved to v5 by external research); Apache-2.0 license | Likely → Resolved | npm registry 2026-05-10; GitHub releases; SD v5 migration guide; `docs/technical-spec.md:481` mandates regular `dependencies` |

### SD wrapper API + ESM consumption
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| `await new StyleDictionary(cfg).buildAllPlatforms()`; v4+ removed `StyleDictionary.extend()`; no sync API; SD v5 ESM-only on disk; CJS bundle uses dynamic import | Resolved by research | SD v4 + v5 API reference; v4 migration guide |

### Token IR → SD source layout
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| One file per (collection, mode); `<sourceDir>/<collection>/<mode>.json`; DTCG envelope (`$value`/`$type`); aliases as `{dot.path}` strings; `usesDtcg: true` in default config | Likely → Resolved | SD v5.4.0 (Apr 2026) added DTCG v2025.10 support; SD docs forbid mixing formats; `packages/core/src/ir/types.ts:39-65` Token IR shape; `packages/core/tests/fixtures/multi-mode-tokens.ts` provides canonical fixture |

### `defaultSdConfig` shape
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Real CommonJS object exporting one platform per mode (`css-light`, `css-dark`); per-platform `filter` on `token.filePath`, per-platform `selector` (`:root`, `[data-theme="dark"]`); `format: 'css/variables'`; `transformGroup: 'css'`; `outputReferences: true`; `usesDtcg: true` | Confident (post-research) | ROADMAP success criterion #3 mandates "real CommonJS configuration object"; SD config + formats reference; ADR-0001 LOCKS `style-dictionary.config.cjs` filename |

### `EmitContext.outDir` semantics + `SdEmitterOptions`
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| `SdEmitterOptions = { sdConfig: string; sourceDir?: string }`; deviation from Phase 5's empty-options pattern because SD needs two directories; `sourceDir` falls back to `EmitContext.outDir`; sd-config-controlled SD output paths are NOT managed by Phase 6 | Confident | `docs/technical-spec.md:344-347`; `docs/examples/designspec.config.ts:16-19`; `packages/core/src/interfaces/emitter.ts:11-17` |

### Missing-config error path + Issue surfacing
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Throw `SdConfigMissingError` on missing config (parallels `FigmaApiError`); recoverable SD invocation errors → `EmitResult.issues` as `error`-severity stamped `source: 'emitter'`; no `console.*`, all logs via `ctx.log` | Likely | ROADMAP success criterion #2 ("emitter raises a clear error" → throw); Phase 5 D5-17/D5-18 precedent; `packages/figma/src/client/errors.ts:24-39` typed-error precedent |

### Cleanup semantics
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Full `fs.rm(<sourceDir>, { recursive, force })` followed by full rewrite, gated by `ctx.dryRun`. NO frontmatter-marker discriminator (Phase 5 D5-13 pattern doesn't apply — SD source JSON has no user-authored content) | Likely | Phase 5 D5-13 explicitly scoped to `.mdx` user-parked files; SD source dir wholly emitter-owned per ADR-0001 |

### Test fixture strategy + dependencies + changeset
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| TS IR fixtures copied (not imported) from `packages/core/tests/fixtures/`; expected SD source JSON as committed `.json` text; `silentLogger` helper copied; 2 new runtime deps (`style-dictionary`); zero new devDeps; one bundled minor changeset 0.4.0 → 0.5.0 across all 5 packages | Confident | Phase 5 D5-19/D5-20/D5-22/D5-23/D5-28 precedent; ADR-0007 fixed-versioning |

## Corrections Made

No corrections — user selected "Yes, proceed" after reviewing all 8 assumption areas.

## External Research

External research agent (general-purpose) was spawned to resolve six topics the codebase alone could not answer:

1. **SD v3 vs v4 vs v5 ecosystem split (2026-05-10).** Finding: v5.4.0 is canonical; v4 GA shipped Q2 2024; v5.0 shipped late 2025 as a "drop-in for the majority of users." Apache-2.0 license. **Confidence impact:** Resolves the version pin assumption from Likely v4 → Resolved v5.4.0 (caret-minor).
   Source: GitHub releases, SD v5 migration guide, npm registry.

2. **SD v4/v5 programmatic API exact shape.** Finding: `new StyleDictionary(config)` + `await sd.buildAllPlatforms()`; `StyleDictionary.extend()` removed in v4+; v4/v5 are async-native, no sync API. ESM-only on disk; CJS consumption via dynamic `import()`. **Confidence impact:** Resolves `runner/invoke.ts` shape; mandates dynamic-import pattern for the CJS bundle (D6-06).
   Source: SD API reference, v4 migration guide.

3. **SD's canonical multi-mode token file layout.** Finding: SD has no first-class "themes" key; recommended pattern is one file per mode + per-platform `filter` on `token.filePath`. `sd-transforms` (Tokens Studio) not required for the IR-driven path. **Confidence impact:** Confirms proposed layout; resolves `defaultSdConfig` filter shape.
   Source: SD config reference; alwaystwisted.com multi-mode pattern article; dbanks.design dark-mode article.

4. **`defaultSdConfig` shape for v4/v5 CSS custom properties.** Finding: `transformGroup: 'css'` + `format: 'css/variables'` unchanged from v3; `outputReferences`, `selector`, `showFileHeader` options on the format. **Confidence impact:** Unblocks the `defaultSdConfig` export contents (D6-16).
   Source: SD formats + config reference.

5. **SD source-file format expectations.** Finding: v4/v5 accepts both legacy bare-value AND DTCG (`$value`/`$type`) formats but they cannot be mixed in one instance; v5 leans into DTCG (5.4.0 added DTCG v2025.10 support). Aliases use `{token.path}` syntax in both formats. **Confidence impact:** Resolves the `mapTokens.ts` JSON shape — DTCG envelope chosen (D6-08).
   Source: SD tokens reference; DTCG utils reference.

6. **License confirmation.** Finding: Apache-2.0, confirmed at the LICENSE file. **Confidence impact:** ADR-0006 MIT-compatibility check passes.
   Source: GitHub LICENSE file.

## Auto-Resolved

Not applicable — user did not run with `--auto`. All 8 assumption areas were presented; user confirmed all without corrections.
