---
phase: quick-260515-cfa
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - packages/figma/src/extractor/components.ts
  - packages/figma/tests/extractor/components.test.ts
  - packages/figma/src/normalizer/index.ts
  - packages/figma/tests/normalizer/index.test.ts
  - packages/core/src/transforms/groupVariants.ts
  - packages/core/src/transforms/index.ts
  - packages/core/tests/transforms/groupVariants.test.ts
  - packages/core/tests/fixtures/multi-axis-variants.ts
  - packages/core/tests/public-surface.test.ts
  - packages/mdx/tests/fixtures/ir/multi-axis-button.ts
  - packages/mdx/tests/render.test.ts
  - .changeset/multi-axis-variants.md
autonomous: true
requirements:
  - ACC-1
  - ACC-2
  - ACC-3
  - ACC-4
  - ACC-5

must_haves:
  truths:
    - "REST file artifacts (with `key` absent on COMPONENT/COMPONENT_SET tree nodes) produce one merged IR Component per COMPONENT_SET (no Map<undefined,...> collapse)."
    - "`groupVariantsHelper` accepts `opts.into.axes: AxisSpec[]` (length >= 1) and populates `Component.variants.axes` with one entry per AxisSpec, preserving per-axis dedup and order."
    - "Figma normalizer threads ALL VARIANT axes through (no flatten-to-notes); when `componentPropertyDefinitions` has 2+ VARIANT entries the merged Component carries all of them in `variants.axes`."
    - "Per-axis defaults validate independently (`applyAxisDefaults` iterates axes and writes/omits each `axis.default` per D8-05 rules)."
    - "MDX schematic + Variants table + frontmatter render multi-axis IRs end-to-end (already implemented — verified via new fixtures, no runtime code changes)."
    - "Bundled MAJOR changeset bumps all six fixed-versioned packages."
  artifacts:
    - path: "packages/figma/src/extractor/components.ts"
      provides: "`resolveNodeKey(node, components, componentSets)` helper + updated `extractComponentNodes` + updated `buildComponentKeyToName`"
      contains: "function resolveNodeKey"
    - path: "packages/core/src/transforms/groupVariants.ts"
      provides: "`GroupVariantsOpts.into.axes: AxisSpec[]` + multi-axis merge loop"
      contains: "axes: AxisSpec[]"
    - path: "packages/core/tests/fixtures/multi-axis-variants.ts"
      provides: "Multi-axis (variant x size x state) IR fixture used by core test suite"
      contains: "export"
    - path: "packages/figma/src/normalizer/index.ts"
      provides: "`pickVariantAxis` returns `{ axes }`; `applyAxisDefaults` iterates per-axis; flatten-to-notes deleted"
      contains: "applyAxisDefaults"
    - path: "packages/mdx/tests/fixtures/ir/multi-axis-button.ts"
      provides: "Multi-axis IR fixture for MDX regression"
      contains: "axes:"
    - path: ".changeset/multi-axis-variants.md"
      provides: "Bundled MAJOR changeset across the six fixed-versioned packages"
      contains: '"@designspec/core": major'
  key_links:
    - from: "packages/figma/src/normalizer/index.ts"
      to: "packages/figma/src/extractor/components.ts"
      via: "extractComponentNodes(input.file.document, input.file.components, input.file.componentSets)"
      pattern: "extractComponentNodes\\(input\\.file\\.document, input\\.file\\.components, input\\.file\\.componentSets\\)"
    - from: "packages/figma/src/normalizer/index.ts"
      to: "packages/core/src/transforms/groupVariants.ts"
      via: "groupVariantsHelper call with `into.axes` array"
      pattern: "into:\\s*\\{[\\s\\S]*?axes:"
    - from: "packages/figma/src/normalizer/index.ts (applyAxisDefaults)"
      to: "Component.variants.axes[i].default"
      via: "per-axis default validation + assignment"
      pattern: "applyAxisDefaults\\("
    - from: "packages/mdx/src/body/schematic.ts (existing, unchanged)"
      to: "rendered `<Component axis1=\"...\" axis2=\"...\" />` schematic"
      via: "for (const axis of component.variants.axes) loop"
      pattern: "for \\(const axis of"
---

<objective>
Fix two compounding defects in the variant pipeline surfaced by smoketest Button after `source.file` flipped from `'plugin'` to `'rest'`:

**Bug A (REST `node.key` absent collapse):** Figma REST API omits the `key` field on COMPONENT/COMPONENT_SET nodes inside `document.children` (the cross-file-stable hash lives only in the top-level `response.components[nodeId].key` and `response.componentSets[nodeId].key` Records). The plugin path populates `node.key` itself, so this never surfaced. Result: `componentToParentSet` collapses to `Map<undefined, lastSetKey>`, 225 components merge into one chaotic super-Component.

**Bug B (single-axis only):** `groupVariantsHelper` ships D3-19's single-axis form (`opts.into.axis + valueFromName`) and `pickVariantAxis` flattens secondary VARIANT axes into `Component.notes`. The IR is structurally multi-axis (`axes: Axis[]`) but the producer never populated `axes[1+]`.

Purpose: Restore correct REST→IR mapping AND ship true multi-axis variant grouping across `@designspec/core`, `@designspec/figma`, `@designspec/mdx` so `sandbox/smoketest/.designspec/specs/button.mdx` renders `<Button variant="..." size="..." state="..." />` with 3 Variants-table rows and no "flattened into notes" line.

