# Requirements (synthesized from PRDs)

Two source documents classified as PRD:
- `/home/maurice/Projects/gherrink-designspec/docs/prd.md` — formal Product Requirements Document (functional, non-functional, constraints, success metrics, resolved decisions).
- `/home/maurice/Projects/gherrink-designspec/docs/v1-scope.md` — v1 scope-and-acceptance document; reclassified by the doc classifier from DOC → PRD because content is goal/scope/acceptance-driven.

The two PRDs are **complementary, not contradictory** (see INGEST-CONFLICTS.md INFO bucket). prd.md is canonical for the requirements list and resolved-decision contracts; v1-scope.md is canonical for the in/out scope boundary, the v2 candidates list, and the numbered acceptance criteria. Both are preserved verbatim below by source.

---

## REQ-figma-fetch

- source: `docs/prd.md` (Functional Requirements / Must have v1 #1), `docs/v1-scope.md` (Token pipeline / Component pipeline)
- description: Fetch a Figma file by ID using a personal access token via the Figma REST API.
- acceptance: Authenticated REST call against a configured `fileId` returns a typed file response. Auth via `FIGMA_TOKEN` environment variable.
- scope: `@designspec/figma`, REST client, auth.

## REQ-token-extract

- source: `docs/prd.md` (Must have #2), `docs/v1-scope.md` (Token pipeline)
- description: Extract Figma Variables (collections, variables, modes, aliases) and emit a Style Dictionary–compatible source format.
- acceptance: All collections/modes/variables in the Figma file appear in the Token IR; aliases resolve to internal IR IDs; multi-mode tokens (e.g. light/dark) round-trip through SD.
- scope: `@designspec/figma`, Token IR, `@designspec/style-dictionary`.

## REQ-style-dictionary-wrap

- source: `docs/prd.md` (Must have #3, Resolved Decision #3), `docs/v1-scope.md` (Token pipeline)
- description: Wrap Style Dictionary execution as part of the pull command, with a default config that the user can extend.
- acceptance: `designspec init` writes a real `style-dictionary.config.cjs` (CSS custom properties output) to the project root. User owns and edits the file freely thereafter. **No in-package runtime fallback** — if the configured SD config path is missing at pull time, the CLI errors out and points the user at `designspec init`.
- scope: `@designspec/style-dictionary`, `designspec init`.

## REQ-component-extract

- source: `docs/prd.md` (Must have #4), `docs/v1-scope.md` (Component pipeline)
- description: Extract components and component sets, including properties (variant, boolean, instance swap, text, slot) and produce a normalized Component IR.
- acceptance:
  - Variant property definitions feed the `VariantMatrix`; never appear in `Prop[]`.
  - `BOOLEAN`, `TEXT`, `INSTANCE_SWAP` properties become `Prop` entries.
  - `SLOT` properties become `Slot` entries (native Figma Slots only — no heuristic inference).
  - Slot fields populated: `name` (sanitized), `description`, `preferredComponents` (resolved from `preferredValues`), `hasDefaultContent`, `nodeId` (used by `validate`, never serialized by emitters).
  - Figma component description is read verbatim into `Component.description`.
- scope: `@designspec/figma`, Component IR.

## REQ-pipeline-transforms

- source: `docs/prd.md` (Must have #5), `docs/v1-scope.md` (Pipeline / transforms)
- description: Run the IR through a configurable pipeline of transforms: `filter`, `rename`, `groupVariants`, `annotate`.
- acceptance: A `Transform` is `(ir: Ir, ctx: TransformContext) => Ir` (pure, synchronous in v1). Pipeline composition is a plain array of transforms in `designspec.config.ts`. Built-in transforms exported from the core package; users may inline custom transforms.
- scope: `@designspec/core` pipeline runner and transforms.

## REQ-mdx-emit

- source: `docs/prd.md` (Must have #6), `docs/v1-scope.md` (MDX output)
- description: Emit each component as an MDX document with a stable, diff-friendly format.
- acceptance:
  - One file per top-level component (not per variant) at `<componentsOutDir>/<kebab-name>.mdx`.
  - Frontmatter contains structured metadata (name, variants, props, slots, tokens used, source).
  - Body contains the verbatim Figma description plus a generated reference section delimited by `<!-- designspec:reference:start -->` / `<!-- designspec:reference:end -->`. User content outside the delimiters is preserved across regenerations.
  - Output is deterministic: stable key ordering, no timestamps in emitted output (the IR's `source.pulledAt` exists for the change manifest only and is stripped by emitters).
- scope: `@designspec/mdx`.

## REQ-typescript-config

- source: `docs/prd.md` (Must have #7), `docs/v1-scope.md` (Configuration)
- description: Provide a TypeScript-based config file (`designspec.config.ts`) for all configuration.
- acceptance: TypeScript is the only supported config format in v1. Config is type-safe via exported types. `defineConfig` helper provides type inference.
- scope: `@designspec/core` config types, `designspec.config.ts`.

## REQ-cli-commands

- source: `docs/prd.md` (Must have #8, #9), `docs/v1-scope.md` (CLI)
- description: Provide a CLI with at least: `init`, `pull`, `pull tokens`, `pull components`, `validate`. `pull` and its subcommands accept `--dry-run`.
- acceptance:
  - `designspec init` scaffolds default `designspec.config.ts`, `style-dictionary.config.cjs`, and example `AGENT.md`. Refuses to overwrite existing files (warns, exits non-zero).
  - `designspec pull` performs both token and component pulls; failure of one does not silently skip the other (partial-failure semantics).
  - `designspec pull tokens` and `designspec pull components` filter the pipeline.
  - `--dry-run` prints planned actions without writing files.
  - `designspec validate` performs the same Figma fetch as `pull` but writes nothing; reports `Issue` records in text by default and `--json` for machine consumption.
- scope: `designspec` CLI.

## REQ-error-messages

- source: `docs/prd.md` (Must have #10)
- description: Return clear, actionable error messages when extraction fails or the Figma file violates assumptions.
- acceptance: Exit codes are categorized (auth=2, Figma API=3, rate-limit-after-retries=4, config=5, IR/transform=6, emitter=7, generic=1). 429 responses use exponential backoff with jitter, max 3 retries.
- scope: CLI, all packages.

## REQ-validate-hygiene

- source: `docs/prd.md` (Should have v1 #1, Resolved Decision #4), `docs/v1-scope.md` (CLI)
- description: `validate` reports Figma hygiene issues in a structured format. Should-have stretch: configurable per-project naming conventions.
- acceptance: `validate` is a separate command (not bundled into `pull`). Reports `Issue` records — same shape used everywhere a problem is raised. Slot-level issues populate `figmaNodeId` from `Slot.nodeId`; component-level from `Component.source.nodeId`. Pre-built `figmaUrl` deep links included where available.
- scope: `designspec validate`, `@designspec/core` `Issue` shape.

## REQ-change-manifest

- source: `docs/prd.md` (Resolved Decision #6), `docs/v1-scope.md` (Change manifest)
- description: After every successful `pull`, write `.designspec/last-pull.json` summarizing additions, modifications, renames, and removals across components and tokens, plus an `issues` array.
- acceptance:
  - Identity matching uses stable Figma keys (`Component.id`, `TokenVariable.id`) — not `name`. Renames are detected as `{ from, to }` rather than remove+add.
  - Four buckets per category (`components`, `tokens`): `added`, `removed`, `renamed`, `modified` (same id, same name, content hash differs).
  - `issues[]` aggregates `Issue` records from source/transforms/emitters preserving each issue's `source` field.
  - Human-readable summary on stdout; the JSON file is the contract for AI agents to act on.
  - Schema is committed under semver from v1.
- scope: `designspec` CLI, `.designspec/` directory.

## REQ-token-reference-detection

- source: `docs/prd.md` (Resolved Decision #7), `docs/v1-scope.md` (Component pipeline)
- description: Detect token references on fills, strokes, effects, and typography only when Figma's API reports `boundVariables` for the property.
- acceptance: No value-based inference (a raw hex matching a token's value does not produce a reference). Strict matching — no floating-point tolerance. An opt-in `transforms.inferTokens()` is available for users who need to backfill in pre-variable files; not default normalizer behavior.
- scope: `@designspec/figma`, Token IR.

## REQ-non-functional

- source: `docs/prd.md` (Non-Functional Requirements)
- description: Determinism, performance, stability of output format, stability of public APIs, portability, and footprint guarantees.
- acceptance:
  - **Determinism**: two runs against the same Figma file version produce byte-identical output.
  - **Performance**: typical Figma file (≤200 components, ≤500 tokens) completes a full `pull` in under 30 seconds excluding network time.
  - **Stability of output format**: MDX schema is committed to semver; breaking changes require major version bump.
  - **Stability of public APIs**: `SourceAdapter` and `Emitter` interfaces in `@designspec/core` are public from v1 and follow semver.
  - **Portability**: macOS, Linux, Windows. Node.js LTS (20+).
  - **Footprint**: reasonable dependency tree; no native modules unless absolutely required.
- scope: project-wide.

## REQ-constraints

- source: `docs/prd.md` (Constraints)
- description: Project-wide hard constraints.
- acceptance:
  - Figma REST API rate limits handled with backoff on 429.
  - Figma personal access tokens are read from environment variables only — **never written to disk by the tool**.
  - The IR schema and MDX schema must be defined in TypeScript and exported, so users can build tooling on top.
- scope: project-wide.

---

## v1 Acceptance Criteria (from v1-scope.md)

These nine criteria must all be true to ship v1. They are bound to the requirements above.

- source: `docs/v1-scope.md` (Acceptance Criteria for v1)
1. `designspec init && designspec pull` against a prepared example Figma file produces a non-empty `tokens/` Style Dictionary source and at least three component MDX files at the configured paths, with no errors.
2. Re-running `designspec pull` against an unchanged Figma file produces zero file changes (deterministic output — REQ-non-functional / determinism).
3. Modifying a single component variant in Figma and re-running `designspec pull` produces a diff localized to that one component's MDX file, and `.designspec/last-pull.json` lists exactly that component under `components.modified` (REQ-change-manifest).
4. Deleting a component in Figma and re-running `designspec pull` removes its MDX file and lists it under `components.removed`.
5. The example project's documentation includes a worked example: Figma change → CLI run → agent prompt → resulting code change.
6. `designspec validate` against a deliberately broken Figma file produces a structured report listing each issue with severity and location.
7. Test coverage: every public function in IR mappers, transforms, MDX emitter, Style Dictionary emitter has at least one fixture-based test.
8. Documentation covers: install, configure, pull, validate, write transforms, designer guidelines.
9. CI pipeline runs lint, typecheck, and tests on every PR.

---

## Won't-Have / Out of Scope (v1)

Both PRDs agree (no contradictions). Consolidated:

- Page or screen layout extraction.
- Code generation in any target framework.
- Two-way sync.
- Plugin system or third-party transform packages.
- Hosted UI / web dashboard / Figma plugin.
- Real-time webhooks or watch mode.
- Direct integration with specific coding agents (no `apply` command in v1).
- Multi-file Figma projects (Figma teams, libraries spanning multiple files).
- Instance overrides as first-class data (existence recorded; not flattened).
- Animation, prototyping data, interactions.
- JSON or YAML config formats.
- Additional source adapters (Sketch, Penpot, Tokens Studio JSON) — architecture supports them; v1 ships only Figma.
- Additional emitters (JSON, YAML, JSX, framework-specific) — same as above.

## v2 Candidates (do not implement in v1)

- source: `docs/v1-scope.md` (v2 Candidates)
- Page / screen layout extraction.
- Plugin system for third-party transforms.
- Watch mode with file or polling triggers.
- Caching layer to reduce API usage during iteration.
- Figma plugin companion for in-Figma annotation (semantic role, ARIA hints).
- Multi-file project support.
- Direct agent integration (e.g. an `apply` command that drives a coding agent).
- Output formats other than MDX (JSON, YAML, JSX).
- Per-variant slot/prop presence encoded in `VariantMatrix.entries` (machine-checkable). v1 records inconsistencies as human-readable notes only (technical-spec Resolved Question #3).
- Atomic write-and-swap for `pull`. v1 writes directly and relies on Git for recovery (technical-spec Resolved Question #4).
- Async transforms.
- Drift detection on locally-edited generated content.
