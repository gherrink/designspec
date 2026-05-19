---
phase: 09-documentation-worked-example
plan: 01
subsystem: documentation
tags: [mdx, docs, adr-0010, adr-0012, schematic, frontmatter, delimiters]

requires:
  - phase: 08.2-tree-shaped-component-ir
    provides: tree-shaped IR + schematic grammar (ADR-0010) that this doc references
  - phase: 08.5-mdx-output-trimming
    provides: lean MDX output contract (ADR-0012) — frontmatter shape, body section order, schematic root-tag override
  - phase: 08.6-capture-geometry-properties
    provides: ## Geometry body section between Slots and Tokens
provides:
  - canonical implementer reference for the MDX spec format under docs/
  - documented frontmatter contract (designspec.{schemaVersion, generator, source} + component.name)
  - documented <!-- designspec:reference:start/end --> delimiter contract committed under semver
  - documented schematic grammar (element / text / instance / slot node kinds + attribute grammar)
  - five worked examples lifted verbatim from public test fixtures
affects: [docs-readme-extension, designer-guidelines, configuration-reference, transforms-reference, root-readme-rewrite]

tech-stack:
  added: []
  patterns:
    - "Pattern A — doc-as-canonical-reference / ADR-as-rationale split via supersession-aware blockquotes"
    - "Pattern B — fenced-block conventions (xml/yaml/md), with 4-backtick outer fence for full-file mdx examples that contain nested 3-backtick xml/yaml fences"
    - "Pattern C — 2/3-column tables for any X→Y contract (escape table, attribute grammar)"
    - "Pattern D — public-fixtures-only for concrete MDX examples (no fabrication, no sandbox/smoketest leakage)"

key-files:
  created:
    - "docs/mdx-format.md — canonical MDX format reference (401 lines)"
  modified: []

key-decisions:
  - "Plan 09-01 wraps full-file mdx worked examples in 4-backtick fences so embedded 3-backtick xml/yaml fences render as nested code blocks (Pattern B refinement)"
  - "Five worked examples chosen from public fixtures cover the full surface: avatar (root-tag override), single-button (full surface), section-dark-cta-card (composed + binding attrs), distribution-card (sibling-collision suffixing), empty-component (minimum legal output)"
  - "ADR-0008 superseded content referenced via inline supersession markers only, never duplicated (D-06)"

patterns-established:
  - "4-backtick outer fence for full-file mdx examples (`````mdx … ````) — allows embedded ``` fences to render as literal nested code blocks"
  - "Supersession-aware blockquote anchor for ADR cross-references (Pattern A from PATTERNS.md)"

requirements-completed: []

duration: ~12 min
completed: 2026-05-19
---

# Phase 09 Plan 01: docs/mdx-format.md — MDX format reference

**Canonical implementer reference for the MDX spec format, anchored to ADR-0010 + ADR-0012, with five worked examples lifted verbatim from public test fixtures.**

## Performance

- **Duration:** ~12 min
- **Started:** 2026-05-19T07:18Z (approx)
- **Completed:** 2026-05-19T07:31Z (approx)
- **Tasks:** 2
- **Files modified:** 1 created

## Accomplishments

- `docs/mdx-format.md` created (401 lines) — the canonical implementer reference for the MDX output format that v1 commits to under semver.
- Frontmatter contract documented: `designspec.{schemaVersion, generator, source}` + `component.name` — sourced from ADR-0012 D12-01, with a verbatim example from `single-button.mdx`.
- `<!-- designspec:reference:start -->` / `<!-- designspec:reference:end -->` delimiter contract documented: byte sequences committed under semver per CON-mdx-output-format; preservation contract for content outside the delimiters (ADR-0003).
- Body section order codified: `Schematic → Variants → Props → Slots → Geometry → Tokens → Notes` with empty-section omission policy and per-section description table.
- Schematic grammar documented with one H3 per node kind (element / text / instance / slot), the depth-0 root-tag override (ADR-0012 D12-12), and an attribute-form table covering `attr="literal"`, `attr={propName}`, `visible-when`, `component-name`, `main-component`, `characters`.
- XML escape table fixed-order documented (`&` first to avoid double-encoding).
- Five worked examples lifted verbatim from public fixtures: `avatar.mdx`, `single-button.mdx`, `section-dark-cta-card.mdx`, `distribution-card.mdx`, `empty-component.mdx`.
- Closing forward-link to `docs/designer-guidelines.md` placed for the Wave 2 follow-on plan.

## Task Commits

