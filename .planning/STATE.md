---
gsd_state_version: 1.0
milestone: v1.0
milestone_name: milestone
status: idle — Phase 9 (docs & worked example) is the only remaining v1 phase
stopped_at: Phase 9 context gathered (assumptions mode)
last_updated: "2026-05-19T05:41:41.075Z"
last_activity: 2026-05-19
progress:
  total_phases: 15
  completed_phases: 14
  total_plans: 102
  completed_plans: 102
  percent: 93
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-05-06)

**Core value:** Capture design intent as structured, diff-friendly specs that AI coding agents can act on — and stop one step short of code generation.
**Current focus:** Phase 9 — Documentation & worked example (only outstanding v1 phase).

## Current Position

Phase: 08.6 — COMPLETE (all 8 plans landed; code-review fixes shipped on `main` at 4fcace6)
Plan: 8 of 8
Status: idle — Phase 9 (docs & worked example) is the only remaining v1 phase
Last activity: 2026-05-19

Progress: [█████████░] 93% (14/15 phases)

## Performance Metrics

**Velocity:**

- Total plans completed: 0
- Average duration: —
- Total execution time: —

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| - | - | - | - |

**Recent Trend:**

- Last 5 plans: —
- Trend: —

*Updated after each plan completion.*
| Phase 04 P01 | 4m | 3 tasks | 19 files |
| Phase 04 P02 | ~6 minutes | 2 tasks | 4 files |
| Phase 04 P06 | 3 minutes | 2 tasks | 4 files |
| Phase 04 P08 | 3 minutes | 2 tasks | 2 files |
| Phase 04 P09 | 8m | 2 tasks | 5 files |
| Phase 04 P10 | 3min | 2 tasks | 5 files |
| Phase 06 P01 | 5min | 3 tasks | 10 files |
| Phase 06 P07 | 5min | 4 tasks | 4 files |
| Phase 08.5 P01 | 15m | 3 tasks | 4 files |
| Phase 08.5 P02 | 7m | - tasks | - files |
| Phase 08.5 P03 | 10m | 3 tasks | 13 files |
| Phase 08.5 P04 | 10min | 2 tasks tasks | 11 files files |
| Phase 08.5 P05 | ~6.5min | 3 tasks | 7 files |
| Phase 08.5 P06 | 12m | 3 tasks tasks | 7 files files |

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md `<decisions>` block (D-01 through D-07, all LOCKED via Accepted ADRs). Recent decisions affecting current work:

