---
phase: 09-documentation-worked-example
plan: 02
subsystem: docs
tags: [docs, configuration, defineConfig, figmaSource, mdxEmitter, styleDictionaryEmitter, pipeline, outDir, init, ADR-0001, ADR-0004, ADR-0005, ADR-0009]

# Dependency graph
requires:
  - phase: 09-documentation-worked-example
    provides: D-11 / D-12 / Pattern A,E,F,G framing; canonical config template authority lock; FIGMA_TOKEN env-only restatement rule
  - phase: 08.1-figma-plugin-and-source-artifacts
    provides: per-artifact source resolution (`source: { file, variables }`); `.designspec/figma/` artifact layout; init-flow rest-vs-plugin questions
  - phase: 08
    provides: ADR-0009 commit decision rules and `.designspec/` unified layout (via quick-260511-lr3 / quick-260513-kfm)
provides:
  - "docs/configuration.md — canonical configuration reference for designspec.config.ts (one of the four user-facing docs under docs/ per D-01)"
  - "field-by-field documentation of defineConfig / figmaSource / mdxEmitter / styleDictionaryEmitter / pipeline / outDir surfaces"
  - "scaffolded template ts-fenced block lifted verbatim from packages/cli/src/templates/designspec.config.template.ts (D-12 single-source-of-truth)"
  - "init-flow narrative covering the four interactive questions in prompt order plus the non-TTY flag quad"
  - "FIGMA_TOKEN env-only constraint restated inline at the Source mention (Pattern F / REQ-constraints)"
  - "forward-link skeleton from configuration.md into transforms.md, mdx-format.md, cli/README.md, figma-plugin/README.md, ADR-0009"
affects: [09-03, 09-04, 09-05, 09-06, 09-07, 09-08 — Plan 03 (designer-guidelines), Plan 04 (transforms), Plan 05 (mdx-format), Plan 06/07/08 (docs-README extension + root README rewrite + packages/figma-plugin README) all forward-link into configuration.md once landed]

# Tech tracking
tech-stack:
  added: []  # docs-only plan; no runtime dependencies introduced
  patterns:
    - "Pattern A (Doc-as-canonical-reference / ADR-as-rationale split) — H1 lede followed by single blockquote anchoring ADR-0005 + ADR-0004 + ADR-0009"
    - "Pattern E (Canonical-template-as-config-source) — the scaffolded ts-fenced block is verbatim from packages/cli/src/templates/designspec.config.template.ts; smoketest and legacy docs/examples are out"
    - "Pattern F (FIGMA_TOKEN env-only restatement) — applied inline at the Source section: 'read from the environment; never written to disk and never appears in log metadata (REQ-constraints)'"
    - "Pattern G (Forward-link, do not duplicate) — applied for CLI command/flag/exit-code surface (links to packages/cli/README.md) and pipeline contract (links to docs/transforms.md)"
    - "Bold-field-name + em-dash detail field-doc convention applied uniformly across figmaSource, defineConfig, mdxEmitter, styleDictionaryEmitter"
    - "Default-literal-paths rendering convention: '.designspec/specs/' etc. printed as literals (with a one-line lede noting they assume the default outDir) — improves greppability and matches Pattern C / table-of-paths idiom"

key-files:
  created:
    - "docs/configuration.md (140 lines, 7 H2 sections: The scaffolded template, defineConfig, Source, Pipeline, Emitters, outDir and output layout, The init flow; plus See also)"
  modified: []

key-decisions:
  - "Render the unified-layout bullet list with literal '.designspec/...' paths (rather than '<outDir>/...' placeholders) because the verification grep targets the canonical default. One-line lede notes the paths assume the default outDir."
  - "Single-quoted '<resolved-file-id>' placeholder in the scaffolded template block, with a follow-on sentence explaining the init prompt / --file-id flag substitution (mirrors how the template appears in PATTERNS L83-112 — the literal placeholder makes the verbatim provenance unambiguous)."
  - "Inline footnote-style cross-links to .planning/quick/260513-l2q-* and 260513-kfm summaries where the rule originates (init file-id resolution; commit-artifacts handling) — keeps the user-facing prose canonical while pointing readers at the deeper provenance for rule disputes."
  - "Restate FIGMA_TOKEN env-only constraint in a dedicated paragraph immediately after the figmaSource field list (Pattern F applied with the canonical wording from packages/cli/README.md:50)."
  - "Forward-link packages/cli/README.md#designspec-pull for exit-code / partial-failure semantics from the Emitters section (Pattern G / D-04) rather than restating the matrix here."

