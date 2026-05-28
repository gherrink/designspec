# @designspec/mdx

## 1.0.0

### Major Changes

- 8358e91: Ship true multi-axis variant grouping and fix REST `node.key`-absent collapse.

  **BREAKING:** `transforms.groupVariants` and `groupVariantsHelper` now take
  `opts.into.axes: AxisSpec[]` (array, length >= 1) instead of the single-axis
  `opts.into.axis + opts.into.valueFromName`. Single-axis call sites must
  update to `axes: [{ name, axisKey, valueFromName }]`.

  **FIX:** Figma REST API returns `key` absent on COMPONENT/COMPONENT_SET
  nodes inside `document.children` (the field lives only in
  `response.components[nodeId].key` and `response.componentSets[nodeId].key`).
  The extractor now resolves `node.key` against both Records at walk-time;
  plugin path unaffected (`node.key` already populated).

  **REMOVED:** "Multi-axis variant set; secondary axes flattened into notes"
  synthesized note and the corresponding "grouped on axis X only" warn —
  multi-axis is now the default behaviour and silent on success.

- 29f9fd4: Replace flat schematic with tree-shaped IR + structural emitter (ADR-0010).

  **BREAKING:** `Component.tree: TreeNode` is now REQUIRED on every Component literal; `Component.composition: string[]` is REMOVED. The IR shape replaces the v1 flat schematic (ADR-0008 D8-20..D8-26 superseded by ADR-0010). Existing IR producers (custom source adapters) must populate `tree` for every Component or `validateIr` rejects.

  **BREAKING:** `renderSchematic(component, composition)` (the body section emitter exposed via `@designspec/mdx` internals) becomes `renderSchematic(component)` — the `composition` parameter is removed; the frontmatter `composition:` array is now derived at emit time by walking `component.tree` and collecting `InstanceNode.componentName` values (alpha-sorted via Set dedup).

  **BREAKING:** `defaultNormalizer(input, log)` (figma adapter normalizer) becomes `defaultNormalizer(input, log, treeOpts?: TreeNormalizerOptions)` — the optional 3rd parameter threads the user's `Config.tree` collapse-pass options.

  **ADDED:** 8 new type-only exports from `@designspec/core`: `TreeNode`, `ElementNode`, `TextNode`, `InstanceNode`, `SlotNode`, `NodeStyle`, `NodeTokenReference`, `TokenOrLiteral`.

  **ADDED:** 1 new runtime export from `@designspec/core`: `TreeNodeSchema` (recursive Zod schema via `z.lazy()` + `z.discriminatedUnion('kind', ...)` + prefix `z.ZodType<T>` annotation per the existing Component↔VariantMatrix recursive-cycle pattern).

  **ADDED:** 1 new config-type export from `@designspec/core`: `TreeNormalizerOptions` — the `Config.tree?: TreeNormalizerOptions` field with 4 declarative knobs (`collapseSingleChildWrappers`, `keepNamedFrames`, `minMeaningfulStyles`) + a veto-only `shouldKeep` predicate. Defaults applied at the figma adapter boundary (NOT at config-resolve time).

  **ADDED:** New internal modules in `@designspec/figma`: `extractor/tree.ts` (figma-node-tree → TreeNode walker) and `normalizer/tree.ts` (collapse pass with variant-union rule per D10-05). Token references now ALSO stamp `NodeTokenReference[]` onto matching `TreeNode.tokens` (per-node 2-tuple dedup, distinct from the flat `Component.tokensUsed[]` 3-tuple roll-up which keeps `nodeName` for the `## Tokens` table).

  **REMOVED:** `extractComposition` + `readInstanceKey` helper functions in `packages/figma/src/normalizer/components.ts` (the standalone composition-extraction path is replaced by the tree walker).

  **REMOVED:** `RESERVED_FOR_V2` markers in `packages/mdx/src/body/schematic.ts` (the v2 features — `<Region>`, `<Text>`, attributes on instance nodes — are now implemented per ADR-0010).

  **INTERNAL:** `packages/mdx/src/body/schematic.ts` rewritten as a recursive tree walker (single file, named helpers per RESEARCH § Walker Code Organization). Walker output rules per D10-08: indent 2 \* depth; self-closing for leaves; open/close otherwise; trailing newline = exactly one. Attribute order per D-24: layout (D10-06 order) → tokens (alpha) → prop-bound (alpha) → forwards (alpha). Text-content escape per D-26 (ampersand-first; pipe NOT escaped).

  **DOCS:** ADR-0008 schematic-grammar section (D8-20..D8-26 + WR-03 / CR-02 grammar notes) marked "Superseded by ADR-0010"; rest of ADR-0008 (frontmatter shape, Props/Tokens/Source tables, designspec-reference delimiter, body-section ordering) UNCHANGED. `docs/examples/component-spec.mdx` regenerated to tree shape; `docs/technical-spec.md` schematic-grammar subsection updated inline.

  See [ADR-0010](docs/adr/0010-tree-shaped-component-ir.md) for design rationale and worked examples.

