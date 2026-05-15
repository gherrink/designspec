# Quick Task 260515-cfa — Research

**Researched:** 2026-05-15
**Domain:** `@designspec/{core,figma,mdx}` — variant grouping pipeline
**Confidence:** HIGH (all claims verified against current code at HEAD `f156404`)

## Summary

Two compounding defects surfaced when smoketest flipped `source.file` from `'plugin'` → `'rest'`. Bug A is a Figma adapter regression — REST omits the `key` field on COMPONENT/COMPONENT_SET nodes inside `document` (plugin populates it explicitly), so `componentToParentSet` collapses to a single-entry map and 225 components get merged into one chaotic super-Button. Bug B is a deferred-from-v1 architectural gap — `groupVariantsHelper` ships D3-19's single-axis form and `pickVariantAxis` discards every axis after the first.

**Primary recommendation:** ship a single coordinated change across three packages — (1) REST→plugin shape parity via `resolveNodeKey` at extract time, (2) `groupVariantsHelper` API redesign to `into.axes: AxisSpec[]`, (3) figma normalizer threads ALL VARIANT axes through. MDX emitter (schematic + table + frontmatter) already iterates `axes` — **no MDX runtime changes needed**, only fixtures and tests.

## User Constraints (from CONTEXT.md)

### Locked Decisions

1. **REST key resolution** — mutate node tree at extract-time via `resolveNodeKey(node, components, componentSets)`. Resolution order: `node.key` → `response.components[node.id].key` → `response.componentSets[node.id].key` → `node.id` fallback. Walker pushes `{ ...node, key }`. Plugin path unaffected.
2. **Fix `buildComponentKeyToName`** — currently uses the OUTER Record key as the componentKey. Correct for plugin (outer IS the hash); wrong for REST (outer is nodeId). Update to read `meta.key ?? outerKey`.
3. **Drop the "secondary axes flattened into notes" line entirely** — multi-axis is the new default, nothing is flattened. Remove the inject at `packages/figma/src/normalizer/index.ts:137-143` AND the `multi-axis variant set '...' grouped on axis '...' only` warn at lines 273-279.
4. **Keep `loose-variants.ts` as single-axis baseline; add a new multi-axis fixture file** (suggested path `packages/core/tests/fixtures/multi-axis-variants.ts`).

### Claude's Discretion

- Exact API shape of `GroupVariantsOpts.into.axes: AxisSpec[]`.
- Whether the `groupVariants` Transform factory keeps its signature or also adopts multi-axis.
- Public-surface drift impact (additive minor vs breaking major).
- MDX single-axis ergonomics (confirmed below: no MDX code changes — it already loops `for (const axis of axes)`).
- Validate-command behavior (confirmed below: shape-agnostic; no changes).

### Deferred Ideas (OUT OF SCOPE)

None.

## Phase Requirements

This is a quick task — no formal REQ-IDs. Acceptance criteria from CONTEXT.md `<domain>`:

| ID | Description | Research Support |
|----|-------------|------------------|
| ACC-1 | smoketest Button IR has `axes` of length 3 (variant/size/state) | §1 REST shape; §3 normalizer wiring |
| ACC-2 | `button.mdx` schematic renders `<Button variant="..." size="..." state="..." />` | §4 schematic already multi-axis-capable |
| ACC-3 | `button.mdx` Variants table has one row per axis | §4 tables.ts already loops axes |
| ACC-4 | No `Multi-axis variant set; secondary axes flattened into notes` in `Component.notes` | §3 deletion of lines 137-143 |
| ACC-5 | REST file with `key` absent on tree-walked nodes produces correct per-set grouping (no `Map<undefined,...>` collapse) | §1 `resolveNodeKey` |

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Resolve cross-file `componentKey` from REST tree | `@designspec/figma` (extractor) | — | Single boundary that normalises REST↔plugin divergence — keeps `@designspec/core` adapter-agnostic |
| Multi-axis variant grouping algorithm | `@designspec/core` (transforms) | — | Pure IR→IR transform; figma adapter consumes it via `groupVariantsHelper` |
| Per-axis defaults | `@designspec/figma` (normalizer post-mutation) | — | D8-05 pattern — helper stays opinion-free, adapter post-mutates with Figma metadata |
| Rendering multi-axis to schematic/tables/frontmatter | `@designspec/mdx` | — | Already implemented — `for (const axis of axes)` loops are in place |