Output:
- Extractor resolves REST `node.key` at walk-time (plugin path unaffected).
- Core helper takes `opts.into.axes: AxisSpec[]` (length >= 1, single-axis = 1-element array).
- Figma normalizer threads all VARIANT axes through; flatten-to-notes deleted.
- New multi-axis fixture in core + MDX regression test.
- Bundled MAJOR changeset across all six fixed-versioned packages.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/PROJECT.md
@.planning/STATE.md
@.planning/quick/260515-cfa-fix-rest-node-key-null-collapse-and-ship/260515-cfa-CONTEXT.md
@.planning/quick/260515-cfa-fix-rest-node-key-null-collapse-and-ship/260515-cfa-RESEARCH.md

@packages/figma/src/extractor/components.ts
@packages/figma/src/normalizer/index.ts
@packages/core/src/transforms/groupVariants.ts
@packages/core/tests/transforms/groupVariants.test.ts
@packages/figma/tests/normalizer/index.test.ts
@packages/core/tests/public-surface.test.ts
@packages/core/tests/fixtures/loose-variants.ts
@.changeset/config.json

<interfaces>
<!-- Key contracts the executor must respect. Extracted from HEAD code at f156404. -->

From packages/figma/src/client/types.ts (consumed by extractor + normalizer):

  interface FigmaNodeBase { id: string; name: string; type: string; children?: FigmaNodeBase[]; ... }
  interface FigmaComponentNode extends FigmaNodeBase { key: string; componentPropertyDefinitions?: Record<string, { type: string; defaultValue?: unknown; ... }>; ... }
  interface GetFileResponse {
    document: FigmaNodeBase;
    components?: Record<string /* nodeId on REST, componentKey on plugin */, { key?: string; name: string; componentSetId?: string; ... }>;
    componentSets?: Record<string /* nodeId on REST, componentKey on plugin */, { key?: string; name: string; ... }>;
    ...
  }

From packages/core/src/ir/types.ts (the merged Component shape — unchanged):

  interface Axis { name: string; values: string[]; default?: string }
  interface VariantMatrix { axes: Axis[]; entries: Record<string, ...> }
  interface Component { ... variants: VariantMatrix | null ... }

New shape for packages/core/src/transforms/groupVariants.ts (this plan introduces these):

  interface AxisSpec {
    name: string                     // IR-side axis name (e.g. 'variant', 'size')
    axisKey: string                  // Figma cpd key (e.g. 'Variant', 'Size')
    valueFromName: (c: Component) => string
    defaultValue?: string            // Reserved — adapter post-mutates defaults per D8-05; helper does NOT validate/write this
  }
  interface GroupVariantsOpts {
    match: (c: Component) => boolean
    into: { name: string; axes: AxisSpec[] /* length >= 1 */ }
  }
  function groupVariantsHelper(ir: Ir, opts: GroupVariantsOpts): { ir: Ir; issues: Omit<Issue, 'source'>[] }
  function groupVariants(opts: GroupVariantsOpts): Transform

Updated extractor signature:

  function extractComponentNodes(
    document: FigmaNodeBase,
    components: Record<string, { key?: string; name: string; ... }>,
    componentSets: Record<string, { key?: string; name: string; ... }>,
  ): ExtractedComponent[]
  function resolveNodeKey(node, components, componentSets): string  // helper, not exported

Updated normalizer internals (private — not in package public surface):

  function pickVariantAxis(setNode, setName, log): { axes: { name: string; axisKey: string; defaultValue?: string }[] }
  function applyAxisDefaults(components, setName, axes, log): void
