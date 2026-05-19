---
phase: 09-documentation-worked-example
plan: 06
subsystem: docs
tags: [docs, supersession, d-10, adr-0009, adr-0012, forwarding-pointers]

# Dependency graph
requires:
  - phase: 08-mdx-emitter-rewrite
    provides: "packages/mdx/tests/fixtures/mdx/ — committed MDX fixtures (canonical worked-example surface, replaces docs/examples/component-spec.mdx)"
  - phase: 08.1-figma-plugin-and-source-artifacts
    provides: "Phase 8.1 config shape with source: { file, variables } block (renders docs/examples/designspec.config.ts obsolete)"
  - phase: 08.2-tree-shaped-component-ir-structural-emitter-rewrite-adr-0010
    provides: "ADR-0012 frontmatter normalization (D12-01 removes legacy composition/props/tokensUsed blocks under component:)"
  - phase: 07-cli-integration
    provides: "packages/cli/src/templates/designspec.config.template.ts — canonical scaffolded config (init template)"
provides:
  - "docs/examples/component-spec.mdx and docs/examples/designspec.config.ts deleted (two wrong sources of truth eliminated)"
  - "packages/cli/README.md L165 + L171 forwarding pointers re-anchored to live canonical surfaces"
  - "Wave 1 of Phase 09 ships; Wave 2 (root README + docs/README.md) inherits no legacy pointers"
affects:
  - 09-07 (root README pointer pass)
  - 09-08 (docs/README.md re-anchor)
  - Any future doc-touching plan that would otherwise re-introduce docs/examples/ references

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Supersession-loop closure: delete deprecated example files in the SAME commit-sequence as updating the README forwarding pointers that referenced them — avoids dangling-link windows."

key-files:
  created: []
  modified:
    - packages/cli/README.md
  deleted:
    - docs/examples/component-spec.mdx
    - docs/examples/designspec.config.ts

key-decisions:
  - "Re-anchor the defineConfig pointer to TWO surfaces (template + configuration.md) rather than one: the template is what `designspec init` scaffolds (the file users actually see first), and docs/configuration.md is the field-by-field reference. Two pointers cost one extra line but eliminate the 'where do I look first?' question."
  - "Replace the 'examples/basic/ (Phase 8 deliverable)' pointer with packages/mdx/tests/fixtures/mdx/ (committed fixtures), and explicitly mark examples/basic/ as post-v1. The fixtures are version-controlled, exhaustive, and already exist — they are the worked-example surface for v1."
  - "Leftover references to docs/examples/ in code comments (packages/core/src/transforms/index.ts, packages/cli/src/templates/designspec.config.template.ts) and docs/technical-spec.md:652 + .changeset/ historical artifacts are OUT OF SCOPE for this plan — flagged below for Wave 2 / a follow-up cleanup pass. Task 1's scope-bound directive (only docs/examples/ files + README) and the plan's success-criteria scope make this the correct boundary."

patterns-established:
  - "Forwarding-pointer hygiene: when deleting an example file, update the same-PR pointers in surfaces that reference it — never leave dangling forwarding pointers (D-10 enforcement)."

requirements-completed: []

# Metrics
duration: ~10min
completed: 2026-05-19
---

# Phase 09 Plan 06: Delete legacy docs/examples/ + update CLI README forwarding pointers Summary

**Closes the ADR-0009 / ADR-0012 supersession loop by deleting two pre-Phase-8 example files and re-anchoring the two README forwarding pointers that referenced them to live canonical surfaces (template + docs/configuration.md + packages/mdx/tests/fixtures/mdx/).**

## Performance

- **Duration:** ~10 min
- **Started:** 2026-05-19T06:33Z (approx)
- **Completed:** 2026-05-19T06:43:04Z
- **Tasks:** 2
- **Files modified:** 1 (`packages/cli/README.md`)
- **Files deleted:** 2 (`docs/examples/component-spec.mdx`, `docs/examples/designspec.config.ts`)

