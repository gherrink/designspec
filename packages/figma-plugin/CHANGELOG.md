# @designspec/figma-plugin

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
