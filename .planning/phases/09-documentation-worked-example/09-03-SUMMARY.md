---
phase: 09-documentation-worked-example
plan: 03
subsystem: docs
tags: [designer-guidelines, mdx, figma, slots, tokens, variants, garbage-in-garbage-out]

# Dependency graph
requires:
  - phase: 08.2
    provides: tree-shaped IR + structural schematic — examples in this doc anchor to ADR-0010 output shapes (CTA card, distribution card, atomic Avatar)
  - phase: 08.3
    provides: COMPONENT_SET parent-set name resolution — the rule quoted under "## Variant properties" (instance tags carry the COMPONENT_SET name, not the variant cell name)
  - phase: 08.5
    provides: lean MDX output (ADR-0012) — fixture-backed examples in "## Good input, good output" use the lean frontmatter + body shape
  - phase: 08.6
    provides: ## Geometry section in MDX output — visible in the section-dark-cta-card and distribution-card worked examples
provides:
  - docs/designer-guidelines.md — designer-facing guide (D-13 six topic areas + D-14 good-input/good-output pairing)
  - One of the four user-facing canonical docs under docs/ per Phase 9 D-01
  - Designer-readable contract for what Figma must look like to produce useful specs
affects: [09-04, 09-05, 09-06, 09-07, 09-08]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Designer-readable voice — second person, short sentences, backticks around Figma API field names, no Zod/TypeScript/regex jargon in prose"
    - "Refuses-to-paper-over framing — > designspec will not <thing>. <Consequence>. <How to fix>."
    - "Quadruple-backtick outer fence for embedded MDX examples that contain triple-backtick xml schematic fences (markdown CommonMark nesting rule)"
    - "Public-fixture-only worked examples (Pattern D from 09-PATTERNS.md) — verbatim fixture content, no fabrication, no smoketest copy"

key-files:
  created:
    - docs/designer-guidelines.md (331 lines)
  modified: []

key-decisions:
  - "Used 4-backtick outer fences for the four worked MDX examples so the embedded 3-backtick xml/schematic fences inside each fixture do not prematurely close the outer mdx block (markdown CommonMark fence-nesting rule)"
  - "Quoted v1-scope L29-35 verbatim in a blockquote under ## Slots — native only (per 09-PATTERNS L177-178 quote-and-cite, do not paraphrase)"
  - "Pulled the Principle #4 'Garbage in, garbage out' blockquote verbatim from docs/vision.md:18 as the doc lede (CONTEXT D-13 framing)"
  - "Component property kinds documented as a 3-column Pattern-C table covering all five kinds (VARIANT/BOOLEAN/TEXT/INSTANCE_SWAP/SLOT) with their MDX surface and a real-attribute example"
  - "Fixture mapping for the four ### subsections: Avatar (atomic + variants), single-button (full surface incl. tokens + slots + INSTANCE_SWAP + notes), section-dark-cta-card (composed + characters={prop} binding + geometry), distribution-card (multi-component nesting + sibling-collision suffixing)"

patterns-established:
  - "Designer-guidelines voice (second person, short sentences, no code-level jargon) — re-use for any future designer-facing doc"
  - "Quadruple-backtick fence-nesting rule for any future doc embedding multi-fence MDX examples"
  - "Refuses-to-paper-over framing — three uses in this doc (Slots, Tokens, plus the lede framing); adopt as house pattern for any contract restatement"

requirements-completed: []

# Metrics
duration: ~8min
completed: 2026-05-19
---

# Phase 09 Plan 03: Designer Guidelines Summary

**`docs/designer-guidelines.md` (331 lines) — designer-facing guide covering the six required topic areas (Naming, Slots, Tokens, Variant properties, Component property kinds, The description field) plus four fixture-backed good-input/good-output worked examples (Avatar, Button, Section-Dark-CTA-Card, Distribution-Card).**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-05-19T06:36Z (approx — wave-1 spawn)
- **Completed:** 2026-05-19T06:44:20Z
- **Tasks:** 2 / 2
- **Files modified:** 1 (created)

## Accomplishments