---

## 1. REST vs plugin file-artifact shape divergence

### Plugin path

`packages/figma-plugin/src/code.ts:199-204` (verified verbatim at HEAD):

```ts
const base: Record<string, unknown> = { id: node.id, name: node.name, type: node.type }
if ('children' in node && Array.isArray(node.children))
  base.children = node.children.map(c => walkScene(c, depth + 1))
if ('key' in node && typeof node.key === 'string')
  base.key = node.key
return base
```

Plugin walks `SceneNode` and writes `key` onto every node that has it (Figma SceneNode API: `ComponentNode` and `ComponentSetNode` both expose `key: string`). The downstream IR consumer always sees a populated `node.key`.

### REST path

Verified by inspecting `sandbox/smoketest/.designspec/figma/file.json`:

| Field | Tree (`document.children…`) | Top-level `components` Record | Top-level `componentSets` Record |
|---|---|---|---|
| Keyed by | — (array tree) | **`nodeId`** (e.g. `"69:647"`) | **`nodeId`** (e.g. `"69:650"`) |
| Outer key | n/a | nodeId | nodeId |
| `.key` field on the object | **ABSENT** (not `null` as CONTEXT.md says — the field is omitted entirely; reading it yields `undefined`) | **hash** (e.g. `"5b3481a674..."`) | **hash** (e.g. `"a1614805f0..."`) |
| `.componentSetId` | — | present on COMPONENT meta (`"69:650"`) | n/a |

Concrete sample (Button COMPONENT_SET — verified):

```json
// Tree node @ document.children[…]:
{
  "id": "37:74",            // ← nodeId
  "name": "Button",
  "type": "COMPONENT_SET",
  // NO "key" field
  "componentPropertyDefinitions": { variant: {...}, size: {...}, state: {...} },
  "children": [...]
}

// Top-level response.componentSets["37:74"]:
{
  "key": "092ca4437effa1c10cba37adc301a3cea16cfd48",
  "name": "Button",
  "description": "..."
}
```

### Failure mode

`buildComponentKeyToName` (`packages/figma/src/extractor/components.ts:110-121`) currently does:

```ts
for (const [key, meta] of Object.entries(response.components ?? {})) {
  lookup.set(key, meta.name)   // ← `key` here is the nodeId on REST
}
```

This produces `Map<nodeId, name>` on REST (instead of `Map<componentKey, name>` per Pitfall 7 contract).

`componentToParentSet` (`packages/figma/src/normalizer/index.ts:106-111`) does:

```ts
componentToParentSet.set(e.node.key, e.parentSetKey)  // ← e.node.key is undefined on REST
```

After 225 iterations: `Map { undefined => 'a1614805…' }` (last-set-wins). Match predicate `componentToParentSet.get(c.source.figmaKey) === setKey` is true for ALL components when `c.source.figmaKey === undefined === e.parentSetKey === undefined`-equivalent. 225 components merge into one.

### Fix (per locked decision)

**`packages/figma/src/extractor/components.ts`:**

1. Add a pure `resolveNodeKey(node, components, componentSets)` helper:
   ```ts
   function resolveNodeKey(
     node: FigmaNodeBase,
     components: Record<string, FigmaComponentMeta>,
     componentSets: Record<string, FigmaComponentSetMeta>,
   ): string {
     if (typeof (node as FigmaComponentNode).key === 'string' && (node as FigmaComponentNode).key.length > 0)
       return (node as FigmaComponentNode).key
     const fromComp = components[node.id]?.key
     if (typeof fromComp === 'string' && fromComp.length > 0) return fromComp
     const fromSet = componentSets[node.id]?.key
     if (typeof fromSet === 'string' && fromSet.length > 0) return fromSet
     return node.id
   }
   ```

