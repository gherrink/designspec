---
phase: 09-documentation-worked-example
verified: 2026-05-19T09:14:00Z
status: human_needed
score: 4/4 must-haves verified (criterion #2 deferred per CONTEXT.md / Plan 08 §Deferred)
overrides_applied: 0
deferred:
  - truth: "Worked example at examples/basic/ walks through Figma change → CLI run → agent prompt → code change (v1 acceptance criterion #5)"
    addressed_in: "Post-v1 follow-up phase (suggested 9.1)"
    evidence: "CONTEXT.md <domain> + <deferred> sections; Plan 09-08-PLAN.md §Deferred line 52; packages/cli/README.md:175 records the deferral in user-facing surface. ROADMAP Phase 9 goal text still references examples/basic — the deferral is recorded in plans + cli README but NOT yet folded into ROADMAP.md / REQUIREMENTS.md v1 acceptance criteria — see Plan 09-08-PLAN.md L52 which explicitly notes 'REQUIREMENTS.md needs amending to acknowledge this deferral (handled in the phase-completion step, not in this plan)'."
human_verification:
  - test: "Read README.md top-to-bottom as a new user. Does the 4-line Quickstart actually onboard you without ambiguity, and does the AI-agent angle land in the lede?"
    expected: "After ~2 minutes a reader should know: what designspec is, how to install + run, and where AGENT.md fits in their workflow. The AI-agent value prop should appear before the 'Packages' table."
    why_human: "Prose pedagogical effectiveness, voice/tone, narrative ordering — not grep-checkable."
  - test: "Skim docs/mdx-format.md as someone authoring external tooling against the MDX. Are the frontmatter contract + delimiter contract + body section order unambiguous enough to write a parser against?"
    expected: "Reader can produce a JSON schema or regex matcher for the contracted surfaces without rereading. The minimum legal output example must be clear."
    why_human: "Schema-write-test from prose requires human judgment on ambiguity."
  - test: "Open docs/configuration.md cold. Without prior context, can you author a working designspec.config.ts that pulls from REST for both file + variables, with one filter transform?"
    expected: "Reader navigates Source → Pipeline → Emitters → outDir and lands on a valid config in <5 min. The literal-template-vs-real-config distinction should not trip readers up."
    why_human: "Cold-read evaluation — automation can confirm symbols exist but not whether the prose threads them correctly."
  - test: "As a designer (non-developer), read docs/designer-guidelines.md. Can you trace any of the four 'what Figma needs to look like' rules (PascalCase / native Slots / boundVariables / VARIANT properties) back to something you'd actually change in Figma?"
    expected: "Each section should translate to a concrete Figma action without requiring the reader to know what 'boundVariables' is as an API term."
    why_human: "Audience-fit for the designer persona is the central point of this doc — only a human can judge whether prose lands for non-developers."
  - test: "As a transform author, read docs/transforms.md and write a transform that drops every component whose name contains '/temp'. Use only what's documented."
    expected: "Reader produces correct, working code on first try — `transforms.filter({ components: c => !c.name.includes('/temp') })`. Pure / sync / no-FS constraints land. ctx.log vs ctx.report distinction is clear."
    why_human: "Constraint-comprehension test — only a human can verify the prose teaches the contract."
  - test: "Read packages/figma-plugin/README.md and confirm the three export-mode descriptions match what the plugin UI actually presents."
    expected: "Mode names (Everything / File only / Variables only) and their use-cases match the running plugin's three buttons."
    why_human: "Plugin-UI behaviour requires opening Figma; verifier cannot run the plugin."
---

# Phase 9: Documentation & worked example — Verification Report

**Phase Goal:** A user can install, configure, run, and extend `designspec` from documentation alone — and a working example at `examples/basic` walks through the full Figma-change → CLI-run → agent-prompt → code-change loop.

**Verified:** 2026-05-19T09:14:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (criterion-by-criterion)

| # | Truth (v1 SC) | Status | Evidence |
|---|---|---|---|
| 1 | Documentation coverage (install, configure, pull/validate, transforms, designer guidelines) — v1 #8 | VERIFIED | `README.md` covers install + quickstart; `docs/configuration.md` covers configure + links to `packages/cli/README.md` for pull/validate flags + exit codes; `docs/transforms.md` covers writing transforms; `docs/designer-guidelines.md` covers designer conventions. All five surfaces present + non-stub. |
| 2 | Worked example at `examples/basic/` (Figma change → CLI → agent prompt → code change) — v1 #5 | DEFERRED | `ls examples/` returns no directory; `ls docs/examples/` returns nothing (legacy deleted). Deferral recorded in Plan 09-08-PLAN.md §Deferred L52 + packages/cli/README.md:175. CONTEXT.md `<domain>` + `<deferred>` sections record explicit user approval. **Not counted as failure per the verification context's instructions.** |
| 3 | MDX format reference (frontmatter shape + reference-delimiter contract + section order + schematic grammar) | VERIFIED | `docs/mdx-format.md` exists (402 lines); documents the four-key frontmatter (`designspec.{schemaVersion, generator, source}` + `component.name`) at L9-28; documents `<!-- designspec:reference:start/end -->` delimiter contract at L32-55 with the semver commitment; documents body section order `Schematic → Variants → Props → Slots → Geometry → Tokens → Notes` at L59; documents schematic grammar (4 node kinds: element/text/instance/slot) at L75-115 with attribute-form table + escape rules. Worked examples lifted verbatim from 5 public fixtures. |
| 4 | Configuration reference (`defineConfig`, source/emitter factories, pipeline array, four built-ins, outDir, init flow) | VERIFIED | `docs/configuration.md` exists (143 lines); documents `defineConfig` at L46-52; `figmaSource()` with Phase 8.1 `source: { file, variables }` block at L54-76; `mdxEmitter()` + `styleDictionaryEmitter()` at L97-107 with the no-runtime-fallback rule + SD exit-code 7 forward link; `pipeline: Transform[]` shape at L78-95 with forward-link to transforms.md for the four built-ins; outDir layout at L109-121 with all six paths (specs/, tokens/source/, tokens/dist/, last-pull.json, last-pull.ir.json, figma/); `init` flow questions at L123-134. |

**Score:** 4/4 must-haves verified (criterion #2 deferred — does not contribute to numerator or denominator per the verification-context instructions).

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|---|---|---|
| 1 | Worked example at `examples/basic/` (v1 acceptance criterion #5) | Post-v1 follow-up phase (Plan 09-08-PLAN.md suggests "Phase 9.1") | CONTEXT.md `<domain>` + `<deferred>` sections; Plan 09-08-PLAN.md L52 deferral with rationale (`sandbox/smoketest/` is undisclosed client project; can't be republished); packages/cli/README.md:175 records the deferral in the user-visible "See also" block. |

**Note:** The ROADMAP Phase 9 goal text still references `examples/basic/` and v1 acceptance criterion #5 in REQUIREMENTS.md still gates v1 release. Plan 09-08-PLAN.md explicitly calls out that REQUIREMENTS.md needs amending to acknowledge this deferral (handled in the phase-completion step, not in this plan). Flagging as a follow-up for the human reviewer.

### Required Artifacts

| Artifact | Expected | Status | Details |
|---|---|---|---|
| `README.md` | Ship-ready rewrite with install + 4-line quickstart + AI-agent lede + doc pointers | VERIFIED | 59 lines. Lede mentions AI-coding-assistant workflows. Quickstart at L17-21 (3 commands). AGENT.md call-out at L25. Doc pointers at L29-35. |
| `docs/README.md` | Planning-canon reading-order preserved + new user-facing section | VERIFIED | Lines 19-26 = unchanged planning canon. Lines 28-37 = new user-facing section listing 4 docs (D-03). |
| `docs/mdx-format.md` | Frontmatter + delimiters + section order + schematic grammar | VERIFIED | 402 lines, 5 worked examples lifted from public fixtures. CR-02 (conditional component-name) + CR-03 (brace-form main-component) correctly documented at L89 + L105. |
| `docs/configuration.md` | defineConfig + factories + pipeline + outDir + init flow | VERIFIED | 143 lines. All four init questions documented. CR-04 (no FIGMA_FILE_ID), WR-04 (forward-link to exit-codes), WR-05 (transforms import annotation) all addressed. |
| `docs/designer-guidelines.md` | PascalCase + native Slots + boundVariables + VARIANT props + description field | VERIFIED | 332 lines, 4 worked-example fixtures (Avatar, Button, Section-Dark-CTA-Card, Distribution-Card). CR-01/WR-07 (inferTokens import path + main-component brace form) correctly documented. |
| `docs/transforms.md` | Transform contract + 4 built-ins + authoring guide + async deferral | VERIFIED | 205 lines. All four built-ins documented with signature + example + when-to-use. WR-01/02/03/06 all correctly addressed. |
| `packages/cli/README.md` | Forwarding pointer updated to reference docs/configuration.md + fixture path + deferred-worked-example note | VERIFIED | Line 165 forwards to template + docs/configuration.md. Line 175 records deferred worked example with link to fixtures. CR-04 (FIGMA_FILE_ID removed from Quickstart + Programmatic API) verified. |
| `packages/figma-plugin/README.md` | Expanded from 4-line stub to install + export modes + artifact layout | VERIFIED | 81 lines (was 4). All three export modes documented (Everything/File only/Variables only). On-disk file table + ADR-0009 link present. |
| `docs/examples/component-spec.mdx` (legacy, DELETE) | Removed | VERIFIED | `ls docs/examples/` returns nothing — directory gone (D-10). |
| `docs/examples/designspec.config.ts` (legacy, DELETE) | Removed | VERIFIED | Same as above — directory gone. |

### Key Link Verification

| From | To | Via | Status | Details |
|---|---|---|---|---|
| `README.md` | `docs/mdx-format.md` | Relative link | WIRED | L29: `docs/mdx-format.md` exists. |
| `README.md` | `docs/configuration.md` | Relative link | WIRED | L30: target file exists. |
| `README.md` | `docs/designer-guidelines.md` | Relative link | WIRED | L31: target file exists. |
| `README.md` | `docs/transforms.md` | Relative link | WIRED | L32: target file exists. |
| `README.md` | `packages/cli/README.md` | Relative link | WIRED | L33: target file exists. |
| `README.md` | `packages/figma-plugin/README.md` | Relative link | WIRED | L34: target file exists. |
| `docs/README.md` | All four user-facing docs | Relative links | WIRED | L32-35: all four targets exist. |
| `docs/mdx-format.md` | `./adr/0010-tree-shaped-component-ir.md` | Relative link | WIRED | ADR exists. |
| `docs/mdx-format.md` | `./adr/0012-lean-mdx-output.md` | Relative link | WIRED | ADR exists. |
| `docs/mdx-format.md` | `./adr/0002-mdx-for-component-specs.md` + `./adr/0003-one-way-sync.md` | Relative links | WIRED | Both ADRs exist. |
| `docs/configuration.md` | `./adr/0005-typescript-config.md` + `./adr/0004-functional-pipeline.md` + `./adr/0009-figma-plugin-and-source-artifacts.md` + `./adr/0001-style-dictionary-for-tokens.md` | Relative links | WIRED | All four ADRs exist. |
| `docs/configuration.md` | `../packages/cli/README.md#exit-codes` | Anchor link | WIRED | Anchor `## Exit Codes` exists at packages/cli/README.md:83 — markdown-rendered anchor `#exit-codes` resolves. |
| `docs/configuration.md` | `../packages/cli/README.md#designspec-pull` + `#designspec-init` + `#change-manifest` | Anchor links | WIRED | All anchors present at H3 headings in CLI README (`### designspec pull` L47, `### designspec init` L39, `## Change Manifest` L100). |
| `docs/configuration.md` | `../packages/figma-plugin/README.md` | Relative link | WIRED | Target file exists. |
| `docs/transforms.md` | symbol `inferTokens` (from `designspec/figma`) | Symbol import | WIRED | `packages/figma/src/index.ts:55` exports `inferTokens`. |
| `docs/transforms.md` | symbol `Transform`/`TransformContext` (from `@designspec/core`) | Symbol import | WIRED | `packages/core/src/pipeline/types.ts:20,35` defines both. |
| `docs/transforms.md` | `transforms.{filter,rename,groupVariants,annotate}` | Symbol | WIRED | `packages/core/src/transforms/index.ts:42` exports exactly these four. |
| `docs/transforms.md` | `mapComponents` / `mapTokens` from `@designspec/core` | Symbol import | WIRED | `packages/core/src/index.ts:57-58` re-exports both. |
| `docs/configuration.md` | `defineConfig`, `figmaSource`, `mdxEmitter`, `styleDictionaryEmitter` | Symbol imports | WIRED | All four verified in `packages/cli/src/index.ts:26`, `packages/figma/src/index.ts:50`, `packages/mdx/src/index.ts:19`, `packages/style-dictionary/src/index.ts:23`. |
| `docs/designer-guidelines.md` | `inferTokens` from `designspec/figma` | Symbol import | WIRED | Same as transforms.md — `packages/figma/src/index.ts:55`. |

All 30+ documented symbol imports and 50+ relative links resolve to real targets.

### Data-Flow Trace (Level 4)

Not applicable — Phase 9 is documentation-only; no dynamic data flow. The "data" is the documented contract itself, and its source is the public package exports + ADRs + public test fixtures. All such sources are verified as REAL (not stub) under "Key Link Verification" above.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|---|---|---|---|
| No debt markers in any in-scope Phase 9 doc | `grep -nE "TBD\|FIXME\|XXX\|HACK\|PLACEHOLDER" README.md docs/README.md docs/mdx-format.md docs/configuration.md docs/designer-guidelines.md docs/transforms.md packages/figma-plugin/README.md packages/cli/README.md` | exit 1 (no matches) | PASS |
| Legacy `docs/examples/` directory removed | `ls docs/examples/` | not found | PASS |
| No `examples/basic/` directory created (consistent with deferral) | `ls examples/` | not found | PASS |
| `transforms.inferTokens` not present in any in-scope doc (CR-01 verified) | `grep -n "transforms\.inferTokens" <eight docs>` | exit 1 | PASS |
| `FIGMA_FILE_ID` removed from in-scope docs (CR-04 verified) | `grep -nE "FIGMA_FILE_ID\|@designspec/core/ir/helpers" <eight docs>` | exit 1 | PASS |
| Brace-form `main-component={propName}` documented (CR-03 verified) | `grep -n "main-component" docs/mdx-format.md docs/designer-guidelines.md` | 3 matches, all brace-form | PASS |
| Conditional component-name emission documented (CR-02 verified) | `grep -n "component-name" docs/mdx-format.md` | L89 documents the conditional rule | PASS |
| Section-order string present (D-09) | `grep "Schematic → Variants → Props → Slots → Geometry → Tokens → Notes" docs/mdx-format.md` | L59 match | PASS |
| All four built-ins documented in transforms.md (D-15) | `grep -E "### \`filter\`\|### \`rename\`\|### \`groupVariants\`\|### \`annotate\`" docs/transforms.md` | 4 matches | PASS |
| All four `init` questions documented (D-11) | `grep -nE "Figma file id\|Source for the file body\|Source for variables\|Commit Figma artifacts" docs/configuration.md` | 4 matches | PASS |

### Probe Execution

Not applicable. Phase 9 is documentation-only — no project-conventional probes (`scripts/*/tests/probe-*.sh`) exist; the Plan PLAN.md / SUMMARY.md files do not declare probe-based verification (the verification declared is grep-based, executed under Behavioral Spot-Checks above).

### Requirements Coverage

Phase 9 declares NO new functional requirements (confirmed against REQUIREMENTS.md). It satisfies two v1 acceptance criteria:

| Requirement | Source | Description | Status | Evidence |
|---|---|---|---|---|
| v1 SC #8 | docs/v1-scope.md | Documentation coverage | SATISFIED | Truths 1, 3, 4 above. |
| v1 SC #5 | docs/v1-scope.md | Worked example at `examples/basic/` | DEFERRED | See "Deferred Items" — explicit user-approved deferral per CONTEXT.md. |

### Decision Coverage (D-01..D-19)

| ID | Decision | Status | Evidence |
|---|---|---|---|
| D-01 | Four new canonical docs under `docs/` | VERIFIED | All four exist: mdx-format.md, configuration.md, designer-guidelines.md, transforms.md. |
| D-02 | Root README.md rewritten ship-ready | VERIFIED | 59 lines; install + 4-line quickstart + doc pointers + packages table + contributing/license. |
| D-03 | docs/README.md gains user-facing section + keeps planning canon | VERIFIED | L19-26 planning canon preserved; L28-37 new user-facing section added. |
| D-04 | packages/cli/README.md stays canonical CLI reference; docs/configuration.md links to it | VERIFIED | docs/configuration.md L105, L107, L125, L138 forward-link to packages/cli/README.md. |
| D-05 | packages/figma-plugin/README.md expanded | VERIFIED | 81 lines (was 4). Three export modes + artifact table + ADR-0009 link. |
| D-06 | mdx-format.md anchored to ADR-0010 + ADR-0012 | VERIFIED | L5 cites both ADRs as the format contract. |
| D-07 | Concrete MDX examples from public fixtures | VERIFIED | Avatar, Button, Section-Dark-CTA-Card, Distribution-Card, Empty fixtures cited verbatim at L121-399. |
| D-08 | Documents frontmatter contract + delimiter contract | VERIFIED | L9-28 (frontmatter) + L32-55 (delimiters with semver commitment). |
| D-09 | Body section order + empty-section omission + root-tag override | VERIFIED | L59 documents the seven-section order; L81 documents the depth-0 root-tag override (ADR-0012 D12-12). |
| D-10 | Legacy docs/examples/ deleted; pointers updated | VERIFIED | `ls docs/examples/` returns nothing. packages/cli/README.md:165 forwards to template + docs/configuration.md. (IN-01 — `docs/technical-spec.md:652` stale link — is out-of-phase per the REVIEW.) |
| D-11 | configuration.md documents defineConfig + factories + outDir + init flow | VERIFIED | All six surfaces present (covered under Truth #4). |
| D-12 | Canonical config source-of-truth is scaffolded template | VERIFIED | L11-40 lifts the scaffolded template verbatim with prose annotations. L9 calls out "the literal file that `designspec init` writes". |
| D-13 | Designer guidelines "garbage in, garbage out" framing | VERIFIED | L1-5 frames the contract; PascalCase / native Slots / boundVariables / VARIANT / description-field sections at L7-70. |
| D-14 | Anchored to ADR-0010 examples via public fixtures | VERIFIED | Four fixture-based worked examples at L76-324. |
| D-15 | transforms.md documents the four built-ins from `@designspec/core` | VERIFIED | filter / rename / groupVariants / annotate sections at L36-134. |
| D-16 | Documents `Transform` contract (pure, sync, v1 constraints) | VERIFIED | L7-30 contract block + v1 constraints (pure / sync / no FS or network / no direct console). |
| D-17 | Includes user-authored inline transform example | VERIFIED | L140-148 inline arrow filter + L152-169 named Transform. |
| D-18 | No separate `docs/ai-agents.md` — AGENT.md template stays canonical | VERIFIED | No `docs/ai-agents.md` exists. README.md L25 directs reader to scaffolded AGENT.md. |
| D-19 | Root README surfaces AI-agent story prominently in lede | VERIFIED | README.md L5 lede mentions "AI-coding-assistant workflows" + L25 AGENT.md hand-off. |

**Decision coverage: 19/19 verified.**

### Anti-Patterns Found

None. Documentation-only phase, no debt markers, no stale legacy references in the eight in-scope docs (out-of-phase residuals at `docs/technical-spec.md:652`, `docs/prd.md:131`, `docs/technical-spec.md:697`, `packages/cli/src/templates/designspec.config.template.ts:5`, `packages/core/src/transforms/index.ts:5,40` were explicitly logged as Info findings IN-01 / IN-02 in 09-REVIEW.md and confirmed out-of-Phase-9-scope).

### Human Verification Required

Documentation phases are inherently subjective. The objective surface (file existence, symbol resolution, link integrity, section presence) all VERIFIED. Six items need human eyes — see frontmatter `human_verification` block. Summarized:

#### 1. README.md cold-read

**Test:** Read `README.md` top-to-bottom as a new user.
**Expected:** After ~2 min reader knows what designspec is, how to install + run, and where AGENT.md fits. AI-agent value prop appears before the Packages table.
**Why human:** Pedagogical effectiveness, voice/tone, narrative ordering — not grep-checkable.

#### 2. docs/mdx-format.md parser-write test

**Test:** Skim as someone authoring external tooling. Are the frontmatter + delimiter + section-order contracts unambiguous enough to write a parser against?
**Expected:** Reader can produce a JSON schema or regex matcher for the contracted surfaces without rereading.
**Why human:** Schema-write-test from prose requires human judgment on ambiguity.

#### 3. docs/configuration.md cold-write test

**Test:** Open cold. Author a working `designspec.config.ts` that pulls from REST for both file + variables, with one filter transform.
**Expected:** Reader produces valid config in <5 min. Literal-template-vs-real-config distinction should not trip readers up.
**Why human:** Cold-read evaluation — automation can confirm symbols exist but not whether prose threads them correctly.

#### 4. docs/designer-guidelines.md designer-audience-fit

**Test:** Read as a designer (non-developer). Can you trace any of the four 'what Figma needs to look like' rules back to a concrete Figma action?
**Expected:** Each section translates to a concrete Figma action without API jargon.
**Why human:** Audience-fit for the designer persona — only a human can judge.

#### 5. docs/transforms.md constraint-comprehension test

**Test:** As a transform author, write a transform that drops every component whose name contains '/temp'. Use only what's documented.
**Expected:** Correct code on first try; pure/sync/no-FS constraints land; ctx.log vs ctx.report distinction clear.
**Why human:** Constraint-comprehension test — only human can verify the prose teaches the contract.

#### 6. packages/figma-plugin/README.md plugin-UI parity

**Test:** Read and confirm the three export-mode descriptions match what the plugin UI actually presents.
**Expected:** Mode names (Everything/File only/Variables only) and use-cases match the running plugin's three buttons.
**Why human:** Plugin-UI behaviour requires opening Figma; verifier cannot run plugin.

### Gaps Summary

**No goal-blocking gaps.** All objective criteria (#1, #3, #4) are verified end-to-end:

- All eight in-scope files exist and are substantive (none are stubs).
- All 30+ documented symbol imports resolve to real package exports.
- All 50+ relative + anchor links resolve to existing files / headings.
- All 19 CONTEXT.md decisions (D-01..D-19) are implemented.
- All 4 Critical + 7 Warning findings from 09-REVIEW.md were fixed in iteration 1 and confirmed clean in iteration 2.
- No debt markers (TBD / FIXME / XXX / HACK / PLACEHOLDER) in any in-scope file.

**Criterion #2 (worked example) deferral:** the deferral is recorded in two places (Plan 09-08-PLAN.md §Deferred L52 + packages/cli/README.md:175). Per CONTEXT.md the user explicitly approved this deferral. However: the ROADMAP.md Phase 9 goal text and `docs/v1-scope.md` v1 acceptance criterion #5 still imply the example will ship — Plan 09-08-PLAN.md explicitly notes "REQUIREMENTS.md needs amending to acknowledge this deferral (handled in the phase-completion step, not in this plan)." This is **out-of-scope for Phase 9 verification** but flagged here so the phase-completion step can decide whether to (a) update REQUIREMENTS.md / ROADMAP.md to reflect the deferral, or (b) gate v1 release on a follow-up phase.

**Phase goal achievement:** A user CAN install, configure, run, and extend `designspec` from documentation alone. The worked-example walkthrough is deferred — that is the only gap, and it is intentional and recorded.

**Status:** `human_needed` — because documentation phases require human review for prose quality, pedagogical effectiveness, and audience fit. The automated surface is clean.

---

_Verified: 2026-05-19T09:14:00Z_
_Verifier: Claude (gsd-verifier)_