- fac9f69: Phase 8.1 — Figma plugin & on-disk source artifacts (ADR-0009).

  **Breaking changes:**
  - `figmaSource()` requires the new `source: { file: 'rest' | 'plugin', variables: 'rest' | 'plugin' }` option; the legacy `variablesFile?` option is removed.
  - The default artifact location is `<configDir>/designspec/figma/` (holding `file.json`, `variables.json`, `source.meta.json`); previously the variables fallback lived at `<configDir>/designspec/variables.json`.
  - REST `402`/`403` on the Variables endpoint now throws `RestEntitlementGapError` instead of the legacy warn-soft empty-Variables-IR fallback.
  - Migration: see ADR-0009 §"Migration from v0.6" or run `designspec init` to scaffold the new config shape.

  **New:**
  - `@designspec/figma-plugin` package (sixth package, browser-runtime IIFE) exports `file.json` + `variables.json` from inside Figma — supports non-Enterprise plans (no `file_variables:read` REST scope required).
  - `@designspec/figma/artifact-schemas` sub-export with three Zod schemas (`fileArtifactSchema`, `variablesArtifactSchema`, `sourceMetaSchema`) validated at the REST-write and disk-read boundaries.
  - Five new typed error classes re-exported from `@designspec/figma`: `ArtifactFileIdMismatchError`, `ArtifactInvalidError`, `ArtifactNotFoundError`, `RestEntitlementGapError`, `SchemaVersionError`. Each carries a stable `readonly code` literal and structured fields under semver. The CLI's `mapErrorToExitCode` discriminates them via `instanceof` plus cross-realm structural fallback.
  - `designspec init` adds 2 interactive questions (source preference for `file` + `variables`, and a commit-artifacts opt-in) plus 3 non-TTY flags (`--source-for-file`, `--source-for-variables`, `--commit-artifacts`).
  - `designspec pull` summary shows per-artifact source + relative age (e.g. `file: rest (fetched 2 hours ago)`).
  - `designspec validate` warns when an artifact is older than `validate.freshnessDays` (default 30 days).

  **Removed:**
  - `FigmaSourceOptions.variablesFile` — replaced by `source.variables: 'plugin'` plus the on-disk artifact at `designspec/figma/variables.json`.
  - The 402/403 warn-soft compromise — retired in favour of the typed `RestEntitlementGapError` migration prompt.

  Synchronized fixed-versioning per ADR-0007 — all six packages (including the new `@designspec/figma-plugin`) bump together at this major.

### Minor Changes

- fd0a48c: Ship per-cell token tracking so MDX `## Tokens` relates tokens to variant slots.

  **ADDED:** `groupVariantsHelper` now populates
  `VariantMatrix.entries[cellKey].tokensUsed` during the multi-axis variant
  merge — one `Partial<Component>` per sorted sibling, keyed by the cellKey
  format `${axis.name}=${axis.value}` joined by `,` (no spaces) in
  `opts.into.axes` order. The atomic-Component path is unchanged; the
  existing `Component.tokensUsed` Set-dedup union is preserved unchanged
  (consumers like `filter`/`rename`/frontmatter/style-dictionary still read
  the top-level union).

  **ADDED:** The MDX emitter's `## Tokens` section now branches on whether
  `variants.entries` carries populated per-cell tokens. Variant-set
  Components with at least one populated cell render nested-by-axis
  headings (`### {axes[0].name}={value}` → `#### {axes[1].name}={value}` →
  …) with a flat ASCII-sorted bullet list of
  `` - `{property}` → `{tokenName}` `` at each leaf. Atomic Components and
  variant-set Components with all-empty per-cell entries continue to
  render the legacy `groupTokens()` Color/Spacing/Border/… buckets — the
  existing `single-button.mdx` snapshot stays byte-identical.

  **ADDED:** The WR-04 delimiter-substring scan in `composeBody` now walks
  `c.variants?.entries[*].tokensUsed` alongside top-level `tokensUsed`;
  `renderNonDefaultCombinations` filters out entries whose only override
  field is `tokensUsed` so the `### Non-default combinations` subsection
  does not balloon for variant-set Components.

  Additive across all packages — no public-surface drift (no new exported
  types or runtime symbols). Schema version stays at 1; per-cell entries
  are body-only and do not surface in frontmatter.

  Bundled MINOR across all 6 packages per ADR-0007 fixed-versioning.

