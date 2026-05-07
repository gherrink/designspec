---
phase: 01-repo-scaffolding
plan: 08
subsystem: docs
tags: [scaffolding, license, code-of-conduct, contributing, readme, foundational, mit, contributor-covenant]

# Dependency graph
requires:
  - phase: 01-repo-scaffolding
    provides: "Plan 01 — repo root + workspace shell where the foundational documents live."
provides:
  - "LICENSE at repo root (verbatim MIT, 2026 gherrink)."
  - "CODE_OF_CONDUCT.md at repo root (verbatim Contributor Covenant 2.1 with GitHub security-advisory URL substituted as the enforcement contact)."
  - "README.md at repo root with project intro, /docs links, package table, license/CoC pointers (no Quickstart — CLI not yet shippable)."
  - "CONTRIBUTING.md at repo root covering local dev, workspace conventions, changesets fixed-versioning workflow, Biome-future-revisit note, lefthook pre-commit setup, and CI matrix expectations."
affects:
  - "01-05-PLAN (eslint flat config) — its acceptance \"eslint.config.mjs does NOT contain biome\" pairs with this plan's \"CONTRIBUTING.md DOES contain biome\" (D1-18)."
  - "01-06-PLAN (changesets fixed-versioning) — CONTRIBUTING.md is the contributor-facing entry point for the workflow that .changeset/README.md documents canonically."
  - "01-07-PLAN (.github/CODEOWNERS) — owns CODEOWNERS exclusively; this plan deliberately does NOT modify it."
  - "Phase 7 (CLI) — README.md will gain a Quickstart section once the CLI ships; placeholder semantics established here."

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Verbatim canonical text for legal/community documents — no AI paraphrasing of LICENSE or Contributor Covenant."
    - "GitHub security-advisory URL as enforcement contact (NOT a maintainer email) — avoids exposing crawlable email addresses while routing reports through GitHub's vetted intake."
    - "Placeholder-then-replace pattern for the Quickstart section: README.md links to docs/ and CONTRIBUTING.md until the CLI is shippable (Phase 7)."

key-files:
  created:
    - "LICENSE — MIT, copyright 2026 gherrink."
    - "CODE_OF_CONDUCT.md — Contributor Covenant 2.1 with GitHub security-advisory URL substituted."
    - "README.md — project intro, status, /docs links, package table, contributing/license pointers."
    - "CONTRIBUTING.md — local dev, workspace conventions, changesets workflow, tooling notes, CI expectations."
  modified: []

key-decisions:
  - "Maintainer enforcement contact resolved as GitHub security-advisory URL (https://github.com/gherrink/designspec/security/advisories/new), not an email — held from the 2026-05-07 user decision recorded in 01-CONTEXT.md (D1-28)."
  - "README.md intentionally omits a Quickstart section in v1 — the CLI is not yet shippable (Phase 7); per D1-26 the README is a placeholder + links to /docs."
  - "Biome-future-revisit note lives in CONTRIBUTING.md only — eslint.config.mjs (PLAN 01-05) intentionally does NOT carry the note (D1-18); this plan is the authoritative home for the revisit narrative."

patterns-established:
  - "Verbatim-text discipline: LICENSE and CODE_OF_CONDUCT.md are byte-for-byte from canonical sources (opensource.org/licenses/MIT and contributor-covenant.org/version/2/1/code_of_conduct/), with the single Contributor Covenant `[INSERT CONTACT METHOD]` substitution applied per plan."
  - "Single-source-of-truth for the changesets workflow: CONTRIBUTING.md is the contributor entry point and points at .changeset/README.md (PLAN 01-06) for canonical detail. No duplicated procedural text."
  - "Document-half / config-half split for Phase 1 SC#3: this plan ships the four foundational documents; PLAN 01-06 ships the changesets `fixed`-mode initialization."

requirements-completed: [REQ-non-functional]

# Metrics
duration: 3min
completed: 2026-05-07
---

# Phase 01 Plan 08: Foundational Documents Summary

**LICENSE (MIT verbatim), CODE_OF_CONDUCT.md (Contributor Covenant 2.1 verbatim with GitHub security-advisory URL substituted), README.md (placeholder + /docs links, no Quickstart), and CONTRIBUTING.md (local dev + changesets `fixed` workflow + Biome-revisit note + CI matrix) committed at repo root.**