## Accomplishments

- Deleted `docs/examples/component-spec.mdx` — legacy frontmatter shape (composition/props/tokensUsed blocks under `component:`, body `## Source` block) superseded by ADR-0012 D12-01/D12-02. Verified shape pre-deletion: confirmed presence of all three legacy frontmatter blocks (`composition:` L20, `props:` L10, `tokensUsed:` L17) and the legacy `## Source` body block (L51).
- Deleted `docs/examples/designspec.config.ts` — pre-Phase-8.1 shape missing the `source: { file, variables }` block. Verified pre-deletion: file uses old `figmaSource({ fileId, token })` call shape (L7-10), no `source:` top-level key.
- `docs/examples/` directory automatically removed by `git rm` (no other files in the directory).
- Updated `packages/cli/README.md` L165: replaced the single pointer to `docs/examples/designspec.config.ts` with **two** pointers — `packages/cli/src/templates/designspec.config.template.ts` (the file `designspec init` scaffolds; first surface a user encounters) and `docs/configuration.md` (the field-by-field reference).
- Updated `packages/cli/README.md` L171: replaced `examples/basic/ (Phase 8 deliverable)` with `packages/mdx/tests/fixtures/mdx/` (committed fixtures covering atomic/composed/multi-axis/sibling-collision shapes) and explicitly marked the runnable `examples/basic/` worked example as post-v1.

## Task Commits

Each task was committed atomically:

1. **Task 1: Delete legacy docs/examples/ files** — `707f2da` (chore)
2. **Task 2: Update packages/cli/README.md forwarding pointers (L165 + L171)** — `902b043` (docs)

## Files Created/Modified

- **Deleted:** `docs/examples/component-spec.mdx` (52 lines) — legacy frontmatter shape per D-10
- **Deleted:** `docs/examples/designspec.config.ts` (49 lines) — pre-Phase-8.1 config shape per D-10
- **Modified:** `packages/cli/README.md` — L165 pointer rewritten (1 pointer → 2 pointers: template + configuration.md); L171 pointer rewritten (`examples/basic/` → `packages/mdx/tests/fixtures/mdx/`).

## Decisions Made

- **L165: Two pointers instead of one.** The plan's recommended replacement text already lists both (template + configuration.md). Confirmed in execution: this is the right call because the two surfaces serve different audiences. Users running `designspec init` see the template first; users searching docs/ for "what fields can I configure?" see configuration.md. One pointer would force one of these audiences to chase a second link.
- **L171: Post-v1 deferral explicit.** Rather than silently removing the `examples/basic/` reference, the new pointer **explicitly** says "The deferred runnable worked example at `examples/basic/` is post-v1." This preserves the intent (runnable end-to-end example is still desired, just not v1) without leaving a dangling pointer.
- **Out-of-scope leftover references not addressed.** See "Deferred Issues" below — Task 1's directive ("Do NOT modify any other files in this task — Task 2 owns the `packages/cli/README.md` edits") and Task 2's scope (only README forwarding pointers) make the other references a follow-up cleanup, not this plan's work.

## Deviations from Plan

None — plan executed exactly as written. Both tasks' `<verify>` automated checks passed on first run.

## Issues Encountered

None.

## Deferred Issues (out-of-scope leftover references to docs/examples/)

The plan's Task 1 step 5 and Task 2 planner-gate sweep both call out that any remaining repo-wide references to the legacy paths outside `.planning/` and `sandbox/` MUST be either updated or flagged. The README edits (Task 2's scope) close the two **forwarding-pointer** references. The following are leftover **non-forwarding-pointer** references that are out of scope for this plan and should be addressed in a follow-up pass (likely Wave 2 of Phase 09, or a dedicated cleanup):