- 5e1adb9: Phase 6: Style Dictionary emitter — `@designspec/style-dictionary` ships its first real release.
  - Token IR → DTCG-shaped SD source JSON, one file per (collection, mode) under `<sourceDir>/<collection>/<mode>.json` (D6-08); dot-paths preserved structurally via `mapTokens()` with explicit collision detection at filename-derivation time (D6-11).
  - Default `style-dictionary.config.cjs` shipped as `defaultSdConfig` (Array<Config>): one CSS-custom-properties platform per mode (`:root` for Light, `[data-theme="dark"]` for Dark) with `outputReferences: true` and DTCG mode (`usesDtcg: true`). The Array<Config> shape is mandatory per RESEARCH Pitfall 1 — single-config-with-filtered-platforms shape is broken at runtime because SD's `combineJSON.js` deep-merges all `source` files BEFORE per-platform filters run, so two modes with disjoint globs but shared dot-paths collide (alphabetically-first wins, the second mode's CSS file is empty). The runner iterates the array with `new StyleDictionary(cfg)` per element, building each mode's tree independently.
  - SD invocation wrapper using `style-dictionary@^5.4.0` (Apache-2.0); function-local dynamic `await import('style-dictionary')` per RESEARCH Pitfall 3 — top-level static import breaks the tsup CJS bundle because tsup transpiles to `require()` but SD v5 is ESM-only. Function-local dynamic import works uniformly in both ESM and CJS bundles.
  - `.cjs` config files loaded via `createRequire(import.meta.url)` (RESEARCH Pitfall 2 — corrects SD v5's `loadFile.js` not handling `.cjs`). For `.js / .mjs / .ts / .json / .jsonc / .json5`, the resolver returns the absolute path string and SD loads it natively.
  - `styleDictionaryEmitter(opts) => Emitter` factory composes the full pipeline (D6-17): resolveConfig → strip → layout → mapTokens → cleanup (`fs.rm({ recursive, force })` of `<sourceDir>` per D6-20) → write source JSON → invoke SD. Issues stamped with `source: 'emitter'` per D6-15 / D5-17.
  - Missing SD config raises `SdConfigMissingError` (NOT a soft Issue) per ROADMAP success criterion #2 / ADR-0001 LOCKED no-magic-fallback contract. Recoverable SD invocation errors (heterogeneous error shapes from SD's pipeline — see RESEARCH Pitfall 8) surface as `error`-severity Issues with `source: 'emitter'` via the pure `formatSdError()` helper.
  - Determinism: byte-identical SD source JSON across runs against the same IR (T-06-determinism).
  - Multi-mode round-trip: `multi-mode-tokens` IR + `defaultSdConfig` produces `tokens.light.css` (`:root` + `--color-bg-primary: #ffffff`) and `tokens.dark.css` (`[data-theme="dark"]` + `--color-bg-primary: #111111`) with aliases preserved as `var(--…)` references (ROADMAP success criterion #3, observable in `tests/round-trip.test.ts`).
  - Cleanup: full `fs.rm({ recursive, force })` of `<sourceDir>` on each non-dryRun emit (D6-20 — directory wholly emitter-owned; `pull` is regenerative not additive).
  - Per-package public-surface drift test (D6-25) mirrors Phase 2/3/4/5 exactly — runtime exports are exactly `['styleDictionaryEmitter', 'defaultSdConfig']` and the type-only `SdEmitterOptions` is reachable via the package barrel; Phase 1 placeholder `__designspec_style_dictionary_placeholder` is gone (D6-03).
  - All five packages bump 0.4.0 → 0.5.0 under fixed-versioning (ADR-0007 / D6-30); only `@designspec/style-dictionary` actually changed in this phase.

- 5e94c7a: Phase 7: CLI integration. Ship the `designspec` binary that orchestrates source + pipeline + emitters end-to-end.
  - `designspec init [--force]` — scaffold `designspec.config.ts`, `style-dictionary.config.cjs` (re-uses `defaultSdConfig` via a custom `serializeCjs`), and `AGENT.md`. Each file is overwrite-refused independently; `init` writes the others and reports `N files written, M skipped` on stderr (exit `0` when all written or `--force` used; exit `1` when any skipped without `--force`).
  - `designspec pull [--dry-run]` — fetch Figma, run the user pipeline, emit MDX (one file per top-level component) plus Style Dictionary source JSON (one file per `(collection, mode)`). Both emitters run under partial-failure semantics — failure of one does NOT skip the other. The change manifest is written after every successful (non-dry-run) pull.
  - `designspec pull tokens` / `designspec pull components` — filter the emitters list by `Emitter.name === 'style-dictionary'` / `'mdx'` respectively. The pipeline still runs once.
  - `designspec validate [--json]` — same source + pipeline path as `pull`, but invokes no emitters and writes nothing. Reports `Issue[]` from source-adapter warnings, transform issues, and validate-side hygiene checks (PascalCase / dot-path naming, slots without `preferredComponents`, unresolved token references). Each issue carries a `figmaUrl` deep link pre-built from `Slot.nodeId` / `Component.source.nodeId`.
  - **Change manifest** — `.designspec/last-pull.json` written after every successful `pull`. Schema (semver-committed from v1, schemaVersion 1) tracks `added`/`removed`/`renamed`/`modified` for components and tokens, identity-matched by stable Figma `Component.id` / `TokenVariable.id`. Renames detected as `{ from, to }`, NOT remove + add. Renamed-AND-modified appears in `renamed` only. The `ChangeManifest` TS type is exported from `designspec`.
  - **Exit codes** — categorized per `CON-error-handling`: `0` success, `1` generic / init refusal, `2` auth (Figma 401/403), `3` figma-api (other Figma errors), `4` rate-limit (429 retries exhausted), `5` config (not found / load fail / schema invalid), `6` ir/transform (transform threw OR `validate` found error-severity issues), `7` emitter (e.g. `SdConfigMissingError`). Multi-error runs return the max-priority (lowest non-1) code: `2 > 3 > 4 > 5 > 6 > 7 > 1`.
  - **Public surface** — `designspec` re-exports `defineConfig` + `transforms` from `@designspec/core` (runtime) and the `Config`, `ResolvedConfig`, `ChangeManifest`, `ChangeManifestComponentBuckets`, `ChangeManifestTokenBuckets` types. Subpath barrels `designspec/figma`, `designspec/mdx`, `designspec/style-dictionary` re-export per-package surfaces (single-install UX per ADR-0007). The bin shim is now a 7-line trampoline that imports `main` from `dist/cli.mjs` and calls `process.exit(await main(process.argv))` — `main(argv)` itself never terminates the process.

  Synchronized fixed-versioning per ADR-0007: all five packages bump to 0.6.0 even though only `designspec` (the CLI) added new code surface this phase.

- eb470c6: Phase 8: MDX emitter rewrite to the ADR-0008 component-spec format. The `@designspec/mdx` package surface (`mdxEmitter`, `MdxEmitterOptions`) is unchanged — only the bytes the emitter writes change. The four ROADMAP success criteria for Phase 8 — frontmatter contract, schematic XML grammar, scope contract via HeaderMobile, LLM-readable smoketest — are all observable on the new output. See [ADR-0008](./docs/adr/0008-component-spec-format.md) for the full format specification.
  - **Frontmatter rewrite** (`@designspec/mdx`) — new key order with `composition` added to the `component` block, per-axis `default` added to each `variant` axis object, `tokensUsed` retains its existing shape. Empty arrays (`variants`, `props`, `slots`, `tokensUsed`, `composition`) are omitted entirely from output via `stripForEmit` pre-pass (no post-hoc string mangling). Required fields (`schemaVersion`, `source.{fileId, fileVersion, nodeId}`, `component.name`) always render. `Ir.source.designspecVersion` is now plumbed through to the body Source section instead of dropped at the strip layer.
  - **Body section rewrite** (`@designspec/mdx`) — new section order is `# {ComponentName}` → designer description (verbatim, optional) → delimited reference block containing `## Schematic` → `## Variants` (+ `### Non-default combinations` when entries exist) → `## Props` → `## Slots` → `## Tokens` → `## Notes` → `## Source`. Every body section uses an explicit `## H2` heading (inverts Phase 5's heading-less convention). Empty sections omitted; `## Source` always renders and always appears last inside the delimited region. Section table column orders for Props and Slots changed from Phase 5 per ADR-0008 § Body.
  - **Schematic XML-DSL** (`@designspec/mdx/src/body/schematic.ts`, new module) — pure hand-rolled serializer supporting the four-element grammar (`<ComponentName>`, `<Slot>`, plus `<Region>` and `<Text>` reserved for v2) with the four-rule root-tag attribute disambiguation (boolean `name?`, instance-swap `name="<Comp>"`, variant `name="a|b|c"`, text `name="value"`). v1 emits root + flat slots + flat composition leaves only; `<Region>` and `<Text>` deferred to v2 per ADR-0008. Composition children render as bare self-closing `<{ChildComponent} />` (no attributes — enforces the scope contract).
  - **Token grouping** (`@designspec/mdx/src/body/tokenGrouping.ts`, new module) — pure presentation helper partitioning `tokensUsed` into 6 fixed groups (Color, Spacing, Typography, Border, Effect, Other) by `tokenName.split('.')[0]`. Bullet-list output per group, alphabetical by property within group. Empty groups skipped. IR shape unchanged — group labels live in the renderer only.
  - **Source body section** (`@designspec/mdx/src/body/source.ts`, new module) — pure 3-bullet renderer reading `Ir.source.{fileId, fileVersion, designspecVersion}` + `Component.source.nodeId` + frontmatter `schemaVersion`.
  - **IR additive extensions** (`@designspec/core`) — `Component.composition: string[]` and `VariantMatrix.axes[].default?: string` added to types + Zod schemas. `validateIr` accepts the extended shape. Public API surface unchanged: the additions are purely type-level (`Ir`, `Component`, `VariantMatrix` are re-exported types; no new symbols). Per-package public-surface drift test stays green.
  - **Figma extractor + normalizer extensions** (`@designspec/figma`) — `extractor/components.ts` collects INSTANCE-typed descendants of each COMPONENT/COMPONENT_SET node, deduplicates against the existing `buildComponentKeyToName` lookup, warns on unresolved keys, sorts alphabetically, and populates `Component.composition`. `pickVariantAxis` in `normalizer/index.ts` reads `componentPropertyDefinitions.<axis>.defaultValue` and threads it through `groupVariantsHelper` into `VariantMatrix.axes[i].default`; missing/invalid defaults emit a `warn` Issue with `source: 'source'`. Public surface unchanged.
  - **Scope contract** — composition children in the schematic block carry NO attributes per ADR-0008 § Scope. This prevents the descendant-data-leak failure mode (where an LLM-coding-agent might walk nested Figma instance trees and synthesize attribute values not in the IR). The `HeaderMobile` fixture pair asserts this contract end-to-end.
  - **Test fixture sweep** — legacy `.mdx` text fixtures under `packages/mdx/tests/fixtures/mdx/` replaced with ADR-0008-shaped goldens. IR `.ts` fixtures extended with the new fields. New `HeaderMobile` fixture pair materialized as the success-criterion-#4 LLM-readability smoketest target. CLI e2e fixture sweep (`@designspec/cli`) verified unaffected: CLI e2e tests use within-run byte-equality + filename-presence checks only, with zero committed `.mdx` goldens to regenerate — green unchanged after the emitter rewrite.
  - **Canonical example** — `docs/examples/component-spec.mdx` (byte-equal copy of the `HeaderMobile` golden) shipped for Phase 9's documentation reference to embed.
  - **Zero new runtime or devDeps** — `yaml@~2.8.0` dep from Phase 5 stays. Schematic + token-grouping + source modules are pure in-package code.

  Synchronized fixed-versioning per ADR-0007 — all five packages bump together at this minor.

- 43daf95: Instance & layer bindings — close the `componentPropertyReferences` loop (ADR-0010 follow-up).

  **`@designspec/core`** — additive IR-shape change: `NodeBase` gains one new optional field `visibleBoundProp?: string` (extracted from Figma's `componentPropertyReferences.visible`). Applies to all four node kinds (`TextNode`, `InstanceNode`, `ElementNode`, `SlotNode`). The new field is additive and optional; the Zod schema and `validateIr` accept the existing IR shape unchanged. Public surface is unchanged (`NodeBase` remains un-exported).

  **`@designspec/figma`** — extractor producer now wires Figma's `componentPropertyDefinitions` (on COMPONENT_SETs) and `componentPropertyReferences` (on layers inside variant trees) through to the IR:
  - COMPONENT_SET prop pull-through — `normalizeComponent` threads the parent set's `componentPropertyDefinitions` into `extractProps` for variant children.
  - `buildComponentKeyToName` gains a secondary node-id → name index so in-file INSTANCEs (which carry `componentId` but no `componentKey` in REST) resolve to the actual component name.
  - Walker populates `InstanceNode.overrides` from `node.componentProperties` (TEXT / BOOLEAN-as-string-literal / INSTANCE_SWAP-resolved-to-component-path / VARIANT).
  - Walker populates `InstanceNode.boundProp` from `componentPropertyReferences.mainComponent`.
  - Walker populates `TextNode.boundProp` from `componentPropertyReferences.characters` (closes the explicit Phase 8.2 deferral at `tree.ts:224-227`).
  - Walker populates `NodeBase.visibleBoundProp` from `componentPropertyReferences.visible` on every node kind.

  **`@designspec/mdx`** — schematic emitter renders four new attribute categories with kebab-case Figma-source terminology; literals as `attr="value"`, prop bindings as `attr={propName}`:
  - `visible-when="<propName>"` (all kinds) — conditional-rendering binding.
  - `component-name="<resolved>"` (InstanceNode) — emitted when the resolved component name differs from the layer name OR when a `main-component` binding is present.
  - `main-component={<propName>}` (InstanceNode) — instanceSwap prop binding.
  - `characters={<propName>}` (TextNode) — coexists with literal body content.
  - `InstanceNode.overrides` literals → `<k>="<value>"`; forwards → `<k>={<propName>}` (existing behaviour preserved).

  Other emitter changes:
  - Strict instance-tokens drop — `InstanceNode` does NOT render its resolved `tokens[]` as attrs in the parent schematic; tokens belong in the child component's own spec.
  - Verbose VARIANT-axis serialization — every VARIANT axis selection is emitted on every instance, including values that match the child's defaults.
  - Attribute ordering: visibility → identity → bindings → overrides; alpha-sort within each category. Preserves CON-mdx-stability-rules byte-identical determinism.
  - WR-02 warn-Issue removed — `TextNode` with both `boundProp` and non-empty `content` is now the normal path.

  This is the producer + emitter wiring half of ADR-0010 (Phase 8.2 shipped the tree-shaped IR + structural emitter).

  **Phase 08.4 follow-up — close the three smoketest divergences identified during 08.3 human-verify:**
  - **D8.4-01** (`@designspec/figma`) — `buildComponentKeyToName`'s node-id branch now walks `meta.componentSetId` to the parent COMPONENT_SET's name when the resolved component is itself a variant cell. Three downstream consumers (`tree.ts` INSTANCE branch, `resolveSwapValue`, and `extractProps.preferredValues`) consume the rewritten lookup transparently — INSTANCE references to variant cells now resolve to `"Button"` instead of `"variant=primary, size=s, state=default"`. Silent fallback when `componentSetId` is absent or the parent name is empty (no new Issue category).
  - **D8.4-02** (`@designspec/mdx`) — `renderInstanceOverrideAttrs` prepends a suppression filter: when both `<base>` (BOOLEAN, literal `"false"`) and `<base>-instance` (INSTANCE_SWAP) are present in `InstanceNode.overrides`, the `<base>-instance` entry is suppressed in the emitted schematic. The `<base>` BOOLEAN attr is preserved. Forward-bound BOOLEAN values (`{ prop }`) never trigger suppression (runtime decides truthiness); forward-bound `-instance` entries are subject to suppression iff paired with literal-`"false"` BOOLEAN.
  - **D8.4-03** (`@designspec/figma` + `@designspec/core` + `@designspec/mdx`) — `extractProps` projects `defaultValue` for INSTANCE_SWAP kinds, resolved via the same `componentKeyToName` lookup. Additive optional field on the IR: `Prop.instanceSwap.default?: string` (type + Zod schema). Frontmatter `props:` table emits `name → kind → default? → allowedComponents` per Pattern S5 conditional spread. Body props table renders `escapeCell(p.default)` when set, else em-dash. Delimiter scan extends to cover `instanceSwap.default`.

  Public surface drift: `Prop` is a discriminated-union type with an additive optional variant field — public-surface drift count unchanged (Pattern from 08.3's `NodeBase.visibleBoundProp`). Bundled with the same MINOR release family as 08.3 — no new changeset entry.

- 672759e: Lean MDX output — frontmatter is provenance, body is the contract. See [ADR-0012](../docs/adr/0012-lean-mdx-output.md).
  - **Frontmatter shrink** — `designspec.{schemaVersion, generator, source}` + `component.name` only. `component.props`, `component.variants`, `component.slots`, `component.tokensUsed`, `component.composition` dropped from frontmatter (still rendered in body sections; available in the IR JSON sidecar for structured-data consumers).
  - **Generator consolidation** — `designspec.generator: designspec@<version>` (single string in frontmatter). The body `## Source` block is removed; its content is now solely in the frontmatter.
  - **Body section order locked** — Schematic → Variants → Props → Slots → Tokens → Notes. Empty sections omitted. `## Source` removed entirely.
  - **Schematic root-tag override** — When a component-set wrapper's root `ElementNode.name` (lowercased) matches a variant-axis name (lowercased), the root tag is substituted with `component.name`. Depth-0 only; the override flows through the same `sanitizeTagName` JSXIdentifier-safe pipeline as the regular path. ADR-0010 grammar unchanged.
  - **Tokens compaction** — Atomic components emit a flat list (no `**Color**` / `**Spacing**` / `**Typography**` / `**Border**` / `**Effect**` / `**Other**` buckets). Variant-set components suppress no-info axes from the hierarchy, calling them out once via `*Tokens do not vary by \`A\`.\*`.
  - **Props table reshape** — 4-column → 3-column (`| name | kind | default |`; `allowed` column dropped). Non-empty `allowedComponents` surface as an interleaved `- allowed: foo, bar` sub-bullet directly under the row, with break-resume table layout.
  - **`#nodeId` strip** — Prop names in the body Props table are bare. Node IDs remain accessible through the IR JSON sidecar.
  - **Cosmetic fixes** — Trailing whitespace trimmed on text-default cells; uninformative `instanceSwap` rows (no `allowedComponents`, no `default`) suppressed via strict triple-conjunction.

  Public package surface (`mdxEmitter`, `MdxEmitterOptions`) is unchanged — only the bytes the emitter writes change. Pre-release: no consumers depend on the prior frontmatter shape, so no defensive migration treatment.

- 154c2e4: Phase 2 — Core IR & interfaces. `@designspec/core` now ships the complete public surface downstream packages compile against: the Token IR (`TokenCollection`, `TokenMode`, `TokenVariable`, `TokenValue`) and Component IR (`Component`, `Prop`, `Slot`, `TokenReference`, `VariantMatrix`) as TypeScript types AND Zod 4 schemas, with a `validateIr` runtime validator that throws `Error` with `z.prettifyError`-formatted path-and-message diagnostics; the four semver-committed contracts `SourceAdapter`, `Emitter`, `Logger`, and `Issue` (with `IssueLocation` and the `warn`/`error`/`info` helpers); the `consoleLogger` reference implementation; the `Config` and `ResolvedConfig` types together with `ConfigSchema`, `validateConfig`, and the `defineConfig` identity helper for type-inference at the call site; the `Transform` and `TransformContext` types (the runner ships in Phase 3); and the IR helpers `findComponent`, `findToken`, `mapComponents`, and `mapTokens` (immutable, structurally-shared). Compile-time drift detection asserts each Zod schema infers to its TypeScript counterpart exactly. Under fixed-versioning the four downstream packages bump from `0.0.0` to `0.1.0` alongside `@designspec/core`; their public APIs are unchanged in this phase.
- db66248: Phase 3 — Pipeline runner and four built-in transforms. `@designspec/core` now ships `runPipeline(ir, transforms, ctx)` (synchronous, returns `{ ir, issues }`; owns the `report` closure that stamps `source: 'transform'` per the locked Phase 2 `Issue` shape; lets transform exceptions propagate per ADR-0004 / CON-error-handling so Phase 7's CLI can attach the offending transform's name and exit 6) and the `transforms` namespace exposing the four built-ins: `filter` (predicate-based inclusion plus dangling-reference cleanup across `Prop.allowedComponents`, `Slot.preferredComponents`, and `tokensUsed[]`, with cleanup audited via `info` Issues and dangling alias refs surfaced via `warn`); `rename` (component- and token-name mappers that update IR-internal references — `Prop.allowedComponents`, `Slot.preferredComponents`, `TokenReference.tokenName` — in lockstep, with collisions reported as `warn`; token aliases are NOT rewritten because `TokenValue.alias.ref` is by `TokenVariable.id`, not name); `groupVariants` (collapses loose Figma variant components into a parametric `Component` with a populated `VariantMatrix.axes[0]` — the same algorithm Phase 4's Figma default normalizer reuses via the publicly re-exported `groupVariantsHelper`); and `annotate` (component description override plus `slotHints` rendered into `Component.notes[]` so the locked Phase 2 IR shape stays unchanged). Under fixed-versioning all five packages bump from `0.1.0` to `0.2.0`; only `@designspec/core` actually changed in this phase.
- 98b7297: Phase 4: Figma source adapter. `@designspec/figma` now ships `figmaSource(opts) => SourceAdapter` (D4-21) implementing the full Figma → IR pipeline: REST client with `X-Figma-Token` auth (D4-03), retry/backoff per Figma's `Retry-After` header capped at 60s (D4-02 — Pitfall 2 multi-day-Retry-After mitigation) with full-jitter exponential backoff (base 500ms, cap 8s, max 3 retries) on 429-without-Retry-After and one retry on 5xx, structured `FigmaApiError` for non-recoverable failures (D4-05); Variables → Token IR with two-pass `numericId → key` alias resolution (D4-12), cross-collection alias support, multi-mode (light/dark) round-trip, defensive empty-key fallback (Pitfall 8); component traversal with parent-set tracking (Pitfall 5) feeding `groupVariantsHelper` from core (D4-08 — imperative composition, NOT through `runPipeline`, so adapter-side issues stamp `source: 'source'` per D8); `BOOLEAN`/`TEXT`/`INSTANCE_SWAP` → `Prop`, `VARIANT` feeds `VariantMatrix` only (never `Prop[]`), `SLOT` → `Slot` with graceful degradation (D4-15 — empty slots is legitimate, debug log not warn) and `#0:N` suffix sanitization with dedup (Pitfall 6); `Component.description` read verbatim from Figma metadata (Pitfall 4); token-reference detection on fills/strokes/effects/typography ONLY when `boundVariables` reports the binding (D4-17, D4-20 strict no-inference) — typography path nested under `style` (D4-18) plus `styleOverrideTable` Record iteration (D4-19); opt-in `inferTokens()` transform exported as a flat symbol from `@designspec/figma` (D4-10) reserving `opts.exact: false` for future tolerance modes (D4-11). Auth token sourced from `FIGMA_TOKEN` env var (or `opts.token` test-only override per D4-21) — NEVER written to disk (REQ-constraints), NEVER logged in `meta` (Logger.ts:13-16 + D4-30). One live test gated on `FIGMA_TOKEN` + `FIGMA_TEST_FILE_ID` env vars (D4-24); CI excludes via Phase 1 D1-10's two-config-file pattern. All five packages bump to 0.3.0 under fixed-versioning (ADR-0007); only `@designspec/figma` actually changed in this phase.
- a297983: Phase 5: MDX emitter. `@designspec/mdx` now ships `mdxEmitter(opts) => Emitter` (D5-16) implementing the full IR -> MDX file pipeline: deterministic `renderComponent()` pure boundary (D5-10) wrapping `serializeFrontmatter()` (yaml v2 with sortMapEntries + four-group key ordering — D5-04 / D5-05) and `composeBody()` (D5-07: verbatim Figma description + delimited reference section + optional ## Notes bullets). The reference block is enclosed in `<!-- designspec:reference:start -->` / `<!-- designspec:reference:end -->` HTML-comment delimiters so the writer can splice fresh content in-place while preserving every byte of user-authored prose outside the markers (D5-08 — round-trip preservation). Four delimiter edge cases handled with explicit warn Issues: missing-end (refuse-to-overwrite), multi-pair (collapse-outermost-with-warn), user-moved markers (silently respected), and Figma description containing a literal delimiter (warn but proceed — T-5-02). Determinism enforced structurally via `stripForEmit()` pre-pass (D5-11): drops `source.pulledAt` and per-component `source.fileName`/`designspecVersion` from frontmatter, strips `Slot.nodeId` from every slot per the D2-23 invariant (T-5-01 — emitters MUST NOT serialize this field), and pre-sorts `Component.props`/`slots`/`tokensUsed` while preserving Figma's variant axis value order and transform-author-controlled `Component.notes` order. Filename derivation via in-package `toKebabCase()` (D5-12) — zero new dep — handles PascalCase, camelCase, acronyms (HTMLParser -> html-parser), special characters, and provides T-5-03 path-traversal hardening by replacing every non-`[a-z0-9-]` character with `-`. Cleanup of removed components (Epic E4) uses a frontmatter-marker discriminator (`designspec.schemaVersion` present) to distinguish emitter-produced files from user-parked .mdx, deleting only the former when their `component.name` is no longer in the IR (D5-13). `EmitContext.dryRun: true` skips all FS writes/deletes but still populates `EmitResult.written`/`removed` with planned paths (D5-14). All Issues constructed via `warn`/`error`/`info` helpers from `@designspec/core` and stamped with `source: 'emitter'` per the Phase 4 D4-29 cross-cutting pattern (D5-17); ALL logging routes through `EmitContext.log` — no `console.*` anywhere in `@designspec/mdx` (D5-18). One new runtime dependency added: `yaml: ~2.8.0` (eemeli/yaml — chosen over `js-yaml` because its `sortMapEntries` comparator receives full `Pair` nodes enabling parent-path-sensitive ordering; ISC license, zero runtime deps; D5-04 / D5-24). Three committed `.mdx` snapshot fixtures under `packages/mdx/tests/fixtures/mdx/` give reviewable Git diffs on any future format change (D5-20). Per-package public-surface drift test (D5-23) mirrors Phase 2/3/4 exactly — runtime exports are exactly `['mdxEmitter']` and the type-only `MdxEmitterOptions` is reachable via the package barrel. All five packages bump to 0.4.0 under fixed-versioning (ADR-0007 / D5-28); only `@designspec/mdx` actually changed in this phase.
- af46ad0: **Breaking layout change — every emitter now writes under a unified `.designspec/` root.**

  The default output tree after `designspec init && designspec pull` is now:

  ```
  .designspec/
  ├── specs/                       # mdxEmitter (per-component .mdx)
  ├── tokens/
  │   ├── source/**/*.json         # styleDictionaryEmitter source tree
  │   └── dist/                    # Style Dictionary CSS output
  │       ├── tokens.light.css
  │       └── tokens.dark.css
  ├── last-pull.json               # change manifest
  └── last-pull.ir.json            # IR snapshot for the next pull's diff
  ```

  The init template's `outDir` default is now `'./.designspec'` (was `'./specs'`). `mdxEmitter` writes into `<outDir>/specs/`. `styleDictionaryEmitter` defaults `sourceDir` to `<outDir>/tokens/source/` (was `ctx.outDir`). The bundled `style-dictionary.config.cjs` template's `source` globs and `buildPath` carry the `.designspec/` prefix (`.designspec/tokens/source/**/<Mode>.json` and `.designspec/tokens/dist/`). The manifest writer is now anchored to `outDir` — `<outDir>/last-pull.json` + `<outDir>/last-pull.ir.json` — rather than the hardcoded `<configDir>/.designspec/` it used before.

  **Why.** This structurally closes the silent-data-loss bug from `PROPOSAL-style-dictionary-outdir-clobber.md`. The SD emitter's destructive D6-20 full-rewrite step (`fs.rm(sourceDir, { recursive, force })`) previously defaulted `sourceDir` to `ctx.outDir`, wiping every sibling emitter's output without any error or warning — verified end-to-end in a 2026-05-11 smoketest where mdxEmitter wrote a 17,513-byte MDX file that survived for milliseconds before SD's `fs.rm` swept it. The new default puts SD inside its own dedicated subtree. A runtime collision guard now throws BEFORE `fs.rm` when any caller passes a `sourceDir` equal to `ctx.outDir` OR a strict parent of it — naming both paths verbatim in the error message so misconfiguration is diagnosable without grepping source. Together the two layers make the bug structurally impossible: even copy-pasting an old `sourceDir: ctx.outDir` from a stale README cannot reach the destructive `fs.rm`. No README path snippets needed updating — `README.md` only references package layout, not the user-facing output tree.

  **Migration.** Breaking change with no deprecation cycle (pre-1.0 per ADR-0007's synchronized fixed-versioning convention — minor bumps absorb breaking changes until v1.0). Existing projects must move artifacts manually OR re-scaffold:

  ```sh
  # Easiest — re-scaffold with the new defaults.
  rm -rf ./specs ./tokens && designspec init --force

  # OR migrate in place.
  mkdir -p .designspec
  mv ./specs   .designspec/specs
  mv ./tokens  .designspec/tokens
  # If you have a checked-in style-dictionary.config.cjs, rerun init --force
  # to regenerate it with the new .designspec/-prefixed source globs + buildPath,
  # OR hand-edit the existing file to prefix both with `.designspec/`.
  ```

  Users with a custom `outDir` need to update their `style-dictionary.config.cjs` `source` globs and `buildPath` to match the new prefix; running `designspec init --force` regenerates the SD config from `defaultSdConfig`. `.designspec/last-pull.json` is unchanged in the default case (the writer now anchors to `config.outDir`, and the default is `./.designspec` — so the physical path is identical to before, and existing diff history survives the upgrade). Users with a custom `outDir` will get a fresh manifest at the new `<outDir>/last-pull.json` location; the first post-upgrade `pull` reports "everything added".

- bda0d42: **Breaking layout change — Figma plugin artifacts now live under the unified `.designspec/` root.**

  The default Figma plugin artifacts directory moved from `./designspec/figma/` to `./.designspec/figma/`. Concretely: `DEFAULT_ARTIFACTS_DIR` exported from `@designspec/figma` is now `'.designspec/figma'`; `designspec init` writes its sentinel at `.designspec/figma/.gitkeep` (with `--commit-artifacts yes`) or appends `.designspec/figma/` to `.gitignore` (with `--commit-artifacts no`); the stdout plugin-guidance block now displays `./.designspec/figma/` as the canonical drop point for `file.json`, `variables.json`, and `source.meta.json`.

  **Why.** This closes the loop opened by `.changeset/quick-260511-lr3-designspec-root-layout.md`, which moved every emitter's OUTPUT under `outDir: './.designspec'`. The Figma plugin's INPUT artifacts were the only piece still rooted at a dotless sibling — every freshly-initialized project ended up with two top-level designspec-related directories (`./.designspec/` for outputs, `./designspec/` for inputs) and the AGENT.md template's claim that "all designspec output lives under the unified `./.designspec/` root" was not literally true. After this change INPUT and OUTPUT share one top-level root and the claim holds. The leading dot also matches the prevailing convention for tool-managed directories (`.git/`, `.changeset/`, `.vscode/`).

  **Migration.** Breaking change with no deprecation cycle (pre-1.0 per ADR-0007's synchronized fixed-versioning convention — minor bumps absorb breaking changes until v1.0). No migration tooling is shipped — there are no released users yet. Existing in-development checkouts:

  ```sh
  # Move the artifact directory into the unified root.
  mv designspec/figma .designspec/figma
  rmdir designspec 2>/dev/null   # remove the now-empty dotless parent

  # Update .gitignore if you have commitArtifacts: no
  sed -i 's|^designspec/figma/$|.designspec/figma/|' .gitignore
  # (or: re-run `designspec init --force --commit-artifacts no` to re-append the canonical line)
  ```

  Users with a custom `artifactsDir` override in `designspec.config.ts` (`figmaSource({ artifactsDir: '...' })`) are unaffected — the override is honoured verbatim by `resolveArtifactsDir`; only the default value moved.

  ADR-0009's historical body (path examples at lines 64, 76, 88, 155, 190) is **not** rewritten — an "Update (2026-05-13)" note appended at the bottom records the move and supersedes the historical examples for current-default purposes.

- 695f8a8: Add optional `nodeName?: string` to `TokenReference`. The figma normalizer
  stamps the originating descendant node's `name` on bindings that live below
  the COMPONENT root; root-level bindings carry no `nodeName`. MDX `## Tokens`
  renders descendant bindings as ``- `{property}` (`{nodeName}`) → `{tokenName}` ``
  to disambiguate same-property bindings across siblings (e.g. button outer
  `border` vs descendant `shape` strokes both labeled `border`). Dedup tuples
  in `extractTokenRefs` and `groupVariants` merge extend to
  `(property, tokenName, nodeName)`; `stripForEmit` sort gains a tertiary key
  on `nodeName ?? ''`. Additive — no breaking changes for existing producers
  or consumers.

### Patch Changes

- Updated dependencies [8358e91]
- Updated dependencies [fd0a48c]
- Updated dependencies [5e1adb9]
- Updated dependencies [5e94c7a]
- Updated dependencies [29f9fd4]
- Updated dependencies [eb470c6]
- Updated dependencies [fac9f69]
- Updated dependencies [43daf95]
- Updated dependencies [154c2e4]
- Updated dependencies [db66248]
- Updated dependencies [98b7297]
- Updated dependencies [a297983]
- Updated dependencies [af46ad0]
- Updated dependencies [bda0d42]
- Updated dependencies [695f8a8]
  - @designspec/core@1.0.0
