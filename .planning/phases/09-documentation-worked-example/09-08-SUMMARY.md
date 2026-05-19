---
phase: 09-documentation-worked-example
plan: 08
subsystem: docs
tags: [docs, readme, navigation, d-03]
dependency_graph:
  requires:
    - docs/mdx-format.md (Plan 09-01)
    - docs/configuration.md (Plan 09-02)
    - docs/designer-guidelines.md (Plan 09-03)
    - docs/transforms.md (Plan 09-04)
  provides:
    - "Docs index entry-point listing the four user-facing docs"
  affects:
    - docs/README.md
tech_stack:
  added: []
  patterns:
    - "Numbered list (1.–4.) mirroring the existing Reading-order shape — preserves 'follow this order' cue (PATTERNS L333)."
    - "H2 section insertion between existing H2 blocks; planning-canon list preserved verbatim (D-03)."
key_files:
  created: []
  modified:
    - docs/README.md
decisions:
  - "Preserved the existing ## Status text ('Draft, planning complete...') verbatim — Plan task 1 listed the rewrite as optional ('If unsure, leave it as-is'); leaving it as-is avoids re-litigating ship status here. The root README (Plan 07) is the canonical place to assert v1-ship readiness."
metrics:
  duration: ~5 minutes
  tasks: 1
  files_modified: 1
  files_created: 0
  completed: 2026-05-19
---

# Phase 09 Plan 08: docs/README.md user-facing section Summary

Extended `docs/README.md` (the docs index) with a new `## User-facing documentation` H2 listing the four `docs/*.md` files produced by Wave 1 (Plans 09-01..09-04). The planning-canon `## Reading order` block (vision → prd → v1-scope → technical-spec → adr/ → backlog) is preserved verbatim per D-03; the new section sits between Reading order and Status, mirroring the existing numbered-list shape.

## What Shipped

`docs/README.md` gained a single `## User-facing documentation` H2 section between the existing `## Reading order` (L19–26) and `## Status` (now L39) blocks. The new section is an 11-line insert (heading + intro line + 4-item numbered list + closing line) that links to `mdx-format.md`, `configuration.md`, `designer-guidelines.md`, and `transforms.md` in plan-specified order. The closing line — "The planning-canon reading-order above stays canonical for contributors; the four docs here are the user-facing surface." — codifies the two-audience split (PRD §planning canon for contributors; user-facing docs for adopters).

Section ordering after the change: Architecture in one diagram → Reading order → User-facing documentation → Status → Audience. All five H2 blocks are intact; no content outside the insertion point was touched.

## Tasks Executed

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1    | Insert User-facing documentation section into docs/README.md | `2b72abd` | docs/README.md (+11 lines) |

## Verification

Ran the plan's automated verification (`<verify><automated>` from PLAN.md task 1):

```
grep -q "^## User-facing documentation" docs/README.md && \
  grep -q "mdx-format.md" docs/README.md && \
  grep -q "configuration.md" docs/README.md && \
  grep -q "designer-guidelines.md" docs/README.md && \
  grep -q "transforms.md" docs/README.md && \
  grep -q "^## Reading order" docs/README.md && \
  grep -q "^## Status" docs/README.md && \
  grep -q "^## Audience" docs/README.md && \
  grep -q "^## Architecture in one diagram" docs/README.md && \
  grep -q "vision.md\|prd.md\|v1-scope.md\|technical-spec.md\|backlog.md" docs/README.md
```

Result: ALL VERIFICATION CHECKS PASSED. Heading-only sanity check (`grep -n '^##' docs/README.md`) confirms the five H2 headings appear in the expected order (Architecture → Reading order → User-facing documentation → Status → Audience).

Plan's must-haves cross-check:
- ✓ Planning-canon reading-order preserved verbatim (D-03).
- ✓ New user-facing section sits between Reading order and Status.
- ✓ Numbered (not bulleted) list — matches existing reading-order shape (PATTERNS L333).
- ✓ Closing sentence explains the contributors vs. adopters split.
- ✓ No separate `docs/ai-agents.md` created (D-18) — documented in this plan's `## Deferred` block.
- ✓ All four `key_links` targets present: `mdx-format.md`, `configuration.md`, `designer-guidelines.md`, `transforms.md`.
- ✓ All required headings still present (`# designspec — Planning Documents`, `## Architecture in one diagram`, `## Reading order`, `## User-facing documentation`, `## Status`, `## Audience`).

## Deviations from Plan

None — plan executed exactly as written.

Notes on optional discretion: the Plan task left "update `## Status` to 'v1 release-ready.'" as a planner-discretion call. I left the Status block untouched — the root README (Plan 07) is the canonical surface for asserting v1-ship readiness, and the docs index is a planning-canon entry-point where the existing "Draft, planning complete" wording remains accurate (open planning questions are resolved; the document set itself is not "shipped" — it is reference material).

## Known Stubs

None. The new section links to four real files (all present at `docs/mdx-format.md`, `docs/configuration.md`, `docs/designer-guidelines.md`, `docs/transforms.md`) that were verified to exist before the edit. No placeholders, no TODOs, no empty values.

## Threat Flags

None. Docs-only change; no new attack surface (matches plan's `<threat_model>` which explicitly states "No new attack surface — docs-only phase.").

## Self-Check: PASSED

- ✓ File `docs/README.md` exists and contains the new section (verified via the automated grep above).
- ✓ Commit `2b72abd` exists on branch `worktree-agent-a0f1f984d129a1e02` (`docs(09-08): add User-facing documentation section to docs/README.md`).
- ✓ No deletions in the commit (`git diff --diff-filter=D --name-only HEAD~1 HEAD` returned empty).
- ✓ Working tree clean after commit.