patterns-established:
  - "Configuration-doc skeleton for downstream user-facing docs: H1 + one-paragraph lede → Pattern A ADR-anchor blockquote → 'The scaffolded template' verbatim-template section → field-by-field H2 sections → 'outDir and output layout' → 'The init flow' → 'See also' forward-link block. Plan 03/04/05 should reuse this skeleton where applicable."
  - "Per-question init-flow numbered list pairs each interactive prompt with its non-TTY flag (e.g. '--source-for-file <rest|plugin>') in the same bullet — keeps TTY and CI users on one page without splitting the documentation surface."

requirements-completed: []  # Plan frontmatter declared requirements: []

# Metrics
duration: ~10min
completed: 2026-05-19
---

# Phase 09-documentation-worked-example Plan 02: Configuration reference Summary

**`docs/configuration.md` ships as the canonical configuration reference — H1 + ADR-0005/0004/0009 anchor blockquote + verbatim-from-template scaffolded `defineConfig({…})` block + field-by-field defineConfig/Source/Pipeline/Emitters/outDir/init sections + Pattern F FIGMA_TOKEN restatement + Pattern G forward-links to transforms.md / mdx-format.md / packages/cli/README.md / packages/figma-plugin/README.md / ADR-0009.**

## Performance

- **Duration:** ~10 min
- **Started:** 2026-05-19T06:38:00Z (worktree base verification)
- **Completed:** 2026-05-19T06:43:00Z (Task 2 commit)
- **Tasks:** 2
- **Files modified:** 1 (`docs/configuration.md`, created in Task 1, appended in Task 2)

## Accomplishments

- Authored `docs/configuration.md` — the canonical configuration reference satisfying ROADMAP Phase 9 success criterion #4 ("Configuration reference documents the `designspec.config.ts` surface").
- Implemented decision D-11: full field-by-field documentation for `defineConfig`, `figmaSource()` (incl. Phase 8.1 `source: { file, variables }` block), `mdxEmitter()`, `styleDictionaryEmitter({ sdConfig })` (incl. ADR-0001 no-runtime-fallback rule), `pipeline: Transform[]`, `outDir` default, and the init-flow questions.
- Implemented decision D-12: canonical config example lifted verbatim from `packages/cli/src/templates/designspec.config.template.ts` — neither the smoketest nor the (now-superseded) legacy `docs/examples/designspec.config.ts` is referenced.
- Restated the `FIGMA_TOKEN` env-only constraint inline (Pattern F / REQ-constraints) — never written to disk, never in log metadata.
- Established Pattern G forward-links from `configuration.md` into `docs/transforms.md`, `docs/mdx-format.md`, `packages/cli/README.md`, `packages/figma-plugin/README.md`, and `docs/adr/0009-figma-plugin-and-source-artifacts.md` — this doc owns the shape; the linked docs own the contract / command surface / on-disk artifact rationale.

## Task Commits

Each task was committed atomically on `worktree-agent-a79e8686a50c342ae`:

1. **Task 1: Author docs/configuration.md — defineConfig + Source + Pipeline + Emitters** — `99a5138` (docs)
2. **Task 2: Append outDir/layout + init-flow sections to docs/configuration.md** — `b58bd34` (docs)

## Files Created/Modified

- `docs/configuration.md` — Created. 140 lines / ~10.8 KB. Sections: H1 `# Configuration`, Pattern A blockquote (ADR-0005/0004/0009), `## The scaffolded template`, `## defineConfig`, `## Source`, `## Pipeline`, `## Emitters`, `## outDir and output layout`, `## The init flow`, `## See also`.