| Location | Line(s) | Nature | Suggested fix |
| --- | --- | --- | --- |
| `docs/technical-spec.md` | 652 | Forwarding pointer: "See the canonical [`docs/examples/component-spec.mdx`](./examples/component-spec.mdx) ... for a full self-contained spec file." | Re-anchor to `packages/mdx/tests/fixtures/mdx/section-dark-cta-card.mdx` (the byte-equal source of the deleted example per D-46) or to `packages/mdx/tests/fixtures/mdx/` collectively. |
| `packages/core/src/transforms/index.ts` | 5, 40 | Code comments referencing `docs/examples/designspec.config.ts` as the canonical user-facing API shape source. | Update both comments to reference `packages/cli/src/templates/designspec.config.template.ts` and/or `docs/configuration.md`. |
| `packages/cli/src/templates/designspec.config.template.ts` | 5 | Code comment ("Imports match `docs/examples/designspec.config.ts` (canonical user-facing ...)"). | Either delete the comment (template is now itself canonical) or pivot wording to "canonical user-facing imports — this file IS the canonical example as of D-10". |
| `.changeset/phase-08-2-tree-shaped-ir.md` | 32 | Historical changeset describing Phase 8.2 work; references the regenerated docs/examples/component-spec.mdx as a Phase 8.2 deliverable. | **Leave alone.** Changesets are historical changelog artifacts — they document what happened at the time. Rewriting them would falsify history. The pointer they describe was correct as of Phase 8.2 ship; D-10 in Phase 09 is the supersession event and is documented in this plan's commits. |
| `.changeset/phase-08-mdx-emitter-rewrite.md` | 20 | Historical changeset for Phase 8; same character as above. | **Leave alone.** Same reasoning. |

The three code/docs locations (technical-spec.md, transforms/index.ts, designspec.config.template.ts) are genuine leftover live references — they should be updated in a follow-up. The `.changeset/` entries are historical artifacts and should NOT be rewritten.

## User Setup Required

None — docs-only deletions and a surgical README edit. No external service configuration required.

## Next Phase Readiness

- **Wave 2 of Phase 09 (root README + docs/README.md re-anchor) is unblocked.** Both surfaces can now reference only live canonical pointers (template + configuration.md + packages/mdx/tests/fixtures/mdx/) without inheriting legacy `docs/examples/` references from the CLI README.
- **D-10 fully implemented.** The supersession loops opened by ADR-0009 (Phase 8.1 source: block) and ADR-0012 (D12-01 frontmatter normalization) are closed for the example-file surface. The remaining leftover references (above) are non-blocking — they are mis-pointers, not broken-link errors that block downstream work.
- **No regressions.** The `packages/cli/README.md` modifications are confined to two lines; the rest of the README (Installation, Commands, Configuration intro, License) is untouched.

## Self-Check: PASSED

- FOUND: docs/examples/component-spec.mdx is deleted (`! test -f` returns 0; `git status --porcelain` shows `D `)
- FOUND: docs/examples/designspec.config.ts is deleted (`! test -f` returns 0; `git status --porcelain` shows `D `)
- FOUND: packages/cli/README.md no longer contains `docs/examples/designspec.config`, `docs/examples/component-spec`, or `examples/basic/.*Phase 8 deliverable` (all three negative greps return 0 hits)
- FOUND: packages/cli/README.md contains `src/templates/designspec.config.template.ts` (positive grep returns L165)
- FOUND: packages/cli/README.md contains `docs/configuration.md` (positive grep returns L165)
- FOUND: packages/cli/README.md contains `packages/mdx/tests/fixtures/mdx` (positive grep returns L171)
- FOUND: commit `707f2da` (Task 1 — chore: delete legacy docs/examples/ files)
- FOUND: commit `902b043` (Task 2 — docs: update cli README forwarding pointers)
- FOUND: Plan deletes 2 files + modifies 1 file; git log confirms 2 atomic commits with no other-file collateral.

---
*Phase: 09-documentation-worked-example*
*Plan: 06*
*Completed: 2026-05-19*