## Performance

- **Duration:** ~3 min
- **Started:** 2026-05-07T06:36:36Z
- **Completed:** 2026-05-07T06:39:07Z
- **Tasks:** 2
- **Files created:** 4

## Accomplishments

- Shipped the document half of Phase 1 success criterion #3 (the changesets half lives in PLAN 01-06).
- LICENSE is verbatim MIT (1065 bytes), copyright `2026 gherrink`, first line `MIT License` exactly, canonical permission paragraph and "AS IS" disclaimer present unchanged.
- CODE_OF_CONDUCT.md is the verbatim Contributor Covenant 2.1 (5556 bytes) with the `[INSERT CONTACT METHOD]` placeholder fully substituted — `grep -c "INSERT CONTACT METHOD" CODE_OF_CONDUCT.md` returns `0`.
- README.md links to all six `/docs` artifacts (vision, prd, v1-scope, technical-spec, adr/, backlog) and the five package directories (@designspec/core, @designspec/figma, @designspec/mdx, @designspec/style-dictionary, designspec CLI). No Quickstart present.
- CONTRIBUTING.md establishes the contributor-facing entry point for the changesets `fixed`-mode workflow, the Biome-future-revisit note (D1-18), the lefthook pre-commit hooks setup, and the GitHub Actions CI matrix (ubuntu/macos/windows × Node 22/24).
- `.github/CODEOWNERS` deliberately NOT created — owned by PLAN 01-07.

## Task Commits

Each task was committed atomically:

1. **Task 1: Write LICENSE and CODE_OF_CONDUCT.md (verbatim canonical text)** — `b78f5a8` (docs)
2. **Task 2: Write README.md and CONTRIBUTING.md** — `91b7067` (docs)

_No plan-metadata commit yet — the orchestrator owns the final SUMMARY commit per parallel-executor protocol._

## Files Created/Modified

- `LICENSE` — Verbatim MIT license, `Copyright (c) 2026 gherrink`. 1065 bytes. Per ADR-0006 / D1-25.
- `CODE_OF_CONDUCT.md` — Verbatim Contributor Covenant 2.1, fetched from https://www.contributor-covenant.org/version/2/1/code_of_conduct/code_of_conduct.md. The leading blank line in the upstream markdown was stripped so the file's first line is exactly `# Contributor Covenant Code of Conduct` (matches the plan's `head -1` acceptance check). The `[INSERT CONTACT METHOD]` placeholder is replaced by the multi-line paragraph specified in the plan, ending in `https://github.com/gherrink/designspec/security/advisories/new.`. 5556 bytes. Attribution line preserved verbatim: "This Code of Conduct is adapted from the [Contributor Covenant][homepage], version 2.1, available at ...".
- `README.md` — 2283 bytes. Project intro, "v1 in progress" status callout, /docs link list, package table, contributing pointer, license pointer. No Quickstart (per D1-26).
- `CONTRIBUTING.md` — 4823 bytes. Sections: Local development (Node 22/24, pnpm 10.33.4, lefthook auto-install via `prepare`), Common scripts table, Workspace conventions (workspace:*, tsup outExtension, types-first exports, tests/ layout), Changesets release workflow (`fixed`-mode), Tooling notes (antfu config + Biome-revisit note), Pre-commit hooks (lefthook + lint-staged + typecheck), CI expectations (matrix), Code of conduct, License.

## Decisions Made

- **Maintainer enforcement contact held as the GitHub security-advisory URL** — confirmed unchanged from the 2026-05-07 user decision in 01-CONTEXT.md (D1-28). No email was substituted. Rationale: avoids exposing a crawlable maintainer email and routes reports through GitHub's vetted intake (T-01-08-03 mitigation).
- **No contributor-doc edits before commit** — README.md and CONTRIBUTING.md were written exactly as the plan's verbatim blocks specified; no maintainer-review diff was applied during this execution.
- **Stripped leading blank line from upstream Contributor Covenant markdown** — the canonical source at contributor-covenant.org/version/2/1/code_of_conduct/code_of_conduct.md begins with a blank line before `# Contributor Covenant Code of Conduct`. The plan's acceptance check requires `head -1 CODE_OF_CONDUCT.md` to output exactly `# Contributor Covenant Code of Conduct`, which forces the blank line to be removed. This is presentation-only (whitespace at start of file) and does not modify any covenant text.