</interfaces>
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: extractor — resolveNodeKey + signature change + buildComponentKeyToName fix</name>
  <files>packages/figma/src/extractor/components.ts, packages/figma/tests/extractor/components.test.ts (create if missing; otherwise add cases), packages/figma/src/normalizer/index.ts (single call-site update only)</files>
  <behavior>
    - resolveNodeKey: when `node.key` is a non-empty string, returns it (plugin path unaffected — guarantees `'key' in node && typeof node.key === 'string'` short-circuits before touching the Records).
    - resolveNodeKey: when `node.key` is absent/undefined/empty AND `components[node.id].key` is a non-empty string, returns the inner `.key` (REST COMPONENT path).
    - resolveNodeKey: when `node.key` is absent AND `componentSets[node.id].key` is a non-empty string, returns the inner `.key` (REST COMPONENT_SET path).
    - resolveNodeKey: final fallback when none of the above resolve — returns `node.id` (defensive, prevents Map<undefined,...> collapse for malformed inputs).
    - extractComponentNodes(document, components, componentSets): walker now pushes `{ node: { ...node, key: resolveNodeKey(node, components, componentSets) }, parentSetKey? }` so every returned node carries a string key. parentSetKey threading must use the RESOLVED set key (so COMPONENT_SET's resolved key matches what children record as `parentSetKey`).
    - buildComponentKeyToName: iterate both `response.components` and `response.componentSets`; for each entry, set the lookup key to `meta.key ?? outerKey`. On plugin output where outer key IS the hash, `meta.key` is also the hash (or absent) — `??` reduces to identity. On REST, outer key is nodeId and `meta.key` is the hash — the hash wins. End state: `Map<componentKey, name>` keyed consistently by the cross-file-stable identity per Pitfall 7.
    - REST regression test: fixture with COMPONENT_SET node missing `.key`, top-level `componentSets["37:74"] = { key: 'hash-cs', name: 'Button' }`; assert extractComponentNodes returns the node with `key === 'hash-cs'`.
    - REST regression test: COMPONENT node missing `.key`, top-level `components["69:647"] = { key: 'hash-c', name: 'Button/primary, size=l, state=default' }`; assert extracted node carries `key === 'hash-c'` AND `parentSetKey === 'hash-cs'` (parentSetKey threading uses resolved key).
    - Plugin parity test: fixture with `node.key = 'hash-from-plugin'` AND empty `components`/`componentSets` Records → resolveNodeKey returns `'hash-from-plugin'` (first branch wins).
    - Fallback test: node with no `.key` AND no Record entry → returns `node.id`.
    - buildComponentKeyToName REST test: response with `components = { "69:647": { key: "hash-c", name: "Foo" } }` → lookup has `hash-c → 'Foo'` (NOT `69:647 → 'Foo'`).
    - buildComponentKeyToName plugin-parity test: response with `components = { "hash-c": { name: "Foo" } }` (no inner `.key`) → lookup still has `hash-c → 'Foo'` via the `?? outerKey` fallback.
  </behavior>
  <action>
    Add `resolveNodeKey(node, components, componentSets)` helper at the top of `packages/figma/src/extractor/components.ts` per the behavior spec (4 branches in order: node.key → components[node.id]?.key → componentSets[node.id]?.key → node.id). Use `typeof x === 'string' && x.length > 0` as the validity check on every branch to handle BOTH the `null` and the `absent` REST representations per Pitfall 6.

    Change `extractComponentNodes` signature to `(document, components, componentSets)`. Thread `components` and `componentSets` through `walk()`. When pushing into `out`, shallow-spread the node with `key: resolveNodeKey(...)` so downstream readers (`componentNode.key`) see a string. For the COMPONENT_SET branch, also use the resolved key when threading `parentSetKey` to the recursive walk call (so COMPONENT children's recorded `parentSetKey` matches what setNodesByKey is keyed by).

    Update `buildComponentKeyToName` per behavior: change `lookup.set(key, meta.name)` to `lookup.set(meta.key ?? key, meta.name)` (or equivalent — use `outerKey` as the loop variable name for clarity) on BOTH the `components` and `componentSets` iterations. Update the surrounding JSDoc to reflect the dual-shape contract (plugin: outer is hash; REST: outer is nodeId, inner `.key` is hash).

    Update the single call site at `packages/figma/src/normalizer/index.ts:71` to pass the new arguments: `extractComponentNodes(input.file.document, input.file.components ?? {}, input.file.componentSets ?? {})`. Note: `input.file.components` is also referenced later in `normalizeComponent` (line 94) — DO NOT change that call signature in this task.

    Write the regression tests in `packages/figma/tests/extractor/components.test.ts` (create the file if missing — match existing test scaffolding from `packages/figma/tests/normalizer/index.test.ts` for imports). Each test case from `<behavior>` becomes an `it()` block. Build minimal `GetFileResponse`-shaped fixtures inline (no need to populate every field — extractor only reads `document`, `components`, `componentSets`).

    Commit as one atomic unit (this is the bug-A fix in isolation — verifiable independently of bug B).
  </action>
  <verify>
    <automated>cd /home/maurice/Projects/gherrink-designspec && pnpm --filter '@designspec/figma' test -- --run extractor/components</automated>
  </verify>
  <done>
    - resolveNodeKey resolves keys in the documented 4-branch priority order; tests pass.
    - extractComponentNodes signature accepts components + componentSets; nodes returned carry a string `key`; parentSetKey threading uses resolved key.
    - buildComponentKeyToName returns Map keyed by hash on both plugin and REST inputs.
    - Normalizer call site updated; no other production call sites exist (verified via grep).
    - All NEW tests pass; previously passing tests still pass.
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: core — GroupVariantsOpts.into.axes redesign + multi-axis merge loop + fixture + tests</name>
  <files>packages/core/src/transforms/groupVariants.ts, packages/core/src/transforms/index.ts, packages/core/tests/transforms/groupVariants.test.ts, packages/core/tests/fixtures/multi-axis-variants.ts, packages/core/tests/public-surface.test.ts</files>
  <behavior>
    - `AxisSpec` exported from `@designspec/core`: `{ name: string; axisKey: string; valueFromName: (c: Component) => string; defaultValue?: string }`.
    - `GroupVariantsOpts.into` reshape: `{ name: string; axes: AxisSpec[] }` (array always; single-axis callers pass a 1-element array).
    - groupVariantsHelper: when `matches.length < 2`, the info Issue message no longer references a single `axis` name. Use the first axis name (`opts.into.axes[0]?.name ?? '<unknown>'`) for the existing info string to preserve test-shape continuity.
    - groupVariantsHelper multi-axis loop: iterate `opts.into.axes`; for each spec build `values = Array.from(new Set(sorted.map(spec.valueFromName)))` (preserves first-seen post-sort dedup contract). Push `{ name: spec.name, values }` onto a `mergedAxes: Axis[]`. The helper does NOT validate/write `spec.defaultValue` — that is the figma adapter's job per D8-05 (the field on AxisSpec is reserved for callers that want to thread it; helper ignores it). Set `merged.variants = mergedAxes.length === 0 ? null : { axes: mergedAxes, entries: {} }` (defensive: in practice axes.length >= 1 because callers must pass at least one).
    - Multi-axis fixture (`packages/core/tests/fixtures/multi-axis-variants.ts`): export a function or const that returns an `Ir` with 12+ Components whose names parse cleanly across 3 axes (variant in [primary, secondary, tertiary, gradient], size in [s, m, l], state in [default, hover, focus]). Component naming convention: `"variant=primary, size=s, state=default"` etc. — match the Figma child-name shape so existing `extractAxisValueFromFigmaName` style parsing works in tests.
    - Per-axis dedup test: 6 siblings with `variant=primary,size=s` × `variant=primary,size=m` × `variant=primary,size=l` × `variant=secondary,size=s` × `variant=secondary,size=m` × `variant=secondary,size=l` → result `axes[0] = { name: 'variant', values: ['primary','secondary'] }` AND `axes[1] = { name: 'size', values: ['s','m','l'] }` (no duplicates, first-seen-post-sort order).
    - Order-preservation test: when matched components sort to `['primary,l', 'primary,m', 'primary,s', 'secondary,l', 'secondary,m', 'secondary,s']` (localeCompare order), `axes[1].values` is `['l','m','s']` (first-seen-post-sort order, NOT alphabetically resorted).
    - REWRITE existing 12 test cases (per RESEARCH.md §5 lines #1-#11): mechanical conversion — `into: { axis: 'tone', valueFromName }` → `into: { axes: [{ name: 'tone', axisKey: 'tone', valueFromName }] }`. Assertions on `axes[0].name`/`axes[0].values` survive unchanged.
    - groupVariants Transform factory test (`factory wraps helper`): conversion as above; assertion that the factory dispatches issues via `ctx.report` survives.
    - public-surface.test.ts: existing assertions at lines 122-124 (`groupVariantsHelper` listed in runtimeNames), 173 (`transforms.groupVariants` callable), 177-179 (`groupVariantsHelper` callable) — SURVIVE unchanged (no name removed; only signature changed; the public-surface test does not type-check signatures). Add `'AxisSpec'` to the type-only export list IF that test asserts on type-only exports (executor verifies by reading the file; this is the only conditional surface change).
    - Re-export from `packages/core/src/transforms/index.ts`: export `AxisSpec` as a type-only export alongside `GroupVariantsOpts`.
  </behavior>
  <action>
    Edit `packages/core/src/transforms/groupVariants.ts`:
    1. Add `export interface AxisSpec` per the shape in behavior.
    2. Change `GroupVariantsOpts.into` to `{ name: string; axes: AxisSpec[] }`. Delete the old `axis: string` and `valueFromName: (c: Component) => string` fields on `into`.
    3. In `groupVariantsHelper`, replace the `axes[0]`-only construction at lines 114-145 with the multi-axis loop per behavior. Keep all other merge logic (props, slots, tokensUsed, notes, composition) unchanged. The info-Issue at line 51 must use the first axis name for continuity (`opts.into.axes[0]?.name ?? '<unknown>'`).
    4. Update JSDoc at lines 6-46 to describe the multi-axis contract. Add a paragraph documenting the order-preservation invariant: "mergedAxes are in the same order as opts.into.axes. Adapters that post-mutate per-axis defaults rely on positional index matching."

    Edit `packages/core/src/transforms/index.ts`: add `AxisSpec` to the existing type re-exports next to `GroupVariantsOpts`.

    Create `packages/core/tests/fixtures/multi-axis-variants.ts`: export `multiAxisVariantsIr: Ir` (or a factory function — match the style of `loose-variants.ts`). Include 12 Components with names parsing across 3 axes (variant × size × state) plus 1-2 unrelated Components to verify the match predicate filters correctly. Use `'as const satisfies Ir'` per D6-21. Bare `from '@designspec/core'` for type imports per D6-29.

    Edit `packages/core/tests/transforms/groupVariants.test.ts`:
    - Mechanically convert every `into: { axis: 'tone', valueFromName: fn }` to `into: { axes: [{ name: 'tone', axisKey: 'tone', valueFromName: fn }] }`. The `axisKey` value matches `name` for single-axis tests — it's only meaningful when figma callers thread the Figma cpd key.
    - Existing assertions on `axes[0]` and `axes[0].values` survive.
    - ADD a new describe block "multi-axis grouping" with the new fixture and the per-axis dedup + order-preservation tests from <behavior>. Assert `result.ir.components.find(c => c.name === 'Button').variants.axes.length === 3`.
    - ADD a regression: empty `opts.into.axes` array → `variants: null` on the merged Component (defensive contract).

    Edit `packages/core/tests/public-surface.test.ts`: if `AxisSpec` is listed in any expected type-name array, ADD it. Otherwise no changes (RESEARCH §6 confirms the test does not type-check signatures, so the breaking-major shape change is invisible at the public-surface assertion layer; the changeset is the user-facing tripwire).

    Commit as one atomic unit. This task is independently verifiable: `pnpm --filter '@designspec/core' test` passes with the new API.
  </action>
  <verify>
    <automated>cd /home/maurice/Projects/gherrink-designspec && pnpm --filter '@designspec/core' test</automated>
  </verify>
  <done>
    - `AxisSpec` exported from `@designspec/core` (runtime: not present; type-only: yes — via `transforms/index.ts`).
    - `GroupVariantsOpts.into.axes` API live; helper iterates and populates all axes.
    - All 12 existing test cases rewritten and pass.
    - New multi-axis fixture exists and is exercised by at least 2 new tests (dedup + order preservation).
    - Public-surface test still passes.
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 3: figma — pickVariantAxis returns all axes, orchestrator loop wires them, applyAxisDefaults, delete flatten-to-notes</name>
  <files>packages/figma/src/normalizer/index.ts, packages/figma/tests/normalizer/index.test.ts</files>
  <behavior>
    - `pickVariantAxis(setNode, setName, log)` returns `{ axes: { name: string; axisKey: string; defaultValue?: string }[] }` — single field, no more `axisName`/`axisKey`/`secondaryAxisNames`/`primaryDefaultValue` quadruple.
    - VARIANT-entries branch (cpd has >= 1 VARIANT property): `variantEntries.map(([name, def]) => ({ name: name.toLowerCase(), axisKey: name, defaultValue: typeof def?.defaultValue === 'string' ? def.defaultValue : undefined }))`. NO warn emitted for the multi-axis case (was lines 272-279; deleted entirely).
    - No-VARIANT-but-inferred branch (current Bug-2 inference at lines 220-260): keep the inference logic; return ALL inferred keys as axes (not just `[primary, ...secondary]`): `inferredKeys.map(key => ({ name: key.toLowerCase(), axisKey: key, defaultValue: undefined }))`. KEEP the existing `inferred axes from child names: [...]` warn — it's the empty-cpd diagnostic and remains useful.
    - No-VARIANT-no-inferred branch (line 262-267): return `{ axes: [{ name: 'variant', axisKey: 'variant' }] }` (single-element array).
    - Orchestrator loop body (lines 113-158): build `axes` once via `pickVariantAxis`; pass `axes` to `groupVariantsHelper` mapping each axis to an `AxisSpec` with `valueFromName: c => extractAxisValueFromFigmaName(c.source.figmaName, a.axisKey)`. Do NOT thread `defaultValue` through the helper — keep helper free of figma per-axis-default validation per D8-05.
    - Delete the `if (secondaryAxisNames.length > 0) { ...notes.push(note) }` block at lines 135-143 entirely.
    - Rename `applyAxisDefault` (singular) to `applyAxisDefaults` (plural). New signature: `(components, setName, axes, log) => void`. Iterate `axes` with positional index matching against `merged.variants.axes[i]`. For each axis: if `spec.defaultValue` undefined → warn "source defaultValue is missing on axis '<name>'; omitting default" + continue. If `spec.defaultValue` present but not in `mergedAxis.values` → warn "variant axis '<name>' on '<setName>': source defaultValue '<v>' is not one of [<values>]; omitting default" + continue. Else assign `mergedAxis.default = spec.defaultValue`.
    - Update JSDoc on `pickVariantAxis` and `applyAxisDefaults` to describe the multi-axis contract + the order-preservation invariant (axes returned by pickVariantAxis MUST match the index ordering of `mergedAxes` produced by groupVariantsHelper).
    - REST regression test (the "Map<undefined,...> collapse" repro): fixture with 2 COMPONENT_SETs (each with 3 COMPONENT children), tree nodes have `key` absent, top-level `components`/`componentSets` Records keyed by nodeId with inner `.key` as hash. Assert: result IR has 2 separate merged Components (NOT 1 mega-Component), each with its own `variants.axes`.
    - Multi-axis regression test: COMPONENT_SET with `componentPropertyDefinitions` containing 3 VARIANT entries (variant/size/state) and 12 child COMPONENTs. Assert: merged Component has `variants.axes.length === 3`; `axes[0].name === 'variant'`; `axes[2].name === 'state'`; values deduped per axis; `notes` does NOT contain `'flattened into notes'` (case-insensitive grep).
    - Multi-axis default test: same fixture, `componentPropertyDefinitions.variant.defaultValue = 'primary'`, `componentPropertyDefinitions.size.defaultValue = 'invalid-size'`, `componentPropertyDefinitions.state.defaultValue` absent. Expected: `axes[0].default === 'primary'`; `axes[1].default === undefined` AND a warn about 'invalid-size'; `axes[2].default === undefined` AND a warn about 'source defaultValue is missing'.
    - Existing D8-05 single-axis default tests (~4 cases at lines 272-346) SURVIVE — single-axis case is a 1-element `axes` array and `axes[0].default` semantics intact.
    - REWRITE the Bug-2 inferred-axes-from-child-names test (lines 230-268): replace the `notes` flatten assertion with `axes.length === 3` (or whatever the inferred-axes count is in the fixture), `axes[1].name === 'size'`, `axes[2].name === 'state'`. The "inferred axes from child names" warn assertion SURVIVES.
    - DELETE any test assertion that the merged Component's `notes` contains `'flattened into notes'` (it MUST NOT — that string is gone). The codebase grep `grep -v '^#' | grep -c 'flattened into notes' src/ tests/` MUST return 0 within `packages/figma/`.
  </behavior>
  <action>
    Edit `packages/figma/src/normalizer/index.ts`:

    1. Rewrite `pickVariantAxis` (lines 208-293) to return `{ axes: { name; axisKey; defaultValue? }[] }` per <behavior>. Three branches:
       - cpd has >= 1 VARIANT entry → map all entries to axes; NO warn.
       - cpd has 0 VARIANT entries but child names yield inferred keys → map all inferred keys to axes; KEEP the inferred-axes warn.
       - Neither → return `[{ name: 'variant', axisKey: 'variant' }]`.

    2. Rewrite the orchestrator loop body (lines 113-158):
       - Destructure `const { axes } = pickVariantAxis(setNode, setName, log)`.
       - Pass to helper: `into: { name: setName, axes: axes.map(a => ({ name: a.name, axisKey: a.axisKey, valueFromName: c => extractAxisValueFromFigmaName(c.source.figmaName, a.axisKey) })) }`.
       - DELETE the entire `if (secondaryAxisNames.length > 0) { ...notes.push(note) }` block.
       - Change `applyAxisDefault(components, setName, primaryDefaultValue, log)` to `applyAxisDefaults(components, setName, axes, log)`.

    3. Rename + rewrite `applyAxisDefault` → `applyAxisDefaults` (lines 347-384) per <behavior>: iterate `axes`, validate per-axis, mutate `merged.variants.axes[i].default` positionally. Preserve D8-05 invariant (no synthesis, no fallback to first value). Update JSDoc accordingly.

    4. Update top-of-file JSDoc on `defaultNormalizer` (lines 13-42): the "Multi-axis variant sets" paragraph at lines 37-41 currently says "the secondary axes are surfaced as plain notes on the merged Component (placeholder until v1.x ships multi-axis)". REWRITE to describe the new contract: "All VARIANT axes thread through `variants.axes` in cpd insertion order. Multi-axis is the default behavior; no flatten-to-notes. Per-axis defaults validate independently via `applyAxisDefaults`."

    Edit `packages/figma/tests/normalizer/index.test.ts`:

    1. ADD the REST `node.key`-absent collapse regression test as a new top-level `it()` block. Build the fixture inline with 2 COMPONENT_SETs and their COMPONENT children, omit `.key` on tree nodes, populate top-level `components` + `componentSets` Records with hashes keyed by nodeId. Assert 2 separate merged Components.

    2. ADD the multi-axis 3-VARIANT regression test. Fixture: COMPONENT_SET with `componentPropertyDefinitions = { variant: { type: 'VARIANT', defaultValue: 'primary' }, size: { type: 'VARIANT', defaultValue: 'invalid-size' }, state: { type: 'VARIANT' } }` and 12 COMPONENT children with names like `'variant=primary, size=s, state=default'`. Assert per <behavior>.

    3. ADD the multi-axis defaults test (could be the same fixture as above) — assert `axes[0].default === 'primary'`, `axes[1].default === undefined` + invalid-value warn captured, `axes[2].default === undefined` + missing-default warn captured.

    4. REWRITE the Bug-2 inferred-axes test (find via grep `inferred axes from child names` in the test file). Keep the warn assertion. Change the assertion on `notes` containing "flattened into notes" to `axes.length === <N>` with per-axis name assertions.

    5. SURVIVES: the 4 existing D8-05 per-axis-default tests (single-axis Tone fixture). Verify they pass post-refactor — `axes[0].default` semantics on a 1-element axes array still works.

    6. Run `grep -v '^#' packages/figma/src packages/figma/tests -rn | grep -c 'flattened into notes'` — MUST equal 0. (Use `find ... -type f -name '*.ts' | xargs grep -v '^#' | grep -c 'flattened into notes'` if the simpler form trips on directory args.)

    Commit as one atomic unit.
  </action>
  <verify>
    <automated>cd /home/maurice/Projects/gherrink-designspec && pnpm --filter '@designspec/figma' test && find packages/figma/src packages/figma/tests -type f -name '*.ts' -exec grep -v '^[[:space:]]*[*/]' {} \; | grep -c 'flattened into notes' | (read N; test "$N" = "0" && echo "OK: zero references" || (echo "FAIL: $N references remain"; exit 1))</automated>
  </verify>
  <done>
    - `pickVariantAxis` returns `{ axes }`; orchestrator loop wires all axes through `groupVariantsHelper`.
    - `applyAxisDefaults` validates per-axis independently; D8-05 invariant preserved (no synthesis).
    - Flatten-to-notes block deleted; multi-axis warn deleted; "flattened into notes" string absent from `packages/figma/` (production + tests).
    - Bug-2 inferred-axes test rewritten to assert multi-axis shape.
    - REST collapse regression test added and passes; multi-axis regression test added and passes.
    - All previously passing tests still pass; `pnpm --filter '@designspec/figma' test` green.
  </done>
</task>

<task type="auto">
  <name>Task 4: mdx — multi-axis fixture + regression test (no runtime changes)</name>
  <files>packages/mdx/tests/fixtures/ir/multi-axis-button.ts, packages/mdx/tests/render.test.ts</files>
  <behavior>
    - New fixture `packages/mdx/tests/fixtures/ir/multi-axis-button.ts`: exports a const `multiAxisButtonIr: Ir` with one Component `'Button'` carrying `variants.axes = [{ name: 'variant', values: ['primary','secondary','tertiary','gradient'], default: 'primary' }, { name: 'size', values: ['s','m','l'], default: 'm' }, { name: 'state', values: ['default','hover','focus'], default: 'default' }]` and `entries: {}`. Match the conventions of existing fixtures in the same directory (use `'as const satisfies Ir'`, bare `from '@designspec/core'` import).
    - Regression test added to `packages/mdx/tests/render.test.ts`: render the multi-axis Button fixture through the MDX emitter. Assert the rendered output contains:
      - Schematic JSX with all three attributes: `variant="primary|secondary|tertiary|gradient"`, `size="s|m|l"`, `state="default|hover|focus"`. Exact attribute order matches `axes` order in the fixture.
      - Variants table with at least 3 data rows (one per axis): row labelled `variant`, row labelled `size`, row labelled `state`. Per-row default cell renders `primary`, `m`, `default` respectively.
      - Frontmatter `variants:` block serializes 3 axes (verify via parsing the rendered MDX header or via existing serialize helper assertions).
      - Rendered output does NOT contain the substring `'flattened into notes'` anywhere.
  </behavior>
  <action>
    Create `packages/mdx/tests/fixtures/ir/multi-axis-button.ts` per <behavior>. Mirror the structure of `packages/mdx/tests/fixtures/ir/single-button.ts` for shape — same `source`, `tokens: { collections: [] }` or whatever the existing fixture uses, single Component, only `variants` differs.

    Edit `packages/mdx/tests/render.test.ts`: import the new fixture and add a new `describe('multi-axis component render', ...)` block with the assertions from <behavior>. Use the same `renderIr` (or equivalently named) entrypoint the existing single-button render test uses — read the file first to confirm the import path and assertion style (grep for `single-button` usage in the same file).

    RESEARCH.md §4 confirmed: NO MDX runtime code changes needed. Schematic, tables, and frontmatter all already iterate `variants.axes`. This task is fixtures + test only.

    Commit as one atomic unit.
  </action>
  <verify>
    <automated>cd /home/maurice/Projects/gherrink-designspec && pnpm --filter '@designspec/mdx' test</automated>
  </verify>
  <done>
    - New multi-axis MDX fixture exists and is structurally valid (parses as `Ir`).
    - New render regression test asserts all 3 axes appear in schematic + table + frontmatter.
    - `pnpm --filter '@designspec/mdx' test` green.
    - Confirms RESEARCH.md §4 finding: MDX emitter is multi-axis-capable end-to-end without code changes.
  </done>
</task>

<task type="auto">
  <name>Task 5: docs/jsdoc sweep + D3-19 retirement + bundled MAJOR changeset + full-suite verification</name>
  <files>.changeset/multi-axis-variants.md, packages/core/src/transforms/groupVariants.ts (jsdoc only), packages/figma/src/normalizer/index.ts (jsdoc only)</files>
  <behavior>
    - Final JSDoc sweep: search for `'D3-19'`, `'single-axis'`, `'Open Question 2'`, `'deferred to v1.x'` references across `packages/{core,figma,mdx}/src/**/*.ts` and update each:
      - `packages/core/src/transforms/groupVariants.ts` lines 6-11: replace the "Per D3-19: single-axis in v1. Multi-axis is deferred..." paragraph with: "Multi-axis grouping shipped in v1.x: `opts.into.axes: AxisSpec[]` populates `Component.variants.axes` with one entry per AxisSpec. Per-axis dedup uses Set-based first-seen-post-sort ordering."
      - `packages/core/src/transforms/groupVariants.ts` line 45 (`axes[0] populated`): generalise to `axes populated`.
      - `packages/figma/src/normalizer/index.ts` lines 37-42 (Multi-axis variant sets paragraph): rewrite per Task 3 (Task 3 may have already done this — verify; if so, no edit here).
      - Any other hit from the grep — update to reflect that multi-axis is now the default behavior.
    - Bundled MAJOR changeset at `.changeset/multi-axis-variants.md` — content from RESEARCH.md §6 verbatim. Lists all six packages at `major` per `.changeset/config.json` `fixed` array. Body documents BREAKING (`opts.into.axes`), FIX (REST node.key collapse), REMOVED (flatten-to-notes string + warn).
    - Full-suite green: `pnpm -r build && pnpm test` from repo root passes. The `-r build` prefix dodges the "workspace dist staleness" papercut documented in STATE.md Blockers/Concerns.
    - No "flattened into notes" string anywhere in `packages/{core,figma,mdx}/{src,tests}` after this commit (final cross-package sanity check).
    - No surface-level reference to `secondaryAxisNames` anywhere in `packages/figma/` (production or tests) — verified via grep.
  </behavior>
  <action>
    Step 1 — JSDoc sweep:
    ```bash
    grep -rn --include='*.ts' 'D3-19\|single-axis in v1\|Open Question 2\|deferred to v1.x\|secondaryAxisNames\|flattened into notes' packages/{core,figma,mdx}/src/
    ```
    For each hit in production code (`src/`), update the comment to reflect the new multi-axis-by-default contract. Use the rewrites in <behavior> as the template. Do NOT touch planning docs (`.planning/`) or changelogs.

    Step 2 — Create the changeset at `.planning/.../...` NO: create at `.changeset/multi-axis-variants.md`. Content (verbatim from RESEARCH.md §6, copy exact wording):

    ```md
    ---
    "@designspec/core": major
    "@designspec/figma": major
    "@designspec/mdx": major
    "@designspec/style-dictionary": major
    "designspec": major
    "@designspec/figma-plugin": major
    ---

    Ship true multi-axis variant grouping and fix REST `node.key`-absent collapse.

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
    ```

    Step 3 — Final sweep verification commands (run them and confirm green BEFORE committing):
    ```bash
    # No flatten-to-notes leftovers anywhere in production or tests
    find packages/{core,figma,mdx}/{src,tests} -type f -name '*.ts' -exec grep -l 'flattened into notes' {} \;
    # Should print nothing.

    # No secondaryAxisNames anywhere in figma package
    find packages/figma/{src,tests} -type f -name '*.ts' -exec grep -l 'secondaryAxisNames' {} \;
    # Should print nothing.

    # Build then full test suite
    pnpm -r build
    pnpm test
    ```

    Commit as one atomic unit. Commit message MUST reference `quick-260515-cfa` and summarise both the fix (REST node.key) and the feature (multi-axis variants).
  </action>
  <verify>
    <automated>cd /home/maurice/Projects/gherrink-designspec && pnpm -r build && pnpm test && test -f .changeset/multi-axis-variants.md && grep -q '"@designspec/core": major' .changeset/multi-axis-variants.md && (find packages/core/src packages/core/tests packages/figma/src packages/figma/tests packages/mdx/src packages/mdx/tests -type f -name '*.ts' -exec grep -l 'flattened into notes' {} \; | wc -l | (read N; test "$N" = "0" && echo "OK: zero leftovers" || (echo "FAIL: $N files contain leftover string"; exit 1)))</automated>
  </verify>
  <done>
    - All D3-19/single-axis/deferred-to-v1.x JSDoc references updated.
    - `.changeset/multi-axis-variants.md` exists with all 6 packages at major.
    - Zero `flattened into notes` strings in `packages/{core,figma,mdx}/{src,tests}`.
    - Zero `secondaryAxisNames` references in `packages/figma/`.
    - `pnpm -r build && pnpm test` green from repo root.
  </done>
</task>

</tasks>

<verification>
**Per-task verification:** Each task's `<verify>` block runs the relevant package's vitest suite. Filtered runs avoid the workspace-dist-staleness papercut (only Task 5 runs the full root suite, prefixed with `pnpm -r build`).

**Cross-task structural assertions (built into Task 5's verify):**
1. `find packages/{core,figma,mdx}/{src,tests} -name '*.ts' -exec grep -l 'flattened into notes' {} \;` returns empty (ACC-4).
2. `find packages/figma -name '*.ts' -exec grep -l 'secondaryAxisNames' {} \;` returns empty (Quick Win 1 from RESEARCH §8).
3. `.changeset/multi-axis-variants.md` exists and lists all 6 fixed-versioned packages at major.
4. `pnpm -r build && pnpm test` green from repo root.

**Out-of-plan manual reverify (documented in SUMMARY.md, not gated by automated verify):**
```
cd sandbox/smoketest && designspec pull
# Expect: button.mdx schematic with 3 axes; no "flattened into notes" string; Variants table has variant/size/state rows; per-axis defaults visible.
```
</verification>

<success_criteria>
- **ACC-1 (smoketest Button IR has axes.length === 3):** Verified structurally via Task 3's multi-axis regression test (asserts `axes.length === 3` on a 3-VARIANT cpd fixture); confirmed end-to-end via the manual reverify after merge.
- **ACC-2 (button.mdx schematic renders multi-axis JSX):** Verified by Task 4's render regression test (asserts the rendered schematic contains all 3 axes' attribute strings).
- **ACC-3 (button.mdx Variants table has one row per axis):** Verified by Task 4's render regression test (asserts the table has >= 3 data rows with per-axis labels).
- **ACC-4 (no "flattened into notes" in Component.notes):** Verified by Task 3 test assertion AND Task 5's cross-package grep gate (zero matches).
- **ACC-5 (REST key-absent file produces correct per-set grouping):** Verified by Task 1's extractor tests (resolveNodeKey + buildComponentKeyToName) AND Task 3's normalizer-level REST collapse regression test.
- **Bundled MAJOR changeset:** `.changeset/multi-axis-variants.md` exists, lists all 6 packages, body documents BREAKING + FIX + REMOVED per RESEARCH.md §6.
- **Full suite green:** `pnpm -r build && pnpm test` from repo root passes (Task 5 verify gate).
</success_criteria>

<output>
After completion, create `.planning/quick/260515-cfa-fix-rest-node-key-null-collapse-and-ship/260515-cfa-SUMMARY.md` documenting:
- Task-by-task atomic commits (5 commits total).
- Files modified per task.
- Manual reverify command for the smoketest (out of plan scope but expected next step).
- Confirmation that `pnpm -r build && pnpm test` is green.
- Pointer to `.changeset/multi-axis-variants.md` for the next release cut.
</output>
