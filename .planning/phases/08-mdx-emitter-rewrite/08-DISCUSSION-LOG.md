# Phase 8: mdx-emitter-rewrite - Discussion Log (Assumptions Mode)

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions captured in CONTEXT.md — this log preserves the analysis.

**Date:** 2026-05-11
**Phase:** 08-mdx-emitter-rewrite
**Mode:** assumptions
**Areas analyzed:** IR shape & Figma-extractor scope, Variant matrix entries representation, Emitter code reuse, Schematic + Token grouping, Schema version + Source section provenance, Test fixtures & smoketest strategy

## Assumptions Presented

### IR shape & Figma-extractor scope (gray areas A, B, C, H)

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Hybrid IR extension: add `Component.composition: string[]` + `VariantMatrix.axes[].default?: string`; extend `defaultNormalizer` to populate; defer `<Region>` and `<Text>` to v2; NO `schematic: SchematicNode[]` tree on `Component` (schematic synthesized in emitter). | Likely | `packages/core/src/ir/types.ts:71-90,125-132` (no `composition`, no per-axis `default`); `packages/figma/src/client/types.ts:165-171` (Figma exposes `defaultValue`); `packages/figma/src/normalizer/index.ts:186-209` (pickVariantAxis discards `defaultValue` today); `packages/figma/src/extractor/components.ts:22-52` + `packages/figma/src/normalizer/{props.ts:50-52, slots.ts:74-83}` (`buildComponentKeyToName` reusable for INSTANCE resolution); ADR-0008 lines 73,84-86,265-270 (frontmatter contract + scope-contract structural-inexpressibility) |

### Variant matrix entries representation & Non-default combinations (gray area C)

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Render the "Non-default combinations" subsection by iterating `VariantMatrix.entries`; accept it'll be empty in v1 practice (Phase 4's normalizer doesn't populate per-combination overrides). | Confident | `packages/core/src/ir/types.ts:127-131` (entries shape); `packages/figma/src/normalizer/index.ts:113-144` (multi-axis flattens to notes; no per-combination deltas); ADR-0008 line 121 (section is omission-by-default) |

### Emitter code reuse — file-by-file disposition (gray area D)

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Untouched: writer/{kebab,write,cleanup}, body/delimiter, frontmatter/serialize. Extended: frontmatter/{keyOrder,stripForEmit}. Replaced: render.ts, body/compose.ts, body/tables.ts. New: body/{schematic,tokenGrouping,source}.ts. | Confident | `packages/mdx/src/writer/cleanup.ts:59-67` (discriminator format-agnostic); `packages/mdx/src/body/delimiter.ts` (delimiter strings preserved by ADR-0008); `packages/mdx/src/frontmatter/keyOrder.ts:34-40` (COMPONENT_ORDER lacks `composition`); `packages/mdx/src/body/tables.ts:65-71,56` (current Tokens table + Slots column order conflicts with ADR-0008 lines 137-148); `packages/mdx/src/body/compose.ts:55-73` (no `## H2` headings today — inverted by ADR-0008) |

### Schematic XML serializer + Token grouping (gray areas F, G)

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Schematic is a brand-new in-package hand-rolled XML-DSL serializer (zero new deps). Token grouping is pure presentation in a new in-package helper; no IR change. | Confident | `packages/mdx/src/body/tables.ts:21-71` (markdown pipe-builder — not reusable for XML); user preference (pragmatic-fast, in-package over deps); same rationale as D5-09 rejecting unified; ADR-0008 lines 287, 276-283 ("presentation concern derived deterministically from the token name") |

### Schema version + Source section's designspec-version provenance (gray areas E, H)

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| `schemaVersion` stays at `1` (ADR-0008 keeps it; packages pre-v1 so format-semver hasn't engaged). Source body section reads `designspecVersion` from `Ir.source` (currently dropped by `stripForEmit.ts:55-58`). | Confident | ADR-0008 lines 63-65; `docs/technical-spec.md:251`; `packages/mdx/package.json:4`, `packages/core/package.json:4` (pre-v1 versions); `packages/core/src/ir/types.ts:29`, `packages/figma/src/normalizer/index.ts:45,153` (designspecVersion already in IR); `packages/mdx/src/frontmatter/stripForEmit.ts:55-58` (currently dropped); `packages/mdx/src/writer/cleanup.ts:59-67` (discriminator typeof-only, no orphan risk) |

### Test fixtures & smoketest strategy (gray areas I, J)

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Throw away 3 legacy `.mdx` text fixtures; extend IR `.ts` fixtures with new fields; add `HeaderMobile` IR + MDX fixture pair as smoketest target (original `~/tmp/designspec-smoketest/specs/header-mobile.mdx` gone — verified); sweep `@designspec/cli` e2e fixtures; commit ONE canonical example MDX under `docs/examples/` for Phase 9. | Likely | `packages/mdx/tests/fixtures/mdx/single-button.mdx:40-61` (encodes legacy format; no Schematic block, no `## Variants` heading, wrong Slots column order, no Source section); `find` confirmed smoketest file absence; D5-20 at `05-CONTEXT.md:168` (committed text fixtures for reviewable diffs); Phase 7 plans `07-04-PLAN.md`, `07-07-PLAN.md` ship Figma JSON fixtures feeding mdx emitter (CLI goldens become stale) |

## Corrections Made

No corrections — user selected "Yes, proceed" to confirm all assumptions.

## Auto-Resolved

Not applicable — no `--auto` flag; no Unclear assumptions requiring auto-resolution.

## External Research

Not performed — ADR-0008, technical-spec.md, and in-package source files provided complete evidence for every assumption. The format spec is authoritative; no library / ecosystem question remained open.

## Smoketest Verification Notes

The orchestrator verified at session-start that `/home/maurice/tmp/designspec-smoketest/specs/header-mobile.mdx` no longer exists on disk (`find` returned empty; `/home/maurice/tmp/` directory itself absent). ROADMAP Phase 8's reference to this file as the success-criterion-#4 target is therefore reframed in CONTEXT.md (D8-35): the new IR + MDX fixture pair under `packages/mdx/tests/fixtures/{ir,mdx}/header-mobile.{ts,mdx}` replaces it as the canonical test input.
