# Roadmap: designspec

## Overview

The journey from empty repository to a v1 release of `designspec` runs through eight phases that mirror the backlog epic catalog (A–H) in `docs/backlog.md` exactly. The dependency graph in that catalog is topologically ordered: scaffolding (Epic A) and core IR + interfaces (Epic B) block everything; the pipeline (Epic C) sits on top of B; the three adapter packages — Figma source (D), MDX emitter (E), and Style Dictionary emitter (F) — fan out in parallel after B+C; the CLI (G) integrates them; documentation and the worked example (H) close v1.

Each phase delivers one coherent, semver-committed artifact (a package, an interface surface, or a CLI capability) and ships its own tests so the v1 acceptance criterion #7 ("every public function … has at least one fixture-based test") accrues incrementally rather than being deferred to the end. The 9 numbered v1 acceptance criteria from `docs/v1-scope.md` map onto the phase success criteria below; criteria 1–4 and 6 cluster on Phase 7 (CLI integration is what proves end-to-end behavior), criterion 9 lands in Phase 1, and criteria 5 and 8 close out in Phase 8.

## Phases

**Phase Numbering:**
- Integer phases (1–8): Planned milestone work, derived 1:1 from backlog epics A–H.
- Decimal phases (e.g., 4.1): Reserved for urgent insertions after planning.

- [x] **Phase 1: Repo scaffolding** — pnpm workspace, root tsconfig, antfu ESLint, CI on Node 20+22, changesets, foundational docs (Epic A). (completed 2026-05-06)
- [x] **Phase 2: Core IR & interfaces** — IR types, Zod schemas, IR helpers, `SourceAdapter`/`Emitter`/`Logger`/`Issue` types, config types, `defineConfig` (Epic B). (completed 2026-05-06)
- [x] **Phase 3: Pipeline & built-in transforms** — Transform interface, pipeline runner, `filter`, `rename`, `groupVariants`, `annotate` (Epic C). (completed 2026-05-07)
- [x] **Phase 4: Figma source adapter** — REST client, fetch endpoints, retry/backoff, Variables → Token IR, component traversal, slot/property/token-reference extraction, `figmaSource()` factory (Epic D). (completed 2026-05-08)
- [x] **Phase 5: MDX emitter** — frontmatter serializer, body serializer with delimited generated section, file writer, removed-component cleanup, `mdxEmitter()` factory (Epic E). (completed 2026-05-08)
- [x] **Phase 6: Style Dictionary emitter** — Token IR → SD source, `defaultSdConfig`, SD invocation wrapper, `styleDictionaryEmitter()` factory (Epic F). (completed 2026-05-09)
- [x] **Phase 7: CLI integration** — package wiring & subpath re-exports, config loader, commander entry, `init`, `pull` with partial-failure semantics, `validate` with `--json`, output formatting, exit codes, change manifest with id-based identity matching (Epic G). (completed 2026-05-10)
- [x] **Phase 8: Rewrite MDX emitter for new spec format** — XML-shaped schematic, new frontmatter, ordered body sections, scope contract (ADR-0008). (completed 2026-05-11)
- [x] **Phase 8.1: Figma plugin & on-disk source artifacts** *(INSERTED)* — ship `@designspec/figma-plugin` (sixth package), add `file.json`/`variables.json`/`source.meta.json` artifact model to `@designspec/figma` with explicit per-artifact source resolution, extend `init` flow; amends v1-scope (ADR-0009). (completed 2026-05-13)
- [x] **Phase 8.2: Tree-shaped component IR & structural emitter rewrite** *(INSERTED)* — replace flat schematic with `tree: TreeNode` on `Component`; rewrite `packages/mdx/src/body/schematic.ts` as a tree walker; add normalizer collapse rules; attach token refs to nodes; supersedes ADR-0008 schematic grammar (ADR-0010). (completed 2026-05-14)
- [x] **Phase 8.3: Instance & layer bindings — close the `componentPropertyReferences` loop** *(INSERTED)* — close seven related extractor gaps in `@designspec/figma` + `@designspec/mdx`: (A) pull `componentPropertyDefinitions` from the parent COMPONENT_SET so variant components surface their TEXT/BOOLEAN/INSTANCE_SWAP props; (B) populate `InstanceNode.overrides` from `componentProperties` (verbose — all VARIANT/TEXT/BOOLEAN/INSTANCE_SWAP, booleans as `"true"`/`"false"` literals, INSTANCE_SWAP resolved to readable path); (C) drop resolved `tokens` from instance tags in the parent schematic; (D) index `componentKeyToName` by node id too so in-file INSTANCEs resolve to their actual component name (`icon/chevron-right`, not the layer name); (E) add `NodeBase.visibleBoundProp?: string` and extract from `componentPropertyReferences.visible` → `visible-when="…"` attr; (F) extract `componentPropertyReferences.mainComponent` → `InstanceNode.boundProp` → `main-component={…}` attr; (G) close the Phase 8.2 deferral at `tree.ts:224-227` — extract `componentPropertyReferences.characters` → `TextNode.boundProp` → `characters={…}` attr. Schematic attr naming uses Figma source terminology (kebab-cased), literals as `attr="value"`, prop bindings as `attr={propName}`.
- [x] **Phase 8.4: Instance-resolution divergences — close Phase 08.3 human-verify deferred items** *(INSERTED)* — close the three divergences identified at Phase 08.3's `checkpoint:human-verify`: (D8.4-01) parent-COMPONENT_SET name resolution for variant-child INSTANCE references — when `components[id].componentSetId !== undefined`, prefer `componentSets[setId].name` over the variant cell name so `<Button>` resolves to `"Button"`, not `"variant=primary, size=s, state=default"`; (D8.4-02) conditional override suppression — in `renderInstanceOverrideAttrs`, when both `<base>` (BOOLEAN, `"false"`) AND `<base>-instance` (INSTANCE_SWAP) are present, suppress the `<base>-instance` entry (the icon is hidden — its swap target is irrelevant noise); (D8.4-03) `extractProps` projects `defaultValue` on INSTANCE_SWAP kinds via the same `componentKeyToName` / `componentId → name` lookup the schematic uses, restoring `default: icon/chevron-right` on the props-table rows. No IR shape change; touches existing producer + emitter call-sites only. Bundled with the Phase 08.3 MINOR changeset family. (completed 2026-05-16)
- [x] **Phase 8.5: Lean MDX output — frontmatter as provenance, body as contract (ADR-0012)** *(INSERTED)* — eliminate the ~80% frontmatter/body duplication in the post-08.4 output. Frontmatter shrinks to `designspec.{schemaVersion, generator, source}` + `component.name`; body becomes the single contract (Schematic → Variants → Props → Tokens, empty sections omitted). Tokens-section *no-info axis suppression* (D8.5-03): an axis carrying zero token differentiation is omitted from the hierarchy and noted once. Schematic root-tag fix substitutes the component name when the Figma node name equals a variant-axis name — affects **27 of 75 smoketest fixtures** (pre-flight 2026-05-16: `variant` ×9, `state` ×4, `size` ×4, `trend` ×3, `mode` ×2, `delta` ×2, `color` ×1, `action` ×1, `sidebar-state` ×1; D8.5-05). Flat tokens grouping for variant-less components (D8.5-06; drops the brittle Typography/Other split). Strip `#nodeId` from body prop names (D8.5-07). Drop the `allowedComponents` Props-table column in favour of sub-bullet emission (D8.5-08). Test-only round-trip parser helper (vitest, not exported) proves no info loss vs. dropped frontmatter blocks. Touches `packages/mdx` only. Target budgets: `button.mdx` 414 → ≤ 95; `section-dark-cta-card.mdx` 75 → ≤ 45.
- [x] **Phase 8.6: Capture geometry properties (radius, padding, gap, border-width) and auto-layout shape in IR and MDX emitter** *(INSERTED)* — add `borderWidth?: TokenOrLiteral` as 8th `NodeStyle` key; extractor 8-field producer in `walkNode` with flat / per-edge-uniformity / 2D-vector resolvers; meaning filter `borderWidth` branch (literal-0 dropped, designer-intent literals preserved); MDX `renderGeometryBlock` projection (single-axis table or multi-axis per-cell fallback); `## Geometry` section wired between Slots and Tokens; ADR-0010 D-20 amendment. (completed 2026-05-19)
- [x] **Phase 9: Documentation & worked example** — README quickstart, MDX format reference, configuration reference, designer guidelines, end-to-end example at `examples/basic` (Epic H). (completed 2026-05-19)

## Phase Details