- D-01 (ADR-0007): Five-package architecture from v1 — Phase 1 scaffolds the directory structure; Phase 2 makes the `core` exports real.
- D-02 (ADR-0006): MIT license — committed in Phase 1.
- D-06 (ADR-0004): Functional pipeline; no plugin system in v1 — shapes Phase 3.
- D-07 (ADR-0005): TypeScript-only config — shapes Phase 2's `defineConfig` export and Phase 7's `init` scaffolder.
- [Phase 04]: Plan 04-06: Slot dedup uses Map<sanitized,count>; warn carries raw Figma key for traceability — Open Question 3 RESOLVED dedup-with-warn.
- [Phase 04]: Plan 04-06: extractProps mutates caller-supplied issues array; extractSlots returns its own { slots, issues } tuple — asymmetric by design to match Plan 08's accumulation pattern.
- [Phase 04]: Plan 04-08: normalizeComponent composer threads issues across asymmetric Wave 2 APIs (props mutates, slots returns tuple, tokenRefs mutates) — verified by 6 fixture-backed tests. — Composer pattern shipping the per-component normalizer (D4-09 step 5); Plan 09's defaultNormalizer will overlay variants via groupVariantsHelper (D4-09 step 6).
- [Phase 04]: Plan 04-09: defaultNormalizer composes 7-step D4-09 pipeline imperatively (NOT runPipeline) — groupVariantsHelper called directly with parentSetKey-based match predicate per COMPONENT_SET; multi-axis variant sets emit warn + flatten secondary axes into Component.notes (Open Question 2 RESOLVED).
- [Phase 04]: Plan 04-09: figmaSource() factory wires FigmaClient + defaultNormalizer behind SourceAdapter; token from opts.token ?? process.env.FIGMA_TOKEN, never written to disk (T-04-09-01) and never reaches log meta (T-04-09-02 — verified by sentinel-token assertion).
- [Phase 04]: Plan 04-09: Fixed latent Phase 1 bug in vitest.live.config.ts — pinned root via import.meta.url so 'pnpm test:live' resolves the relative include glob correctly. Phase 1 left this latent because tests/live/ was empty until Plan 04-09.
- [Phase ?]: [Phase 04]: Plan 04-10: Closed Phase 4 — public-surface barrel of @designspec/figma ships 4 symbols (figmaSource, inferTokens runtime + FigmaSourceOptions, InferTokensOpts types) per D4-07 flat split-form pattern; per-package drift test (D4-22) mirrors Phase 2/3 exactly; bundled minor changeset bumps all 5 packages to 0.3.0 under fixed-versioning (ADR-0007 / D4-31).
- [Phase ?]: Plan 06-01: Pin style-dictionary at ^5.4.0 (D6-04) — caret-minor over patch-only because v5 is fast-evolving
- [Phase ?]: Plan 06-01: Use array-of-configs SD-config fixture shape (RESEARCH Pitfall 1) — separate config per mode, not single config + filter callback
- [Phase ?]: Plan 06-01: All IR fixtures use bare-package import 'from @designspec/core' (D6-29) and 'as const satisfies Ir' for type-safety (D6-21)
- [Phase ?]: Plan 06-07: Closed Phase 6 — public-surface barrel ships 2 runtime + 1 type-only (D6-02 split-form); bundled minor changeset bumps all 5 packages 0.4.0 → 0.5.0 (ADR-0007 fixed-versioning / D6-30); ROADMAP success criterion #3 observable via round-trip test.
- [Phase 08.4]: Closed Phase 08.4 — D8.4-04 parent-set walk in buildComponentKeyToName (variant-cell INSTANCEs resolve to "Button" not "variant=primary, size=s, state=default"); D8.4-07 paired-instance suppression in renderInstanceOverrideAttrs ("<base>-instance" dropped when "<base>" BOOLEAN is literal "false"); D8.4-08 additive Prop.instanceSwap.default?: string + extractProps projection + frontmatter/table/delimiter-scan emission. Bundled with Phase 08.3's MINOR changeset (D8.4-09); no new changeset file. Smoketest button.mdx + section-dark-cta-card.mdx reverified by user.
- [Phase ?]: Plan 08.5-01: locked parseBody({format:legacy|lean}) test-only API surface; round-trip property test loops every IR fixture (11 single-component + 1 multi-component); helper test-only NOT exported; public-surface drift guard extended.
- [Phase ?]: Plan 08.5-02: shrank MDX frontmatter to designspec.{schemaVersion, generator, source} + component.name (D8.5-01); generator is verbatim passthrough of source.designspecVersion (D8.5-09/D8.5-10); deriveComposition helper deleted; DESIGNSPEC_ORDER extended with generator (rank 1) between schemaVersion (0) and source (2); COMPONENT_ORDER kept inert per plan as zero-cost guard; all 7 unit fixtures regenerated with 10-line frontmatter; round-trip parse-body test stays GREEN with format:'legacy' (body unchanged).
- [Phase ?]: [Phase 08.5]: Plan 08.5-03: Body trim landed — ## Source body block + body/source.ts module + tests/body/source.test.ts DELETED (D8.5-11); section order codified in renderReferenceBlock JSDoc as Schematic → Variants → Props → Slots → Tokens → Notes (D8.5-04); #nodeId stripped from prop names via render-time-only name.replace(/#.*$/, '') in tables.ts:renderPropsTable (D8.5-07/D8.5-13) — IR retains the suffix for the IR JSON sidecar. Defensive schematic.ts:394/451/470 fixup NOT needed — unit-fixture grep returned 0 hits. WR-04 substring scan at compose.ts:336-411 UNTOUCHED (Pitfall 4). 249/249 mdx tests GREEN; round-trip parser stays GREEN with format:'legacy' (parser strips #nodeId idempotently).
- [Phase ?]: Plan 08.5-04: D8.5-15 split into two atomic commits (Sub-A atomic flat + Sub-B variant-set no-info suppression) — clean bisect. tokenGrouping.ts + test DELETED. Set-equality on (property, tokenName, nodeName ?? '') triple-tuple keys (NOT deep-object equality, NOT JSON.stringify). Single-value axis carve-out (values.length < 2 exempt) preserves quick-260515-lzw byte-stability. Parser broadcast output AUTHORITATIVE when suppressedAxes non-empty — survivor-only cellKeys no longer linger in entries (fixes latent shadow bug). Per-fixture parser format selection — variant-set fixtures use 'lean', atomic stays 'legacy' until Plan 05.
- [Phase ?]: Plan 08.5-05: 3-col Props table + interleaved sub-bullets + Cosmetic-A/B (D8.5-08, D8.5-14, D8.5-16) — break/resume blocks-array + flush() pattern; D8.5-14 whitespace-lock comment block in tables.ts + exact-string assertion in test 16; Cosmetic-B strict triple-conjunction preserves D8.4-08 INSTANCE_SWAP defaults; empty-blocks short-circuit guards against trailing-newline leak when every row is filtered; parser format flipped to constant 'lean' for the round-trip loop; 4 unit fixtures regenerated (single-button gets interleaved sub-bullet; avatar/distribution-card/section-dark-cta-card go 3-col text-only). 253/253 mdx tests GREEN; WR-04 substring scan untouched.
- [Phase ?]: Plan 08.5-06: D8.5-12 root-tag override threaded through depth-0 renderNode only — rootTagOverride passed once from renderSchematic, never into recursion; CR-01 sanitizeTagName preserved on override path. 27/75 smoketest fixtures re-rooted on component.name; 48 byte-stable; 0 axis-named root tags anywhere. ADR-0012 NEW + ADR-0008 supersession markers + single-package MINOR changeset (7-bullet shape; no defensive migration treatment). Smoketest button.mdx = 135 lines (DEVIATION from ≤ 95; 414→135 ~67% reduction; surfaced in human-verify checkpoint).

