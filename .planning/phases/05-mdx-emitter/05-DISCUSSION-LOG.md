# Phase 5: MDX emitter - Discussion Log (Assumptions Mode)

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions captured in CONTEXT.md — this log preserves the analysis.

**Date:** 2026-05-08
**Phase:** 05-mdx-emitter
**Mode:** assumptions
**Calibration tier:** full_maturity (vendor philosophy = thorough-evaluator per USER-PROFILE.md)
**Areas analyzed:** Internal directory layout & public surface, YAML serialization library, MDX body composition + delimiter round-trip, Determinism enforcement, File writer / cleanup / dryRun, Tests + fixtures + snapshot strategy

## Assumptions Presented

### Internal directory layout & public surface

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| `packages/mdx/src/` splits into `frontmatter/`, `body/`, `writer/`, plus top-level `render.ts`, `emitter.ts`, `index.ts` | Confident | `docs/technical-spec.md:447-453`; `packages/figma/src/index.ts:1-30` parallel-package precedent |
| Public surface = exactly `mdxEmitter` (runtime) + `MdxEmitterOptions` (type) — split-form barrel | Confident | Phase 2 D2-08, Phase 4 D4-07; `packages/figma/src/index.ts:21-29` |

### YAML serialization library

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Use `yaml` (eemeli/yaml) v2 pinned `~2.8.0` with `sortMapEntries` comparator | Confident *(upgraded from Likely after external research)* | `yaml` v2 docs (sortMapEntries accepts comparator with full Pair nodes); `js-yaml` issue #455 (sortKeys lacks parent-path context); ISC license MIT-compatible |
| Reject `js-yaml` and hand-rolled emitter | Confident | `js-yaml` comparator API insufficient for nested rules; YAML escape surface too risky for hand-roll |

### MDX body composition + delimiter round-trip

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Hand-rolled regex slice for the delimiter pair; pure `composeBody({ description, reference, existingFile? })` function | Likely | D-04 in `.planning/PROJECT.md:97` ("MDX-shaped, not MDX-required"); delimiter shape locked by D-03 |
| Edge cases: missing-end → refuse-overwrite + warn; multiple delimiters → collapse-outermost + warn; user moved markers → respect; description contains literal delimiter → warn + proceed | Likely | technical-spec Resolved Q#4 ("rely on Git for recovery"); user-content preservation is the primary contract |

### Determinism enforcement

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Pure `renderComponent()` boundary; `stripForEmit(ir)` pre-pass strips `pulledAt`, `Slot.nodeId`, etc. | Confident | `packages/core/src/ir/types.ts:23-28, 108-115`; 02-CONTEXT D2-23, D2-24 |
| Iterate components alphabetically; sort `props`, `slots`, `tokensUsed` by name; preserve `VariantMatrix.axes[].values` Figma order | Confident | `docs/technical-spec.md:299-301` (stability rules) |

### File writer / cleanup / dryRun

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Kebab-case filename via in-package helper; collisions → `error` Issue, skip both | Likely | technical-spec output convention; zero new dep matches Phase 4 precedent |
| Cleanup uses `designspec.schemaVersion` frontmatter-key discriminator; `fs.readdir` (no glob lib); files without marker untouched | Likely | backlog E4 ("No quarantine folder"); `.planning/PROJECT.md:65` ("Configurable, not opinionated about output paths") protects user-parked files |
| `dryRun: true` skips all FS writes/deletes but populates `EmitResult.{written,removed}` with planned absolute paths | Confident | `packages/core/src/interfaces/emitter.ts:11-17` documented contract |
| `EmitContext.outDir` is documented absolute (CLI-resolved); writer doesn't `path.resolve` | Confident | `packages/core/src/interfaces/emitter.ts:14` doc comment |

### Tests + fixtures + snapshot strategy

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| TS IR fixtures (copied from Phase 2) + committed `.mdx` text fixtures for snapshot diffing | Confident | D2-26 (TS for IR); reviewable Git diffs precedent |
| Test files: render, writer, cleanup, dryrun, roundtrip, determinism, delimiter-edge-cases, kebab, public-surface | Confident | Coverage matches success criteria + Epic E1-E5 acceptance |
| `silentLogger` helper copied from Phase 4 into `packages/mdx/tests/helpers/` | Confident | Phase 4 D4 precedent (per-package-copy); no shared helpers package yet |
| Per-package public-surface drift test mirroring `packages/figma/tests/public-surface.test.ts:1-61` | Confident | Phase 2 D2-21, Phase 4 D4-22 |

## Corrections Made

No corrections — user selected "Yes, proceed" after reviewing all 6 areas.

## External Research

- **Topic:** YAML library determinism + comparator API + license + maintenance
  - **Finding:** `yaml` (eemeli/yaml) v2 is the right choice. Stringify output stable across patch versions (option set: `sortMapEntries`, `lineWidth: 0`, `defaultStringType: 'PLAIN'`, `defaultKeyType: 'PLAIN'`, `directives: false`). `sortMapEntries` accepts a comparator receiving full `Pair` nodes — implements four-group-then-alphabetical rule cleanly. ISC license (MIT-compatible). Latest 2.8.4 (2026-05-02), zero runtime deps. **`js-yaml`** rejected: `sortKeys` comparator lacks parent-path context (nodeca/js-yaml#455 open since 2017). Pin `~2.8.0`.
  - **Source:** `https://www.npmjs.com/package/yaml`, `https://github.com/eemeli/yaml/blob/main/docs/03_options.md`, `https://github.com/nodeca/js-yaml/issues/455`
  - **Confidence impact:** Upgraded YAML library assumption from **Likely → Confident**.

## Auto-Resolved

Not applicable — interactive mode, user confirmed all assumptions.
