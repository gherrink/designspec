# Phase 4: Figma source adapter - Discussion Log (Assumptions Mode)

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions captured in CONTEXT.md — this log preserves the analysis.

**Date:** 2026-05-08
**Phase:** 04-figma-source-adapter
**Mode:** assumptions
**Areas analyzed:** HTTP client & retry/backoff, Internal directory layout, Default normalizer composition, Token IR ID strategy & alias resolution, Slot extraction, Token reference detection (typography), Test fixture strategy, Public-surface drift test, Dependencies

## Assumptions Presented

### HTTP client & retry/backoff (D1, D3)
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Use Node 22's built-in `fetch`; in-package retry helper; honor `Retry-After` (cap 60s) else exp backoff + jitter | Likely → Confident (after research) | `packages/figma/package.json:24-26` (engines ≥22); sibling adapter packages are dep-free; Figma rate-limits doc confirms `Retry-After` is delta-seconds |

### Internal directory layout & where `transforms.inferTokens()` lives
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Adopt `src/{client,extractor,normalizer}/` per technical-spec line 442; place `inferTokens` in `@designspec/figma` not core | Likely | `docs/technical-spec.md:438-446`; ADR-0007 keeps core source-agnostic; `Transform` is publicly-exported from core so external transforms compose cleanly |

### Default normalizer composition: imperative inside `pull()`, NOT a `Transform[]`
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Default normalizer (variant grouping, name normalization, slot post-processing) runs imperatively inside `pull()` BEFORE returning IR | Confident | `groupVariantsHelper` deliberately split from Transform factory (`packages/core/src/transforms/groupVariants.ts:25-32`); `runPipeline` stamps `source: 'transform'` but D8 mandates `source: 'source'` for slot drops; `SourceAdapter.pull` returns `Promise<Ir>` only |

### Token IR ID strategy & alias resolution
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Use Figma `key` (cross-file-stable string) as `TokenVariable.id` and `TokenCollection.id`; two-pass alias resolution from numeric `id` to `key` | Confident (after research) | Figma OpenAPI spec marks `LocalVariable.key` as `required` for all locals; `VARIABLE_ALIAS.id` references numeric `VariableID:NNN:NNN` not `key`; `docs/technical-spec.md:114` says "stable, derived from Figma collection key" |

### Slot extraction edge cases
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Two-pass walk: build component map first, then resolve `preferredValues` against it; out-of-scope refs warn-and-drop | Confident | `packages/core/src/ir/types.ts:106` types `preferredComponents` as `Component.name[]`; `docs/backlog.md:244` mandates `warn` Issue with `source: 'source'` per drop |

### SLOT REST API gap (initial concern)
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| **PRESENTED AS UNCLEAR**: SLOT not in public Figma OpenAPI `ComponentPropertyType` enum; three paths offered: (a) probe live API, (b) implement w/ graceful degradation, (c) defer | Unclear → Resolved by user correction | Figma OpenAPI spec lines 5639-5689 list only `[BOOLEAN, INSTANCE_SWAP, TEXT, VARIANT]`; `docs/technical-spec.md` and backlog D8 assume SLOT works via REST |

### Token reference detection — typography path
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Typography `boundVariables` lives **nested under `style`** (not flat on TextNode); also iterate `styleOverrideTable[*].boundVariables` for mixed runs | Confident (after research) | Figma OpenAPI `TypeStyle.boundVariables` schema lines 5515-5612 lists fontFamily/fontSize/fontStyle/fontWeight/letterSpacing/lineHeight/paragraphSpacing/paragraphIndent under `style`; `node.boundVariables` only has `characters` not typography |

### Test fixture strategy + CI safety
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| ~12 captured JSON fixtures under `tests/fixtures/{variables,components}/` + ONE live test under `tests/live/` gated on `FIGMA_TOKEN`+`FIGMA_TEST_FILE_ID` | Confident | `docs/backlog.md` Epic D enumerates ~12 acceptance scenarios; `docs/technical-spec.md:489-492` mandates "no live Figma in CI"; Phase 1 D1-10 already wired two-config pattern |

## Corrections Made

### SLOT extraction strategy
- **Original assumption:** Three paths (probe live, implement w/ graceful degradation, or defer); presented as Unclear pending user input.
- **User correction:** "Take (b) should be working we checked that out before writing the docs. But we should have a fallback just in case."
- **Resolved decision (D4-14, D4-15):**
  - Implement SLOT extraction against the verified-working REST response shape — user has confirmed via prior probing of the live API that SLOT support exists despite the gap in the public OpenAPI spec.
  - Add graceful degradation fallback: if `componentPropertyDefinitions` for a component contains zero SLOT-typed entries (or the type field is missing/unrecognized for SLOT-shaped responses), produce `slots: []` for that component without error and log a `debug` message via `ctx.log` (no `warn` — empty slots is a legitimate state for non-slot-using components).
- **Reason:** User has prior verification that SLOT works in the REST API; the gap in the public OpenAPI spec doesn't reflect real capability. The fallback is a defensive measure against future Figma API changes or edge-case responses where the SLOT type might be absent.

## External Research

Spawned a `general-purpose` research agent to verify Figma REST API edge cases. Key findings (verified 2026-05-08):

- **`LocalVariable.key`**: `required` on every variable returned by `/v1/files/:file_key/variables/local`, regardless of publish state. Source: figma/rest-api-spec openapi.yaml lines 8039-8101. → Resolved D4-12 to **Confident** with defensive empty-string fallback to numeric `id`.
- **TextNode `boundVariables`**: lives **nested under `style`** (`node.style.boundVariables.<field>`), NOT flat on the node. Documented fields: `fontFamily`, `fontSize`, `fontStyle`, `fontWeight`, `letterSpacing`, `lineHeight`, `paragraphSpacing`, `paragraphIndent`. Per-character overrides in `styleOverrideTable[*].boundVariables`. Source: figma/rest-api-spec openapi.yaml lines 5515-5612 (TypeStyle), 3542-3600 (TypePropertiesTrait). → Resolved D4-18 to **Confident** with corrected nesting path.
- **SLOT property**: `ComponentPropertyType` enum in public REST OpenAPI is `[BOOLEAN, INSTANCE_SWAP, TEXT, VARIANT]` — SLOT is **not** in the public REST spec. SLOT is only documented in the Plugin API. Source: figma/rest-api-spec openapi.yaml lines 5639-5689; figma.com/plugin-docs/api/SlotNode/. → Surfaced as Unclear in user-facing presentation; resolved by user correction (see above).
- **`Retry-After` header**: integer delta-seconds (per Figma rate-limits docs). Community reports note multi-day Retry-After values for low-tier plans → recommended sanity ceiling cap of 60s. Source: developers.figma.com/docs/rest-api/rate-limits/. → Resolved D4-02 retry semantics to **Confident**.
- **`VARIABLE_ALIAS.id`**: references the **numeric** `VariableID:NNN:NNN`, NOT the cross-file `key`. Source: figma/rest-api-spec openapi.yaml lines 5872-5887. → Confirmed D4-12's two-pass `numericId → key` lookup approach.