### Phase 1: Repo scaffolding
**Goal**: A working pnpm workspace with the five package directories in place, lint/typecheck/tests running locally and in CI on Node 20 + 22, changesets configured for synchronized releases, and the legal/foundational documents committed.
**Depends on**: Nothing (first phase).
**Requirements**: REQ-non-functional (the CI / portability / determinism *gates*; the runtime guarantees accrue across later phases).
**Success Criteria** (what must be TRUE):
  1. `pnpm install` from a clean checkout succeeds; `pnpm lint`, `pnpm typecheck`, and `pnpm test` all run (and pass trivially on empty packages) on macOS, Linux, and Windows on Node 20 and Node 22 (v1 acceptance criterion #9: "CI pipeline runs lint, typecheck, and tests on every PR").
  2. The five package directories exist with valid `package.json` files (`@designspec/core`, `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary`, `designspec`); the dependency direction matches ADR-0007 (zero internal deps for `core`; adapters depend on `core` as regular `dependencies`; CLI lists all four `@designspec/*` packages) and `tsup` produces ESM + CJS + `.d.ts` for each on `pnpm build`.
  3. `LICENSE` (MIT, per ADR-0006), top-level `README.md`, `CONTRIBUTING.md`, and `CODE_OF_CONDUCT.md` are committed; changesets is initialized in fixed-versioning mode so all five packages release together (per ADR-0007 synchronized-releases requirement).
  4. The `@antfu/eslint-config` flat config governs both lint and formatting (no separate Prettier); a documented note in the repo records that Biome is a future revisit candidate.
**Plans**: 8 plans
- [x] 09-01-PLAN.md — Wave 1: docs/mdx-format.md (D-06..D-10) — success criterion #3.
- [x] 09-02-PLAN.md — Wave 1: docs/configuration.md (D-11..D-12) — success criterion #4.
- [x] 09-03-PLAN.md — Wave 1: docs/designer-guidelines.md (D-13..D-14).
- [x] 09-04-PLAN.md — Wave 1: docs/transforms.md (D-15..D-17).
- [x] 09-05-PLAN.md — Wave 1: packages/figma-plugin/README.md expansion (D-05).
- [x] 09-06-PLAN.md — Wave 1: delete legacy docs/examples/ + cli/README forwarding-pointer surgical edit (D-10).
- [x] 09-07-PLAN.md — Wave 2: root README.md rewrite (D-02, D-19).
- [x] 09-08-PLAN.md — Wave 2: docs/README.md extension (D-03) + canonical Deferred record (D-18, v1 criterion #5 deferral).

### Phase 2: Core IR & interfaces
**Goal**: `@designspec/core` exposes the Intermediate Representation, the adapter/emitter contracts, the Issue/Logger types, and the config surface — everything downstream packages need to compile against.
**Depends on**: Phase 1.
**Requirements**: REQ-typescript-config, REQ-constraints (the part that mandates "IR schema and MDX schema must be defined in TypeScript and exported, so users can build tooling on top" — this phase delivers the IR + config exports; the MDX schema export lands in Phase 5).
**Success Criteria** (what must be TRUE):
  1. `@designspec/core` exports the Token IR (`TokenCollection`, `TokenMode`, `TokenVariable`, `TokenValue` literal/alias union) and the Component IR (`Component`, `Prop` discriminated union over boolean/text/instanceSwap, `Slot` with optional `nodeId`, `TokenReference`, `VariantMatrix`) — all defined in TypeScript per CON-ir-shape and validated at runtime by `validateIr` (Zod-backed).
  2. `@designspec/core` exports `SourceAdapter`, `Emitter`, `Logger`, `Issue`, `IssueLocation` per CON-source-emitter-interfaces and CON-issue-shape; the surface is committed under semver from v1 (ADR-0007).
  3. `@designspec/core` exports `defineConfig` (identity helper for type inference, per ADR-0005) and the `Config`/`ResolvedConfig` types, plus a Zod-backed `validateConfig`.
  4. IR helpers `findComponent`, `findToken`, `mapComponents`, `mapTokens` are exported and unit-tested against fixtures (counts toward v1 acceptance criterion #7).
**Plans:** 7 plans
- [x] 02-01-PLAN.md — Wave 0: install Zod ^4.4.0 peerDep + scaffold fixtures + Equals helper
- [x] 02-02-PLAN.md — Wave 1: ship the IR types (10 roots; mandatory D2-23/D2-24 doc-comments; zero runtime imports)
- [x] 02-03-PLAN.md — Wave 2: ship interface contracts (4 + barrel), Pipeline types, Config/ResolvedConfig + defineConfig
- [x] 02-04-PLAN.md — Wave 2 (TDD): IR Zod schemas + validateIr + IR helpers (Patterns 1-5)
- [x] 02-05-PLAN.md — Wave 3 (TDD): ConfigSchema + validateConfig + interface-side unit tests
- [x] 02-06-PLAN.md — Wave 4: public-surface barrel + drift tests + delete legacy smoke
- [x] 02-07-PLAN.md — Wave 5: bundled minor changeset (0.0.0 -> 0.1.0 across all five packages)

### Phase 3: Pipeline & built-in transforms
**Goal**: `@designspec/core` runs an ordered, synchronous pipeline of pure `(ir, ctx) => ir` transforms and ships the four built-ins called out in ADR-0004.
**Depends on**: Phase 2.
**Requirements**: REQ-pipeline-transforms.
**Success Criteria** (what must be TRUE):
  1. The pipeline runner accepts `Transform[]` from a `ResolvedConfig`, threads a `TransformContext` (with `report` stamping `source: 'transform'` on issues), and returns the transformed IR; transforms are pure and synchronous in v1 per ADR-0004 / CON-transform-contract.
  2. Built-in `filter({ components?, tokens? })` accepts predicates and removes non-matching IR entries; built-in `rename({ components?, tokens? })` updates names and any IR-internal references that pointed to those names.
  3. Built-in `groupVariants(opts)` collapses Figma variant components into a single parametric `Component` with a populated `VariantMatrix` (also part of the default normalizer); built-in `annotate({ components: Record<string, { description?, slotHints? }> })` augments components by name.
  4. Each built-in has at least one fixture-based unit test covering both happy path and at least one edge case (counts toward v1 acceptance criterion #7).
**Plans:** 7/7 plans complete
- [x] 03-01-PLAN.md — Wave 1 (TDD): runPipeline runner + 9 acceptance tests; owns report-stamp + no try/catch
- [x] 03-02-PLAN.md — Wave 1: test infrastructure — loose-variants fixture, single-button extension (IconStar/IconArrow appended), tests/_helpers.ts (makeTransformCtx)
- [x] 03-03-PLAN.md — Wave 2 (TDD): filter transform — predicate-based inclusion + dangling-reference cleanup + alias-warn
- [x] 03-04-PLAN.md — Wave 2 (TDD): rename transform — name mappers + IR-internal ref updates; alias.ref untouched; collision warns
- [x] 03-05-PLAN.md — Wave 2 (TDD): groupVariants transform + groupVariantsHelper public re-export (Phase 4 contract)
- [x] 03-06-PLAN.md — Wave 2 (TDD): annotate transform — description override + slotHints → notes; dedup; unmatched-key info
- [x] 03-07-PLAN.md — Wave 3: barrels (transforms/index.ts NEW, pipeline/index.ts MODIFY, src/index.ts MODIFY) + public-surface drift test (22→25) + bundled changeset (0.1.0→0.2.0)

### Phase 4: Figma source adapter
**Goal**: `@designspec/figma` produces a complete IR — Token side from the Variables API, Component side from the document tree — for a real Figma file.
**Depends on**: Phase 3 (uses the IR shape, the Issue/report channel, and the default-normalizer transforms from `core`).
**Requirements**: REQ-figma-fetch, REQ-token-extract, REQ-component-extract, REQ-token-reference-detection.
**Success Criteria** (what must be TRUE):
  1. The adapter authenticates via `FIGMA_TOKEN` (env var only — never written to disk per REQ-constraints), fetches the configured `fileId` plus `GET /v1/files/:file_key/variables/local`, and handles 429 with exponential backoff + jitter up to 3 retries (CON-error-handling).
  2. Variables map to Token IR: every collection/mode/variable in the Figma file appears in the Token IR; aliases resolve to internal IR IDs; multi-mode tokens (e.g. light/dark) round-trip through to a downstream consumer (verified end-to-end once SD emitter ships in Phase 6).
  3. Components map to Component IR per CON-component-pipeline: `VARIANT` properties feed `VariantMatrix` (never `Prop[]`); `BOOLEAN`/`TEXT`/`INSTANCE_SWAP` become `Prop` entries; `SLOT` properties become `Slot` entries (native Figma Slots only — no heuristic inference per technical-spec Resolved Question #1); slot fields populated as specified (sanitized `name`, `description`, `preferredComponents` resolved from `preferredValues`, `hasDefaultContent`, `nodeId`); `Component.description` is read verbatim from Figma.
  4. Token references are detected on fills/strokes/effects/typography only when Figma's API reports `boundVariables` (per technical-spec Resolved Question #2 / PRD Resolved Decision #7) — no value-based inference, no floating-point tolerance; the opt-in `transforms.inferTokens()` is exported for users who need to backfill in pre-variable files.
  5. `figmaSource(opts) => SourceAdapter` factory is exported; unit tests cover normalizers and fixture-based component traversal scenarios (counts toward v1 acceptance criterion #7); no live Figma calls in CI per CON-testing-strategy.
**Plans:** 10/10 plans complete
- [x] 04-01-PLAN.md — Wave 0: test infrastructure, fixtures, helpers, package.json scripts patch
- [x] 04-02-PLAN.md — Wave 1 (TDD): retry helper + FigmaApiError + client types
- [x] 04-03-PLAN.md — Wave 2 (TDD): FigmaClient class with X-Figma-Token auth
- [x] 04-04-PLAN.md — Wave 2 (TDD): normalizeTokens (Variables → Token IR + two-pass alias resolution)
- [x] 04-05-PLAN.md — Wave 2 (TDD): document-tree extractor + names utilities
- [x] 04-06-PLAN.md — Wave 2 (TDD): extractProps + extractSlots
- [x] 04-07-PLAN.md — Wave 2 (TDD): extractTokenRefs + inferTokens transform
- [x] 04-08-PLAN.md — Wave 3 (TDD): normalizeComponent (composes Wave 2 outputs)
- [x] 04-09-PLAN.md — Wave 4: defaultNormalizer + figmaSource() factory + live test
- [x] 04-10-PLAN.md — Wave 5: public surface barrel + drift test + bundled changeset

### Phase 5: MDX emitter
**Goal**: `@designspec/mdx` writes one MDX file per top-level component, in a stable diff-friendly shape, preserving any user-authored content outside the delimited generated region.
**Depends on**: Phase 3 (uses the IR shape from `core`; can develop in parallel with Phase 4 against fixtures).
**Requirements**: REQ-mdx-emit.
**Success Criteria** (what must be TRUE):
  1. The emitter writes `<componentsOutDir>/<kebab-name>.mdx` per top-level component (not per variant) with frontmatter (`designspec.schemaVersion`, `designspec.source`, `component.name|variants|props|slots|tokensUsed`) per CON-mdx-output-format.
  2. The body contains the verbatim Figma description, then a `## Reference` section delimited by `<!-- designspec:reference:start -->` / `<!-- designspec:reference:end -->` containing variants/props/slots/tokens tables, then a `## Notes` section (inside the delimited region) listing each `Component.notes` entry as a bullet — emitted only when notes is non-empty.
  3. **Determinism is observable**: two runs against the same IR produce byte-identical output (CON-mdx-stability-rules — keys sorted alphabetically except for the explicit ordering, arrays sorted by `name` where applicable, variant value order preserved from Figma, no timestamps, `source.pulledAt` stripped before writing, `Slot.nodeId` never serialized).
  4. **Round-trip preservation**: when a user has edited content outside the delimiters in an existing MDX file, the emitter overwrites only the delimited region and preserves the user's edits intact.
  5. The emitter exposes a cleanup capability so removed components result in deletion of their MDX files; `mdxEmitter(opts) => Emitter` factory is exported; snapshot tests live alongside fixtures (counts toward v1 acceptance criterion #7).
**Plans:** 6 plans
- [x] 05-01-PLAN.md — Wave 0: yaml dep + test script + silentLogger + 7 IR fixtures + smoke-test bridge
- [x] 05-02-PLAN.md — Wave 1 (TDD): stripForEmit + keyOrderComparator + serializeFrontmatter (T-5-01 mitigated structurally)
- [x] 05-03-PLAN.md — Wave 2 (TDD): table renderers + spliceReference + composeBody (T-5-02 + 4 D5-08 edge cases)
- [x] 05-04-PLAN.md — Wave 3 (TDD): toKebabCase + renderComponent + 3 committed .mdx snapshot fixtures (T-5-03)
- [x] 05-05-PLAN.md — Wave 4: writer/write + writer/cleanup + mdxEmitter() factory + dryrun/roundtrip/determinism integration tests
- [x] 05-06-PLAN.md — Wave 5: src/index.ts barrel rewrite + public-surface drift test + bundled minor changeset (0.3.0 -> 0.4.0)
**UI hint**: yes

### Phase 6: Style Dictionary emitter
**Goal**: `@designspec/style-dictionary` consumes the Token IR, writes SD-compatible source JSON, and invokes Style Dictionary against the user's on-disk SD config — with no runtime fallback.
**Depends on**: Phase 3 (uses Token IR shape from `core`; can develop in parallel with Phase 4 against fixtures).
**Requirements**: REQ-style-dictionary-wrap.
**Success Criteria** (what must be TRUE):
  1. The emitter maps filtered Token IR to SD source JSON (one file per collection, mode handling per SD's documented patterns) and invokes Style Dictionary programmatically against the user's SD config (per CON-token-pipeline / ADR-0001).
  2. **No in-package runtime fallback**: when the configured SD config path is missing at emit time, the emitter raises a clear error pointing the user at `designspec init` (the `designspec init` command itself lands in Phase 7 — Phase 6 verifies the error path with a fixture in which the path is absent).
  3. `defaultSdConfig` is exported as a real CommonJS configuration object (CSS custom properties output) that Phase 7's `init` can scaffold; `styleDictionaryEmitter(opts) => Emitter` factory is exported; multi-mode tokens (e.g. light/dark) from a fixture round-trip through SD with the default config (counts toward v1 acceptance criterion #7 and verifies REQ-token-extract end-to-end).
**Plans:** 1/7 plans executed
- [x] 06-01-PLAN.md — Wave 0: install style-dictionary@^5.4.0, scaffold fixtures + helpers + scripts.test
- [x] 06-02-PLAN.md — Wave 1 (TDD): stripForEmit pre-pass (drops source.* fields, sorts collections/variables/modes)
- [x] 06-03-PLAN.md — Wave 1 (TDD): sanitizeName + detectCollectionCollisions + layoutFor (filename derivation)
- [x] 06-04-PLAN.md — Wave 1 (TDD): mapTokens — Token IR → DTCG envelope, alias resolution, orphan handling
- [x] 06-05-PLAN.md — Wave 1 (TDD): SdConfigMissingError + resolveConfig with createRequire .cjs loader
- [x] 06-06-PLAN.md — Wave 2: invokeStyleDictionary (function-local dyn-import + array-of-configs) + defaultSdConfig + emitter factory + dryrun/cleanup/determinism integration tests
- [x] 06-07-PLAN.md — Wave 3: public-surface barrel + drift test + round-trip integration test (ROADMAP #3) + bundled minor changeset (0.4.0 → 0.5.0)

### Phase 7: CLI integration
**Goal**: The `designspec` CLI orchestrates source + pipeline + emitters end-to-end, providing the user-facing `init`, `pull` (with `--dry-run`, partial-failure semantics, and the change manifest), and `validate` (with `--json`) commands. This is where v1 acceptance criteria 1–4 and 6 are observable.
**Depends on**: Phases 4, 5, 6 (the CLI integrates at least one source adapter and both emitters).
**Requirements**: REQ-cli-commands, REQ-error-messages, REQ-validate-hygiene, REQ-change-manifest.
**Success Criteria** (what must be TRUE):
  1. **End-to-end happy path** (v1 acceptance criterion #1): on a prepared example Figma file, `designspec init && designspec pull` produces a non-empty `tokens/` Style Dictionary source and at least three component MDX files at the configured paths, with no errors. `init` writes `designspec.config.ts`, `style-dictionary.config.cjs` (using `defaultSdConfig` from `@designspec/style-dictionary`), and an example `AGENT.md` — and refuses to overwrite existing files (warns, exits non-zero).
  2. **Determinism** (v1 acceptance criterion #2): re-running `designspec pull` against an unchanged Figma file produces zero file changes (verifies REQ-non-functional/determinism end-to-end across MDX + SD output, and confirms `source.pulledAt` is stripped from emitted output).
  3. **Localized diff + change manifest accuracy** (v1 acceptance criterion #3): modifying a single component variant in Figma and re-running `pull` produces a diff localized to that one component's MDX file, and `.designspec/last-pull.json` lists exactly that component under `components.modified` — identity matched by stable Figma `Component.id`, not by name (per CON-change-manifest-schema / PRD Resolved Decision #6).
  4. **Removal flow** (v1 acceptance criterion #4): deleting a component in Figma and re-running `pull` removes its MDX file and lists it under `components.removed`.
  5. **Validate command** (v1 acceptance criterion #6): `designspec validate` against a deliberately broken Figma file produces a structured report listing each issue with severity and location; default text output renders one issue per line prefixed by severity and ending with a `figmaUrl` deep link when available; `--json` emits `{ issues: Issue[] }` (CON-issue-shape, REQ-validate-hygiene). `validate` writes nothing.
  6. **Failure semantics, exit codes, partial failure**: `pull` runs both token and component flows; failure of one does not silently skip the other (REQ-cli-commands partial-failure); exit codes are categorized per CON-error-handling (auth=2, Figma API=3, rate-limit-after-retries=4, config=5, IR/transform=6, emitter=7, generic=1); the change-manifest schema is committed under semver from v1 (CON-change-manifest-schema).
**Plans:** 8/8 plans complete
- [x] 07-01-PLAN.md — Wave 0: package scaffold (commander v14 + jiti v2 + chalk v5 + ora v9), error/exit-code primitives (mapErrorToExitCode + ConfigNotFound/Load/ValidationError), main(argv) stub + runCli/silentLogger helpers + public-surface drift test (D7-30)
- [x] 07-02-PLAN.md — Wave 1 (TDD): config loader — jiti walk-up resolution + ConfigValidationError wrap (Pitfall 1) + resolveConfig(absolute outDir per D2-15)
- [x] 07-03-PLAN.md — Wave 1 (TDD): init command — serializeCjs (Array<Config> + function values for Pitfall 6) + 3 templates + per-file overwrite refusal + --force
- [x] 07-04-PLAN.md — Wave 2 (TDD): pull command — runEmitters partial-failure + stripPulledAt determinism + buildManifest (id-based 4-bucket diff per D7-24) + writeManifest + fakeFigmaSource fixtures
- [x] 07-05-PLAN.md — Wave 2 (TDD): validate command — LoggerWithCapture (D4-29 channel) + buildFigmaUrl + 2 hygiene checks + text/JSON formatters + 3-stream aggregation
- [x] 07-06-PLAN.md — Wave 2 (TDD): exit-code integration — wire init/pull/validate into main(argv); end-to-end runCli matrix covering all 8 priority codes + max-priority co-occurrence
- [x] 07-07-PLAN.md — Wave 3 (TDD): e2e tests — tmpProject helper + 4 committed Figma JSON fixtures; ROADMAP success criteria #1, #2, #3, #4, #6 + partial-failure
- [x] 07-08-PLAN.md — Wave 3: bin shim + src/cli.ts entry + README.md + bundled minor changeset (0.5.0 → 0.6.0)

### Phase 8: Rewrite MDX emitter for new spec format
**Goal:** Rewrite `@designspec/mdx` to produce the new component-spec format defined in [ADR-0008](../docs/adr/0008-component-spec-format.md) and [`docs/technical-spec.md` § MDX Output Format](../docs/technical-spec.md). Output must include the XML-shaped schematic, the new frontmatter shape (with `composition`, omitted-empty-arrays), the ordered body sections (Schematic → Variants → Props → Slots → Tokens → Notes → Source), and enforce the scope contract (no descendant data). See [`docs/v1-scope.md` § MDX output](../docs/v1-scope.md) for scope context and [ADR-0002](../docs/adr/0002-mdx-for-component-specs.md) as the parent ADR. Smoketest output that motivated the rewrite is at `/home/maurice/tmp/designspec-smoketest/specs/header-mobile.mdx` — the new emitter must produce a clean, scoped spec for that component.
**Depends on**: Phase 5 (`@designspec/mdx` shipped 2026-05-08 — Phase 8 rewrites its emitter output format to the new ADR-0008 contract; package surface and integration points already exist).
**Requirements**: REQ-mdx-emit (output-format acceptance superseded by ADR-0008), REQ-non-functional (determinism + portability + semver-stable output format), REQ-constraints (IR + MDX schemas exported as TypeScript — Plan 01 extends Component / VariantMatrix additively), REQ-component-extract (Plan 02 extends the figma extractor for INSTANCE-descendant composition + per-axis variant default — additive to Phase 4).
**Success Criteria** (what must be TRUE):
  1. Emitted MDX matches the format contract in ADR-0008 (frontmatter shape, body section order, omitted-empty-arrays rule).
  2. Schematic block is XML-shaped per the technical-spec format reference.
  3. Scope contract enforced: no descendant component data leaks into a component's spec.
  4. `header-mobile` smoketest produces a clean, scoped spec readable by an LLM coding agent without confusion.
**Plans:** 7 plans
- [x] 08-01-PLAN.md — Wave 1 (TDD): Core IR additions — Component.composition + VariantMatrix.axes[].default (D8-01, D8-02, D8-06)
- [x] 08-02-PLAN.md — Wave 2 (TDD): Figma extractor + normalizer extensions — INSTANCE-descendant collection (D8-04) + per-axis defaultValue threading via post-mutation (D8-05, Pitfall 6)
- [x] 08-03-PLAN.md — Wave 2: MDX Wave 0 — extend 7 IR fixtures + new header-mobile.ts IR fixture + scaffold RED test files for schematic/tokenGrouping/source (D8-34, D8-35, D8-38)
- [x] 08-04-PLAN.md — Wave 3 (TDD): Frontmatter layer extensions — keyOrder (D8-07/D8-09) + stripForEmit designspecVersion plumb-through (D8-30, Pitfall 1 test inversion) + composition sort
- [x] 08-05-PLAN.md — Wave 3 (TDD): New body modules — schematic.ts (D8-20..D8-26) + tokenGrouping.ts (D8-27, Pitfall 3) + source.ts (D8-19)
- [x] 08-06-PLAN.md — Wave 4: Replace tables.ts + compose.ts + render.ts + update tests + replace 3 MDX goldens + new header-mobile.mdx golden (D8-08, D8-12, D8-13, D8-15, D8-31, D8-33, D8-35)
- [x] 08-07-PLAN.md — Wave 5: docs/examples/component-spec.mdx canonical example (D8-37) + CLI e2e verify (D8-36 / Pitfall 7) + bundled minor changeset (D8-42)

### Phase 08.1: Figma plugin & on-disk source artifacts (INSERTED)
**Goal:** Make `designspec` usable for non-Enterprise Figma users by shipping `@designspec/figma-plugin` (sixth top-level package, browser-runtime, esbuild → IIFE) and converting `@designspec/figma` to a disk-mediated artifact model. The plugin runs inside Figma — no REST rate limits, no `file_variables:read` scope requirement — and exports the same JSON shapes the REST client writes (`file.json`, `variables.json`, plus a `source.meta.json` provenance manifest under a configurable directory, default `./designspec/figma/`). `figmaSource()` gains an explicit per-artifact `source: { file: 'rest' | 'plugin', variables: 'rest' | 'plugin' }` option (no `auto`, no filesystem heuristics); the loader always reads from disk; missing artifacts produce actionable errors. `designspec init` adds two questions (source preference + commit-artifacts-to-git). Retires the previous "fail-soft empty variables on 402/403" compromise per ADR-0009's "garbage in, garbage out — and we say so" principle. v1-scope amendments: "Figma plugin" moves from Out-of-Scope to In-Scope; v2 "caching layer" is removed (subsumed by the on-disk artifact model). v1 distribution is built-artifact-in-repo only; Figma Community submission is v1.x backlog.
**Depends on:** Phase 8 (Phase 8.1 layers source-acquisition on top of the new MDX format; the IR shape and component normalizer extended in Phase 8 are unchanged here). Adjusts: Phase 9 documentation depends on this phase too — the configuration reference must document the new `source` option, the artifact model, and the `init` flow questions.
**Requirements**: REQ-figma-fetch (extended — REST writer now persists to disk; plugin export is a peer producer), REQ-token-extract (extended — `meta.variables`/`meta.variableCollections` may now originate from the plugin), REQ-component-extract (unchanged — normalizer reads the same shapes), REQ-non-functional (Zod-validated artifacts at the boundary; provenance traceable via `source.meta.json`), REQ-cli-commands (extended — `init` adds two questions; `pull`/`validate` surface per-artifact source + freshness).
**Success Criteria** (what must be TRUE):
  1. **New package shipped**: `@designspec/figma-plugin` builds to `packages/figma-plugin/dist/{manifest.json, code.js, ui.html}` (single-file esbuild IIFE; manifest declares `networkAccess: { allowedDomains: [] }`); imports artifact-shape Zod schemas from `@designspec/figma` at build time only; releases in lockstep with the other five packages under ADR-0007 fixed-versioning.
  2. **Plugin produces REST-equivalent artifacts**: the three export modes (Everything / File only / Variables only) write valid `file.json` / `variables.json` and update `source.meta.json` in place; the field-mapping table in ADR-0009 is honored byte-equivalently against a captured REST snapshot for the smoketest file; the plugin's "X components, Y styles, Z variables" counts summary renders correctly; selection state persists across sessions via `figma.clientStorage`.
  3. **`figmaSource()` reads from disk only**: REST writer mode (`source: 'rest'`) fetches via the REST client then writes the response body to disk before normalization; plugin mode (`source: 'plugin'`) reads the user-dropped file. Per-artifact override works (`{ file: 'rest', variables: 'plugin' }` etc.); cross-source artifact mismatch (different `fileId` in `source.meta.json` vs config) is a hard error; missing artifacts produce the prescribed actionable error message (no silent fail-soft for missing variables — the 402/403 compromise is retired).
  4. **Artifact schema versioning enforced**: `designspecArtifactSchemaVersion: 1` written on every artifact; strict-major / permissive-minor compatibility checked at load (different major → error with regenerate hint); for plugin-sourced artifacts, `pluginVersion` is required and validated against the consumer's accepted range.
  5. **`init` flow updated**: `designspec init` asks (a) `rest` vs `plugin` per source preference (default `plugin` for non-Enterprise) and writes the value into the scaffolded `designspec.config.ts`; (b) commit-artifacts-to-git → on `yes`, writes `.gitkeep` under `./designspec/figma/`; on `no`, appends `designspec/figma/` to `.gitignore`. Trade-offs documented in the configuration reference (not a recommendation).
  6. **CLI surfaces provenance**: `pull` summary shows per-artifact source + age; `validate` warns when an artifact is older than a configurable freshness threshold (default 30 days).
  7. **v1-scope.md amended**: "Figma plugin" moved out of Out-of-Scope; "Caching layer" removed from v2 candidates; PROJECT.md and `docs/backlog.md` updated to reference this phase and ADR-0009; `docs/technical-spec.md` extended with a "Source acquisition" section detailing the three Zod schemas and the loader resolution algorithm.
**Plans:** 8/8 plans complete
- [x] 08.1-01-PLAN.md — Wave 1 (execute): deps + tsup multi-entry + plugin package scaffold + .gitignore/.changeset wiring
- [x] 08.1-02-PLAN.md — Wave 2 (TDD): zod/mini artifact schemas (fileArtifactSchema, variablesArtifactSchema, sourceMetaSchema) + sub-export build
- [x] 08.1-03-PLAN.md — Wave 3 (TDD): atomic disk I/O (read/write/updateSourceMeta) + 5 typed error classes + version-check helpers
- [x] 08.1-04-PLAN.md — Wave 4 (TDD): rewrite figmaSource.pull per D-15; delete variablesFile.ts; replace source.test.ts L235-418; add 2 security tests
- [x] 08.1-05-PLAN.md — Wave 3 (TDD): plugin pure-fn extract layer (file, variables, components) + 4 fixture pairs + 8 fixture-driven tests
- [x] 08.1-06-PLAN.md — Wave 4 (execute): plugin runtime (code.ts thin entry + Preact UI + esbuild + inliner) + dist artifacts + security tests
- [x] 08.1-07-PLAN.md — Wave 5 (TDD): init flow extensions (@inquirer/prompts + 3 commander flags + idempotent gitignore + buildDesignspecConfigTemplate)
- [x] 08.1-08-PLAN.md — Wave 6 (execute): pull/validate provenance surfacing + exitCode mapper + docs + bundled major changeset (D-17)

### Phase 08.2: Tree-shaped component IR & structural emitter rewrite (ADR-0010) (INSERTED)

**Goal:** Replace the v1 flat schematic with a tree-shaped IR and a structural emitter, per [ADR-0010](../docs/adr/0010-tree-shaped-component-ir.md). Add `tree: TreeNode` to `Component` (element / text / instance / slot node kinds with stable ids derived from Figma node ids); rewrite `packages/mdx/src/body/schematic.ts` as a deterministic tree walker; attach token references to the nodes they describe (`NodeTokenReference`) while keeping the component-level `tokensUsed[]` roll-up; introduce a normalizer collapse pass in `packages/figma/src/normalizer/tree.ts` with declarative knobs (`collapseSingleChildWrappers`, `keepNamedFrames`, `minMeaningfulStyles`) plus a veto-only `shouldKeep` predicate; narrow `NodeStyle` to layout-meaning keys (`flow`/`gap`/`padding`/`align`/`justify`/`radius`/`size`) and route `background`/`border`/`color` through `tokens[]`. Per D10-07, per-variant tree diffs are deferred to a follow-up ADR — variant cells that would require structural diffs record a `warn`-tagged Issue. Per D10-05 variant-union rule, collapse decisions are computed once against the union of variant node sets (forward-compat for ADR-0011). Supersedes the schematic grammar section of [ADR-0008](../docs/adr/0008-component-spec-format.md) (D8-20..D8-26) — there is no compatibility shim.
**Depends on:** Phase 8 (Phase 8 shipped the v1 schematic grammar this phase replaces; the IR fields, frontmatter contract, and body-section ordering established there are unchanged). Phase 8.1 (artifact loader / `figmaSource()` shape) is unaffected — this phase touches `@designspec/ir`, `@designspec/figma` normalizer, and `@designspec/mdx` body emitter only.
**Requirements**: REQ-mdx-emit (schematic-grammar acceptance superseded by ADR-0010), REQ-component-extract (extended — normalizer collapse pass operates on the post-extraction tree), REQ-non-functional (determinism contract D5-10 / D8-43 unchanged — pure function of inputs, no FS / time / env / log).
**Adjusts:** Phase 9 documentation must document the tree schematic instead of the flat v1 form; MDX format reference and designer guidelines re-anchored to ADR-0010 examples (CTA card, distribution card, atomic `Avatar`).
**Plans:** 8/8 plans complete

Plans:
- [x] 08.2-01-PLAN.md — Wave 1 (TDD): @designspec/core IR + Zod schemas + Config.tree?: TreeNormalizerOptions + public-surface drift (22→30 / 25→26) — chokepoint blocks all downstream packages (D-01..D-05, D-18, D-19, D-42, D-04)
- [x] 08.2-02-PLAN.md — Wave 2 (TDD): @designspec/figma extractor/tree.ts walker + components.ts wiring + extractTokenRefs per-node NodeTokenReference[] stamping (D-06..D-11, D-10, Pitfall 4)
- [x] 08.2-03-PLAN.md — Wave 2 (TDD): @designspec/figma normalizer/tree.ts collapse pass + FIGMA_LAYOUT_DEFAULTS meaning filter + variant-union rule + defaultNormalizer step 6.5 wiring + figmaSource opts.tree threading (D-12..D-17, D-19)
- [x] 08.2-04-PLAN.md — Wave 3 (TDD): @designspec/mdx body/schematic.ts tree-walker rewrite (D-22..D-30, D-33, D-45) + compose.ts call-site (D-31) + render.ts buildFrontmatterValue derivation + stripForEmit pre-sort removal (D-32)
- [x] 08.2-05-PLAN.md — Wave 4: @designspec/mdx fixture sweep — 9 IR fixtures + 4 MDX goldens regenerated; 3 NEW fixture pairs (section-dark-cta-card, distribution-card, avatar) per D-37/D-38 (D-35, D-36)
- [x] 08.2-06-PLAN.md — Wave 4: CLI e2e fixture tree-field sweep — add minimal tree to every component in 4 figma-*.json fixtures per Pitfall 3 + D-40
- [x] 08.2-07-PLAN.md — Wave 5 (checkpoint): docs alignment (ADR-0008 supersession marker D-44 + docs/examples regen D-46 + technical-spec inline D-47 + REQ-mdx-emit sub-bullet D-48) + sandbox smoketest reverify (D-41 — checkpoint:human-verify)
- [x] 08.2-08-PLAN.md — Wave 6: phase close — bundled MAJOR changeset for all 6 fixed-versioned packages (D-43) + full phase gate + ROADMAP/STATE update

### Phase 08.3: Instance & layer bindings — close the `componentPropertyReferences` loop (INSERTED)

**Goal:** Close seven interconnected gaps in the `@designspec/figma` extractor and `@designspec/mdx` schematic emitter that all trace to the same root: the producer side of `componentPropertyDefinitions` (on COMPONENT_SETs) and `componentPropertyReferences` (on layers inside variant trees) was never wired through to the IR after Phase 8.2's tree rewrite. As a result, `button.mdx` is missing its TEXT/BOOLEAN/INSTANCE_SWAP props entirely; Button's schematic shows `<icon-leading />` (the layer name) instead of the actual default-rendered component `icon/chevron-right`; the conditional-rendering bindings (BOOLEAN-prop-controls-visibility) disappear; `<Text>Button Label</Text>` shows the literal default with no indication that it's bound to a `label` prop; and `<Button />` instances in parent components like `section-dark-cta-card` carry their resolved tokens as attrs while the actual authored componentProperties (`variant="primary" size="s" label="…"`) are dropped. The IR shape already supports most of this surface (`InstanceNode.overrides`, `InstanceNode.boundProp`, `TextNode.boundProp`); this phase wires the producer + emitter and adds ONE new field (`NodeBase.visibleBoundProp?: string`) for the BOOLEAN visibility binding which has no IR home today.

**Depends on:** Phase 8.2 (tree-shaped IR + structural emitter; this phase populates Phase 8.2's IR fields, closes one explicit deferral at `tree.ts:224-227`, and exercises the emitter paths Phase 8.2 wired). Single core IR shape extension: one optional field on `NodeBase`; no shape change to any of the four node-kind interfaces.

**Requirements:** REQ-component-extract (extended — extractor reads parent-set definitions and `componentPropertyReferences` on layers), REQ-mdx-emit (schematic grammar gains four new attr-shapes: `visible-when`, `component-name`, `main-component`, `characters`; instance-level resolved tokens are dropped from parent schematics; verbose VARIANT-axis emission policy).

**Adjusts:** Phase 9 documentation must document the new schematic attr grammar (literal `attr="value"` vs prop-binding `attr={propName}`), the verbose-axis policy, and the `visible-when` conditional-rendering convention. The 3 NEW fixture pairs introduced in Phase 8.2 Plan 05 (`section-dark-cta-card`, `distribution-card`, `avatar`) need their goldens regenerated. MDX format reference / designer guidelines re-anchored to the new examples.

**Decisions captured before planning** (locked in via discussion 2026-05-15, see `08.3-CONTEXT.md`):
  - D8.3-01: **Verbose VARIANT-axis serialization** — emit every VARIANT axis selection on every instance, including values that match the child's defaults. Rationale: removes the cross-reference round-trip from `section-dark-cta-card.mdx` → `button.mdx` to see which variant is used.
  - D8.3-02: **BOOLEAN encoding = string literal** — `icon-leading="false"`. No IR shape change (overrides value type remains `string | { prop }`).
  - D8.3-03: **INSTANCE_SWAP resolves to readable component path** via `componentKeyToName`; fallback = normalized figma name + info-tagged Issue (mirrors `tree.ts:144-149` policy for `componentName` resolution).
  - D8.3-04: **Strict instance-tokens policy** — InstanceNode's resolved `tokens` array is NOT rendered as attrs on its tag in the parent schematic. Resolved tokens belong in the child component's own spec.
  - D8.3-05: **COMPONENT_SET prop pull-through** — when `normalizeComponent` receives a non-undefined `parentSetKey`, pass the parent COMPONENT_SET's `componentPropertyDefinitions` to `extractProps`.
  - D8.3-06: **`componentKeyToName` indexes by node id too.** `buildComponentKeyToName` currently maps `meta.key → meta.name` only. Add a secondary index `meta.id (= response.components outerKey) → meta.name` so in-file INSTANCEs (REST payload carries `componentId = nodeId`, never `componentKey`) resolve to the actual component name instead of falling back to the layer name. Cross-file componentKey branch preserved; node-id branch is the second-priority lookup.
  - D8.3-07: **New IR field `NodeBase.visibleBoundProp?: string`** — extracted from `componentPropertyReferences.visible`. Applies to all four node kinds (`TextNode`, `InstanceNode`, `ElementNode`, `SlotNode`) since any layer can carry a Figma BOOLEAN-prop visibility binding. Schema extension is single-field, optional, additive (no breaking change to the Zod schema or `validateIr`). Empty/absent → undefined.
  - D8.3-08: **`componentPropertyReferences.mainComponent` populates `InstanceNode.boundProp`** — the existing IR field, docstring "Prop binding for an instanceSwap prop on the host Component", is wired exactly for this case. No shape change.
  - D8.3-09: **`componentPropertyReferences.characters` populates `TextNode.boundProp`** — closes the explicit Phase 8.2 deferral at `packages/figma/src/extractor/tree.ts:224-227`. No shape change.
  - D8.3-10: **Schematic attribute naming uses Figma source terminology, kebab-cased.** Map:
    - `NodeBase.visibleBoundProp` → `visible-when="<propName>"` (string literal)
    - `InstanceNode.componentName` → `component-name="<resolvedName>"` (string literal) — emitted ONLY on InstanceNodes that have a `main-component` binding OR whose default-rendered component differs from the layer name (avoids redundant `component-name="icon-leading"` on a layer literally named `icon-leading`); plan-phase to refine the exact emission rule.
    - `InstanceNode.boundProp` → `main-component={<propName>}` (curly-brace prop ref)
    - `TextNode.boundProp` → `characters={<propName>}` (curly-brace prop ref); coexists with `TextNode.content` rendered as element body.
    - `InstanceNode.overrides` literals → `<key>="<value>"` (string literal, kebab-case as authored in Figma; existing `renderInstanceOverrideAttrs` behaviour at `packages/mdx/src/body/schematic.ts:275-278`)
    - `InstanceNode.overrides` forwards → `<key>={<propName>}` (curly-brace prop ref; existing behaviour at `packages/mdx/src/body/schematic.ts:279-282`)

**Success Criteria** (what must be TRUE):
  1. **`button.mdx` props table** surfaces the 5 missing rows: `label#39:0` (text, default `Button Label`), `icon-leading#39:37` (boolean, default `false`), `icon-trailing#39:74` (boolean, default `false`), `icon-leading-instance#39:111` (instanceSwap, default resolves to `icon/chevron-right`), `icon-trailing-instance#39:148` (instanceSwap, default resolves to `icon/chevron-right`).
  2. **`button.mdx` schematic** emits the bound shape (whitespace + attr-order indicative, alpha-sort within attr groups applies):
     ```xml
     <variant background="action.primary.background">
       <icon-leading
         visible-when="icon-leading"
         component-name="icon/chevron-right"
         main-component={icon-leading-instance}
       />
       <Text characters={label}>Button Label</Text>
       <icon-trailing
         visible-when="icon-trailing"
         component-name="icon/chevron-right"
         main-component={icon-trailing-instance}
       />
     </variant>
     ```
  3. **`section-dark-cta-card.mdx` schematic** emits the `<Button>` instance with all VARIANT axes + TEXT/BOOLEAN/INSTANCE_SWAP overrides; the `background="action.primary.background"` attr is no longer on the instance tag (D8.3-04):
     ```xml
     <Button
       variant="primary"
       size="s"
       state="default"
       label="Jetzt Strategie festlegen"
       icon-leading="false"
       icon-trailing="true"
       icon-trailing-instance="icon/chevron-right"
     />
     ```
  4. **Extractor unit tests** in `packages/figma/tests/`: (a) `extractProps` reads parent-set definitions for variant children + a standalone component + a node without `componentPropertyDefinitions`; (b) `tree.ts` INSTANCE branch projects `componentProperties` into `overrides` for all 4 prop kinds; (c) `tree.ts` resolves in-file INSTANCEs via node-id lookup (D8.3-06); (d) `tree.ts` populates `visibleBoundProp`, `InstanceNode.boundProp`, `TextNode.boundProp` from `componentPropertyReferences`. All counts toward v1 acceptance criterion #7.
  5. **Core IR drift test** updates: `NodeBase.visibleBoundProp?: string` is exported and validated by the Zod schema; `public-surface` drift count adjusts; bundled MINOR changeset (IR-shape additive, no breaking surface).
  6. **Determinism preserved**: byte-identical output across two runs on the same IR (CON-mdx-stability-rules unchanged — alpha-sort applies; the new attr categories slot into the existing attr-ordering scheme defined in plan-phase).
  7. **Smoketest re-pull**: running `designspec pull` against `sandbox/smoketest` produces the expected `button.mdx` and `section-dark-cta-card.mdx` outputs above; the diff against the current outputs is reviewed by the user (checkpoint:human-verify) before phase close. Identify any OTHER smoketest components affected (any component with a variant-driven child or a `componentPropertyReferences`-bound layer) during plan-phase and include their goldens in the sweep.

**Plans:** 6/6 plans complete

Plans:
- [x] 08.3-01-PLAN.md — Wave 1 (TDD): Core IR + Zod additive NodeBase.visibleBoundProp (D8.3-07) — chokepoint for downstream extractor + emitter consumers
- [x] 08.3-02-PLAN.md — Wave 1 (TDD): Extractor lookup dual-index + composer parent-set prop pull-through (D8.3-05, D8.3-06) — parallel with Plan 01
- [x] 08.3-03-PLAN.md — Wave 2 (TDD): Walker producer wiring — componentProperties + componentPropertyReferences projections; closes Phase 8.2 deferral at tree.ts:222-227 (D8.3-02, D8.3-03, D8.3-07, D8.3-08, D8.3-09; RESEARCH Q5 Issue rewording)
- [x] 08.3-04-PLAN.md — Wave 3 (TDD): Emitter — four new attr categories (visible-when / component-name / main-component / characters) + tag-name rule + strict-tokens drop + WR-02 removal (D8.3-01, D8.3-04, D8.3-10; RESEARCH Q1/Q3 + A3/A4)
- [x] 08.3-05-PLAN.md — Wave 4: In-repo MDX fixture sweep (3 NEW pairs + 9 audited) + CLI e2e fixture audit
- [x] 08.3-06-PLAN.md — Wave 5 (checkpoint:human-verify): Smoketest re-pull + golden review + bundled MINOR changeset + phase close (ROADMAP success criteria #2, #3 verified)

**Cross-cutting constraints:**
- Tests fail before implementation (RED) and pass after (GREEN).

### Phase 08.4: Instance-resolution divergences — close Phase 08.3 human-verify deferred items (INSERTED)

**Goal:** Close the three divergences identified during Phase 08.3's `checkpoint:human-verify` gate (see `08.3-06-SUMMARY.md` § "Checkpoint outcome") between the regenerated smoketest goldens and the user-authored target shapes in `08.3-CONTEXT.md` `<specifics>`. Phase 08.3 wired the producer + emitter for `componentProperties` / `componentPropertyReferences` and landed `button.mdx` exactly per the authored target — but parent components holding `<Button>`-style instance tags surface three follow-up issues: (D8.4-01) `InstanceNode.componentName` resolves to the variant cell's name (`"variant=primary, size=s, state=default"`) instead of walking up via `components[id].componentSetId` to the parent COMPONENT_SET's name (`"Button"`); (D8.4-02) the emitter unconditionally renders every `<base>-instance` INSTANCE_SWAP override even when its visibility-controlling `<base>` BOOLEAN is `"false"` (irrelevant noise); (D8.4-03) `extractProps` drops the `defaultValue` on INSTANCE_SWAP prop kinds, so `button.mdx`'s frontmatter `props:` table is missing the resolved default (`icon/chevron-right`) for the two instanceSwap rows. All three are localised to existing producer + emitter call-sites; no IR shape change. Same bundled MINOR changeset family as Phase 08.3.

**Depends on:** Phase 08.3 (this phase resolves the three human-verify-deferred divergences from 08.3's smoketest pull). The producer + emitter scaffolding from 08.3 is the platform; this phase tweaks resolution rules and adds one cross-correlation pass.

**Requirements:** REQ-component-extract (extended — extractor resolves variant-child instances to the parent COMPONENT_SET name; extractProps projects INSTANCE_SWAP `defaultValue` into the props-table row), REQ-mdx-emit (schematic emitter suppresses INSTANCE_SWAP-paired override when its visibility-controlling BOOLEAN is `"false"`).

**Adjusts:** Phase 9 documentation should mention the parent-set name resolution rule (instance tags carry the COMPONENT_SET name, not the variant cell name) and the visibility-suppression rule for swap-target overrides. No re-anchoring of designer guidelines required — the authored shape in `08.3-CONTEXT.md` is unchanged; this phase makes the producer + emitter actually match it.

**Decisions captured before planning** (locked in via Phase 08.3 human-verify session 2026-05-16, see `08.3-06-SUMMARY.md`):
  - D8.4-01: **Parent-set name resolution for variant-child instances.** When an `INSTANCE.componentId` resolves to a component that is itself a variant cell inside a `COMPONENT_SET` (detect via `components[id].componentSetId !== undefined`), prefer the parent set's name (`componentSets[setId].name`) as the resolved `InstanceNode.componentName`. The variant axes themselves are still serialized verbatim via the existing `overrides` projection (D8.3-01 verbose VARIANT). Fallback when `componentSetId` is absent: existing in-file `components[id].name` path (current behaviour). Affects both `InstanceNode.componentName` AND the derived `composition:` frontmatter line that walks `componentName`.
  - D8.4-02: **Conditional override suppression for visibility-paired INSTANCE_SWAP attrs.** In `renderInstanceOverrideAttrs`, when both `<base>` (BOOLEAN, value `"false"`) AND `<base>-instance` (INSTANCE_SWAP) are present in `InstanceNode.overrides`, suppress the `<base>-instance` entry in the emitted schematic. Pairing detection: strip `-instance` suffix from the INSTANCE_SWAP key; if the stripped key exists as a BOOLEAN override with value `"false"`, suppress. The BOOLEAN attribute itself is preserved (the user wants to see `icon-leading="false"` to know the icon is hidden).
  - D8.4-03: **`extractProps` projects `defaultValue` for INSTANCE_SWAP kinds.** Currently `extractProps` projects `defaultValue` for BOOLEAN (`"false"`/`"true"` literal) and TEXT (raw string), but the INSTANCE_SWAP branch leaves `default:` absent on the produced `Prop` record. Extend the INSTANCE_SWAP case to read `defaultValue` (a Figma node-id like `"38:4"`) and resolve it via the same `componentKeyToName` / `componentId → name` lookup that the schematic body uses (per D8.3-03 fallback policy). On unresolved-key miss: omit `default:` (mirrors the existing absent-default behaviour rather than emitting a placeholder).

**Success Criteria** (what must be TRUE):
  1. **`section-dark-cta-card.mdx` `<Button>` instance** (and all parent components holding instance tags of variant-cell components) no longer carries a `component-name="variant=…, size=…, state=…"` attr. The tag-name selection rule from D8.3-10 still applies, but the resolved `componentName` is now the parent-set name (e.g., `"Button"`). Because the layer name and the parent-set name match for these cases, the `component-name` attr is omitted entirely (per the existing emission rule: emit when divergent or bound).
  2. **`section-dark-cta-card.mdx` `<Button>` instance** no longer carries `icon-leading-instance="icon/chevron-right"` (because `icon-leading="false"` controls its visibility). Matches `08.3-CONTEXT.md` `<specifics>` lines 198-207 verbatim.
  3. **`button.mdx` frontmatter `props:` table** carries `default: icon/chevron-right` on both `icon-leading-instance#39:111` and `icon-trailing-instance#39:148` (INSTANCE_SWAP kind). Matches the BOOLEAN/TEXT default-projection precedent established in Phase 08.3.
  4. **Extractor unit tests** in `packages/figma/tests/`: (a) `tree.ts` INSTANCE branch tag-name resolution walks `componentSetId → componentSets[id].name` when the resolved component has a `componentSetId`; (b) `extractProps` projects INSTANCE_SWAP `defaultValue` via the lookup. Counts toward v1 acceptance criterion #7.
  5. **Emitter unit tests** in `packages/mdx/tests/body/schematic.test.ts`: (a) `renderInstanceOverrideAttrs` suppresses `<base>-instance` when `<base>` BOOLEAN is `"false"`; (b) the `<base>-instance` IS rendered when `<base>` is `"true"` or absent (no pair); (c) the pair-detection works on multiple key prefixes within the same instance.
  6. **In-repo fixture refresh** — `packages/mdx/tests/fixtures/mdx/section-dark-cta-card.mdx` regenerates without the `component-name` attr on `<Button>` AND without the `icon-leading-instance` override (when `icon-leading="false"`). `button.mdx` fixture refreshes with `default: icon/chevron-right` on the instanceSwap props-table rows. Other affected fixtures regenerate accordingly.
  7. **Determinism preserved**: byte-identical output across two runs on the same IR (CON-mdx-stability-rules unchanged).
  8. **Smoketest re-pull**: running `designspec pull` against `sandbox/smoketest` produces `section-dark-cta-card.mdx` and `button.mdx` matching the user-authored targets in `08.3-CONTEXT.md` `<specifics>` verbatim (the three divergences identified at the 08.3 checkpoint are closed). User reviews the diff before phase close (`checkpoint:human-verify` — same pattern as Phase 08.3 Plan 06).

**Plans:** 6/6 plans complete

Plans:
- [x] 08.4-01-PLAN.md — Wave 1 (TDD): buildComponentKeyToName parent-set walk in node-id branch (D8.4-04, D8.4-05)
- [x] 08.4-02-PLAN.md — Wave 1 (TDD): renderInstanceOverrideAttrs paired-instance suppression filter (D8.4-07)
- [x] 08.4-03-PLAN.md — Wave 2 (TDD): Additive Prop.instanceSwap.default?: string + extractProps projection + frontmatter/table/delimiter-scan emission (D8.4-08)
- [x] 08.4-04-PLAN.md — Wave 2: In-repo section-dark-cta-card.mdx fixture refresh
- [x] 08.4-05-PLAN.md — Wave 3 (checkpoint:human-verify): Smoketest re-pull + golden review (closes 08.3 deferred divergences)
- [x] 08.4-06-PLAN.md — Wave 4: Changeset extension (D8.4-09) + phase close

**Cross-cutting constraints:**
- Tests fail before implementation (RED) and pass after (GREEN) per `workflow.tdd_mode`.
- D-50 issue stamping discipline preserved (extractor pushes `Omit<Issue, 'source'>`).
- D-10 single-writer for `tree.tokens` (this phase doesn't touch token references).
- D-53 purity contract (no FS / Date.now / env reads in new extractor code).
- Bundled with the Phase 08.3 MINOR changeset family (`@designspec/core` / `@designspec/figma` / `@designspec/mdx`) — planner decides whether to extend `.changeset/phase-08.3-instance-component-properties-extraction.md` or add a separate `.changeset/phase-08.4-instance-resolution-divergences.md` entry.

### Phase 08.5: Lean MDX output — frontmatter as provenance, body as contract (ADR-0012) (INSERTED)

**Goal:** Eliminate the ~80% duplication between MDX frontmatter and body in the post-08.4 output. Frontmatter becomes provenance/meta only (`designspec.{schemaVersion, generator, source}` + `component.name`); body becomes the single implementation contract (Schematic → Variants → Props → Tokens, empty sections omitted). Same emitter sweep fixes the Schematic root-tag bug introduced by Figma's component-set wrapper naming (root currently renders as `<variant>`, `<size>`, `<state>`, `<trend>`, `<mode>`, `<delta>`, `<color>`, `<action>`, `<sidebar-state>` — the variant-axis container — instead of the component name on 27 of 75 smoketest fixtures). Target line budgets: `button.mdx` from 414 → ≤ 95; `section-dark-cta-card.mdx` from 75 → ≤ 45. Touches `packages/mdx` only — no IR or extractor changes. A test-only round-trip parser helper (vitest, not exported) proves no info loss vs. the dropped frontmatter blocks. See `.planning/phases/08.5-mdx-output-trimming/08.5-SCOPING.md` for the locked decisions and the 27-fixture pre-flight audit.

**Depends on:** Phase 08.4 (consume the corrected outputs as the baseline to trim from — the producer-side resolution rules for `componentName` and INSTANCE_SWAP defaults must be in place before frontmatter is trimmed, otherwise the round-trip property test cannot prove no info loss against the legacy snapshot).

**Requirements:** REQ-mdx-emit (output-format acceptance refined — frontmatter/body separation of concerns; new section order; root-tag override on component-set wrappers), REQ-non-functional (determinism + portability + semver-stable output format — CON-mdx-output-format applies to *shape*, not byte-identical layout per ADR-0012).

**Adjusts:** Phase 9 documentation must document the lean output contract (frontmatter is provenance; body is the contract; downstream tooling consumes the IR JSON sidecar, not the MDX frontmatter), the no-info axis suppression rule, the schematic root-tag override, and the empty-section omission policy. MDX format reference re-anchored to ADR-0012 examples.

**Decisions captured before planning** (locked in via discussion 2026-05-16): D8.5-01…09 live in `.planning/phases/08.5-mdx-output-trimming/08.5-SCOPING.md` (canonical pre-discuss; will be superseded by `08.5-CONTEXT.md` after `/gsd-discuss-phase 08.5`). Headlines: frontmatter = meta only (D8.5-01); body is the contract (D8.5-02); no-info axis suppression (D8.5-03); fixed section order, empty sections omitted (D8.5-04); schematic root-tag override (D8.5-05); flat tokens grouping for variant-less components (D8.5-06); `#nodeId` stripped from body (D8.5-07); `allowedComponents` as sub-bullet not column (D8.5-08); generator consolidation (D8.5-09).

**Success Criteria** (what must be TRUE):
  1. **Frontmatter byte budget** — every `.mdx` in `sandbox/smoketest/.designspec/specs/` has frontmatter ≤ 10 lines.
  2. **`button.mdx` total lines ≤ 95** (currently 414) with all variant/state token information still recoverable through the body parser.
  3. **`section-dark-cta-card.mdx` total lines ≤ 45** (currently 75) with no info loss vs. the post-08.4 baseline.
  4. **Schematic root-tag fix verified** — all 27 affected smoketest fixtures (full list captured in `08.5-SCOPING.md` In-scope item 4) re-root on their component name; the 48 already-correct fixtures byte-match the pre-trim Schematic for their root tag.
  5. **Determinism preserved** — byte-identical output across two runs on the same IR; snapshot tests pass (CON-mdx-stability-rules unchanged).
  6. **Round-trip property test** — for every fixture, `parseBody(mdx)` reconstructs `{ variants, props, tokensUsed }` equal to the pre-trim frontmatter blocks (legacy snapshot retained as the comparison target). Test helper lives at `packages/mdx/tests/helpers/parse-body.ts`, not exported from the package. Counts toward v1 acceptance criterion #7.
  7. **ADR-0012 landed** — semver migration notes documented (frontmatter shape change is observable to anyone parsing `component.props`); CON-mdx-output-format references it.
  8. **Smoketest re-pull** — running `designspec pull` against `sandbox/smoketest` produces the trimmed outputs; user reviews the diff before phase close (`checkpoint:human-verify` — same pattern as Phases 08.3 and 08.4).

**Plans:** 6/6 plans complete

Plans:
- [x] 08.5-01-PLAN.md — Wave 1 (TDD): Round-trip parse-body helper + property test + all-axes-no-info fixture + public-surface drift guard (D8.5-17, D8.5-18, D8.5-15 edge case)
- [x] 08.5-02-PLAN.md — Wave 2 (TDD): Frontmatter shrink + generator key consolidation; drop deriveComposition (D8.5-01, D8.5-09, D8.5-10)
- [x] 08.5-03-PLAN.md — Wave 3 (TDD): Body section order locked + drop ## Source + #nodeId strip in Props table + defensive Schematic sweep (D8.5-04, D8.5-07, D8.5-09 body side, D8.5-11, D8.5-13)
- [x] 08.5-04-PLAN.md — Wave 4 (TDD): Tokens compaction — atomic-path flat list + variant-set no-info-axis suppression; delete tokenGrouping (D8.5-03, D8.5-06, D8.5-15)
- [x] 08.5-05-PLAN.md — Wave 5 (TDD): Props 3-col table + interleaved sub-bullet + Cosmetic-A/B + whitespace lock comment (D8.5-08, D8.5-14, D8.5-16)
- [x] 08.5-06-PLAN.md — Wave 6: Schematic root-tag override + ADR-0012 + changeset + smoketest re-pull + checkpoint:human-verify (D8.5-05, D8.5-12, D8.5-19, D8.5-20)

**Cross-cutting constraints:**
- Touches `packages/mdx` only. No IR shape changes, no extractor changes.
- Determinism contract preserved (CON-mdx-stability-rules; byte-identical across two runs on the same IR).
- Tests fail before implementation (RED) and pass after (GREEN) per `workflow.tdd_mode`.
- Bundled MINOR changeset (`@designspec/mdx`). The breaking *output shape* (frontmatter consumers will break) is flagged in the changeset body and the migration section of ADR-0012; per CON-mdx-output-format, semver guarantees the *shape*, not byte-identical layout.

### Phase 08.6: Capture geometry properties (radius, padding, gap, border-width — token reference or marked literal) and auto-layout shape (direction, sizing, alignment) in IR and MDX emitter (INSERTED)

**Goal:** Component IR captures Figma geometry — radius, padding, gap, border-width, plus auto-layout shape (flow / align / justify / size) — as `TokenOrLiteral` per node, and MDX surfaces per-variant differences in a new `## Geometry` section between `## Slots` and `## Tokens`. Literal (non-tokenized) values are preserved end-to-end and marked `*(literal)*` in the rendered output.
**Requirements**: REQ-1 (NodeStyle 8th key `borderWidth`), REQ-2 (Figma → NodeStyle producer with 3 resolution patterns), REQ-3 (D-17 meaning filter for `borderWidth`), REQ-4 (MDX `## Geometry` section), REQ-5 (single-axis projection table), REQ-6 (multi-axis per-cell fallback), REQ-7 (literal `*(literal)*` flag + token bare), REQ-8 (empty-section suppression).
**Depends on:** Phase 08
**Plans:** 8/8 plans complete

Plans:
- [x] 08.6-01-PLAN.md — Wave 0 (spike): empirical confirmation of variant-entry `tree` population state + ADR-0010 amendment landing site + pnpm workspace package names (resolves RESEARCH Open Risks 1 & 4 + Assumption A6) — produces ASSUMPTIONS-CONFIRMED.md
- [x] 08.6-02-PLAN.md — Wave 1 (TDD): IR foundation — add `borderWidth?: TokenOrLiteral` to `NodeStyle` + `NodeStyleSchema` + dated D-20 amendment JSDoc (D8.6-01, D8.6-02)
- [x] 08.6-03-PLAN.md — Wave 2 (TDD): Extractor 8-field producer in `walkNode` + flat/per-edge-uniformity/2D-vector resolvers + `tokenIdLookup` plumbing + variant-cell tree-style propagation conditional on §1 verdict (D8.6-03..D8.6-06, RESEARCH §4)
- [x] 08.6-04-PLAN.md — Wave 2 (TDD): D-17 meaning filter `borderWidth` branch (literal-0 dropped; designer-intent literals 1+ preserved; tokens always preserved) — REQ-3
- [x] 08.6-05-PLAN.md — Wave 3 (TDD): MDX `geometry.ts` module — `renderGeometryBlock` + projection algorithm (single-axis table OR multi-axis per-cell fallback) + literal `*(literal)*` byte sequence — REQ-5/6/7
- [x] 08.6-06-PLAN.md — Wave 3 (TDD): Wire `## Geometry` into `composeBody` between Slots and Tokens + update 7-section JSDoc + extend `renderLayoutAttrs` with 8th `borderWidth` branch (Pitfall 10) — REQ-4
- [x] 08.6-07-PLAN.md — Wave 4: 4 IR fixtures (geometry-{bound,literal,multi-axis,empty}) + integration tests + ADR-0010 D10-06 amendment subsection (D8.6-09)
- [x] 08.6-08-PLAN.md — Wave 5: Smoketest UAT (button.mdx `## Geometry` between Slots/Tokens with size projection; icon-search.mdx zero Geometry headings; IR Button.tree.style populated) + checkpoint:human-verify + bundled MINOR changeset (3 packages)

### Phase 9: Documentation & worked example
**Goal**: A user can install, configure, run, and extend `designspec` from documentation alone — and a working example at `examples/basic` walks through the full Figma-change → CLI-run → agent-prompt → code-change loop.
**Depends on**: Phase 8 (the MDX format reference must document the new spec format from Phase 8's rewrite, not the legacy shape) and Phase 8.1 (the configuration reference must document the `source` option, the on-disk artifact model, and the updated `init` flow questions per ADR-0009).
**Requirements**: None — Phase 9 carries no new functional requirements; it satisfies v1 acceptance criteria #5 and #8, which gate v1 release but don't introduce new code surface.
**Success Criteria** (what must be TRUE):
  1. **Documentation coverage** (v1 acceptance criterion #8): repository docs cover install, configure, pull, validate, write transforms, and designer guidelines (the last documenting the design conventions that make output useful, per the "garbage in, garbage out" principle).
  2. **Worked example** (v1 acceptance criterion #5): an `examples/basic` directory contains a runnable example whose docs walk through Figma change → `designspec pull` → agent prompt → resulting code change.
  3. **MDX format reference** documents the frontmatter shape and the `<!-- designspec:reference:start/end -->` delimiter contract so external tooling can rely on the schema (consistent with the semver commitment in REQ-non-functional / CON-mdx-output-format).
  4. **Configuration reference** documents the `designspec.config.ts` surface (`defineConfig`, source/emitter factories, `pipeline` array, the four built-in transforms) so users can author and extend their own pipelines.
**Plans**: 8 plans
- [x] 09-01-PLAN.md — Wave 1: docs/mdx-format.md (D-06..D-10) — success criterion #3.
- [x] 09-02-PLAN.md — Wave 1: docs/configuration.md (D-11..D-12) — success criterion #4.
- [x] 09-03-PLAN.md — Wave 1: docs/designer-guidelines.md (D-13..D-14).
- [x] 09-04-PLAN.md — Wave 1: docs/transforms.md (D-15..D-17).
- [x] 09-05-PLAN.md — Wave 1: packages/figma-plugin/README.md expansion (D-05).
- [x] 09-06-PLAN.md — Wave 1: delete legacy docs/examples/ + cli/README forwarding-pointer surgical edit (D-10).
- [x] 09-07-PLAN.md — Wave 2: root README.md rewrite (D-02, D-19).
- [x] 09-08-PLAN.md — Wave 2: docs/README.md extension (D-03) + canonical Deferred record (D-18, v1 criterion #5 deferral).

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → (4, 5, 6 may run in parallel) → 7 → 8 → 9.

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Repo scaffolding | 0/TBD | Not started | - |
| 2. Core IR & interfaces | 0/7 | Planned | - |
| 3. Pipeline & built-in transforms | 7/7 | Complete   | 2026-05-07 |
| 4. Figma source adapter | 10/10 | Complete   | 2026-05-08 |
| 5. MDX emitter | 6/6 | Complete   | 2026-05-08 |
| 6. Style Dictionary emitter | 1/7 | In Progress|  |
| 7. CLI integration | 8/8 | Complete   | 2026-05-10 |
| 8. Rewrite MDX emitter for new spec format | 7/7 | Complete   | 2026-05-11 |
| 8.1. Figma plugin & on-disk source artifacts *(INSERTED)* | 0/8 | Planned         | - |
| 8.2. Tree-shaped component IR & structural emitter rewrite (ADR-0010) *(INSERTED)* | 0/8 | Planned | - |
| 8.3. Instance & layer bindings — close the `componentPropertyReferences` loop *(INSERTED)* | 6/6 | Complete   | 2026-05-16 |
| 8.4. Instance-resolution divergences — close Phase 08.3 human-verify deferred items *(INSERTED)* | 6/6 | Complete   | 2026-05-16 |
| 8.5. Lean MDX output — frontmatter as provenance, body as contract (ADR-0012) *(INSERTED)* | 6/6 | Complete   | 2026-05-16 |
| 9. Documentation & worked example | 8/8 | Complete   | 2026-05-19 |