### Roadmap Evolution

- Phase 8 (2026-05-11): MDX emitter output-format rewrite — ADR-0008 / technical-spec § MDX Output Format; smoketest-driven, motivated by `~/tmp/designspec-smoketest/specs/header-mobile.mdx`. Phase 5 shipped `@designspec/mdx` on 2026-05-08 with the legacy output shape; Phase 8 rewrites the emitter's output format (not the package surface) to the new ADR-0008 contract.
- Phase 9 (2026-05-11): Documentation & worked example — formerly Phase 8, renumbered to depend on Phase 8's rewritten MDX format so the MDX format reference documents the new spec shape, not the legacy one.
- Progress-table correction (2026-05-11): Phase 5 was stale-marked "Not started 0/TBD" — actually completed 2026-05-08 (6/6 plans, verification + code review passed, changeset 0.3.0 → 0.4.0). Table corrected.
- Phase 8.1 inserted after Phase 8: Figma plugin & on-disk source artifacts — adds @designspec/figma-plugin (6th package), file.json/variables.json/source.meta.json artifact model, per-artifact source resolution, init-flow questions; retires fail-soft empty-variables compromise (ADR-0009). v1-scope amended: plugin moves Out→In; v2 caching layer removed (subsumed). (URGENT)
- Phase 08.2 inserted after Phase 8: Tree-shaped component IR & structural emitter rewrite (ADR-0010) (URGENT)
- Phase 08.6 inserted after Phase 08: Capture geometry (radius, padding, gap, border-width — token or literal) + auto-layout shape in IR and MDX (URGENT)

### Pending Todos

None yet.

### Blockers/Concerns

