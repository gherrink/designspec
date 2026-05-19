---
phase: 09-documentation-worked-example
plan: 05
subsystem: documentation
tags: [readme, figma-plugin, docs, adr-0009, manifest-import]

# Dependency graph
requires:
  - phase: 08.1-figma-plugin-and-source-artifacts
    provides: "Built @designspec/figma-plugin package with dist/manifest.json, three export modes (Everything / File only / Variables only), and on-disk artifact contract (file.json / variables.json / source.meta.json)."
  - phase: 09-documentation-worked-example
    provides: "Plan 09-01 root README quickstart; Plan 09-02..04 docs/{mdx-format,configuration,designer-guidelines,transforms}.md hand-authored references."
provides:
  - "Comprehensive packages/figma-plugin/README.md (~80 lines): install-from-manifest, three export modes, on-disk artifact table, designspec.config.ts consumption block, See-also forward-links."
  - "User-facing entry point for the v1 manifest-import distribution path (v1-scope L16)."
affects: [v1-ship, figma-plugin-discovery, docs-coverage]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Package README skeleton mirrors packages/cli/README.md (canonical ship-ready analog): H1 + lede → Install → Usage → on-disk contract → config consumption → See also."
    - "Three-export-modes pattern (H3 per mode, what-it-does paragraph + when-to-use paragraph referencing the source: { file, variables } config shape)."
    - "On-disk artifact table copied verbatim from docs/technical-spec.md L96-104 — single source of truth for the file.json / variables.json / source.meta.json contract."

key-files:
  created: []
  modified:
    - "packages/figma-plugin/README.md"

key-decisions:
  - "Install step points at packages/figma-plugin/dist/manifest.json (build-output) rather than a non-existent repo-root manifest.json — verified via ls of packages/figma-plugin/ before authoring."
  - "Config-consumption ts block uses fileId as a single-quoted literal (matching the post-quick-260513-l2q template shape) and shows source: { file: 'plugin', variables: 'plugin' } as the 'plugin everywhere' case — the typical default of figmaSource is illustrated downstream via the // …pipeline, emitters, outDir comment so the block stays focused on the plugin-source story."
  - "ADR-0009 referenced twice: once in the lede (rationale), once after the artifact table (authoritative schema source). Forward-links to root README, CLI README, docs/configuration.md, and ADR-0009 in See also."

patterns-established:
  - "Package README template for non-CLI sibling packages: mirror packages/cli/README.md skeleton but substitute installation flow and a domain-specific Usage section for that package's primary use case."

requirements-completed: []

# Metrics
duration: ~10min
completed: 2026-05-19
---

# Phase 9 Plan 05: packages/figma-plugin/README.md expansion Summary

**Expanded the 4-line @designspec/figma-plugin README stub to a ~80-line ship-ready package README covering manifest-import install, the three export modes, the on-disk artifact contract, and how designspec.config.ts source: { file: 'plugin' } consumes the artifacts.**

## Performance

- **Duration:** ~10 min
- **Started:** 2026-05-19T06:32:00Z
- **Completed:** 2026-05-19T06:42:31Z
- **Tasks:** 2
- **Files modified:** 1

## Accomplishments

- Plugin README now matches the comprehensive package-README shape established by packages/cli/README.md — H1 + lede, ## Install, ## Usage, ## What it writes to disk, ## Consuming the artifacts in designspec.config.ts, ## See also.
- ## Install steps land on the actual build-output manifest path (packages/figma-plugin/dist/manifest.json) verified via filesystem inspection — no broken path in the user-facing install instructions.
- The three H3 export-mode subsections (Everything / File only / Variables only) each carry a what-it-does paragraph plus a when-to-use paragraph anchored to the per-artifact source: { file, variables } config shape — readers see exactly which mode maps to which config.
- On-disk artifact table mirrors docs/technical-spec.md L96-104 verbatim: file.json (REST file response shape), variables.json (REST variables response shape), source.meta.json (provenance with designspecArtifactSchemaVersion / fileId / per-artifact source/fetchedAt/pluginVersion?, never tokens).
- Config-consumption section carries a complete figmaSource({ source: { file: 'plugin', variables: 'plugin' } }) ts block that mirrors the init-template shape, with a forward-link to docs/configuration.md for the full configuration surface.
- D-05 fully implemented; contributes to v1 acceptance criterion #8 (documentation coverage).