2. Update `extractComponentNodes(document)` signature to also accept `components` and `componentSets` Records, threaded into `walk()`. Where it currently does `out.push({ node: setNode })` / `{ node: componentNode, parentSetKey }`, instead push `{ node: { ...setNode, key: resolveNodeKey(setNode, components, componentSets) }, parentSetKey? }`. Shallow-spread ensures downstream `componentNode.key` reads succeed without further changes.

3. Update `buildComponentKeyToName`: keep both passes (components + componentSets) but read `meta.key ?? outerKey`:
   ```ts
   for (const [outerKey, meta] of Object.entries(response.components ?? {})) {
     lookup.set(meta.key ?? outerKey, meta.name)
   }
   for (const [outerKey, meta] of Object.entries(response.componentSets ?? {})) {
     lookup.set(meta.key ?? outerKey, meta.name)
   }
   ```

**Call site update:** `packages/figma/src/normalizer/index.ts:71` becomes `extractComponentNodes(input.file.document, input.file.components, input.file.componentSets)`. Only call site in production code.

---

## 2. `groupVariantsHelper` API redesign

### Recommended TypeScript shape

```ts
export interface AxisSpec {
  /** Axis name in the IR's VariantMatrix (e.g. 'tone', 'size'). */
  name: string
  /** Figma componentPropertyDefinitions key for this axis (e.g. 'Tone', 'size'). */
  axisKey: string
  /** Pull this axis's value from a candidate Component (e.g. parse 'Tone=Primary, Size=md'). */
  valueFromName: (c: Component) => string
  /** Optional default value for this axis (figma-side post-mutation may override). */
  defaultValue?: string
}

export interface GroupVariantsOpts {
  match: (c: Component) => boolean
  into: {
    name: string
    /** Ordered list of axes; length >= 1. Single-axis sets use a 1-element array. */
    axes: AxisSpec[]
  }
}
```

