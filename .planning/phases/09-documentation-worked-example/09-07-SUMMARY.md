---
phase: 09-documentation-worked-example
plan: 07
subsystem: documentation
tags:
  - documentation
  - readme
  - ship-ready
  - d-02
  - d-19
requires:
  - 09-01  # docs/mdx-format.md (linked from new Documentation block)
  - 09-02  # docs/configuration.md (linked from new Documentation block)
  - 09-03  # docs/designer-guidelines.md (linked from new Documentation block)
  - 09-04  # docs/transforms.md (linked from new Documentation block)
  - 09-05  # packages/figma-plugin/README.md (linked from new Documentation block)
  - 09-06  # docs/examples deletion (Wave 1 cleanup — README no longer references it)
provides:
  - Ship-ready root README.md (lede, install, quickstart, AGENT.md surfacing, documentation pointers, six-package table)
affects:
  - README.md
tech-stack:
  added: []
  patterns:
    - Mirror packages/cli/README.md ship-ready skeleton (Install → Quickstart → Documentation → Packages → Contributing → License)
    - User-facing docs pointer block (four docs/*.md → per-package READMEs → planning canon)
key-files:
  created: []
  modified:
    - README.md
decisions:
  - D-02 implementation — replaced 'v1 is in progress / not yet shippable' stance with ship-ready Install + four-line Quickstart + user-facing pointer block
  - D-19 implementation — surfaced AGENT.md in the Quickstart area as the AI-coding-agent brief that ships with the project
  - Two-env-var-min Quickstart (FIGMA_TOKEN only) per quick-260513-l2q — init prompt / --file-id resolves the file id at scaffold time
  - Section order mirrors packages/cli/README.md skeleton (lede → Install → Quickstart → AI-agent paragraph → Documentation → Packages → Contributing → License) rather than the inverted planning-canon-first ordering of the pre-rewrite README
metrics:
  duration: "~10 minutes"
  completed: 2026-05-19
  tasks: 2
  files_modified: 1
---

# Phase 09 Plan 07: Root README rewrite Summary

Full-rewrote `README.md` from the pre-v1 "in progress / not yet shippable" stance into a ship-ready front door: lede, single-line install, four-line happy-path Quickstart, AGENT.md surfacing for AI coding agents, a Documentation pointer block leading with the four new `docs/*.md` files, and a six-row Packages table that includes `@designspec/figma-plugin`. Implements D-02 (ship-ready install + happy path + pointer block) and D-19 (AGENT.md visibility at the front door).

## Tasks completed

| Task | Name                                                                                              | Commit    | Files       |
| ---- | ------------------------------------------------------------------------------------------------- | --------- | ----------- |
| 1    | Rewrite root README.md — lede + install + quickstart + AI-agent surface                           | `98a7a96` | `README.md` |
| 2    | Extend Packages table + rewrite Documentation block + preserve Contributing/License + reorder    | `7b17c02` | `README.md` |

## What was built

`README.md` (58 lines) now mirrors the `packages/cli/README.md` ship-ready skeleton:

1. **H1 + blockquote + elevator paragraph** — preserved verbatim from the pre-rewrite README (already on-pattern per PATTERNS L243-250; surfaces "AI-coding-assistant workflows" which carries the D-19 framing).
2. **`## Install`** (new) — `pnpm add -D designspec` + "Requires Node.js >= 22."
3. **`## Quickstart`** (new) — three-line shell block (`export FIGMA_TOKEN=…`, `pnpm designspec init`, `pnpm designspec pull`) followed by a one-paragraph "what just happened" explainer. Uses the new two-env-var-min path (FIGMA_TOKEN only; the init prompt or `--file-id` flag resolves the file id, per quick-260513-l2q).
4. **AI-agent paragraph** (new, no heading) — "After `init`, hand `AGENT.md` to your AI coding agent…" — D-19 surfacing.
5. **`## Documentation`** (rewritten) — user-facing docs first (`docs/mdx-format.md`, `docs/configuration.md`, `docs/designer-guidelines.md`, `docs/transforms.md`), then per-package READMEs (`packages/cli/README.md`, `packages/figma-plugin/README.md`), then the planning canon (`docs/`). Inverts the pre-rewrite "planning-canon-first" ordering.
6. **`## Packages`** (extended) — added a sixth row for `@designspec/figma-plugin` (per `docs/v1-scope.md` L15); lead sentence updated from "five packages" to "six packages release together (synchronized fixed versioning per ADR-0007)".
7. **`## Contributing`** + **`## License`** (preserved verbatim) — bottom of file unchanged.

The `## Status` block at pre-rewrite L7-9 ("v1 is in progress. The CLI is not yet shippable.") was deleted — that stance is the one D-02 replaces.

## Deviations from Plan

None — plan executed exactly as written. The PLAN.md target of 60-80 lines came in at 58; the section content matches the prescribed structure verbatim and the marginal under-target is purely stylistic (the rewrite uses the lean CLI README skeleton with no padding paragraphs).

## Verification

All Task 1 and Task 2 automated verification commands pass. Concrete checks against the final file:

- `grep -E "^(# designspec|## Install|## Quickstart|## Documentation|## Packages|## Contributing|## License)$" README.md` → all 7 headings present in canonical order.
- `grep -c "v1 is in progress\|not yet shippable" README.md` → `0` (stance removed).
- `grep -c "docs/examples\|examples/basic" README.md` → `0` (legacy pointers absent; Wave 1 Plan 06 deletions honored).
- `grep "AGENT.md"` → matches at L23 (Quickstart paragraph) and L25 (AI-agent paragraph).
- `grep "@designspec/figma-plugin"` → matches at L48 (sixth Packages row).
- Documentation block lists all four `docs/*.md` files from Wave 1 (Plans 01-04) before the two per-package READMEs (Plans 05 + CLI README) before the planning-canon `docs/` link.

## Known Stubs

None. The README contains no placeholder text, no "TODO/FIXME", no empty data sources.

## Success criteria status

- [x] `README.md` rewritten and committed (2 commits).
- [x] Satisfies the "documentation coverage" component of ROADMAP Phase 9 success criterion #1 (front-door coverage of install + happy path).
- [x] D-02 implemented (install + four-line happy path + pointer block + AI-agent-readable-specs lede).
- [x] D-19 implemented (AGENT.md surfaced in the Quickstart area).

## Self-Check: PASSED

- FOUND: README.md (58 lines, section order verified above)
- FOUND: commit 98a7a96 (Task 1)
- FOUND: commit 7b17c02 (Task 2)
- FOUND: docs/mdx-format.md, docs/configuration.md, docs/designer-guidelines.md, docs/transforms.md (Wave 1 outputs already present in worktree base)
- FOUND: packages/figma-plugin/README.md (Wave 1 Plan 05 output)
- VERIFIED: zero references to legacy `docs/examples/` or `examples/basic/` in the rewritten README
- VERIFIED: zero residual "v1 is in progress" / "not yet shippable" copy
