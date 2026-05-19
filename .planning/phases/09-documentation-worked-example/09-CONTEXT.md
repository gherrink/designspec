# Phase 9: Documentation & worked example - Context

**Gathered:** 2026-05-19 (assumptions mode)
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 9 is the final phase before v1 ship. It carries **NO new functional requirements** — it satisfies v1 acceptance criterion **#8 (documentation coverage)** and originally targeted **#5 (worked example)**. Per user direction during context capture, the literal worked-example deliverable at `examples/basic/` (Figma change → CLI run → agent prompt → code change) is **deferred to a post-v1 follow-up phase** because the only available concrete Figma source today (`sandbox/smoketest/`) is a real undisclosed client project and cannot be republished. v1 acceptance criterion #5 is consequently deferred along with it.

In-scope for Phase 9:
- Rewrite root `README.md` from "v1 not shippable" stance to ship-ready quickstart.
- Author four new canonical docs under `docs/` covering install/configure/pull/validate, MDX output format, designer guidelines, and writing transforms.
- Extend `docs/README.md` reading-order with a user-facing section (planning-canon list stays).
- Expand the four-line `packages/figma-plugin/README.md` to cover install-from-manifest + export flow.
- Use existing public fixtures (`packages/mdx/tests/fixtures/mdx/*.mdx` and the corresponding IR fixtures) as concrete example MDX in the format reference and guidelines — these are version-controlled with the codebase and exercise every Phase 8.x feature.
- Replace or remove the legacy `docs/examples/component-spec.mdx` and `docs/examples/designspec.config.ts` (both pre-Phase-8, wrong frontmatter shape, missing the Phase 8.1 `source:` block).

Out-of-scope (deferred to a follow-up phase, tracked in `<deferred>` below):
- `examples/basic/` runnable worked example with live Figma source.
- The "Figma change → CLI run → agent prompt → code change" end-to-end walkthrough.
- Creating a new public Figma file for documentation purposes.
</domain>

<decisions>
## Implementation Decisions

