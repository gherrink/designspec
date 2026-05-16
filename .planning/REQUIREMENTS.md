# Requirements: designspec

**Defined:** 2026-05-06
**Core Value:** Capture design intent as structured, diff-friendly specs that AI coding agents can act on — and stop one step short of code generation.

## v1 Requirements

Requirements synthesized from `docs/prd.md` (Functional + Non-Functional Requirements + Constraints + Resolved Decisions) and `docs/v1-scope.md` (Token pipeline / Component pipeline / CLI / Configuration / Change manifest sections). IDs are preserved verbatim from `.planning/intel/requirements.md`.

The 9 numbered v1 acceptance criteria from `docs/v1-scope.md` map 1:1 to roadmap phase success criteria — see "v1 Acceptance Criteria" section at the bottom.

### Source

- [x] **REQ-figma-fetch**: Fetch a Figma file by ID using a personal access token via the Figma REST API. Auth via `FIGMA_TOKEN` env var; authenticated REST call against a configured `fileId` returns a typed file response. Scope: `@designspec/figma`, REST client, auth.
- [x] **REQ-token-extract**: Extract Figma Variables (collections, variables, modes, aliases) and emit a Style Dictionary–compatible source format. All collections/modes/variables in the Figma file appear in the Token IR; aliases resolve to internal IR IDs; multi-mode tokens (e.g. light/dark) round-trip through SD. Scope: `@designspec/figma`, Token IR, `@designspec/style-dictionary`.
- [x] **REQ-component-extract**: Extract components and component sets, including properties (variant, boolean, instance swap, text, slot) and produce a normalized Component IR. Variant defs feed the `VariantMatrix`, never `Prop[]`; `BOOLEAN`/`TEXT`/`INSTANCE_SWAP` properties become `Prop` entries; `SLOT` properties become `Slot` entries (native Figma Slots only — no heuristic inference). Slot fields populated: sanitized `name`, `description`, `preferredComponents` (resolved from `preferredValues`), `hasDefaultContent`, `nodeId` (used by `validate`, never serialized by emitters). Figma component description read verbatim into `Component.description`. Scope: `@designspec/figma`, Component IR.
- [x] **REQ-token-reference-detection**: Detect token references on fills, strokes, effects, and typography only when Figma's API reports `boundVariables` for the property. No value-based inference (a raw hex matching a token's value does NOT produce a reference). Strict matching, no floating-point tolerance. An opt-in `transforms.inferTokens()` is available for users who need to backfill in pre-variable files; not default normalizer behavior. Scope: `@designspec/figma`, Token IR.

### Core / Pipeline

- [ ] **REQ-pipeline-transforms**: Run the IR through a configurable pipeline of transforms: `filter`, `rename`, `groupVariants`, `annotate`. A `Transform` is `(ir: Ir, ctx: TransformContext) => Ir` (pure, synchronous in v1). Pipeline composition is a plain array of transforms in `designspec.config.ts`. Built-in transforms exported from core; users may inline custom transforms. Scope: `@designspec/core` pipeline runner and built-ins.
- [ ] **REQ-typescript-config**: Provide a TypeScript-based config file (`designspec.config.ts`) for all configuration. TypeScript is the only supported config format in v1. Config is type-safe via exported types. `defineConfig` helper provides type inference. Scope: `@designspec/core` config types.

### Emitters

- [x] **REQ-mdx-emit**: Emit each component as an MDX document with a stable, diff-friendly format. One file per top-level component (not per variant) at `<componentsOutDir>/<kebab-name>.mdx`. Frontmatter contains structured metadata (name, variants, props, slots, tokens used, source). Body contains the verbatim Figma description plus a generated reference section delimited by `<!-- designspec:reference:start -->` / `<!-- designspec:reference:end -->`. User content outside the delimiters is preserved across regenerations. Output is deterministic: stable key ordering, no timestamps in emitted output (`source.pulledAt` is consumed by the change manifest only and is stripped by emitters). Scope: `@designspec/mdx`.
  - **Schematic grammar superseded by [ADR-0010](../docs/adr/0010-tree-shaped-component-ir.md)** (Phase 08.2): the flat XML schematic with attribute-encoded props is replaced wholesale by the tree-shaped IR + structural emitter. `Component.tree: TreeNode` is REQUIRED; `Component.composition: string[]` is REMOVED (the frontmatter `composition:` array is now derived at emit time by walking the tree and collecting `InstanceNode.componentName` values). Frontmatter shape, Props/Tokens/Source tables, body-section order, and the designspec-reference delimiter (all from ADR-0008) remain unchanged.
- [x] **REQ-style-dictionary-wrap**: Wrap Style Dictionary execution as part of the pull command, with a default config that the user can extend. `designspec init` writes a real `style-dictionary.config.cjs` (CSS custom properties output) to the project root. User owns and edits the file freely thereafter. **No in-package runtime fallback** — if the configured SD config path is missing at pull time, the CLI errors out and points the user at `designspec init`. Scope: `@designspec/style-dictionary`, `designspec init`.

### CLI