## Decisions Made

- **Default-literal-paths rendering for the output layout list:** the bullets use literal `.designspec/specs/` / `.designspec/tokens/source/` / etc. rather than `<outDir>/specs/` placeholders. Rationale: matches the verification grep, improves greppability for downstream tooling, and is paired with a one-line lede noting the paths assume the default `outDir`. The bullets still semantically describe `outDir`-relative subtrees.
- **Verbatim template fenced block uses `'<resolved-file-id>'` placeholder.** The follow-on sentence explains the init prompt / `--file-id` substitution. Keeps the verbatim provenance unambiguous; matches Pattern E excerpt at PATTERNS L83-112.
- **Footnote-style cross-links to the quick-task SUMMARYs** (`260513-l2q-SUMMARY.md`, `260513-jh0-SUMMARY.md`) where the init-flow rules originate. Keeps the user-facing prose canonical (not duplicating quick-task narrative) while preserving the provenance trail.
- **Pattern F restated in a dedicated paragraph,** not folded into the field-doc bullets, so the constraint stands out as the load-bearing security note it is.
- **Pattern G forward-link to `packages/cli/README.md#designspec-pull`** for the exit-code matrix (Emitters section) rather than restating — matches D-04 / Pattern G mandate (one source of truth per concern; `cli/README.md` owns exit codes).

## Deviations from Plan

None — plan executed exactly as written. All seven H2 sections from `<verification>` are present; both `<verify><automated>` grep assertions pass; the scaffolded template is verbatim from `packages/cli/src/templates/designspec.config.template.ts`; FIGMA_TOKEN constraint restated under Source; forward-links to all five target docs present.

## Issues Encountered

- **First-pass output-layout draft used `<outDir>/specs/` placeholders** which caused the Task 2 `<automated>` verify to fail at `grep -q "\.designspec/specs/"`. Resolved in the same Task 2 commit before staging by switching the bullets to literal `.designspec/...` paths and prefacing the list with a one-line note that the paths assume the default `outDir`. No scope change; no second commit needed (the failed grep ran pre-commit, the fix landed inside the same edit cycle).

## User Setup Required

None — docs-only plan. No external service configuration required.

## Threat Flags

None — Phase 9 is docs-only. The doc *describes* the FIGMA_TOKEN env-only contract per Pattern F but does not implement or weaken it. No new attack surface introduced.

## Self-Check

- `docs/configuration.md` exists: FOUND
- Commit `99a5138` (Task 1): FOUND in git log
- Commit `b58bd34` (Task 2): FOUND in git log
- All seven required H2 sections present (verified by grep): PASS
- Pattern A ADR-anchor blockquote present (ADR-0005, ADR-0004, ADR-0009): PASS
- Pattern E verbatim template block matches `packages/cli/src/templates/designspec.config.template.ts:65-93` shape (with `<resolved-file-id>` placeholder substituted for the args-interpolation): PASS
- Pattern F FIGMA_TOKEN constraint restated under Source: PASS
- Pattern G forward-links present (transforms.md, mdx-format.md, cli/README.md, figma-plugin/README.md, ADR-0009): PASS

## Self-Check: PASSED

## Next Phase Readiness

- `docs/configuration.md` is ready for the Wave 2 `docs/README.md` extension in Plan 08 (per D-03) and for the root `README.md` rewrite in Plan 07 (per D-02) to forward-link into.
- Plan 03 (`docs/designer-guidelines.md`) and Plan 04 (`docs/transforms.md`) can forward-link back into the relevant sections of `configuration.md` (`## Source`, `## Pipeline`, `## Emitters`).
- Plan 05 (`docs/mdx-format.md`) can forward-link to `## outDir and output layout` for the layout reference.
- Satisfies ROADMAP Phase 9 success criterion #4 and contributes to v1 acceptance criterion #8 (documentation coverage). No blockers for the remaining Phase 9 plans.

---
*Phase: 09-documentation-worked-example*
*Plan: 02*
*Completed: 2026-05-19*