## Task Commits

Each task was committed atomically:

1. **Task 1: Rewrite README — install + usage + three export modes** — `3e9ce03` (docs)
2. **Task 2: Append on-disk artifact table + config-consumption + See also** — `1d90ab4` (docs)

## Files Created/Modified

- `packages/figma-plugin/README.md` — Rewrote from 3-line stub ("Figma plugin for designspec. v1 distribution: import from manifest. Implementation lands across Plans 08.1-05 and 08.1-06.") to an 80-line comprehensive package README.

## Decisions Made

- **Manifest path:** Plan said "use `packages/figma-plugin/manifest.json` or the build-output path if step 2 writes elsewhere — adjust based on the ls result." Verified via `ls packages/figma-plugin/`: no manifest.json at the package root; build script (`pnpm --filter @designspec/figma-plugin build`) writes manifest.json + code.js + ui.html into `packages/figma-plugin/dist/`. Install step 4 therefore points at `packages/figma-plugin/dist/manifest.json` and is paired with a "from the build output" cue so the reader knows step 2 (build) is the prerequisite.
- **Plugin menu name:** Step 5 references "Plugins → Development → designspec — Export" — matches the actual `manifest.json` `name` field ("designspec — Export") rather than a guessed "designspec" so the install instruction stays accurate against the shipped manifest.
- **Config example shape:** Lifted the `figmaSource({ fileId, source: { file, variables } })` shape from `packages/cli/src/templates/designspec.config.template.ts:64-94` (the function-template the init flow renders into user projects), using the example fileId from ADR-0009. Used `'plugin'` for both `file` and `variables` (the "plugin everywhere" case) so the README's example matches the section's framing ("set source.file and/or source.variables to 'plugin'"). The Pro-typical case (`file: 'rest'`, `variables: 'plugin'`) is addressed in the "When to use" prose of the ### Variables only subsection.

## Deviations from Plan

None — plan executed exactly as written. Task 1's `<action>` explicitly anticipated the manifest-path-discovery contingency ("adjust based on the ls result"); selecting `packages/figma-plugin/dist/manifest.json` falls inside the plan's specified branch, not a deviation.

## Issues Encountered

None.

## User Setup Required

None — no external service configuration required. The README itself documents the one-time Figma manifest-import setup the end user performs to install the plugin in their Figma desktop client.

## Next Phase Readiness

- v1 acceptance criterion #8 (documentation coverage) advanced: with Plan 09-01 (root README), Plan 09-02..04 (docs/*.md hand-authored references), and this plan landed, all in-scope Phase 9 documentation surface is covered. Only remaining Phase 9 plan (if any beyond this one) is the legacy-artifact cleanup tracked under D-10.
- Plugin discovery: any reader landing on `packages/figma-plugin/` from npm, GitHub, or a "where's the plugin?" navigation now has a complete onboarding path without leaving the file.

## Self-Check

**Files claimed in this SUMMARY:**

- `packages/figma-plugin/README.md` — FOUND (80 lines, 6 H2 sections / 3 H3 sections verified via grep)

**Commits claimed in this SUMMARY:**

- `3e9ce03` — FOUND (`docs(09-05): expand figma-plugin README with install + 3 export modes`)
- `1d90ab4` — FOUND (`docs(09-05): append artifact table + config-consumption + see-also`)

**Plan-level verification checklist (from PLAN.md `<verification>`):**

- [x] `packages/figma-plugin/README.md` exists and is ≥ 30 lines (80 lines).
- [x] H1 + 5 H2 sections (Install, Usage, What it writes to disk, Consuming the artifacts in designspec.config.ts, See also) plus 3 H3 export-mode subsections.
- [x] On-disk artifact table matches docs/technical-spec.md L96-104.
- [x] `source: { file: 'plugin' }` example present (using the init-template shape).
- [x] ADR-0009 referenced (twice — lede + post-table authoritative-source pointer).
- [x] Forward-links to root README, CLI README, docs/configuration.md, ADR-0009 present.

## Self-Check: PASSED

---
*Phase: 09-documentation-worked-example*
*Completed: 2026-05-19*