### Documentation Surface
- **D-01:** Four NEW canonical docs under `docs/`:
  - `docs/mdx-format.md` — MDX format reference (success criterion #3).
  - `docs/configuration.md` — Configuration reference (success criterion #4).
  - `docs/designer-guidelines.md` — Designer guidelines / "garbage in, garbage out" framing.
  - `docs/transforms.md` — Writing pipeline transforms (the "write transforms" sub-criterion of #8).
- **D-02:** Root `README.md` rewritten from 40-line "v1 not shippable" stance to ship-ready quickstart: install (`pnpm add -D designspec`), the four-line happy-path (`designspec init` → set `FIGMA_TOKEN` → `designspec pull` → spec MDX appears), and a "what next" pointer block to the four `docs/*.md` files plus per-package READMEs.
- **D-03:** `docs/README.md` keeps the existing planning-canon reading-order (vision → prd → v1-scope → technical-spec → adr/ → backlog) AND gains a new user-facing section pointing into `docs/mdx-format.md` / `docs/configuration.md` / `docs/designer-guidelines.md` / `docs/transforms.md`.
- **D-04:** `packages/cli/README.md` (177 lines, comprehensive command surface) stays canonical for CLI command/flag/exit-code reference — `docs/configuration.md` links to it rather than duplicating it. Per-package READMEs for `core`, `mdx`, `figma`, `style-dictionary` are **NOT** in Phase 9 scope (currently absent; adding them is a v1.x opportunity, not gated by v1 release).
- **D-05:** `packages/figma-plugin/README.md` expanded from the current 4-line stub to cover: install-from-manifest steps, the three export modes (Everything / File only / Variables only), where artifacts land on disk, and how `designspec.config.ts` `source: { file: 'plugin' }` consumes them.

### MDX Format Reference (docs/mdx-format.md)
- **D-06:** Anchored to **current** contract — ADR-0010 (Schematic grammar / tree-shaped IR) + ADR-0012 (lean output: frontmatter as provenance, body as contract, section order, empty-section omission, schematic root-tag override). ADR-0008 sections superseded by 0012 are referenced via their existing inline supersession markers, not duplicated.
- **D-07:** Concrete example MDX drawn from **public test fixtures** at `packages/mdx/tests/fixtures/mdx/`:
  - Atomic component with root-tag override → `avatar.mdx` (`avatar` fixture).
  - Atomic component with Props / Slots / Tokens / Geometry → `single-button-without-notes.mdx` or `single-button.mdx`.
  - Composed component with `<Button>` instance + `visible-when` / `component-name` / `main-component` / `characters` attrs → `section-dark-cta-card.mdx`.
  - Multi-component file → `distribution-card.mdx` if needed for compose-vs-atomic contrast.
  - These fixtures are committed, stable, and regenerated whenever the emitter changes — so the doc stays in sync automatically.
- **D-08:** Documents the frontmatter contract (`designspec.{schemaVersion, generator, source}` + `component.name`, all from ADR-0012 D12-01) AND the `<!-- designspec:reference:start -->` / `<!-- designspec:reference:end -->` delimiter contract (ADR-0002 / ADR-0003 / preserved across regenerations). Both committed under semver per CON-mdx-output-format / REQ-non-functional.
- **D-09:** Documents body section order: `Schematic → Variants → Props → Slots → Geometry → Tokens → Notes`, with empty-section omission policy (ADR-0012 D12-04 / D12-08). Schematic root-tag override to `component.name` documented (ADR-0012 D12-12, Phase 8.5 Plan 06).
- **D-10:** **Legacy artifacts `docs/examples/component-spec.mdx` and `docs/examples/designspec.config.ts` are DELETED.** They use pre-Phase-8 frontmatter shape (`composition:`, `props:`, `tokensUsed:` blocks under `component:`) that ADR-0012 D12-01 removed, and the config example is missing the Phase 8.1 `source:` block. Forwarding pointers in `packages/cli/README.md:165` updated to reference `docs/configuration.md` and the public fixtures.

### Configuration Reference (docs/configuration.md)
- **D-11:** Hand-authored prose documenting:
  - `defineConfig` from `@designspec/core` (ADR-0005).
  - `figmaSource()` from `designspec/figma` — including the Phase 8.1 per-artifact `source: { file: 'rest' | 'plugin', variables: 'rest' | 'plugin' }` option, `fileId` requirement, `FIGMA_TOKEN` env-var-only contract (REQ-constraints).
  - `mdxEmitter()` from `designspec/mdx`.
  - `styleDictionaryEmitter({ sdConfig })` from `designspec/style-dictionary` — including the no-runtime-fallback rule (ADR-0001).
  - `pipeline: Transform[]` array shape (ADR-0004).
  - `outDir` defaulting to `.designspec/` and the unified output layout (`specs/`, `tokens/source/`, `tokens/dist/`, `last-pull.json`, `last-pull.ir.json`, `figma/`).
  - The `init` flow questions: Figma file id / url, rest-vs-plugin per source, commit-artifacts-to-git (ADR-0009).
- **D-12:** **Canonical config source-of-truth is `packages/cli/src/templates/designspec.config.template.ts`** (the file `designspec init` scaffolds), NOT the smoketest config. The doc's concrete example is the scaffolded template, lifted verbatim with prose annotations explaining each field.

### Designer Guidelines (docs/designer-guidelines.md)
- **D-13:** "Garbage in, garbage out" framing per project principles. Covers what a Figma file needs to produce useful specs:
  - PascalCase component names (component-set / atomic component naming).
  - Native Figma Slots only (no auto-layout slot inference per `docs/v1-scope.md:32-35`).
  - `boundVariables` required for token detection (no value-based inference; the opt-in `transforms.inferTokens()` exists for backfill but is not default).
  - Variant property naming + COMPONENT_SET parent-set name resolution (Phase 8.3 — instance tags carry the COMPONENT_SET name, not the variant cell name).
  - Component property kinds (VARIANT / BOOLEAN / TEXT / INSTANCE_SWAP / SLOT) and how each surfaces in MDX.
  - The `description` field on Figma components → `Component.description` → MDX body verbatim (preserved across regenerations).
- **D-14:** Anchored to ADR-0010 examples (CTA card, distribution card, atomic Avatar) via the public test fixtures. Per-section "good Figma input → good MDX output" snippets pulled from `packages/mdx/tests/fixtures/`.

### Writing Transforms (docs/transforms.md)
- **D-15:** Documents the four built-ins exported from `@designspec/core` and re-exported via `designspec`: `filter`, `rename`, `groupVariants`, `annotate` (ADR-0004 / D-06 in PROJECT.md). Each with: signature, an annotated example using the test-fixture data, and the "when to use" question.
- **D-16:** Documents the `Transform = (ir: Ir, ctx: TransformContext) => Ir` contract — pure, synchronous in v1, no FS / network / log side effects. Authors compose transforms as a plain array in `designspec.config.ts`. Async transforms are V2-async-transforms (deferred).
- **D-17:** Includes a worked snippet for a user-authored inline transform (e.g., "skip components prefixed with `_`") since the scaffolded template already shows this idiom at `packages/cli/src/templates/designspec.config.template.ts:78-84`.

### AI-Agent Integration Story
- **D-18:** `AGENT.md` template (`packages/cli/src/templates/AGENT.md.template.ts`) stays the canonical agent brief. It is scaffolded into user projects by `designspec init`. **No separate `docs/ai-agents.md` is created** — duplicating the template content into a doc file would create two sources of truth.
- **D-19:** Root `README.md` surfaces the AI-agent story prominently in its lede (consistent with the project's core value: "AI-agent-readable specs"). Pointer to the scaffolded `AGENT.md` after `designspec init`. The deferred worked-example phase will add the end-to-end agent-prompt walkthrough.

### Claude's Discretion
- Exact line-by-line prose, code-block formatting, and link anchors within each doc are the writer's call — content shape is locked above, voice/style follow project tone (see `docs/vision.md`, `docs/v1-scope.md`, `packages/cli/README.md`).
- Whether `docs/configuration.md` and `docs/transforms.md` are merged into a single file or stay split: split is the assumed baseline; merge only if writing reveals heavy overlap. Final call belongs to the planner.
- TSDoc-driven auto-generation (e.g., typedoc) is **NOT** in Phase 9 scope. Hand-authored prose only. Auto-generation is a v1.x opportunity.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

Planning canon:
- `/home/maurice/Projects/gherrink-designspec/docs/vision.md` — long-form pitch
- `/home/maurice/Projects/gherrink-designspec/docs/prd.md` — product requirements
- `/home/maurice/Projects/gherrink-designspec/docs/v1-scope.md` — v1 acceptance criteria (note: #5 deferred per this CONTEXT)
- `/home/maurice/Projects/gherrink-designspec/docs/technical-spec.md` — architecture / IR / MDX output format
- `/home/maurice/Projects/gherrink-designspec/docs/backlog.md` — Epic H ("documentation & examples")
- `/home/maurice/Projects/gherrink-designspec/.planning/ROADMAP.md` (Phase 9 entry, lines ~390–399)
- `/home/maurice/Projects/gherrink-designspec/.planning/PROJECT.md`
- `/home/maurice/Projects/gherrink-designspec/.planning/REQUIREMENTS.md`

ADRs (current contracts the docs must reflect):
- `/home/maurice/Projects/gherrink-designspec/docs/adr/0002-mdx-for-component-specs.md`
- `/home/maurice/Projects/gherrink-designspec/docs/adr/0003-one-way-sync.md`
- `/home/maurice/Projects/gherrink-designspec/docs/adr/0004-functional-pipeline.md`
- `/home/maurice/Projects/gherrink-designspec/docs/adr/0005-typescript-config.md`
- `/home/maurice/Projects/gherrink-designspec/docs/adr/0007-multi-package-architecture.md`
- `/home/maurice/Projects/gherrink-designspec/docs/adr/0008-component-spec-format.md` (partially superseded by 0010 + 0012)
- `/home/maurice/Projects/gherrink-designspec/docs/adr/0009-figma-plugin-and-source-artifacts.md`
- `/home/maurice/Projects/gherrink-designspec/docs/adr/0010-tree-shaped-component-ir.md`
- `/home/maurice/Projects/gherrink-designspec/docs/adr/0011-variant-tree-diffs.md`
- `/home/maurice/Projects/gherrink-designspec/docs/adr/0012-lean-mdx-output.md`

Existing files to edit / replace:
- `/home/maurice/Projects/gherrink-designspec/README.md` — rewrite (D-02)
- `/home/maurice/Projects/gherrink-designspec/docs/README.md` — extend (D-03)
- `/home/maurice/Projects/gherrink-designspec/docs/examples/component-spec.mdx` — DELETE (D-10)
- `/home/maurice/Projects/gherrink-designspec/docs/examples/designspec.config.ts` — DELETE (D-10)
- `/home/maurice/Projects/gherrink-designspec/packages/figma-plugin/README.md` — expand (D-05)
- `/home/maurice/Projects/gherrink-designspec/packages/cli/README.md` — line ~165 forwarding pointer update (D-10)

Source-of-truth files (referenced, not duplicated):
- `/home/maurice/Projects/gherrink-designspec/packages/cli/README.md` — canonical CLI command/flag/exit-code reference
- `/home/maurice/Projects/gherrink-designspec/packages/cli/src/templates/designspec.config.template.ts` — canonical config shape
- `/home/maurice/Projects/gherrink-designspec/packages/cli/src/templates/AGENT.md.template.ts` — canonical agent brief

Public fixtures providing concrete example MDX:
- `/home/maurice/Projects/gherrink-designspec/packages/mdx/tests/fixtures/mdx/avatar.mdx`
- `/home/maurice/Projects/gherrink-designspec/packages/mdx/tests/fixtures/mdx/single-button.mdx`
- `/home/maurice/Projects/gherrink-designspec/packages/mdx/tests/fixtures/mdx/single-button-without-notes.mdx`
- `/home/maurice/Projects/gherrink-designspec/packages/mdx/tests/fixtures/mdx/distribution-card.mdx`
- `/home/maurice/Projects/gherrink-designspec/packages/mdx/tests/fixtures/mdx/section-dark-cta-card.mdx`
- `/home/maurice/Projects/gherrink-designspec/packages/mdx/tests/fixtures/mdx/header-mobile.mdx`
- `/home/maurice/Projects/gherrink-designspec/packages/mdx/tests/fixtures/mdx/empty-component.mdx`
- Corresponding IR fixtures at `/home/maurice/Projects/gherrink-designspec/packages/mdx/tests/fixtures/ir/*.ts`
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **Public MDX fixtures** at `packages/mdx/tests/fixtures/mdx/*.mdx` (7 files) and `packages/mdx/tests/fixtures/ir/*.ts` (17 files). These are the canonical, version-controlled examples of current MDX output for every supported shape (atomic, composed, with/without notes, geometry variants, multi-axis variants, root-tag-override). They auto-regenerate with emitter changes — use them, don't fabricate.
- **CLI templates** at `packages/cli/src/templates/`:
  - `designspec.config.template.ts` (~92 lines) — canonical config shape with the Phase 8.1 `source:` block and the four-transforms commented-out idiom block.
  - `AGENT.md.template.ts` (~63 lines) — self-contained agent brief.
  - `style-dictionary.config.cjs.template.ts` — scaffolded SD config.
- **Comprehensive CLI README** at `packages/cli/README.md` (177 lines) — fully covers `init` / `pull` / `validate` flags + exit codes. Link from `docs/configuration.md`, don't duplicate.
- **Planning canon ADRs** under `docs/adr/` (0001–0012) — the authoritative source for every contract the docs must reflect. ADR-0008 carries supersession markers pointing at 0010 and 0012; the docs follow those markers, never copy the superseded text.

### Established Patterns
- **MDX output format = lean** (ADR-0012, Phase 8.5): frontmatter is provenance (`designspec.{schemaVersion, generator, source}` + `component.name`), body is the contract. Sections in fixed order with empty-section omission. Schematic root tag overridden to `component.name`.
- **Schematic = tree-walker** (ADR-0010, Phase 8.2): four node kinds (element / text / instance / slot), per-node `style` and `tokens[]`, prop-binding via `attr={propName}`, literal via `attr="value"`. `visible-when={propName}` for BOOLEAN-controlled visibility; `component-name="…"` on instance nodes; `main-component="…"` on swap-target overrides; `characters="…"` on TEXT.
- **Geometry section** (Phase 8.6) captures `radius`, `padding`, `gap`, `borderWidth` (token or literal) and auto-layout shape (flow / sizing / alignment) between Slots and Tokens.
- **Output layout = `.designspec/`** root (`specs/`, `tokens/source/`, `tokens/dist/`, `last-pull.json`, `last-pull.ir.json`, `figma/`) unified by quick-260511-lr3 / quick-260513-kfm. Docs must reflect this layout.
- **Config = TypeScript only** (ADR-0005). `defineConfig` is an identity helper for type inference. No JSON / YAML config formats in v1.

### Integration Points
- Phase 9 does **not** modify package code surfaces — it only touches docs (`docs/**`, `README.md`, package READMEs) and deletes the two legacy `docs/examples/` files. No public-surface drift expected; no changeset required for the docs-only changes (or a `patch` changeset depending on project convention — planner decides).
- The `packages/cli/README.md:165` line that already promises `examples/basic/` needs updating to reflect the deferred worked example.
</code_context>

<specifics>
## Specific Ideas

- **User correction during context capture:** The `sandbox/smoketest/` directory pulls from a real Figma file (`X6wuTjbokuvMkyHJn53kRw`) that is an undisclosed client project. **It must not be republished as a documentation example.** Use only the public test fixtures in `packages/mdx/tests/fixtures/` for concrete MDX examples. The smoketest stays a private dev tool.
- Concrete example MDX must come from **public fixtures only**. Do not copy from `sandbox/smoketest/.designspec/specs/`.
- The four built-in transforms section in `docs/transforms.md` should mirror the commented-out idiom block at `packages/cli/src/templates/designspec.config.template.ts:78-84`.
- "AI-agent-readable specs" is the project's stated core value — the root README's lede should make this visible.
</specifics>

<deferred>
## Deferred Ideas

### Worked example — DEFERRED to a post-v1 follow-up phase
**v1 acceptance criterion #5** ("worked example: Figma change → CLI run → agent prompt → resulting code change") is deferred. Reason: the only available concrete Figma source today (`sandbox/smoketest/`) is a real undisclosed client project. Creating a new public Figma file requires designer time and is a non-trivial scope add for this docs phase.

**Implications for v1 release the planner must surface:**
- v1 ships without acceptance criterion #5 satisfied — `REQUIREMENTS.md` says "All nine [criteria] must be true to ship v1", so either the criterion is formally amended/postponed or v1 release is gated on the follow-up phase.
- Suggested follow-up: a new phase **9.1** (or post-v1-completion phase) that creates the public Figma file + ships `examples/basic/` with committed artifacts + adds the agent-prompt walkthrough README.
- Until then, root `README.md` and `packages/cli/README.md:165` should point readers at `packages/mdx/tests/fixtures/mdx/*.mdx` as the canonical examples of current output.

### Per-package READMEs for `@designspec/core`, `@designspec/mdx`, `@designspec/figma`, `@designspec/style-dictionary`
None of these packages currently has a `README.md`. Adding them is a discoverability win (visible on npm) but is **not** in Phase 9 scope. Track as a v1.x discretionary follow-up. `packages/cli/README.md` and `packages/figma-plugin/README.md` (after Phase 9 expansion) are the only package READMEs Phase 9 touches.

### TSDoc-driven auto-generated reference docs (typedoc or similar)
Surfaced as Alt A in the assumption-analysis for the configuration reference. Not in Phase 9 scope — hand-authored prose only. Reconsider for v1.x.

### Reviewed Todos (not folded)
None — `gsd-sdk query todo.match-phase 9` returned zero matches.
</deferred>