- New canonical user-facing doc `docs/designer-guidelines.md` shipped — one of the four docs under `docs/` mandated by Phase 9 D-01.
- All six D-13 topic areas covered: PascalCase naming + COMPONENT_SET-name root tag, native-Slots-only contract (with `v1-scope.md` L29-35 quoted verbatim), `boundVariables`-required token detection (with forward-link to opt-in `transforms.inferTokens()` backfill), VARIANT axes + Phase 8.3 parent-set resolution rule, the five property-kind table, and the Figma `description` → MDX prose body contract (ADR-0003 one-way sync).
- D-14 good-input/good-output pairing landed via four `### Hn` subsections each pulling verbatim fixture content (`avatar.mdx`, `single-button.mdx`, `section-dark-cta-card.mdx`, `distribution-card.mdx`) — Pattern D from 09-PATTERNS.md (public-fixture-only).
- `## See also` forward-links to `mdx-format.md`, `configuration.md`, `transforms.md`, `v1-scope.md` — completes the cross-link graph for the four user-facing docs.

## Task Commits

Each task was committed atomically:

1. **Task 1: Author lede + Naming + Slots + Tokens sections** — `3c62249` (docs)
2. **Task 2: Append Variant + Component-property-kinds + Description sections + worked examples** — `d9991a3` (docs)

## Files Created/Modified

- `docs/designer-guidelines.md` (created, 331 lines) — six topic-area H2 sections, four fixture-backed H3 subsections, See-also forward-links

## Decisions Made

- **Quadruple-backtick outer fences for embedded MDX examples.** Each of the four worked-example MDX blocks contains an inner 3-backtick `xml` fence (the schematic block). Using a 3-backtick outer `mdx` fence would be terminated prematurely by the first 3-backtick close inside the example (CommonMark rule: a fenced code block is closed by the first fence with at least as many backticks as the opener). Bumped all four outer fences to 4 backticks; verified with `grep -nE '^\`{3,}'` showing balanced pairs at lines 80/117, 123/189, 195/243, 249/324.
- **Quote-and-cite for v1-scope contract.** Per 09-PATTERNS L177-178, the canonical statement on native Figma Slots is quoted verbatim from `docs/v1-scope.md` L29-35 in a blockquote — not paraphrased. This is the house pattern for any restatement of a contract that lives in the planning canon.
- **Designer-readable voice (per 09-PATTERNS L184).** Second person, short sentences, backticks around Figma API field names (`boundVariables`, `componentPropertyDefinitions`), bold the **load-bearing words**. No Zod / TypeScript / regex jargon in the prose. The prose is for designers; code blocks may still show the contract.
- **Refuses-to-paper-over framing (per 09-PATTERNS L185).** Used three times: in the lede ("refuses to paper over structural problems" — from Principle #4 itself), under Slots, and under Tokens. Format: `> designspec will not <thing>. <Consequence>. <How to fix>.`

## Deviations from Plan

None — plan executed as written. The quadruple-backtick outer-fence choice was implicit in the plan (the verify command does not constrain fence width), and the fix was made before any commit; recording it under "Decisions Made" rather than as a Rule-1 deviation since the fence-width adjustment landed atomically inside Task 2's content authoring.

## Issues Encountered

- During Task 2 authoring, the first draft used 3-backtick outer fences for the four worked-MDX examples. The first ` ```xml ` schematic-block close inside each fixture would have prematurely terminated the outer `mdx` fence in markdown renderers. Caught before commit by re-reading the file (line 99 `xml` open → line 101 close → renderer would treat line 101 as closing the line-80 `mdx` outer fence). Fixed by rewriting all four outer fences to 4 backticks. Verified balanced — 8 quadruple-backtick fences, 8 inner triple-backtick fences, all nested correctly.

## User Setup Required

None — docs-only change. No external service configuration, no env vars, no infrastructure.

## Next Phase Readiness

- Doc reachable from `docs/README.md` once Plan 09-08 (the docs/README.md extension) lands the user-facing reading-order section pointing at this file.
- Forward-link targets (`mdx-format.md`, `configuration.md`, `transforms.md`) are produced by other Phase 9 plans (09-04, 09-05, 09-06 or similar — to be confirmed by Phase 9 orchestrator wiring). Until those plans land, the `## See also` links resolve to 404; that is the expected interim state during Phase 9 execution and resolves once the other plans complete.
- v1 acceptance criterion #8 (documentation coverage — designer guidelines) is now satisfiable; the formal sign-off happens when Phase 9 closes.

## Self-Check: PASSED

- `docs/designer-guidelines.md` — FOUND (331 lines)
- Commit `3c62249` — FOUND in git log
- Commit `d9991a3` — FOUND in git log
- All plan `<verification>` gates PASSED (H1, six required H2 + Good-input + See-also, Principle #4 verbatim, v1-scope L29-35 verbatim, all 5 property kinds, four fixture subsections, four forward-links, four verbatim fixture frontmatter sentinels)

---
*Phase: 09-documentation-worked-example*
*Plan: 03*
*Completed: 2026-05-19*