- [ ] **REQ-cli-commands**: Provide a CLI with at least: `init`, `pull`, `pull tokens`, `pull components`, `validate`. `pull` and its subcommands accept `--dry-run`. `init` scaffolds default `designspec.config.ts`, `style-dictionary.config.cjs`, and example `AGENT.md`; refuses to overwrite existing files (warns, exits non-zero). `pull` performs both token and component pulls; failure of one does not silently skip the other (partial-failure semantics). `pull tokens` and `pull components` filter the pipeline. `--dry-run` prints planned actions without writing files. `validate` performs the same Figma fetch as `pull` but writes nothing; reports `Issue` records in text by default and `--json` for machine consumption. Scope: `designspec` CLI.
- [ ] **REQ-error-messages**: Return clear, actionable error messages when extraction fails or the Figma file violates assumptions. Exit codes are categorized (auth=2, Figma API=3, rate-limit-after-retries=4, config=5, IR/transform=6, emitter=7, generic=1). 429 responses use exponential backoff with jitter, max 3 retries. Scope: CLI, all packages.
- [ ] **REQ-validate-hygiene**: `validate` reports Figma hygiene issues in a structured format, separate from `pull`. Reports `Issue` records (same shape used everywhere a problem is raised). Slot-level issues populate `figmaNodeId` from `Slot.nodeId`; component-level from `Component.source.nodeId`. Pre-built `figmaUrl` deep links included where available. Stretch: configurable per-project naming conventions. Scope: `designspec validate`, `@designspec/core` `Issue` shape.
- [ ] **REQ-change-manifest**: After every successful `pull`, write `.designspec/last-pull.json` summarizing additions, modifications, renames, and removals across components and tokens, plus an `issues` array. Identity matching uses stable Figma keys (`Component.id`, `TokenVariable.id`) — not `name`. Renames detected as `{ from, to }` rather than remove+add. Four buckets per category (`components`, `tokens`): `added`, `removed`, `renamed`, `modified` (same id, same name, content hash differs). `issues[]` aggregates `Issue` records from source/transforms/emitters preserving each issue's `source` field. Human-readable summary on stdout; the JSON file is the contract for AI agents to act on. Schema committed under semver from v1. Scope: `designspec` CLI, `.designspec/` directory.

### Non-Functional

- [x] **REQ-non-functional**: Determinism, performance, stability of output format, stability of public APIs, portability, and footprint guarantees. (1) Two runs against the same Figma file version produce byte-identical output. (2) Typical Figma file (≤200 components, ≤500 tokens) completes a full `pull` in under 30 seconds excluding network time. (3) MDX schema committed to semver; breaking changes require major version bump. (4) `SourceAdapter` and `Emitter` interfaces in `@designspec/core` are public from v1 and follow semver. (5) Portability: macOS, Linux, Windows; Node.js LTS (20+). (6) Footprint: reasonable dependency tree; no native modules unless absolutely required. Scope: project-wide.
- [ ] **REQ-constraints**: Project-wide hard constraints. (1) Figma REST API rate limits handled with backoff on 429. (2) Figma personal access tokens read from environment variables only — **never written to disk by the tool**. (3) IR schema and MDX schema must be defined in TypeScript and exported, so users can build tooling on top. Scope: project-wide.

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap. From `docs/v1-scope.md` "v2 Candidates":

### Source / Pipeline / Output

- **V2-page-layout-extraction**: Page or screen layout extraction.
- **V2-plugin-system**: Plugin system for third-party transforms.
- **V2-watch-mode**: Watch mode with file or polling triggers.
- **V2-figma-companion-plugin**: Figma plugin companion for in-Figma annotation (semantic role, ARIA hints).
- **V2-multi-file-projects**: Multi-file Figma project support (Figma teams, libraries spanning multiple files).
- **V2-agent-apply-command**: Direct agent integration (e.g. an `apply` command that drives a coding agent).
- **V2-additional-output-formats**: Output formats other than MDX (JSON, YAML, JSX, framework-specific).
- **V2-async-transforms**: Async transforms.
- **V2-drift-detection**: Drift detection on locally-edited generated content.

### Schema / Behavior refinements