- **Test build orchestration papercut** (filed 2026-05-11 from quick-260511-mlv): `pnpm --filter designspec test` and `pnpm test` (root) do NOT rebuild workspace dep packages' `dist/` before vitest runs. The CLI e2e tests load `@designspec/{mdx,style-dictionary,...}` through symlinked `node_modules/dist`, so any stale `dist/` produces false-regression failures (5 e2e tests failed silently after quick-260511-lr3 until `pnpm -r build` ran). Triage + fix options in [260511-mlv-FOLLOWUP-test-build-orchestration.md](quick/260511-mlv-designspec-validate-clear-error-messages/260511-mlv-FOLLOWUP-test-build-orchestration.md). Suggested slug: `test-rebuild-workspace-deps`.

## Quick Tasks Completed

| Date | Slug | Summary |
|------|------|---------|
| 2026-05-11 | [figma-variables-fallback](quick/20260511-figma-variables-fallback/SUMMARY.md) | File-based variables fallback + warn-soft 402/403 for non-Enterprise Figma plans (proposal §2/§3) |
| 2026-05-11 | [implement-figma-api-efficiency-drop-meta](quick/260511-l12-implement-figma-api-efficiency-drop-meta/260511-l12-SUMMARY.md) | Drop /meta call (-33% Tier 3 burn), surface rate-limit/plan-tier headers on FigmaApiError, warn proactively on rate-limit-type: low (proposal §1/§2/§3) |
| 2026-05-11 | [restructure-default-dir-layout-under-des](quick/260511-lr3-restructure-default-dir-layout-under-des/260511-lr3-SUMMARY.md) | Unified `.designspec/` root layout (specs/, tokens/source/, tokens/dist/, last-pull.json) + structural fix for SD outDir-clobber bug (new sourceDir default + runtime collision guard) |
| 2026-05-11 | [designspec-validate-clear-error-messages](quick/260511-mlv-designspec-validate-clear-error-messages/260511-mlv-SUMMARY.md) | Replace silent GET-attempt-then-exit-N with 1-line stderr `error: <what>. <hint>` for every `mapErrorToExitCode` category + curated status lines + global `-v/--verbose` flag (applied to both validate and pull) |
| 2026-05-13 | [cli-init-with-figma-plugin-option-should](quick/260513-jh0-cli-init-with-figma-plugin-option-should/260513-jh0-SUMMARY.md) | `designspec init` now prints a stdout guidance block (artifact path, three filenames, FIGMA_FILE_ID reminder, README pointer) whenever at least one Figma source resolves to `'plugin'`; block emitted on both success and exit-1 skip-path runs |
| 2026-05-13 | [cli-init-folder-mismatch-unify-designspe](quick/260513-kfm-cli-init-folder-mismatch-unify-designspe/260513-kfm-SUMMARY.md) | Unify designspec INPUT (Figma plugin artifacts) + OUTPUT (specs/tokens/manifest) under a single `.designspec/` root — `DEFAULT_ARTIFACTS_DIR` flipped from `designspec/figma` to `.designspec/figma`; `init` now creates `.designspec/figma/.gitkeep` or appends `.designspec/figma/` to `.gitignore`; codebase-wide path-string sweep (tests, docs, README, ADR-0009, sandbox) + breaking-change changeset |
| 2026-05-13 | [cli-init-should-ask-for-the-figma-file-i](quick/260513-l2q-cli-init-should-ask-for-the-figma-file-i/260513-l2q-SUMMARY.md) | `designspec init` now prompts for the Figma file id (accepts bare id OR Figma URL via `parseFigmaUrl`); resolved id is baked as a literal into the scaffolded `designspec.config.ts` (removing `process.env.FIGMA_FILE_ID!`); non-TTY callers must pass `--file-id <id\|url>` alongside the existing required triple; guidance block updated to reference `FIGMA_TOKEN` instead of `FIGMA_FILE_ID` |
| 2026-05-15 | [fix-variant-axis-dedup-and-multi-axis-si](quick/260515-b29-fix-variant-axis-dedup-and-multi-axis-si/260515-b29-SUMMARY.md) | Fix two compounding variant-axis bugs surfaced by smoketest Button (48 siblings → 12 dupes per value): (1) `groupVariantsHelper` now dedupes axis values with `Array.from(new Set(...))` preserving first-seen order; (2) figma `pickVariantAxis` now infers axes from child names like `"variant=primary, size=l, state=default"` when `componentPropertyDefinitions` is empty/missing — primary axis surfaces, secondary axes land in notes via existing index.ts:137-143 path. 5 atomic commits (RED-GREEN-RED-GREEN-sweep) + lockfile restore. 877 tests pass. Manual reverify: re-run `designspec pull` from `sandbox/smoketest/` to confirm `button.mdx` shrinks from 48 → 4 variant values. |
| 2026-05-15 | [add-node-context-to-tokenreference-so-md](quick/260515-lzw-add-node-context-to-tokenreference-so-md/260515-lzw-SUMMARY.md) | **`--discuss`**. Extend `TokenReference` with optional `nodeName?: string` so the MDX `## Tokens` section can disambiguate `border → action.secondary.text` on the button root vs `border (shape) → action.secondary.text` on an inner icon stroke (both are real Figma bindings; the old label collided). Walker entry node (COMPONENT root) yields refs with NO `nodeName`; recursive descent into `children` stamps `child.name`. Dedup key extends to `(property, tokenName, nodeName ?? '')` in both `extractTokenRefs` and `groupVariants` top-level merge — same-name siblings (mirrored icons) collapse to one row; distinctly-named descendants stay separate. MDX format: `- \`border\` (\`shape\`) → \`action.secondary.text\`` for descendants; existing format unchanged for root. Public-surface drift stays green (additive optional field). Also extended `stripForEmit` tertiary sort + WR-04 delimiter scan to cover `nodeName`. 3 atomic commits, 920/920 tests pass, bundled minor changeset. Manual reverify: `cd sandbox/smoketest && designspec pull` — Button MDX `border (shape)` / `color (label)` rows now appear under `state=default`. |
| 2026-05-15 | [fix-extracttokenrefs-dedup-and-text-node](quick/260515-l0a-fix-extracttokenrefs-dedup-and-text-node/260515-l0a-SUMMARY.md) | Two bugs in `packages/figma/src/normalizer/tokenRefs.ts` surfaced by per-cell rendering (quick-260515-h0l) — visible in smoketest Button MDX as `border → action.secondary.text` appearing TWICE and `background → action.secondary.text` (background paired with a `.text` token). (1) `extractTokenRefs` didn't dedup within a single Component — the walker pushed every fill/stroke from every descendant onto `refs` with no dedup; was previously masked by `groupVariantsHelper`'s cross-sibling Set dedup, exposed when h0l switched per-cell to a verbatim `[...c.tokensUsed]` copy. (2) `fills[0]` was hardcoded as property `'background'` regardless of node type — but for TEXT nodes, `fills[0]` is the TEXT COLOR; should be `'color'`. Fix: dedup by `(property, tokenName)` tuple at end of `extractTokenRefs` (Set with `\x00` separator matching `groupVariants` merge); branch on `node.type === 'TEXT'` at the `fills[0]` label only (`fills[i>0]` stays `fills[${i}].color` for both). 4 regression tests; 912/912 pass; TokenReference shape unchanged so public-surface drift stays green; bundled patch changeset across all 6 fixed-versioned packages. Manual reverify: `cd sandbox/smoketest && designspec pull` — expect Button MDX `## Tokens` with no duplicates and `color → action.X.text` rows instead of `background → action.X.text`. |
| 2026-05-15 | [ship-per-cell-token-tracking-so-mdx-toke](quick/260515-h0l-ship-per-cell-token-tracking-so-mdx-toke/260515-h0l-SUMMARY.md) | **`--full`** · _Verified_. Populate `VariantMatrix.entries[cellKey].tokensUsed` at merge time and render `## Tokens` nested-by-axis for variant-set Components. Before: `## Tokens` for the smoketest Button dumped 27 token refs flat under `**Other**` with no link to which variant×state each applied to. After: tokens render under `### variant=primary` → `#### state=hover` → bullet list, atomic-Component path untouched. cellKey separator: `,` (e.g. `"variant=primary,size=l,state=hover"`) matching the existing `core/src/ir/types.ts:147` precedent. Top-level `Component.tokensUsed` kept as dedup-union for backward-compat (filter, rename, frontmatter, style-dictionary all keep working). No new exported `VariantEntry` type — inline `Partial<Component>` → zero public-surface drift. `renderNonDefaultCombinations` filters tokensUsed-only entries so the existing `single-button.mdx` snapshot stays byte-identical. WR-04 delimiter scan extended to `entries[].tokensUsed` (Pitfall 4 closed). 6 atomic commits (3× RED-GREEN). 928 tests pass across 6 packages. Bundled minor changeset across all 6 fixed-versioned packages. Manual reverify: `cd sandbox/smoketest && designspec pull` — expect button.mdx `## Tokens` nested-by-axis with no flat "Other" bucket. |
| 2026-05-15 | [fix-rest-node-key-null-collapse-and-ship](quick/260515-cfa-fix-rest-node-key-null-collapse-and-ship/260515-cfa-SUMMARY.md) | **`--full`** · _Verified (live reverify pending)_. Two cross-package bugs surfaced after switching smoketest `source.file` to `'rest'`: (A) REST file artifact omits `key` on every COMPONENT/COMPONENT_SET tree node → `componentToParentSet` collapsed 225 components into one Header-Mobile-named mega-merge with axis `"sidebar-state"` and 225 garbage values; (B) `groupVariantsHelper` was D3-19 single-axis only — even after fixing (A), Button would show `variant="primary\|secondary\|tertiary"` but lose `size`/`state` to notes. Fixes: (A) `resolveNodeKey(node, components, componentSets)` walker at `packages/figma/src/extractor/components.ts` resolves the cross-file hash from the top-level `response.components[nodeId].key` / `response.componentSets[nodeId].key` records; `buildComponentKeyToName` reads `meta.key ?? outerKey` so plugin and REST converge. (B) `GroupVariantsOpts.into.axes: AxisSpec[]` replaces the legacy `axis + valueFromName` shape (BREAKING) — multi-axis now produces one `Axis` per VARIANT property with per-axis dedup + per-axis defaults; `pickVariantAxis` returns `{ axes: AxisDescriptor[] }`; `applyAxisDefault` → `applyAxisDefaults` validates each axis independently; "secondary axes flattened into notes" inject + warn DELETED. MDX runtime already iterated `axes` correctly — fixture-only test additions (`packages/mdx/tests/fixtures/ir/multi-axis-button.ts`). 4 atomic commits, 914/914 tests across 94 files. Bundled MAJOR changeset across all 6 fixed-versioned packages (`.changeset/multi-axis-variants.md`). Manual reverify: `cd sandbox/smoketest && designspec pull` — expect Button MDX with `variant="..." size="..." state="..."` and zero duplicate values. |

## Deferred Items

Items acknowledged and carried forward from initial scope (v2 candidates, full list in REQUIREMENTS.md):

| Category | Item | Status | Deferred At |
|----------|------|--------|-------------|
| Source / Pipeline | V2-plugin-system, V2-watch-mode, V2-cache-layer, V2-async-transforms | Deferred to v2 | 2026-05-06 (v1 scope) |
| Output | V2-additional-output-formats, V2-page-layout-extraction | Deferred to v2 | 2026-05-06 (v1 scope) |
| Schema | V2-variant-presence-encoding, V2-atomic-write-swap | Deferred to v2 | 2026-05-06 (v1 scope) |

## Session Continuity

Last session: 2026-05-19T05:41:41.066Z
Stopped at: Phase 9 context gathered (assumptions mode)
Resume file:
.planning/phases/09-documentation-worked-example/09-CONTEXT.md