Each task was committed atomically on `worktree-agent-a79c68bd860bcb01d`:

1. **Task 1: Author docs/mdx-format.md frontmatter + delimiters + section-order skeleton** — `5fd28d8` (docs)
2. **Task 2: Append schematic grammar + worked examples sections** — `94cfc69` (docs)

## Files Created/Modified

- `docs/mdx-format.md` (created, 401 lines) — canonical MDX format reference. Seven H2 sections (H1 + 6 H2s: Frontmatter, Reference delimiters, Body section order, Schematic grammar, Worked examples) plus 9 H3 subsections (4 node kinds, Attribute grammar, 5 worked-example sub-sections).

## Decisions Made

- **4-backtick outer fence for full-file mdx examples.** Each worked-example block contains the fixture's full content, which already carries embedded ``` xml / ``` yaml fenced code blocks. Wrapping the outer block in a 3-backtick fence (Pattern B as written in PATTERNS.md line 39) would let the first inner fence close the outer prematurely. The fix — 4-backtick outer fence (` ````mdx ... ```` `) — keeps Pattern B's intent (`mdx` language tag opts out of GitHub auto-rendering the frontmatter) while making the embedded fences render as literal nested code blocks. This is a refinement of Pattern B, not a deviation from the plan's structure or content.
- **Worked-example selection.** The plan listed five fixtures; all five included. `single-button-without-notes.mdx` and `header-mobile.mdx` (also available in the fixture set) were not used here — the plan reserves those for `docs/designer-guidelines.md` per CONTEXT D-14.

## Deviations from Plan

None — plan executed exactly as written. The 4-backtick outer fence decision (recorded above) is a Pattern B refinement, not a deviation from the plan's task content; the plan's instruction "Use ` ```mdx ` for full-file blocks (opts out of GitHub markdown-rendering the frontmatter, per Pattern B)" is preserved — only the fence delimiter count changed to handle nested fenced content correctly, which Pattern B itself does not prohibit.

## Issues Encountered

- After first writing Task 2, the embedded 3-backtick fences inside 3-backtick outer blocks broke the worked-example rendering (the first inner ``` xml closer would prematurely close the outer ``` mdx block). Caught during fence-balance verification (grep on `^\`\`\`...$`) before committing. Fixed by converting all five outer mdx fences to 4-backtick form via Edit, then re-verified the file structure produces 5 outer opens + 5 outer closes + 7 inner opens/closes balanced. Single iteration; no follow-up needed.

## User Setup Required

None — docs-only phase, no external service configuration.

## Next Phase Readiness

- `docs/mdx-format.md` is reachable from `docs/README.md` once Plan 08 (Wave 2 docs-README extension) lands.
- Forward-link to `docs/designer-guidelines.md` is in place; it resolves once Plan 03 (or whichever plan authors that doc) lands.
- Satisfies ROADMAP Phase 9 success criterion #3 (MDX format reference documents the frontmatter shape and the `<!-- designspec:reference:start/end -->` delimiter contract). Contributes to v1 acceptance criterion #8 (documentation coverage).
- All decisions D-06 through D-10 implemented:
  - D-06: Anchored to ADR-0010 + ADR-0012; ADR-0008 superseded content via inline supersession markers only.
  - D-07: Every concrete MDX example lifted verbatim from `packages/mdx/tests/fixtures/mdx/*.mdx`.
  - D-08: Frontmatter contract + delimiter contract documented under-semver per CON-mdx-output-format.
  - D-09: Body section order codified including Geometry between Slots and Tokens; empty-section omission policy stated; root-tag override documented.
  - D-10: This plan creates the canonical reference; legacy `docs/examples/component-spec.mdx` deletion is owned by a different plan in this phase (not gated by this one).

## Self-Check

- [x] Created file `docs/mdx-format.md` — present at HEAD (401 lines).
- [x] Commit `5fd28d8` (Task 1) — present in `git log`.
- [x] Commit `94cfc69` (Task 2) — present in `git log`.
- [x] Plan verification block `<verification>` items all pass: file exists with H1, the five required H2 sections (Frontmatter, Reference delimiters, Body section order, Schematic grammar, Worked examples) present; every concrete MDX example is verbatim from a public fixture; ADR references use supersession-aware blockquotes; ADR-0008 superseded content is not duplicated; forward-link to `docs/designer-guidelines.md` present.

## Self-Check: PASSED

---
*Phase: 09-documentation-worked-example*
*Plan: 01*
*Completed: 2026-05-19*