- **V2-variant-presence-encoding**: Per-variant slot/prop presence encoded in `VariantMatrix.entries` (machine-checkable). v1 records inconsistencies as human-readable notes only (technical-spec Resolved Question #3).
- **V2-atomic-write-swap**: Atomic write-and-swap for `pull`. v1 writes directly and relies on Git for recovery (technical-spec Resolved Question #4).
- **V2-independent-versioning**: Independent versioning of the five published packages. v1 is synchronized.

## Out of Scope

Explicitly excluded from v1 *and* v2. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Code generation in any target framework | Vision principle: specs describe intent, not implementation. The unique value of `designspec` is stopping one step before code. Tools like Locofy / Anima / Figma Code Connect already occupy this space, and the failure narrative explicitly calls out becoming indistinguishable from them. |
| Two-way synchronization (code → Figma) | ADR-0003 LOCKED. Design is the source of truth; sync is one-way. Two-way sync was rejected as an explicit non-goal. |
| Reproducing page or screen layouts | Vision-level non-goal. v1 specs are component-level; layout extraction is a v2 candidate at most. |
| Replacing design system documentation tools (Storybook / Zeroheight / Supernova) | Vision-level non-goal. `designspec` produces specs for agents, not human-browsable documentation. |
| Real-time webhooks, hosted services, web dashboard | Vision-level non-goal. `designspec` is a CLI invoked by a developer or CI job. |
| Animation, prototyping data, interactions | v1-scope.md "Won't have". Out of scope for the spec format. |
| Instance overrides as first-class data | v1-scope.md "Won't have". Existence is recorded; values are not flattened. |
| JSON / YAML config formats | ADR-0005 LOCKED — TypeScript only in v1; `designspec.config.js` / `.mjs` may be added trivially later if requested. |
| Plugin system / DI container / lifecycle hooks | ADR-0004 LOCKED — composable functions, not plugins. Mental model fits in one page. v2 candidate at most. |
| Additional source adapters in v1 (Sketch, Penpot, Tokens Studio JSON) | Architecture supports them; v1 ships only Figma. Adding them is an additive change, not a redesign. |
| Additional emitters in v1 (JSON, YAML, JSX, framework-specific) | Same as above — architecture supports them; v1 ships only MDX + Style Dictionary. |
| Multi-file Figma projects in v1 | v1 covers single-file projects; multi-file is a v2 candidate. |
| Direct agent integration / `apply` command in v1 | v1 ships specs and a change manifest; agents are downstream consumers. v2 candidate. |

## Traceability

Every v1 requirement maps to exactly one phase. Phase derivation follows the backlog dependency graph (epics A–H) from `docs/backlog.md`.

| Requirement | Phase | Status |
|-------------|-------|--------|
| REQ-non-functional (CI / portability / determinism gates) | Phase 1 | Pending |
| REQ-constraints (env-var-only token, exported TS schemas) | Phase 2 | Pending |
| REQ-typescript-config | Phase 2 | Pending |
| REQ-pipeline-transforms | Phase 3 | Pending |
| REQ-figma-fetch | Phase 4 | Complete |
| REQ-token-extract | Phase 4 | Complete |
| REQ-component-extract | Phase 4 | Complete |
| REQ-token-reference-detection | Phase 4 | Complete |
| REQ-mdx-emit | Phase 5 | Complete |
| REQ-style-dictionary-wrap | Phase 6 | Complete |
| REQ-cli-commands | Phase 7 | Pending |
| REQ-error-messages | Phase 7 | Pending |
| REQ-validate-hygiene | Phase 7 | Pending |
| REQ-change-manifest | Phase 7 | Pending |

**Coverage:**
- v1 requirements: 13 total
- Mapped to phases: 13
- Unmapped: 0 ✓

REQ-non-functional and REQ-constraints are project-wide; they're anchored to the phase that first establishes the relevant guarantee (CI/portability for REQ-non-functional → Phase 1; env-var-only token reading and exported TS schemas for REQ-constraints → Phase 2 where types and exports land). Both are *also* verified continuously throughout subsequent phases — every phase's DoD includes "tests pass on Node 20 + Node 22, output is deterministic where applicable" — but the requirement is *delivered* once.

Phase 8 (Documentation & examples) carries v1 acceptance criterion #5 (worked example) and #8 (documentation coverage); it does not introduce new functional requirements.

## v1 Acceptance Criteria

Verbatim from `docs/v1-scope.md` "Acceptance Criteria for v1". All nine must be true to ship v1. Each maps to one or more roadmap phase success criteria — see ROADMAP.md for the per-phase mapping.

1. `designspec init && designspec pull` against a prepared example Figma file produces a non-empty `tokens/` Style Dictionary source and at least three component MDX files at the configured paths, with no errors. → Phase 7 (CLI integration end-to-end).
2. Re-running `designspec pull` against an unchanged Figma file produces zero file changes (deterministic output — REQ-non-functional / determinism). → Phase 7 (composite verification of Phases 5+6+7).
3. Modifying a single component variant in Figma and re-running `designspec pull` produces a diff localized to that one component's MDX file, and `.designspec/last-pull.json` lists exactly that component under `components.modified`. → Phase 7 (REQ-change-manifest).
4. Deleting a component in Figma and re-running `designspec pull` removes its MDX file and lists it under `components.removed`. → Phase 7 (REQ-change-manifest, REQ-mdx-emit cleanup).
5. The example project's documentation includes a worked example: Figma change → CLI run → agent prompt → resulting code change. → Phase 8.
6. `designspec validate` against a deliberately broken Figma file produces a structured report listing each issue with severity and location. → Phase 7 (REQ-validate-hygiene).
7. Test coverage: every public function in IR mappers, transforms, MDX emitter, Style Dictionary emitter has at least one fixture-based test. → Distributed across Phases 2–6 per backlog DoD ("Unit tests cover the new behavior").
8. Documentation covers: install, configure, pull, validate, write transforms, designer guidelines. → Phase 8.
9. CI pipeline runs lint, typecheck, and tests on every PR. → Phase 1.

---
*Requirements defined: 2026-05-06*
*Last updated: 2026-05-06 after initial roadmap synthesis from `.planning/intel/` (14-doc ingest).*
