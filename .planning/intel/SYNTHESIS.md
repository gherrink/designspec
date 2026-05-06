# Synthesis Summary

Single entry point for downstream consumers (`gsd-roadmapper`). Produced by `gsd-doc-synthesizer` from 14 classified docs in net-new bootstrap mode.

## Doc counts by type

- ADR: 7 (all `Status: Accepted`, all `locked: true`, all `manifest_override: true`)
- SPEC: 1 (`docs/technical-spec.md`, `manifest_override: true`)
- PRD: 2 (`docs/prd.md` with `manifest_override: true`; `docs/v1-scope.md` reclassified by classifier from DOC → PRD with `manifest_override: false`)
- DOC: 4 (`docs/vision.md`, `docs/README.md`, `docs/adr/README.md`, `docs/backlog.md`)

Total: 14

## Decisions locked: 7

All from `docs/adr/`:
- ADR-0001 — Wrap Style Dictionary for token output (`@designspec/style-dictionary` emitter; SD config scaffolded by `init`; no runtime fallback)
- ADR-0002 — MDX as the component spec format (YAML frontmatter + Markdown body with delimited generated section)
- ADR-0003 — One-way sync only (Figma → spec → code; drift detection deferred; two-way sync rejected)
- ADR-0004 — Functional pipeline; no plugin system in v1 (`(ir, ctx) => ir`; built-ins `filter`, `rename`, `groupVariants`, `annotate`; sync only in v1)
- ADR-0005 — TypeScript-based config file (`designspec.config.ts` only; loaded via jiti/tsx; `defineConfig` helper)
- ADR-0006 — MIT license
- ADR-0007 — Multi-package architecture from day one (5 packages: `@designspec/core`, `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary`, `designspec`; synchronized releases; semver-committed interfaces)

## Requirements: 13 plus 9 numbered acceptance criteria

Synthesized from `docs/prd.md` and `docs/v1-scope.md`:

- REQ-figma-fetch
- REQ-token-extract
- REQ-style-dictionary-wrap
- REQ-component-extract
- REQ-pipeline-transforms
- REQ-mdx-emit
- REQ-typescript-config
- REQ-cli-commands
- REQ-error-messages
- REQ-validate-hygiene
- REQ-change-manifest
- REQ-token-reference-detection
- REQ-non-functional (determinism, performance, schema/API stability, portability, footprint)
- REQ-constraints (rate limit handling, no token-on-disk, exported TS schemas)

Plus the 9 numbered v1 Acceptance Criteria from `v1-scope.md`, bound back to the requirements above.

## Constraints: 16

From the canonical SPEC (`docs/technical-spec.md`):

- api-contract: CON-package-architecture, CON-source-emitter-interfaces, CON-transform-contract, CON-config-shape, CON-cli-surface (5)
- schema: CON-ir-shape, CON-mdx-output-format, CON-issue-shape, CON-change-manifest-schema (4)
- nfr: CON-mdx-stability-rules, CON-error-handling, CON-testing-strategy, CON-build-release (4)
- protocol: CON-notes-vs-report, CON-token-pipeline, CON-component-pipeline, CON-resolved-questions (4)

(See note: counts overlap categories slightly because the SPEC interleaves protocol and schema concerns; entries are listed once in `constraints.md` under their primary type.)

## Context topics: 12

From DOC sources, organized by theme: project vision and identity, North Star Scenario, design principles, vision-level non-goals, success/failure narratives, planning reading order, architecture diagram, ADR conventions, backlog epic structure, backlog dependency graph, backlog epic catalog (one-line summaries), Definition of Done, non-functional release checks, and tooling notes (ESLint via @antfu, no Prettier, Biome deferred).

## Conflicts

- 0 BLOCKERS
- 0 competing variants (WARNINGS)
- 4 INFO entries (PRD redundancy without contradiction; one bibliographic cross-ref cycle ADR-0004↔ADR-0005; two ADR>SPEC reinforcements on SD scaffold and multi-package architecture)

Detail: see `/home/maurice/Projects/gherrink-designspec/.planning/INGEST-CONFLICTS.md`.

## Per-type intel files

- `/home/maurice/Projects/gherrink-designspec/.planning/intel/decisions.md` — 7 locked architectural decisions extracted from ADRs.
- `/home/maurice/Projects/gherrink-designspec/.planning/intel/requirements.md` — 13 functional/non-functional requirements + 9 numbered v1 acceptance criteria + won't-have list + v2 candidates.
- `/home/maurice/Projects/gherrink-designspec/.planning/intel/constraints.md` — 16 technical constraints (api-contract, schema, nfr, protocol).
- `/home/maurice/Projects/gherrink-designspec/.planning/intel/context.md` — vision, principles, reading order, ADR conventions, backlog epic catalog, DoD, tooling notes.

## Routing notes for gsd-roadmapper

- All 7 ADRs are LOCKED. None can be auto-superseded. Roadmap must respect them as hard constraints.
- ADR-0007 commits the 5-package architecture from v1; the backlog (Epic A2) materializes this. Roadmap epics should mirror the backlog A–H structure (already topologically ordered by the dependency graph in `context.md`).
- PRD Resolved Decisions #3, #6, #7 (SD scaffold semantics, change manifest contract, token reference strictness) and technical-spec Resolved Questions #1–5 (slot extraction, token detection, variant inconsistency policy, atomic-write policy, slot deep-link IR field) are settled — should not be re-opened in the roadmap.
- v1 acceptance criteria 1–9 from `v1-scope.md` are the gating signal for v1 release. Map directly to roadmap milestone exit criteria.
- v2 candidates list (in `requirements.md`) is the explicit deferral surface — anything appearing there must NOT enter the v1 roadmap.

## Status

READY — safe to route.
