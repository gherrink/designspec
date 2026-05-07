# Phase 3: Pipeline & built-in transforms - Discussion Log (Assumptions Mode)

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions captured in CONTEXT.md — this log preserves the analysis.

**Date:** 2026-05-07
**Phase:** 03-pipeline-built-in-transforms
**Mode:** assumptions
**Areas analyzed:** Pipeline runner architecture (C1), Built-in transforms — file layout & semantics (C2-C5), Test layout & TDD posture, Public API surface & changeset

## Assumptions Presented

### Pipeline runner architecture (C1)

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| `runPipeline` lives at `src/pipeline/runner.ts` with signature `(ir, transforms, ctx: Omit<TransformContext, 'report'>) => { ir, issues }`; runner owns the `report` closure | Likely | `pipeline/types.ts:22` excludes `source` from report signature; `EmitResult` uses object form; D2-09 reserved this path |
| Transforms that throw propagate; runner does NOT catch + report-as-Issue | Likely | `technical-spec.md:418` puts transform-error categorization in CLI; ADR-0004 frames transforms as pure functions |

### Built-in transforms — file layout, naming, namespace export (C2-C5)

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| New `src/transforms/` directory with one file per transform + barrel exporting both namespace object AND named functions | Confident | `technical-spec.md:330` shows `transforms.filter({...})` namespace usage; D2-22 reserved name |
| `rename` updates `Prop.allowedComponents` + `Slot.preferredComponents` for component renames; `TokenReference.tokenName` for token renames; aliases NOT touched (id-based) | Confident | `ir/types.ts:65, 98, 106, 122` inline comments are explicit |
| `annotate` routes `slotHints` through `Component.notes[]`; sets `Component.description` directly; no new IR fields | Likely | `ir/types.ts:88-89`; `technical-spec.md:190`; `single-button.ts:64` already shows the format |
| `filter` cleans up dangling references AND reports `info` Issues per cleanup | Likely | dangling refs would break Phase 5 determinism; `technical-spec.md:191` cites this as canonical `report` use case |
| `groupVariants(opts)` shape: `{ match, into: { name, axis, valueFromName } }` — single axis in v1 | Unclear | `technical-spec.md:320` says `groupVariants(opts)` without pinning shape; backlog C4 implies single axis |

### Test layout, fixtures, TDD posture

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Tests at `tests/pipeline/runner.test.ts` + `tests/transforms/{filter,rename,groupVariants,annotate}.test.ts`; reuse + add fixtures including `loose-variants.ts` | Confident | D2-25 establishes test layout; D2-26 establishes reuse; `single-button` doesn't have ungrouped variants |
| TDD mode is on; tests written before impl per atomic plan; mirror `tests/ir/helpers.test.ts` patterns | Confident | `.planning/config.json:8` `tdd_mode: true`; `tests/ir/helpers.test.ts` is the established pattern |

### Public API surface, drift test, changeset

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Update `tests/public-surface.test.ts` to add `runPipeline` and `transforms` to `expectedRuntimeNames`; bump count assertion | Confident | `src/index.ts:81` has explicit "(runner is Phase 3)" placeholder; D2-21 set up the drift guard |
| One bundled changeset, minor bump (`0.1.0` → `0.2.0`) across all five packages under fixed-versioning | Confident | D2-28 established the pattern; ADR-0007 fixed-versioning |
| `groupVariants` factored as pure helper Phase 4 normalizer reuses (avoid copy-paste drift) | Likely | `roadmap`/`technical-spec.md:320` say "this is also part of the default normalizer" |

## Corrections Made

No corrections — user accepted all assumptions ("Yes, proceed").

## Auto-Resolved

Not applicable (not in `--auto` mode).

## External Research

None performed — locked decisions and codebase evidence were sufficient. The one Unclear item (`groupVariants` opts shape) is a design call within locked constraints, not an external-research question.
