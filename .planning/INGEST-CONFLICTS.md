## Conflict Detection Report

Mode: new (net-new bootstrap; no existing `.planning/` artifacts to merge against).
Precedence: ADR > SPEC > PRD > DOC.
Inputs: 14 classified docs (7 ADR locked, 1 SPEC, 2 PRD, 4 DOC).

### BLOCKERS (0)

No blockers. No LOCKED-vs-LOCKED contradictions detected. No `UNKNOWN`-confidence-low classifications. No content cycles in the cross-reference graph that would loop synthesis.

### WARNINGS (0)

No competing acceptance variants. No partial overlaps that require user resolution before routing.

The two PRDs (`docs/prd.md` and `docs/v1-scope.md`) cover different aspects of v1 (requirements vs scope-and-acceptance) and do not contradict each other on any shared item. Their overlap is recorded as INFO below.

### INFO (4)

[INFO] PRD redundancy: prd.md and v1-scope.md cover overlapping ground without contradiction
  Found: docs/prd.md (PRD, manifest_override=true) lists Functional Requirements (Must have v1, Should have, Won't have) and Resolved Decisions.
  Found: docs/v1-scope.md (PRD, classifier reclassified from DOC; manifest_override=false) lists In Scope, Out of Scope, Acceptance Criteria, v2 Candidates.
  Note: Both documents agree on the v1 CLI surface (init, pull, pull tokens, pull components, validate), the four out-of-scope categories (two-way sync, code generation, plugin system, watch mode/hosted services), and the architecture (one source + two emitters in v1). prd.md is more requirements-oriented (must/should/won't); v1-scope.md is more scope-and-acceptance-oriented (numbered acceptance criteria, v2 candidates list). Synthesized intel treats prd.md as canonical for the requirements list and resolved-decision contracts; v1-scope.md as canonical for the in/out scope boundary and the nine numbered v1 acceptance criteria. No fields contradict. No user action required.

[INFO] Bibliographic cross-reference cycle: ADR-0004 ↔ ADR-0005
  Found: docs/adr/0004-functional-pipeline.md References "ADR-0005: TypeScript-based config file (which makes the functional pipeline practical to author)".
  Found: docs/adr/0005-typescript-config.md References "ADR-0004: Functional pipeline (the decision that makes TS config compelling)".
  Note: Two-node cycle in the cross-ref graph. Both ADRs are LOCKED with fully self-contained decisions on independent topics (pipeline architecture vs config language). The cross-references are bibliographic ("see also") and do not loop content extraction. Synthesis proceeded without issue. No user action required; documenting for graph-traversal traceability.

[INFO] Auto-resolved: ADR > SPEC reinforcement on Style Dictionary scaffold semantics
  Found: docs/adr/0001-style-dictionary-for-tokens.md (Accepted, locked) declares "designspec init scaffolds style-dictionary.config.cjs with sensible defaults (CSS custom properties output) which the user owns and edits freely thereafter. There is no in-package runtime fallback — if the configured SD config path is missing at pull time, the CLI errors out".
  Found: docs/technical-spec.md (SPEC) Token Pipeline section asserts the same: "There is no in-package runtime fallback — if the configured SD config path is missing at pull time, the CLI errors out and points the user at designspec init".
  Note: SPEC reinforces ADR-0001; both also align with PRD Resolved Decision #3. No contradiction. Recorded so downstream consumers see the chain of agreement: ADR-0001 is the authoritative source for this contract.

[INFO] Auto-resolved: ADR > SPEC reinforcement on multi-package architecture
  Found: docs/adr/0007-multi-package-architecture.md (Accepted, locked) commits to five packages (`@designspec/core`, `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary`, `designspec`), synchronized releases, and `SourceAdapter`/`Emitter` interfaces under semver from v1.
  Found: docs/technical-spec.md (SPEC) Architecture Overview, Project Structure, and Inter-package dependencies sections describe the same five-package layout, regular `dependencies` (not peer) on `@designspec/core`, and synchronized releases.
  Note: SPEC implements the ADR. No contradiction. Recorded so downstream consumers see the chain of agreement: ADR-0007 is the authoritative source for the package count and boundary discipline; the SPEC adds the inter-package dependency mechanics ("regular `dependencies` not peer") which the ADR did not specify and which is therefore SPEC-canonical (consistent with precedence: SPEC details are accepted unless an ADR overrules them).

---

## Status

READY for routing. All 14 inputs synthesized into per-type intel files at `.planning/intel/`. No user resolution required. Downstream `gsd-roadmapper` may consume `SYNTHESIS.md` as the entry point.