## Deviations from Plan

None — plan executed exactly as written.

The verbatim text blocks for all four files were copied directly from the plan's action body. The Contributor Covenant 2.1 body was cross-checked against the canonical source at https://www.contributor-covenant.org/version/2/1/code_of_conduct/code_of_conduct.md to confirm the plan's substitution instructions matched the canonical placeholder location.

## Issues Encountered

None. All acceptance commands ran clean on first invocation:

- Task 1 verification: `head -1 LICENSE` → `MIT License`; `grep -qx "Copyright (c) 2026 gherrink"` → match; `grep "Permission is hereby granted, free of charge"` → match; `grep 'THE SOFTWARE IS PROVIDED "AS IS"'` → match; `head -1 CODE_OF_CONDUCT.md` → `# Contributor Covenant Code of Conduct`; `grep "version 2.1"` → match (line 77); `grep "We as members, contributors, and leaders pledge"` → match; `grep "https://github.com/gherrink/designspec/security/advisories/new"` → match; `grep -c "INSERT CONTACT METHOD"` → `0`.
- Task 2 verification: `head -1 README.md` → `# designspec`; all six docs links present; all five package paths present; `MIT` present. `head -1 CONTRIBUTING.md` → `# Contributing to designspec`; `pnpm changeset`, `@antfu/eslint-config`, `Biome` (case-insensitive), `fixed`, and `lefthook` all present.
- End-to-end: all four files present and tracked (`git ls-files | grep -qx`), `.github/CODEOWNERS` not created (correctly delegated to PLAN 01-07).

## Threat Mitigations Applied

- **T-01-08-01 (LICENSE drift)** — mitigated by pasting verbatim MIT text from the plan's action body and asserting the four canonical lines: `MIT License`, `Copyright (c) 2026 gherrink`, the permission paragraph, and the `THE SOFTWARE IS PROVIDED "AS IS"` disclaimer.
- **T-01-08-02 (Contributor Covenant drift)** — mitigated by pasting the canonical Contributor Covenant 2.1 markdown body fetched live from contributor-covenant.org/version/2/1/code_of_conduct/code_of_conduct.md, with only the single `[INSERT CONTACT METHOD]` substitution applied per plan. Asserted: `version 2.1` line present, opening pledge line present, no `[INSERT CONTACT METHOD]` placeholder remains, security-advisory URL present.
- **T-01-08-03 (maintainer email exposure)** — mitigated by substituting the GitHub security-advisory URL (`https://github.com/gherrink/designspec/security/advisories/new`) as the enforcement contact; no maintainer email written into any file.
- **T-01-08-04 (aspirational README quickstart)** — mitigated by omitting any Quickstart section from README.md. README's "Status" section explicitly states "v1 is in progress. The CLI is not yet shippable." Quickstart-style instructions live in CONTRIBUTING.md (where contributors look for setup guidance), not README.md (where users look for working software).

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

- Phase 1 success criterion #3 (foundational documents) is satisfied by this plan; the changesets half is satisfied by PLAN 01-06 once it lands.
- PLAN 01-05 (eslint flat config) can rely on the Biome-revisit note already living in CONTRIBUTING.md — no duplication needed in `eslint.config.mjs`.
- PLAN 01-07 (`.github/` surface, including CODEOWNERS) is unblocked: this plan deliberately does not touch `.github/`.
- Phase 7 (CLI shippability) will need to update README.md to add a Quickstart section once `pnpm exec designspec` works end-to-end — the placeholder semantics in the current README.md make that a clean future edit (replace the "Status" section's "not yet shippable" line and add a Quickstart between "Status" and "Documentation").

## Self-Check: PASSED

- LICENSE present at repo root: FOUND
- CODE_OF_CONDUCT.md present at repo root: FOUND
- README.md present at repo root: FOUND
- CONTRIBUTING.md present at repo root: FOUND
- Commit b78f5a8 (Task 1) in git log: FOUND
- Commit 91b7067 (Task 2) in git log: FOUND
- `.github/CODEOWNERS` correctly NOT created: FOUND (no file)

---
*Phase: 01-repo-scaffolding*
*Completed: 2026-05-07*
