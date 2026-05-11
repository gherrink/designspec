# Phase 8: mdx-emitter-rewrite - Context

**Gathered:** 2026-05-11 (assumptions mode)
**Status:** Ready for planning

<domain>
## Phase Boundary

Rewrite `@designspec/mdx`'s OUTPUT FORMAT to produce the new component-spec contract defined in [ADR-0008](../../../docs/adr/0008-component-spec-format.md) and `docs/technical-spec.md` § MDX Output Format. The emitter's package surface (`mdxEmitter`, `MdxEmitterOptions`) stays unchanged from Phase 5 — only the bytes the emitter writes change.

In scope:
- **Frontmatter rewrite**: new key order with `composition` added to the `component` block, `default` added to each `variant` axis object, `tokensUsed` retains its existing shape. Empty arrays omitted entirely from output (`variants`, `props`, `slots`, `tokensUsed`, `composition` all subject to omit-empty).
- **Body section rewrite**: new section order is `# {ComponentName}` → designer description (verbatim, optional) → delimited block containing `## Schematic` → `## Variants` → `## Props` → `## Slots` → `## Tokens` → `## Notes` → `## Source`. Every section has an explicit `## H2` heading (inverts Phase 5's compose.ts heading-less convention). Empty sections omitted, except `## Source` which always renders and always appears last.
- **Schematic XML-DSL serializer**: new in-package pure module emitting the four-element grammar (`<ComponentName>`, `<Slot>`, `<Region>`, `<Text>`) with the four-rule root-tag attribute disambiguation (boolean `name?`, instance-swap `name="<Comp>"`, variant `name="a|b|c"`, text `name="value"`). v1 emits root + flat slots + flat composition leaves only; `<Region>` and `<Text>` deferred.
- **Token grouping**: pure presentation helper that partitions `tokensUsed` by `tokenName.split('.')[0]` into the 6-bucket label table from ADR-0008 (`Color`, `Spacing`, `Typography`, `Border`, `Effect`, `Other`). Bullet-list output per group, alphabetical-by-property within each group.
- **Source section**: new renderer reading `Ir.source.{fileId, fileVersion, designspecVersion}` + `Component.source.nodeId` (already in IR; `designspecVersion` is currently dropped by `stripForEmit` — Phase 8 plumbs it through).
- **IR minimal extensions**: add `Component.composition: string[]` and `VariantMatrix.axes[].default?: string` to `@designspec/core` types + schemas; extend Phase 4's `defaultNormalizer` to populate both. Cross-package work that the rewrite cannot avoid (the emitter receives `Ir` only — it cannot derive composition or per-axis defaults from outside).
- **Test fixture sweep**: replace legacy `.mdx` text fixtures under `packages/mdx/tests/fixtures/mdx/` with ADR-0008-shaped goldens; extend IR `.ts` fixtures to populate the new fields; materialize a `HeaderMobile`-shaped fixture pair as the success-criterion-#4 smoketest target (original smoketest file at `~/tmp/designspec-smoketest/specs/header-mobile.mdx` no longer exists on disk — verified). Sweep `@designspec/cli` e2e fixtures whose MDX goldens are output by the legacy emitter.
- **Bundled minor changeset** at phase close — all 5 packages bump together per fixed-versioning precedent (D1-14 / D5-28); `0.5.0` → `0.6.0` (note: Phase 7 already shipped `0.6.0` per `07-08-PLAN.md` — confirm current baseline at plan-phase time and select the next version accordingly).

Out of scope for this phase:
- `<Region>` and `<Text>` schematic elements — deferred to v2 (no extractor signal; inferring region names heuristically would reintroduce the descendant-leak failure mode ADR-0008 is designed to prevent).
- `<Repeat>` schematic element — ADR-0008 § Reserved for v2.
- Attributes on nested `<ChildComponent />` instances — ADR-0008 § Reserved for v2 (instance-override flattening).
- New CLI commands or flags — Phase 7 owns the CLI surface; Phase 8 changes only what the emitter writes.
- Style Dictionary changes — Phase 6 owns; SD output untouched.
- Documentation reference content for the new format — Phase 9 owns; Phase 8 produces ONE canonical example MDX file that Phase 9 will reference.
- Materializing per-combination overrides in `VariantMatrix.entries` — the current normalizer does not produce them (multi-axis sets flatten to notes per D4-09); Phase 8's "Non-default combinations" body subsection renders correctly for future data but will be empty in v1 practice.
- Bumping `designspec.schemaVersion` past `1` — ADR-0008 keeps it at `1`; packages are pre-v1.0 (0.5.0+) so the format-stability semver commitment hasn't engaged.
</domain>

<decisions>
## Implementation Decisions

### IR scope & Figma extractor (minimal extensions only)

- **D8-01:** Extend `@designspec/core`'s IR with two additive fields:
  - `Component.composition: string[]` — sub-component names referenced inside this component. Populated by extending Phase 4's extractor (see D8-04). Empty array allowed but emitter omits the frontmatter `composition:` key when length === 0 per D8-08.
  - `VariantMatrix.axes[].default?: string` — optional per-axis default value. Populated by threading Figma's `componentPropertyDefinitions.<axis>.defaultValue` through `pickVariantAxis` (`packages/figma/src/normalizer/index.ts:186-209`).
- **D8-02:** Both fields land in `packages/core/src/ir/types.ts` with matching additions in `packages/core/src/ir/schema.ts`. `validateIr` accepts the extended shape. Core's public-surface drift test bumps to cover the new field shapes (the `Ir` / `Component` / `VariantMatrix` types are re-exported, so the test only needs to assert the symbol count is unchanged).
- **D8-03:** NO `schematic: SchematicNode[]` tree on `Component`. The schematic body is synthesized entirely in the emitter from `{ component, composition }`. Reason: keeps the IR small, defers the structural-tree decision until v2 actually needs `<Region>` / `<Text>` from a Figma signal that doesn't yet exist; preserves D-04 "MDX-shaped, not MDX-required" framing — the structural data lives in the spec format, not in the canonical IR.
- **D8-04:** Extend `packages/figma/src/extractor/components.ts` to collect INSTANCE-typed descendants of each COMPONENT/COMPONENT_SET node. Resolve their `componentId` / `componentKey` against the existing `buildComponentKeyToName` lookup (the same helper that powers `extractProps` at `packages/figma/src/normalizer/props.ts:50-52` and `extractSlots` at `packages/figma/src/normalizer/slots.ts:74-83`). Deduplicate by name. Drop references to components not in scope (unresolved keys) with a `warn` Issue tagged `source: 'source'`. Sort alphabetically before assigning to `Component.composition`. **Out of scope:** walking nested instances inside slot default content (treat slots as scope boundaries — the extractor stops at the slot, not inside it).
- **D8-05:** Extend `pickVariantAxis` in `packages/figma/src/normalizer/index.ts` to read `defaultValue` from `componentPropertyDefinitions.<axis>` and thread it through `groupVariantsHelper` into `VariantMatrix.axes[i].default`. If the source `defaultValue` is missing or not one of `axis.values`, omit `default` for that axis (do NOT synthesize from the first-value heuristic) and emit a `warn` Issue with `location: { componentName }` so users can see the gap.
- **D8-06:** `Component.composition` and `VariantMatrix.axes[i].default` are optional in the IR sense — the public-surface drift tests for `@designspec/core` and `@designspec/figma` must still pass without modification (the additions are purely additive). Phase 4's per-package drift test (D4-22) stays.

### Frontmatter — key order, omit-empty-arrays, schema version

- **D8-07:** Top-level frontmatter key order (ADR-0008 § Determinism rules, line 292): `designspec` → `component`. Within `designspec`: `schemaVersion` → `source`. Within `source`: `fileId` → `fileVersion` → `nodeId`. Within `component`: `name` → `variants` → `props` → `slots` → `tokensUsed` → `composition`. Enforced by extending `packages/mdx/src/frontmatter/keyOrder.ts`'s `COMPONENT_ORDER` / `SOURCE_ORDER` constants — alphabetical fallback for unknown keys preserved (D5-05).
- **D8-08:** **Omit-empty-arrays rule.** `variants`, `props`, `slots`, `tokensUsed`, `composition` are omitted from frontmatter output entirely when their array length is 0. Implementation: `stripForEmit` (or a sibling pre-pass in `render.ts`'s `buildFrontmatterValue`) deletes the keys before YAML serialization — NOT post-hoc text manipulation of the serialized string. Required-fields stay (`schemaVersion`, `source.{fileId, fileVersion, nodeId}`, `component.name`); they always render.
- **D8-09:** Per-object field order inside the frontmatter arrays:
  - `variants[i]`: `name` → `values` → `default` (omit `default` if absent — see D8-05).
  - `props[i]`: `name` → `kind` → `default` (omit `default` for `instanceSwap` and when absent) → `allowedComponents` (instance-swap only, omit otherwise).
  - `slots[i]`: `name` → `preferredComponents` → `hasDefaultContent` → `description` (omit `description` if absent). Note: this order differs from Phase 5's emitted frontmatter; the Slots body **table** column order is different again (see D8-15).
  - `tokensUsed[i]`: `property` → `tokenName`.
  Enforced by `keyOrder.ts` per-path overrides.
- **D8-10:** `designspec.schemaVersion` stays at `1`. ADR-0008 and `docs/technical-spec.md:251` both keep it at 1; packages are pre-v1.0 (0.5.0+) so the v1 format-semver commitment has not engaged. `packages/mdx/src/writer/cleanup.ts:59-67`'s discriminator check (`typeof === 'number'`) continues to match all emitter-produced files; no orphan-file risk.
- **D8-11:** **Schema-version bump policy for v1+**: if a future ADR ships a non-additive frontmatter change AFTER 1.0, schemaVersion bumps to 2 and cleanup's discriminator stays unchanged (it still recognizes v1-shaped orphans for deletion, since the check is `typeof === 'number'`, not `=== 1`). Out of scope for Phase 8.

### Body — section order, headings, delimiter preserved

- **D8-12:** Body shape (per ADR-0008 lines 99-162 + technical-spec lines 283-348):
  ```
  # {Component.name}

  {designer description verbatim — omit this line + blank line entirely if Component.description absent}

  <!-- designspec:reference:start -->

  ## Schematic
  {fenced xml block — D8-16}

  ## Variants
  {table — D8-13}

  ### Non-default combinations
  {bullet list from VariantMatrix.entries — D8-14}

  ## Props
  {table — D8-15}

  ## Slots
  {table — D8-15}

  ## Tokens
  {grouped bullet list — D8-18}

  ## Notes
  {bullets from Component.notes — D8-17}

  ## Source
  {3 bullets — D8-19}

  <!-- designspec:reference:end -->
  ```
  Every body section above is an `## H2` heading except `### Non-default combinations` (subsection of Variants, `### H3`). Empty sections omitted entirely (no empty heading, no placeholder text). The `## Source` section ALWAYS renders and ALWAYS appears last inside the delimited region.
- **D8-13:** Variants section: 3-column markdown table `| axis | values | default |`. One row per `VariantMatrix.axes[i]`. `values` joined by `, ` (comma-space) preserving Figma order (per `stripForEmit.ts:60` — variant value order is preserved, not sorted). `default` cell: emit the value, or `—` (em-dash) when `axes[i].default` is absent. Single-axis sets with only one value were already filtered at the IR level by Phase 4 — no special handling needed.
- **D8-14:** "Non-default combinations" subsection: emit `### Non-default combinations` then one bullet per `VariantMatrix.entries[key]`, formatted as `` - `{key}` — {summary} `` where `{summary}` describes the override (e.g. "uses tokens spacing.lg, color.danger.bold" if `entries[key].tokensUsed` differs from the parent). For v1, render the bullet body as ``"sparse override on " + Object.keys(entries[key]).join(', ')`` (i.e. list which `Component` fields are overridden in the Partial) — this is a faithful but minimal v1 surface. Omit the entire `### Non-default combinations` subsection when `entries` is empty (the v1 reality).
- **D8-15:** Section table column orders (CRITICAL — these differ from Phase 5):
  - **Props**: `| name | kind | default | allowed |` — `default` shows the value for boolean/text or `—` for instanceSwap; `allowed` shows comma-joined `allowedComponents` for instanceSwap or `—` otherwise. Sorted alphabetically by `name` (matches `stripForEmit.ts:56-60` precedent).
  - **Slots**: `| name | preferred | default content | description |` — `preferred` comma-joins `preferredComponents` or `—`; `default content` is `yes`/`no`; `description` is the slot description or `—`. Sorted alphabetically by `name`.
- **D8-16:** Schematic block: fenced code block with language tag ` ```xml ` (per ADR-0008 § Formatting & whitespace, lines 246-256). Exactly one trailing newline inside the fence. New in-package module at `packages/mdx/src/body/schematic.ts` — pure function `renderSchematic(component, composition): string`. Body inserted between the `## Schematic` heading and the next `## H2`.
- **D8-17:** Notes section: one Markdown bullet per `Component.notes[i]`, preserving the array order (transform-author-controlled order is meaningful per D5-10 precedent). Section omitted when `notes.length === 0`.
- **D8-18:** Tokens section is NOT a markdown table — it's a series of group-headed bullet lists. Format:
  ```
  **{Group label}**
  - `{property}` → `{tokenName}`
  ```
  Groups appear in the fixed order from ADR-0008's table (Color → Spacing → Typography → Border → Effect → Other). Empty groups skipped. Within each group, alphabetical-by-`property` (matches `stripForEmit.ts:63-66`'s tuple sort). Single blank line between groups.
- **D8-19:** Source section: 3 bullets, fixed text:
  ```
  ## Source

  - Figma file `{Ir.source.fileId}` @ version `{Ir.source.fileVersion}`
  - Node `{Component.source.nodeId}`
  - Generated by `designspec` v{Ir.source.designspecVersion}, schema v{schemaVersion}
  ```
  Backticks around file/version/node IDs. `schemaVersion` from the frontmatter (constant `1` per D8-10).

### Schematic XML-DSL serializer (new module)

- **D8-20:** New file `packages/mdx/src/body/schematic.ts`, pure function `renderSchematic(component: SerializableComponent, composition: readonly string[]): string`. Zero new deps — hand-rolled. Returns a multi-line string ready to be wrapped in the ` ```xml ` fence.
- **D8-21:** Root-tag attribute order (per ADR-0008 lines 208-215 + technical-spec lines 386-391):
  1. Variant axes in Figma's variant-property order (i.e. `component.variants.axes[i].name` order, not sorted).
  2. Boolean props alphabetical by name (the `?` suffix excluded from sort key).
  3. Text props alphabetical by name.
  4. Instance-swap props alphabetical by name.
- **D8-22:** Attribute disambiguation rules (per ADR-0008 lines 193-199 + technical-spec lines 375-380), evaluated **in order, first match wins**:
  1. Boolean prop → `{name}?` (no `=`).
  2. Instance-swap prop → `{name}="<{allowed-pipe-joined}>"` (e.g. `leadingIcon="<Icon|IconLg>"`).
  3. Variant axis → `{name}="{values-pipe-joined}"`.
  4. Text prop → `{name}="{escaped-default-or-empty}"`.
- **D8-23:** Text prop default escaping edge cases (per ADR-0008 lines 201-206):
  - If the default contains `|`, `<`, `>`, or `&`: emit `{name}=""` (empty), with the Props table holding the canonical default.
  - If the default contains `"`: emit as `&quot;`.
  - All other text defaults: emit verbatim inside double quotes.
- **D8-24:** Children: emit slot tags first (alphabetical by `Slot.name`, matching `stripForEmit.ts:60-64`'s sort), then composition leaves (alphabetical by name). Each child is on its own line, indented 2 spaces. v1 emits ONLY:
  - `<Slot name="..." preferred="..." default />` (preferred/default attributes optional per D8-25).
  - `<{ChildComponent} />` (always self-closing, NO attributes per ADR-0008 line 239 / technical-spec line 417).
  **v1 does NOT emit `<Region>` or `<Text>` elements.**
- **D8-25:** `<Slot>` attribute rules (per ADR-0008 lines 216-223):
  - `name` (required): from `Slot.name`.
  - `preferred` (optional): pipe-joined `Slot.preferredComponents`; omit attribute when array is empty.
  - `default` (optional): bare flag `default` (no value) when `Slot.hasDefaultContent === true`; omit when `false`.
  - `description`: NOT emitted as an XML attribute (it lives in the Slots table row per D8-15).
  Attribute order on `<Slot>`: `name` → `preferred` → `default`. Always self-closing: `<Slot ... />`.
- **D8-26:** Formatting:
  - Indent: 2 spaces.
  - Self-closing form: ` />` (space before slash).
  - Attribute quoting: always double quotes.
  - Empty element with no attrs/children: `<Name />`.
  - Trailing newline inside the fence: exactly one.
  - Root tag with no children: emit as self-closing `<ComponentName ... />` (Avatar / Spinner pattern per ADR-0008 worked examples).

### Token grouping (new module)

- **D8-27:** New file `packages/mdx/src/body/tokenGrouping.ts`, pure function `groupTokens(tokensUsed: readonly TokenReference[]): GroupedTokens` returning a `Map<GroupLabel, TokenReference[]>` with stable insertion order matching the fixed group order in D8-18. Group derivation: split `tokenName` on `.` and look up the first segment in the static table:
  | First segment | Group |
  |---|---|
  | `color`, `colour` | Color |
  | `spacing`, `space` | Spacing |
  | `typography`, `font`, `text` | Typography |
  | `radius`, `border` | Border |
  | `shadow`, `effect` | Effect |
  | anything else | Other |
  Within each group, sort alphabetically by `property` (ASCII). Empty groups are not added to the map (so the body renderer can iterate without empty-check).
- **D8-28:** Token grouping is presentation-only — `Component.tokensUsed` IR shape is unchanged. The frontmatter `tokensUsed:` array does NOT carry the group label (per ADR-0008 line 287 + technical-spec line 460).

### Emitter file-by-file disposition

- **D8-29:** **Untouched** (FS / scaffold layer, format-agnostic):
  - `packages/mdx/src/writer/write.ts` — FS round-trip, mkdir, dryRun gating.
  - `packages/mdx/src/writer/cleanup.ts` — frontmatter-marker discriminator (`typeof schemaVersion === 'number'`) matches both v1 and any future v2 files; no change needed (D8-11).
  - `packages/mdx/src/writer/kebab.ts` — kebab-case derivation; format-agnostic.
  - `packages/mdx/src/body/delimiter.ts` — DELIMITER_START / DELIMITER_END strings preserved by ADR-0008 (delimiter pair locked by D-03 / ADR-0002); spliceReference unchanged.
  - `packages/mdx/src/emitter.ts` — factory wiring; the inner pipeline composition changes but the factory shape and `EmitResult` aggregation pattern stay.
- **D8-30:** **Extended** (additive changes only):
  - `packages/mdx/src/frontmatter/serialize.ts` — `yaml.stringify` option set + comparator stay; pure pass-through.
  - `packages/mdx/src/frontmatter/keyOrder.ts` — extend `COMPONENT_ORDER` to include `composition` after `tokensUsed`; extend per-path overrides for `variants[i]`, `props[i]`, `slots[i]`, `tokensUsed[i]` per D8-9.
  - `packages/mdx/src/frontmatter/stripForEmit.ts` — STOP dropping `Ir.source.designspecVersion`; the Source body section needs it. Also: implement D8-08 omit-empty-arrays at the strip layer (delete keys before YAML stringify).
- **D8-31:** **Replaced** (full rewrite, same file path):
  - `packages/mdx/src/render.ts` — `renderComponent` orchestration. `buildFrontmatterValue` produces the new shape; `composeBody` is called with the new section ordering. Existing pure-function / no-FS / no-time / no-env contract preserved (D5-10).
  - `packages/mdx/src/body/compose.ts` — new section ordering with `## H2` headings; calls into the new `schematic.ts` + `tokenGrouping.ts` + `source.ts` modules.
  - `packages/mdx/src/body/tables.ts` — every renderer's column shape changes per D8-13 / D8-15. Tokens table renderer is REMOVED entirely (Tokens is a grouped bullet list now, see D8-18); replaced by the renderer in D8-32.
- **D8-32:** **New modules** (added under `packages/mdx/src/body/`):
  - `schematic.ts` (D8-20–D8-26).
  - `tokenGrouping.ts` (D8-27).
  - `source.ts` — pure function `renderSource(ir.source, component.source, schemaVersion): string` per D8-19.
  - Optionally consolidate variant non-default rendering into its own `variants.ts` module if `compose.ts` grows past ~150 LOC; planner judges.

### Test fixture strategy

- **D8-33:** **Delete** the 3 legacy `.mdx` text fixtures under `packages/mdx/tests/fixtures/mdx/{single-button.mdx, single-button-without-notes.mdx, empty-component.mdx}` (verified at session-start to encode the legacy format). Replace with new fixtures that match the ADR-0008 contract.
- **D8-34:** **Extend** the IR `.ts` fixtures under `packages/mdx/tests/fixtures/ir/` to populate the new IR fields (`Component.composition`, `VariantMatrix.axes[].default`). Keep the existing fixture names; add the new fields with sensible defaults (empty `composition: []` for atomic components, populated for `header-mobile`-style fixtures).
- **D8-35:** **Add** a new fixture pair `tests/fixtures/ir/header-mobile.ts` + `tests/fixtures/mdx/header-mobile.mdx` matching the ADR-0008 § Worked Examples "Composing — HeaderMobile" case (lines 326-345). This is the success-criterion-#4 smoketest target. The original smoketest input at `/home/maurice/tmp/designspec-smoketest/specs/header-mobile.mdx` no longer exists (verified) — the IR fixture replaces it as the canonical test input; the new `.mdx` golden is what the LLM-coding-agent readability test asserts against.
- **D8-36:** **Sweep** `@designspec/cli`'s e2e fixtures. Phase 7's plans (`07-04-PLAN.md`, `07-07-PLAN.md`) ship Figma JSON fixtures + a `tmpProject` helper that produce IR which feeds the mdx emitter. The CLI's golden MDX outputs (whatever they are) become wrong after D8-31 lands. Planner identifies the exact file set during plan-phase research; expect a separate plan/task dedicated to regenerating CLI goldens.
- **D8-37:** **Commit ONE canonical example MDX** under `docs/examples/` (e.g. `docs/examples/component-spec.mdx`) for Phase 9's docs reference to embed. Source: copy from `packages/mdx/tests/fixtures/mdx/header-mobile.mdx` or write a fresh `button.mdx` example — whichever reads cleaner as a standalone doc example. This is in-scope as a "while we're here" artifact; Phase 9's docs work is unblocked.
- **D8-38:** Test files under `packages/mdx/tests/`:
  - `tests/render.test.ts` — pure render assertions, no FS. Reads new IR fixtures + new MDX fixtures, asserts string equality. ADD assertions for the new sections.
  - `tests/body/schematic.test.ts` (NEW) — covers the four attribute-disambiguation rules, the text-prop-escape edge cases (D8-23), the no-attributes-on-children rule (D8-24), the composition-alphabetical-sort, the `<Slot>` attribute combinations.
  - `tests/body/tokenGrouping.test.ts` (NEW) — covers the 6-group table, the "Other" fallback, the within-group property-sort, empty input.
  - `tests/body/source.test.ts` (NEW) — covers the 3-bullet output, the schemaVersion-1 literal, the designspecVersion read-through.
  - `tests/render-snapshot.test.ts` or expand `render.test.ts` — explicit assertion that omit-empty-arrays works in BOTH frontmatter AND body (e.g. fixture with empty `slots`: assert no `slots:` key in frontmatter AND no `## Slots` heading in body).
  - `tests/{determinism,roundtrip,cleanup,dryrun,delimiter-edge-cases,kebab,writer,public-surface}.test.ts` — existing tests, regenerated with new MDX goldens but otherwise unchanged.
- **D8-39:** **Per-package public-surface drift test** (`packages/mdx/tests/public-surface.test.ts`) stays exactly as-is — the package surface is unchanged (D5-23). Drift test still asserts `['mdxEmitter']` runtime + `['MdxEmitterOptions']` type-only. The drift tests for `@designspec/core` and `@designspec/figma` likewise stay unchanged (the new IR fields are additive type-level changes; no new symbols exported).

### Dependencies & changeset

- **D8-40:** **Zero new runtime deps**. The schematic serializer and token grouping are pure in-package code. The `yaml` dep from Phase 5 stays unchanged.
- **D8-41:** **Zero new devDeps**. Vitest, tsup, TS already in place.
- **D8-42:** **ONE bundled changeset** at end of phase. Bump type: `minor` (format rewrite is observable user-facing behavior; pre-v1 minor is the right granularity for "behavior changed but API surface didn't"). All five packages bump together per fixed-versioning (D1-14 / ADR-0007 / D5-28). Confirm current baseline version at plan-phase time (Phase 7 may already have bumped past `0.6.0`) and select the next minor accordingly.

### Cross-cutting (Phase 5 / 4 patterns preserved)

- **D8-43:** No `console.*` anywhere in `@designspec/mdx` (D2-13 / D5-18). All runtime logging routes through `ctx.log` (the `Logger` from `EmitContext`). Test setup uses the existing `tests/helpers/silentLogger.ts`.
- **D8-44:** Issue construction via `warn` / `error` / `info` helpers from `@designspec/core`; emitter-side issues wrapped with `source: 'emitter'`; source-side issues (the warn in D8-04 unresolved-composition and D8-05 missing-default) are tagged `source: 'source'` since they fire inside the figma extractor. Phase 4 D4-29 pattern preserved.
- **D8-45:** `verbatimModuleSyntax: true` (D1-05) — every type-only import uses `import type`; cross-package imports use the bare package name (`'@designspec/core'`).
- **D8-46:** Split-form barrels (D2-08 / D4-07): `packages/mdx/src/index.ts` continues to export `mdxEmitter` (runtime, `.js` specifier) + `MdxEmitterOptions` (type, `.ts` specifier). No new public exports — the schematic / tokenGrouping / source modules are internal.

### Claude's Discretion

- **Exact wording of `warn` Issue messages** (D8-04 unresolved composition reference, D8-05 missing axis default). Planner picks.
- **Whether to split the body composer into per-section helper files** (D8-32 mentions an optional `variants.ts`). Default: single `compose.ts` with named helper functions; planner picks based on LOC.
- **Format of the "Non-default combinations" bullet body** (D8-14). The fixture-reality is empty in v1, so the exact rendering for non-empty entries is a low-stakes choice. Default to a Partial-key-list summary; planner may upgrade to a per-field rendering if a test fixture surfaces a concrete shape.
- **Whether to inline the canonical example under `docs/examples/component-spec.mdx`** (D8-37) or under a sub-path (e.g. `docs/examples/component-specs/button.mdx`). Planner picks; either keeps Phase 9 unblocked.
- **Whether to add a brand-new test file for omit-empty-arrays or extend `render.test.ts`** (D8-38). Default: extend existing.
- **Exact set of CLI golden fixtures to regenerate** (D8-36). Planner enumerates during plan-phase research; expect a dedicated plan or task.

### Folded Todos

None — `gsd-sdk query todo.match-phase 8` returned `todo_count: 0`.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `docs/adr/0008-component-spec-format.md` — THE spec for Phase 8. Frontmatter shape (lines 62-87), body shape (lines 99-162), schematic grammar (lines 167-256), scope contract (lines 258-270), token grouping (lines 272-287), determinism rules (lines 289-298), worked examples (lines 299-360). Authored 2026-05-11; status Accepted.
- `docs/technical-spec.md` § MDX Output Format (lines ~240-510) — implementer-facing inline of the same contract. Slightly more verbose than ADR-0008; the two are consistent.
- `docs/v1-scope.md` § MDX output (lines ~34-42) — pointer to ADR-0008 + technical-spec; brief outline of scope contract.
- `docs/adr/0002-mdx-for-component-specs.md` — parent ADR; MDX-shape choice and frontmatter/body/delimiter split (preserved by ADR-0008).
- `docs/adr/0003-one-way-sync.md` — content outside delimiters preserved across regenerations.
- `docs/adr/0007-multi-package-architecture.md` — `Emitter` semver-committed from v1; fixed-versioning means Phase 8's bundled changeset bumps all 5 packages.

- `.planning/PROJECT.md` — Constraints, the 7 LOCKED ADR decisions, D-04 (MDX-shaped, not MDX-required).
- `.planning/REQUIREMENTS.md` — REQ-mdx-emit (will need a sub-bullet noting ADR-0008 supersedes the legacy frontmatter shape; planner flags), REQ-non-functional (determinism + Node 20+ portability), REQ-constraints.
- `.planning/ROADMAP.md` Phase 8 entry (lines ~152-161) — goal statement, 4 success criteria, depends on Phase 5.

- `.planning/phases/04-figma-source-adapter/04-CONTEXT.md` — D4-07 (split-form public-surface barrel), D4-22 (per-package public-surface drift test pattern), D4-29 (Issue source-tag wrapping), D4-30 (no console; `ctx.log` only), D4-31 (one bundled minor changeset bumping all five packages).
- `.planning/phases/05-mdx-emitter/05-CONTEXT.md` — D5-01 (mdx package layout), D5-04 (`yaml: ~2.8.0` dep — preserved), D5-08 (delimiter regex strategy — preserved), D5-10 (pure renderComponent boundary — preserved), D5-12 (kebab-case — preserved), D5-13 (cleanup discriminator — preserved), D5-22 (silentLogger test helper — preserved), D5-23 (per-package public-surface drift test — preserved), D5-28 (bundled minor changeset precedent).

- **Source files Phase 8 touches**:
  - `packages/core/src/ir/types.ts` — extend `Component` (line ~71-90) with `composition`; extend `VariantMatrix` (line ~125-132) with per-axis `default`.
  - `packages/core/src/ir/schema.ts` — match the type extensions with Zod schema additions.
  - `packages/figma/src/extractor/components.ts` — extend with INSTANCE-descendant collection (D8-04).
  - `packages/figma/src/normalizer/index.ts` — extend `pickVariantAxis` (lines ~186-209) to read `defaultValue` and thread it (D8-05).
  - `packages/mdx/src/index.ts` — unchanged.
  - `packages/mdx/src/emitter.ts` — unchanged factory shape.
  - `packages/mdx/src/render.ts` — replaced (D8-31).
  - `packages/mdx/src/body/compose.ts` — replaced (D8-31).
  - `packages/mdx/src/body/tables.ts` — replaced (D8-31).
  - `packages/mdx/src/body/{schematic,tokenGrouping,source}.ts` — new (D8-32).
  - `packages/mdx/src/body/delimiter.ts` — unchanged.
  - `packages/mdx/src/frontmatter/keyOrder.ts` — extended (D8-30).
  - `packages/mdx/src/frontmatter/serialize.ts` — unchanged.
  - `packages/mdx/src/frontmatter/stripForEmit.ts` — extended (D8-30).
  - `packages/mdx/src/writer/{kebab,write,cleanup}.ts` — unchanged.
  - `packages/mdx/tests/fixtures/{ir,mdx}/*` — extended / replaced (D8-33, D8-34, D8-35).
  - `packages/mdx/tests/body/{schematic,tokenGrouping,source}.test.ts` — new (D8-38).
  - `packages/mdx/tests/render.test.ts` — assertions extended for new sections + omit-empty-arrays.
  - `packages/cli/tests/...` — CLI e2e goldens swept (D8-36; exact paths enumerated by planner).
  - `docs/examples/component-spec.mdx` — new canonical example for Phase 9 (D8-37).

- **External references**:
  - `https://github.com/eemeli/yaml` — `yaml@~2.8.0` still the YAML library; no version change in Phase 8.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

Phase 5 shipped most of the emitter scaffolding. Phase 8 reuses:

- **`Emitter` + `EmitContext` + `EmitResult` interfaces** (`packages/core/src/interfaces/emitter.ts`): unchanged; semver-committed from v1.
- **Phase 5 writer layer** (`packages/mdx/src/writer/{kebab,write,cleanup}.ts`): all three modules format-agnostic. `cleanup.ts:59-67`'s discriminator (`typeof === 'number'`) matches both v1 and future schemaVersion values without modification.
- **Phase 5 delimiter layer** (`packages/mdx/src/body/delimiter.ts`): DELIMITER_START / DELIMITER_END preserved by ADR-0008 (lines 54, 104, 161); spliceReference + round-trip-preservation logic unchanged.
- **Phase 5 frontmatter serializer** (`packages/mdx/src/frontmatter/serialize.ts`): `yaml.stringify` wrapper + locked option set unchanged. Only the comparator's input data (the value tree) changes — the comparator itself in `keyOrder.ts` is extended additively.
- **`yaml` dependency** (`yaml: ~2.8.0`): no version change.
- **`silentLogger` test helper** (`packages/mdx/tests/helpers/silentLogger.ts`): unchanged; used by all new tests.
- **TS IR fixtures under `packages/mdx/tests/fixtures/ir/`**: structure preserved (`.ts` typed fixtures); content extended with new IR fields per D8-34.
- **Phase 4's `buildComponentKeyToName` helper** (`packages/figma/src/normalizer/{props,slots}.ts`): reusable for D8-04 INSTANCE-descendant resolution — no new helper needed.

### Established Patterns

These Phase 1–5 patterns constrain Phase 8:

- **`verbatimModuleSyntax: true`** (D1-05): every type-only import uses `import type` with `.ts` specifier (when crossing internal package files); runtime uses `.js`. Cross-package imports use the bare package name.
- **Split-form barrels** (D2-08, D4-07, D5-02): `packages/mdx/src/index.ts` exports remain `mdxEmitter` runtime + `MdxEmitterOptions` type. No expansion.
- **Flat top-level exports, no namespacing** (D2-21 / D2-06 / D4-07): new modules (`schematic.ts`, `tokenGrouping.ts`, `source.ts`) are INTERNAL — not re-exported from `src/index.ts`.
- **No `console.*` in non-CLI packages** (D2-13, D4-30, D5-18): all logging via `ctx.log`.
- **Tests under `packages/<pkg>/tests/<concept>/`** (D1-08, D2-25, D4 layout, D5 layout): new tests live under `tests/body/{schematic,tokenGrouping,source}.test.ts`.
- **TS fixtures for IR; `.mdx` text fixtures for emitted artifacts** (D2-26 / D4-25 / D5-19, D5-20): pattern preserved; content rewritten.
- **One bundled changeset per phase, minor bump** (D2-28 / D3-33 / D4-31 / D5-28 precedent): Phase 8 follows.
- **Public-surface drift test per package** (D2-21 / D4-22 / D5-23 pattern): unchanged.
- **Pure render-function boundary** (D5-10): preserved. No FS, no `Date.now()`, no env reads in `render.ts`.

### Integration Points

- **Phase 4 (`@designspec/figma`)**: extended by D8-04 (INSTANCE-descendant collection) and D8-05 (per-axis variant default). The figma extractor is the upstream producer of the new IR fields — without these extractor extensions, the emitter can't render the new frontmatter `composition` or Variants `default` column.
- **Phase 5 (`@designspec/mdx`)**: rewritten internally; package surface unchanged. Phase 7's CLI (`pull` command's emitter dispatch loop) is unaffected — it sees an Emitter that emits different bytes, nothing else.
- **Phase 6 (`@designspec/style-dictionary`)**: untouched. Style Dictionary output is independent of the MDX format rewrite.
- **Phase 7 (`designspec` CLI)**: e2e fixtures sweep per D8-36. The CLI's exit codes, change-manifest contract, and partial-failure semantics are unaffected. Only the golden MDX text the e2e tests compare against changes.
- **Phase 9 (Documentation & worked example)**: depends on Phase 8 per ROADMAP. D8-37 commits ONE canonical example MDX under `docs/examples/` to unblock Phase 9's docs reference.
- **CI matrix** (Node 20 + 22 × macOS / Linux / Windows): no new platform-sensitive code; the schematic + grouping + source modules are pure-string. Existing cross-platform writer tests (Phase 5) cover the FS surface unchanged.
- **No live-test contract**: `@designspec/mdx` has no external service; no `vitest.live.config.ts`. All tests run on `pnpm test`.
</code_context>

<specifics>
## Specific Ideas

- **Hybrid IR extension** is the chosen path (D8-01 / D8-02 / D8-03): `composition: string[]` + per-axis `default?: string`, no full `schematic` tree. Reason: the emitter cannot synthesize composition from `Ir` alone; both fields are required by the ADR-0008 frontmatter contract; the structural-tree alternative (`<Region>` / `<Text>`) has no upstream signal in Figma's API and would re-introduce the descendant-leak failure mode ADR-0008 is designed to prevent.
- **Cleanup discriminator stays as-is** (D8-10 / D8-11). The check `typeof schemaVersion === 'number'` at `packages/mdx/src/writer/cleanup.ts:59-67` matches both v1 and any future v2, so the rewrite carries zero orphan-file risk.
- **Token grouping is pure presentation** (D8-27 / D8-28). The 6-bucket table is a static lookup; the frontmatter `tokensUsed:` array doesn't carry group labels. Zero IR change.
- **Schematic serializer is hand-rolled in-package** (D8-20). Rejects 3rd-party XML serializers (xmlbuilder2, etc.) for the same reason D5-09 rejected `remark`/`unified` — determinism shouldn't depend on upstream library output.
- **`HeaderMobile` fixture** (D8-35) is the success-criterion-#4 smoketest target. The original `/home/maurice/tmp/designspec-smoketest/specs/header-mobile.mdx` is gone (verified); the new IR + MDX fixture pair under `packages/mdx/tests/fixtures/{ir,mdx}/header-mobile.{ts,mdx}` replaces it as the canonical test input. The MDX golden is taken from ADR-0008 § Worked Examples lines 326-345 (the schematic example) plus the surrounding frontmatter + sections.
- **Phase 7 CLI fixture sweep is in-scope but enumerated by the planner** (D8-36). Expect a dedicated plan for regenerating Phase 7's e2e MDX goldens. Without this sweep, root-level `pnpm test` regresses after Phase 8 lands.
- **Canonical `docs/examples/component-spec.mdx`** (D8-37) is shipped by Phase 8 so Phase 9's docs work is unblocked. Phase 9 doesn't have to materialize an example from scratch.
- **Schema version stays at `1`** (D8-10). Packages are 0.5.0+, pre-v1 release; the format-stability semver commitment in REQ-non-functional / CON-mdx-output-format hasn't engaged yet. ADR-0008 itself keeps it at 1.
- **Source body section reads `designspecVersion` from `Ir.source`** (D8-19), which is currently dropped by `stripForEmit.ts`. The strip layer is the right place to plumb it through — preserves the pure-renderer contract (no `package.json` reads at emit time).
</specifics>

<deferred>
## Deferred Ideas

- **`<Region>` schematic element** — deferred. No upstream Figma signal (auto-layout frame names are unreliable); inferring region names heuristically risks re-introducing the descendant-leak failure mode. Add when (a) ADR-0008's worked-example pattern proves insufficient in practice or (b) a Figma API change exposes named regions explicitly.
- **`<Text>` literal element** — deferred. Same rationale; rare in well-structured Figma files (per ADR-0008 line 234).
- **`<Repeat>` element** — explicitly v2 per ADR-0008 lines 242-244. Held until Figma exposes a native concept.
- **Attributes on nested `<ChildComponent />`** — explicitly v2 per ADR-0008 line 244 and technical-spec line 422. Instance-override flattening waits for the no-flatten rule to lift.
- **Full structural `schematic: SchematicNode[]` tree in `Component` IR** — rejected for Phase 8 (D8-03). Deferred to whenever `<Region>` / `<Text>` get extractor signals.
- **Bumping `designspec.schemaVersion` to 2** — deferred (D8-10 / D8-11). Pre-v1 packages tolerate non-additive format changes at version `1`; bump is for post-v1 breaking changes.
- **3rd-party XML serializer** (xmlbuilder2, fast-xml-parser, etc.) — rejected (D8-20). Same trap as D5-09 (remark/unified).
- **Per-combination `VariantMatrix.entries` materialization in the extractor** — out of Phase 8 scope (cross-cutting work in `@designspec/figma`'s normalizer). The emitter renders entries correctly for future data; v1 reality is entries is empty (Phase 4's `groupVariantsHelper` does not produce per-combination diffs).
- **Migration-snapshot test** (assert "legacy format no longer renders") — rejected as alternative to D8-33. Adds a transient guardrail at the cost of two competing golden files per fixture. The rewrite is pre-v1; clean slate is appropriate.
- **Vitest inline-snapshots** instead of committed `.mdx` text fixtures — rejected (D8-38 preserves D5-20). Committed `.mdx` files give reviewable Git diffs when format changes; inline snapshots hide them inside test files.
- **Schema-version migration tooling** — out of scope. v1 format ships at schemaVersion 1.
- **Documentation reference content for the new format** — Phase 9 owns. Phase 8 ships ONE canonical example (D8-37) and stops.

### Reviewed Todos (not folded)

None — `gsd-sdk query todo.match-phase 8` returned `todo_count: 0`.
</deferred>