**Why arrays-always (no union):**
- Eliminates the discriminator-vs-overload tradeoff (Claude's Discretion item, brief leans this way).
- Single-axis ergonomics preserved: callers pass `axes: [{ name, axisKey, valueFromName }]`. No extra wrapping required.
- The existing helper internals already operate on `axes: { name, values, default? }[]` shape in the IR — the only refactor inside the helper is `for (const spec of opts.into.axes)` instead of a single iteration.
- `defaultValue` on `AxisSpec` is the threading channel; if absent here, the figma adapter's `applyAxisDefaults` post-mutation step writes it (D8-05 contract preserved per-axis).

### Helper algorithm changes (groupVariants.ts)

Lines 114-148 — replace the `axes[0]` single-axis logic with a loop:

```ts
const mergedAxes: VariantMatrix['axes'] = []
for (const spec of opts.into.axes) {
  // Dedup preserved: Set + first-seen post-sort order (Bug 1 dedup contract — unchanged).
  const values = Array.from(new Set(sorted.map(c => spec.valueFromName(c))))
  const axis: VariantMatrix['axes'][number] = { name: spec.name, values }
  if (spec.defaultValue !== undefined && values.includes(spec.defaultValue))
    axis.default = spec.defaultValue
  mergedAxes.push(axis)
}
// ...
variants: mergedAxes.length === 0
  ? null                          // defensive — opts.into.axes should be length >= 1
  : { axes: mergedAxes, entries: {} },
```

Note: `axes.length === 0` produces `variants: null` (per IR `VariantMatrix | null` contract). The existing "fewer than 2 matches → unchanged IR + info Issue" no-op path at lines 50-53 stays untouched.

---

## 3. Figma normalizer wiring (`packages/figma/src/normalizer/index.ts`)

### New `pickVariantAxis` return type

Replace the single-axis tuple with:

```ts
function pickVariantAxis(
  setNode: FigmaComponentNode,
  setName: string,
  log: Logger,
): {
  axes: { name: string, axisKey: string, defaultValue?: string }[]
}
```

Logic changes:

1. **`variantEntries.length === 0` + inferred-from-child-names path (lines 220-260, current Bug 2 fix):** keep the inference, but return ALL inferred keys (not just `[primaryKey, ...secondary]` split). Each becomes `{ name: key.toLowerCase(), axisKey: key }` with `defaultValue: undefined`. Inference warn still fires.
2. **`variantEntries.length >= 1` path (lines 269-292):** drop the "secondary axes flattened into notes" warn (line 273-279). Return all VARIANT entries as axes:
   ```ts
   const axes = variantEntries.map(([name, def]) => ({
     name: name.toLowerCase(),
     axisKey: name,
     defaultValue: typeof def?.defaultValue === 'string' ? def.defaultValue : undefined,
   }))
   ```
3. **No VARIANT entries AND no `k=v` child names path (line 262-267):** keep the `'variant'` fallback as a single-element `axes` array.

### `for (const [setKey, setNode] of setNodesByKey)` loop body (lines 113-158)

```ts
const { axes } = pickVariantAxis(setNode, setName, log)
const { ir: nextIr, issues } = groupVariantsHelper(
  irShell(collections, components, input),
  {
    match: c => componentToParentSet.get(c.source.figmaKey) === setKey,
    into: {
      name: setName,
      axes: axes.map(a => ({
        name: a.name,
        axisKey: a.axisKey,
        valueFromName: c => extractAxisValueFromFigmaName(c.source.figmaName, a.axisKey),
        // defaultValue intentionally NOT forwarded here — keeps the helper
        // free of figma's per-axis-default validation; applyAxisDefaults
        // post-mutates with full validation logic (D8-05 invariant + warns).
      })),
    },
  },
)
for (const i of issues) routeIssue(i, log)
components = nextIr.components

// DELETE lines 135-143 entirely — no more "flattened into notes" injection.

// applyAxisDefault (singular) → applyAxisDefaults (plural)
applyAxisDefaults(components, setName, axes, log)
```

### `applyAxisDefault` → `applyAxisDefaults`

Rename + extend to iterate. Per-axis validation invariant from D8-05 preserved:

```ts
function applyAxisDefaults(
  components: Component[],
  setName: string,
  axes: { name: string, axisKey: string, defaultValue?: string }[],
  log: Logger,
): void {
  const merged = components.find(c => c.name === setName)
  if (!merged || !merged.variants) return
  for (let i = 0; i < axes.length; i++) {
    const spec = axes[i]!
    const mergedAxis = merged.variants.axes[i]
    if (!mergedAxis) continue
    if (spec.defaultValue === undefined) {
      routeIssue(warn(`variant set '${setName}': source defaultValue is missing on axis '${mergedAxis.name}'; omitting default`, { componentName: setName }), log)
      continue
    }
    if (!mergedAxis.values.includes(spec.defaultValue)) {
      routeIssue(warn(`variant axis '${mergedAxis.name}' on '${setName}': source defaultValue '${spec.defaultValue}' is not one of [${mergedAxis.values.join(', ')}]; omitting default`, { componentName: setName }), log)
      continue
    }
    mergedAxis.default = spec.defaultValue
  }
}
```

**Critical:** mergedAxes are in the same order as `opts.into.axes` (the helper iterates in order). Positional index matching is safe AS LONG AS both `pickVariantAxis` and the helper preserve insertion order. Document this as a contract in the helper's JSDoc.

---

## 4. MDX emitter — already multi-axis-capable

**Critical finding: NO MDX runtime code changes required.** Verified by reading the rendered code:

- **Schematic** (`packages/mdx/src/body/schematic.ts:144-162`): `for (const axis of component.variants.axes) { … attrs.push(...) }` — already iterates all axes. Multi-axis input produces multi-attribute output as expected. The exact attribute-render approach the focus asked for (`axes.map(a => \` ${a.name}="${a.values.join('|')}"\`).join('')`) is the existing implementation.
- **Variants table** (`packages/mdx/src/body/tables.ts:54-58`): `for (const a of variants.axes) { lines.push(\`| ${name} | ${values} | ${default} |\`) }` — one row per axis. Already implemented.
- **Frontmatter** (`packages/mdx/src/frontmatter/serialize.ts` + `stripForEmit.ts:81` comment `variants & notes intentionally preserved verbatim`): the YAML stringifier serialises the `axes: [{ name, values, default? }, ...]` array as-is. The serialize test at line 49 (`variants: [{ name: 'tone', values: ['primary', 'secondary'] }]`) demonstrates the array shape round-trips correctly.

**What changes in MDX:** only fixtures and tests. New multi-axis IR fixture(s) + new test cases asserting render output for 3-axis inputs.

---

## 5. Test impact analysis (CRITICAL)

Verified by `grep -rn "axes\[0\]\|flattened into notes\|secondary axes\|Multi-axis variant set"` across packages/{core,figma,mdx}/{src,tests}.

### Categorisation

| # | File:Line | Current assertion | Category |
|---|-----------|-------------------|----------|
| 1 | `packages/core/tests/transforms/groupVariants.test.ts:21,27,28` | `into.axis: 'tone', valueFromName, axes.length === 1, axes[0].name, axes[0].values` | **REWRITE** — API shape change. Convert to `into.axes: [{ name: 'tone', axisKey: 'tone', valueFromName }]`. Assertion `axes[0].name`/`.values` survives (still index 0 for single-axis). |
| 2-9 | `packages/core/tests/transforms/groupVariants.test.ts:32,39,46,55,62,87,97,108,117,141-149` | All other call sites use `into.axis + valueFromName` | **REWRITE** — same conversion as #1. Bodies unchanged; only `into:` shape changes. |
| 10 | `packages/core/tests/transforms/groupVariants.test.ts:127-158` (dedup regression) | Dedup contract — still relevant; values `axes[0]` reading | **REWRITE** the call shape; assertions survive. |
| 11 | `packages/core/tests/transforms/groupVariants.test.ts:71,77-82,86-93` (helper-callable + Omit<Issue,'source'> + factory-wraps-helper) | Helper signature drift; uses `into.axis` | **REWRITE** call shape; assertions about shape (`hasProperty('ir')`, `Array.isArray(issues)`, factory delegates to helper) survive. |
| 12 | `packages/figma/tests/normalizer/index.test.ts:140-142` (jsdoc comment) | "silently return { axisKey: 'variant', secondaryAxisNames: [] }" | **EDIT** comment — `secondaryAxisNames` is being removed. |
| 13 | `packages/figma/tests/normalizer/index.test.ts:230-268` (Bug 2 regression — empty cpd → infer axes from child names) | Asserts: `axes[0].name === 'variant'`, `axes[0].values` deduped to `['primary','secondary']`, AND `notes` contains `"Multi-axis variant set… secondary axes flattened into notes"`, AND warn message contains "inferred axes from child names" | **REWRITE** — replace notes-flatten assertion with multi-axis structural assertion: `axes.length === 3` (variant/size/state), `axes[1].name === 'size'`, `axes[2].name === 'state'`, values deduped per-axis. Inferred-axes warn assertion survives unchanged. |
| 14 | `packages/figma/tests/normalizer/index.test.ts:272-346` (D8-05 per-axis-default — 4 tests, all single-axis fixture) | `axes[0].default === 'Primary'`, `axes[0].default === undefined`, etc. on a single-axis Tone fixture | **SURVIVES** — single-axis case (1 VARIANT property) still produces `axes.length === 1` with `axes[0].default` semantics intact. Strongly recommend ALSO adding a 4th-style test for multi-axis defaults (e.g. `axes[0].default = 'Primary'`, `axes[1].default = undefined` with warn). |
| 15 | `packages/core/tests/ir/schema.test.ts:166,178,199` (`readAxisDefault(result.data.axes[0])`) | Pure Zod-schema tests using `axes[0]` | **SURVIVES** unchanged — IR schema is structurally multi-axis already (`axes: Axis[]`); these tests just probe the first array element. |
| 16 | `packages/mdx/tests/render.test.ts:79,91` (comments mentioning `axes[0]`) | Comments only; assertions probe rendered output | **SURVIVES**. |
| 17 | `packages/mdx/tests/frontmatter/stripForEmit.test.ts:63-67` (`axes[0]?.values` order preservation) | Single-axis fixture (`singleButton`) | **SURVIVES**. |
| 18 | `packages/mdx/tests/fixtures/ir/single-button*.ts` (3 fixtures, single-axis comments) | Single-axis IR fixtures | **SURVIVES** — single-axis case is still valid. ADD new multi-axis IR fixture for new tests; do NOT touch these. |
| 19 | `packages/figma/src/normalizer/index.ts:135-143` (notes-flatten injection) | Production code | **DELETE** entirely. |
| 20 | `packages/figma/src/normalizer/index.ts:272-279` (multi-axis grouped-on-primary-only warn) | Production code | **DELETE** — multi-axis is no longer a degenerate case. |
| 21 | `packages/core/src/transforms/groupVariants.ts:43, 114` (jsdoc + code comments mentioning `axes[0]`) | Implementation comments | **EDIT** comments to describe multi-axis. |
| 22 | `packages/figma/src/normalizer/index.ts:37-42, 197-206, 325-345` (jsdoc on `pickVariantAxis` + `applyAxisDefault`) | Documents single-axis-only Open Question 2 deferral | **REWRITE** — describe new multi-axis contract; `applyAxisDefault` → `applyAxisDefaults`. |

**Net work sizing:**
- ~12 test rewrites in `groupVariants.test.ts` (mechanical — just `into:` shape).
- 1 substantial rewrite in `index.test.ts` (Bug 2 multi-axis inference).
- 0 changes in MDX tests (only ADDITIONS for new multi-axis fixture coverage).
- ~3-5 jsdoc/comment edits in production code.
- 2 fixtures: keep `loose-variants.ts`; add `multi-axis-variants.ts` and any MDX multi-axis fixture.

---

## 6. Changeset / public-surface drift

### What the public-surface test asserts

`packages/core/tests/public-surface.test.ts` (verified):
- Line 122-124: `'groupVariantsHelper'` listed in `expectedRuntimeNames` (assertion: `toBeDefined()` + `typeof === 'function'`).
- Line 177-179: `core.groupVariantsHelper` is callable.
- Line 173: `core.transforms.groupVariants` is callable.
- The test DOES NOT type-check the signature. **Type-level drift is caught by consumer typecheck (figma adapter's `groupVariantsHelper(ir, { into: { axes: [...] } })` call site) which IS in this repo's CI.**

### Drift assessment

| Change | Caught by | Severity |
|---|---|---|
| `GroupVariantsOpts.into.axis: string` → `into.axes: AxisSpec[]` | Yes — consumer typecheck in figma adapter + all tests in `groupVariants.test.ts` | **BREAKING for external consumers** |
| `groupVariantsHelper` signature | Yes — same | **BREAKING** |
| `transforms.groupVariants` Transform factory signature | Yes — same (1 README/template ref, both already use placeholder `{}`) | **BREAKING** |
| Removal of `secondaryAxisNames` from `pickVariantAxis` return | No (internal — `pickVariantAxis` not exported) | Internal |
| Removal of `applyAxisDefault` (rename to `applyAxisDefaults`) | No (internal) | Internal |

### Recommended changeset

**Bundled MAJOR across the fixed-versioning set** (D-17 / ADR-0007 / `.changeset/config.json` line 5-12). The fixed array is:

```json
["@designspec/core", "@designspec/figma", "@designspec/mdx",
 "@designspec/style-dictionary", "designspec", "@designspec/figma-plugin"]
```

A breaking change on `@designspec/core`'s public `groupVariantsHelper` symbol forces a major bump on the entire fixed group. Justification: any external user calling `transforms.groupVariants({ into: { axis: 'tone', valueFromName } })` will get a TypeScript error post-upgrade.

**Changeset file:** `.changeset/multi-axis-variants.md`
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
`opts.into.axes: AxisSpec[]` (array, length ≥ 1) instead of the single-axis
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

(Fixed-versioning collapses any non-uniform bump levels to the highest specified; listing all six explicitly is the repo convention from D-17 and per `.changeset/` history — though listing only `@designspec/core: major` would suffice and is also accepted by Changesets.)

---

## 7. Pitfalls to avoid

1. **Merged Component's `source.figmaKey` is the FIRST sorted child's key** (`groupVariants.ts:138` — `source: first.source`). After merging set A, that figmaKey appears in `componentToParentSet` as `componentToParentSet.get(firstChild.figmaKey) === setA.key`. When iterating set B, the predicate `componentToParentSet.get(c.source.figmaKey) === setB.key` correctly returns false for the already-merged set A's representative. **This invariant only holds because `componentToParentSet` is built ONCE before the loop** (lines 106-111). Do NOT move that build inside the for-loop.

2. **`pickVariantAxis`'s inferred-axes-from-child-names fallback** (current lines 244-260, shipped in quick-260515-b29) currently returns the first inferred key as primary and the rest as `secondaryAxisNames`. In the rewrite, return ALL inferred keys as `axes`. The inference warn (`componentPropertyDefinitions missing; inferred axes from child names: [...]`) STAYS — it's about a different fallback condition (empty cpd) and is still useful.

3. **Public-surface drift test does NOT catch signature changes** — only `typeof === 'function'`. The repo's typecheck pass DOES catch it via the figma adapter's call site. Do not assume the public-surface test will guard the new shape; the breaking-major changeset is the user-facing tripwire.

4. **`Axis.default` is per-axis-optional in the IR type** (`packages/core/src/ir/types.ts:144`). Multi-axis must thread per-axis defaults independently — never reuse a single global default. `applyAxisDefaults` iterates with positional index matching between `axes: AxisSpec[]` and `merged.variants.axes[]`. This is safe ONLY because both preserve insertion order. Document this contract in JSDoc.

5. **`axes.length === 0` edge case** — `pickVariantAxis` should never return an empty axes array (fallback always yields at least one). But the helper SHOULD defensively produce `variants: null` if it ever gets `axes: []`, per IR's `VariantMatrix | null` contract. Current "fewer than 2 matches" no-op path at `groupVariants.ts:50-53` is unchanged.

6. **REST artifact contract subtlety:** CONTEXT.md says `key: null`, but the actual REST artifact has `key` *absent* (not explicitly null). `resolveNodeKey`'s first branch must check `typeof key === 'string' && key.length > 0` to handle both representations. The plugin path's check `'key' in node && typeof node.key === 'string'` (figma-plugin/src/code.ts:202-203) already does this.

7. **`buildComponentKeyToName` previously fed `componentKey → name` for plugin** (outer Record key WAS the hash). After the fix, both paths produce `componentKey → name`. Tests that pre-existed under the plugin contract (passing the outer Record key as `key`) remain correct because `meta.key ?? outerKey` reduces to `meta.key` when present.

---

## 8. Quick wins / simplifications

1. **Drop `secondaryAxisNames` from `pickVariantAxis`'s return** — entirely subsumed by the new `axes` array. Type signature shrinks.
2. **Delete the post-merge `if (secondaryAxisNames.length > 0) { ...notes.push(note) }` block** (`packages/figma/src/normalizer/index.ts:137-143`). 7 LOC gone.
3. **Delete the "multi-axis variant set X grouped on axis Y only" warn** (`packages/figma/src/normalizer/index.ts:272-279`) — single Issue path, simpler control flow.
4. **`pickVariantAxis`'s no-VARIANT-and-no-inferred fallback** (lines 262-267) can use the same array-shaped return: `{ axes: [{ name: 'variant', axisKey: 'variant' }] }`. Removes the discriminator between branches.
5. **`extractAxisValueFromFigmaName`'s legacy single-axis fallback** (lines 316-320 — strip-up-to-first-`=`) can be simplified or removed once axes are always passed through correctly; keep defensively if it appears in unit tests, otherwise prune.

**DO NOT accidentally re-add:** the "flattened into notes" string anywhere. Tests assert its absence (per CONTEXT.md acceptance).

---

## Test framework

| Property | Value |
|----------|-------|
| Framework | Vitest (existing — pinned via workspace) |
| Quick run | `pnpm --filter '@designspec/core' --filter '@designspec/figma' --filter '@designspec/mdx' test` |
| Full suite | `pnpm test` (root) — **note**: requires `pnpm -r build` first per STATE.md "Test build orchestration papercut" |
| Wave 0 gaps | None — vitest + fixtures already in place per package. Only ADD `packages/core/tests/fixtures/multi-axis-variants.ts`. |

### Sampling

- **Per task commit:** filtered vitest on touched package(s).
- **Per wave merge:** `pnpm -r build && pnpm test` to dodge the workspace-dist staleness papercut.

---

## Open questions

None — all design surface is locked by CONTEXT.md and the plan is fully derivable from this research.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| — | (none — all claims VERIFIED against HEAD code at `f156404`) | | |

---

## Sources

### Primary (HIGH confidence — all verified against repo at HEAD)

- `packages/figma/src/extractor/components.ts:22-52, 110-121` — extractor walker + lookup builder.
- `packages/figma/src/normalizer/index.ts:71, 106-111, 113-158, 208-293, 347-384` — normalizer orchestration + pickVariantAxis + applyAxisDefault.
- `packages/figma-plugin/src/code.ts:191-205` — plugin walkScene + `key` population (the contract REST diverges from).
- `packages/core/src/transforms/groupVariants.ts:1-181` — helper + factory.
- `packages/core/src/ir/types.ts:136-150` — VariantMatrix shape (axes array, optional per-axis default).
- `packages/mdx/src/body/schematic.ts:140-207` — root-tag attr builder (already iterates axes).
- `packages/mdx/src/body/tables.ts:47-60` — Variants table (already iterates axes).
- `packages/mdx/src/frontmatter/serialize.ts` + `stripForEmit.ts:81` — variants pass-through.
- `packages/core/tests/public-surface.test.ts:92-124` — runtime surface assertions.
- `packages/figma/tests/normalizer/index.test.ts:140-346` — existing single-axis + Bug 2 inference tests.
- `packages/core/tests/transforms/groupVariants.test.ts:19-159` — all 12 existing helper/factory test cases.
- `sandbox/smoketest/.designspec/figma/file.json` (Node `require` inspection) — verified REST tree has `key` absent on COMPONENT/COMPONENT_SET; `response.components`/`componentSets` keyed by nodeId with inner `.key` as hash; Button has 3 VARIANT axes (variant/size/state).
- `.changeset/config.json:5-12` — fixed-versioning set (drives bundled-major changeset).

### Secondary

- `.planning/quick/260515-b29-fix-variant-axis-dedup-and-multi-axis-si/` — preceding quick task (dedup contract; Bug 2 inferred-axes fix).
- `.planning/PROJECT.md` — D-01 (5-package architecture), ADR-0007 (fixed versioning).

---

## Metadata

**Confidence breakdown:**
- REST shape divergence: HIGH — verified by inspecting the actual artifact.
- API redesign shape: HIGH — derived from existing IR types + locked CONTEXT decisions.
- Normalizer wiring: HIGH — code paths walked end-to-end.
- MDX impact: HIGH — verified MDX renderers already loop axes.
- Test impact list: HIGH — exhaustive grep + per-hit categorisation.
- Changeset shape: HIGH — `.changeset/config.json` `fixed` array confirmed.

**Research date:** 2026-05-15
**Valid until:** until any of the listed files at HEAD `f156404` change materially (re-verify hits).
