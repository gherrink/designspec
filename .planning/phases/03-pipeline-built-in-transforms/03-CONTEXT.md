# Phase 3: Pipeline & built-in transforms - Context

**Gathered:** 2026-05-07 (assumptions mode)
**Status:** Ready for planning

<domain>
## Phase Boundary

Add the runtime pipeline layer to `@designspec/core`:

- **Pipeline runner** (`runPipeline`) — accepts `Transform[]` + a partial `TransformContext`, threads transforms in order, owns the `report` closure that stamps `source: 'transform'` on issues, and returns `{ ir, issues }`.
- **Four built-in transforms** under a `transforms` namespace, exported from `@designspec/core`:
  - `transforms.filter({ components?, tokens? })` — predicate-based inclusion + dangling-reference cleanup with `report`ed Issues.
  - `transforms.rename({ components?, tokens? })` — name mappers + IR-internal reference updates (`Prop.allowedComponents`, `Slot.preferredComponents`, `TokenReference.tokenName`).
  - `transforms.groupVariants(opts)` — collapses loose variant components into a parametric `Component` with populated `VariantMatrix`. Same logic Phase 4's Figma normalizer reuses.
  - `transforms.annotate({ components: { [name]: { description?, slotHints? } } })` — overrides `Component.description`; renders `slotHints` into `Component.notes[]`.
- **Public-surface drift test update** — extend `tests/public-surface.test.ts` to assert on the new exports (`runPipeline`, `transforms`).
- **One bundled changeset** at end of phase: minor bump (`0.1.0` → `0.2.0`) across all five packages under fixed-versioning.

After Phase 3, Phase 4 (Figma adapter) and Phase 7 (CLI) compile against the runtime pipeline + transforms surface; Phase 4 in particular calls the same `groupVariants` core helper from its default normalizer.

Out of scope for this phase:
- Async transforms — explicitly forbidden by ADR-0004 (v1.x candidate, not v1).
- A plugin loader, lifecycle hooks, transform discovery, or any third-party transform API beyond "users import functions from npm" — ADR-0004.
- `resolveConfig()` (env/path resolution producing `ResolvedConfig`) — Phase 7 G2.
- The Figma adapter itself, including its default normalizer that calls `groupVariants` core logic — Phase 4.
- Any `transforms.inferTokens()` opt-in for value-based token inference — Phase 4 D9.
- Any MDX, Style Dictionary, or CLI logic — Phases 5/6/7.
</domain>

<decisions>
## Implementation Decisions

### Pipeline runner architecture (C1)

- **D3-01:** `runPipeline` lives at `packages/core/src/pipeline/runner.ts` (new file). Phase 2 D2-09 reserved this exact path; `src/pipeline/` currently contains only `types.ts` and `index.ts`.
- **D3-02:** Signature is `runPipeline(ir: Ir, transforms: Transform[], ctx: Omit<TransformContext, 'report'>): { ir: Ir; issues: Issue[] }`. The runner owns the `report` closure — it pushes onto a private `Issue[]`, stamps `source: 'transform'` per `Issue` shape, and returns the array alongside the final IR. Caller supplies `config: ResolvedConfig` and `log: Logger`; the runner refuses to accept a pre-supplied `report` (the `Omit` makes this a compile-time guarantee).
- **D3-03:** Return type is an OBJECT with named fields `{ ir, issues }`, not a tuple. Mirrors `EmitResult` in `src/interfaces/emitter.ts` (`{ written, removed, issues }`) — same convention across all `core` aggregating types.
- **D3-04:** Transforms that throw propagate the exception unchanged. The runner does NOT catch + report-as-Issue. Phase 7 CLI is responsible for attaching the transform name/index to thrown errors and translating them to exit code 6 per `docs/technical-spec.md:418` / CON-error-handling. Rationale: catching would mask programming errors and let downstream emitters run on partially-transformed IR, breaking determinism contract (CON-mdx-stability-rules).
- **D3-05:** The runner does NOT depend on `ResolvedConfig.pipeline`; it accepts the `Transform[]` array directly. Phase 7 G2's CLI is responsible for unpacking `ResolvedConfig.pipeline` and passing it to `runPipeline`. This keeps the runner trivially testable without constructing a full `ResolvedConfig`.
- **D3-06:** `src/pipeline/index.ts` is updated to re-export `runPipeline` (runtime, `.js` specifier per D1-05's `verbatimModuleSyntax: true` + per the Phase 2 split-form barrel pattern in `src/index.ts`).

### Built-in transforms — file layout, naming, and namespace export (C2-C5)

- **D3-07:** New directory `packages/core/src/transforms/` with one file per transform:
  ```
  packages/core/src/transforms/
  ├── filter.ts
  ├── rename.ts
  ├── groupVariants.ts
  ├── annotate.ts
  └── index.ts          # barrel: exports both the namespace object AND named functions
  ```
- **D3-08:** `src/transforms/index.ts` exports BOTH styles:
  ```ts
  // Named (tree-shake-friendly)
  export { filter } from './filter.js'
  export { rename } from './rename.js'
  export { groupVariants } from './groupVariants.js'
  export { annotate } from './annotate.js'

  // Namespace (matches docs/technical-spec.md:330 example & D2-22 prep)
  import { filter } from './filter.js'
  import { rename } from './rename.js'
  import { groupVariants } from './groupVariants.js'
  import { annotate } from './annotate.js'
  export const transforms = { filter, rename, groupVariants, annotate } as const
  ```
- **D3-09:** Top-level `src/index.ts` adds two runtime export lines:
  ```ts
  // Pipeline — runtime (was: types only — runner is Phase 3)
  export { runPipeline } from './pipeline/index.js'
  // Transforms — runtime (Phase 3 — D2-22 reserved the name)
  export { transforms } from './transforms/index.js'
  ```
  The existing `// Pipeline — types only (runner is Phase 3)` comment block is replaced; the type-only re-export of `Transform`/`TransformContext` from `./pipeline/index.ts` STAYS (D2-08's split-form pattern).

### `filter` semantics (C2)

- **D3-10:** `transforms.filter({ components?, tokens? })` accepts two optional predicates: `components?: (c: Component) => boolean` and `tokens?: (t: TokenVariable) => boolean`. A predicate that returns `true` KEEPS the entry; missing predicate = identity for that branch.
- **D3-11:** When components are filtered out, `filter` cleans up dangling references in the surviving IR:
  - Drop filtered-out component names from `Prop.allowedComponents` (where `kind === 'instanceSwap'`).
  - Drop filtered-out component names from `Slot.preferredComponents`.
  - Drop the entire `TokenReference` entry from a component's `tokensUsed[]` if its `tokenName` matches a filtered-out token's `name`.
- **D3-12:** Each cleanup `report`s an `info` Issue via `ctx.report` so users can audit what changed during `validate`. Issue message format (suggestion; planner refines):
  - `"filter: dropped reference to '<componentName>' from <Prop|Slot>.allowedComponents/preferredComponents on '<owningComponentName>'"`
  - `"filter: dropped tokens-used reference to '<tokenName>' on '<owningComponentName>'"`
- **D3-13:** Token aliases (`TokenValue.kind === 'alias'`, `ref` field) are NOT cleaned up by `filter`. The `ref` field is a `TokenVariable.id` (per inline comment in `src/ir/types.ts:65`); aliases reference IDs, not names. If a filter drops a token whose ID is referenced by an alias elsewhere, the alias becomes dangling — `filter` `report`s a `warn` Issue but does not auto-fix. (Auto-fixing would require either deleting the aliasing token too, which violates the user's predicate, or rewriting the alias as a literal `kind: 'literal'` value, which is ambiguous and lossy.)

### `rename` semantics (C3)

- **D3-14:** `transforms.rename({ components?, tokens? })` accepts two optional mappers: `components?: (name: string) => string` (operates on `Component.name`) and `tokens?: (path: string) => string` (operates on the dot-path `TokenVariable.name`). Returning the same string = no-op for that entry.
- **D3-15:** When components are renamed, `rename` updates these IR-internal references in the SAME pass:
  - `Prop.allowedComponents` (where `kind === 'instanceSwap'`) — string-array rewrite.
  - `Slot.preferredComponents` — string-array rewrite.
- **D3-16:** When tokens are renamed, `rename` updates `TokenReference.tokenName` on every component's `tokensUsed[]`. Token *aliases* (`TokenValue.alias.ref`) are NOT updated — `ref` is by `TokenVariable.id` per `src/ir/types.ts:65`, not by name.
- **D3-17:** Implementation strategy: build two `Map<oldName, newName>` lookups (one for components, one for tokens) by running mappers once per entry, then walk the IR with `mapComponents` (from `src/ir/helpers.ts`) using the lookups. Avoid running the mapper repeatedly on the same name (the mapper might not be idempotent). If two distinct old names map to the same new name, `report` a `warn` Issue but apply the rename anyway (last-writer-wins is too surprising; collisions belong in the user's mapper logic).
- **D3-18:** Edge case: if a component name appears in `Prop.allowedComponents` but the named component does not exist in the IR (preexisting dangling reference), `rename` leaves it alone. Cleanup is `filter`'s job (D3-11), not `rename`'s.

### `groupVariants` semantics (C4)

- **D3-19:** `transforms.groupVariants(opts)` signature:
  ```ts
  type GroupVariantsOpts = {
    match: (c: Component) => boolean
    into: {
      name: string                              // Component.name for the resulting parametric component
      axis: string                              // VariantMatrix.axes[].name
      valueFromName: (c: Component) => string   // produces VariantMatrix.axes[].values[i] from each matched component
    }
  }
  ```
  Single-axis in v1. Multi-axis grouping (the alternative considered) is deferred — the locked spec line in `docs/technical-spec.md:320` says "regroup loose components into a parametric one" (singular), and the backlog C4 acceptance ("groups three loose components into one with a variant axis") implies one axis. Multi-axis can be added without breaking the API by allowing `axes: { name, valueFromName }[]` in v1.x.
- **D3-20:** `groupVariants` constructs the resulting `Component` by merging the matched components into one. Field merge rules:
  - `id` — derived from `into.name` (e.g. `slug(into.name)`); the planner picks an exact derivation.
  - `name` — `into.name`.
  - `description` — taken from the FIRST matched component (sorted by `name` for determinism); discarded duplicates `report`ed as `info` if non-empty and different.
  - `source` — taken from the first matched component (deterministically chosen).
  - `props`, `slots` — union by name; conflicts (same name, different shape) `report` a `warn` Issue and the first wins.
  - `tokensUsed` — union by `(property, tokenName)` tuple.
  - `notes` — concatenated across matched components, deduplicated.
  - `variants` — populated `VariantMatrix` with one axis (`into.axis`); `axes[0].values` = `valueFromName` applied to each matched component (deterministic order: sort by `name`); `entries` is sparse, only populated where a per-variant component differs from the merged default. Phase 3 emits an empty `entries: {}` when all matched components are structurally identical except for their name; the planner decides the precise diffing rule.
- **D3-21:** **Pure-helper extraction**: the IR-level grouping algorithm lives in `src/transforms/groupVariants.ts` exported as a pure helper `groupVariantsHelper(ir, opts)` (or similar name — planner picks). The transform factory wraps the helper with the standard `(ir, ctx) => Ir` signature. Phase 4's Figma default normalizer imports the SAME helper from `@designspec/core` (via a non-public-but-stable subpath, OR a public re-export — planner picks; default to public re-export from `src/index.ts` because Phase 4 lives in a sibling package and re-importing from a deep path crosses package boundaries unhealthily).
- **D3-22:** If `match` selects fewer than 2 components, `groupVariants` is a no-op for that group AND `report`s an `info` Issue (`"groupVariants: matched <N> components for axis '<axis>'; nothing to group"`). Zero matches is not an error; user-supplied predicates that miss are common during incremental config edits.

### `annotate` semantics (C5)

- **D3-23:** `transforms.annotate({ components: Record<componentName, { description?, slotHints? }> })`. For each entry whose name matches a `Component.name` in the IR:
  - If `description` is supplied, set/override `Component.description` (overrides the verbatim Figma description per `docs/technical-spec.md:185`).
  - If `slotHints: Record<slotName, hintString>` is supplied, render each `(slotName, hint)` pair into a new `Component.notes[]` entry, formatted: `"<slotName>: <hint>"`. Existing `notes[]` entries are preserved; new entries are appended. Deduplicated by exact-match string.
- **D3-24:** `annotate` does NOT add new IR fields. The `single-button` fixture (`tests/fixtures/single-button.ts:64`) already shows a slot-hint-shaped string in `notes` (`'Use Title Case for button labels.'`); the on-disk fixture is the "gold" example for the format. The IR shape (D2-21) is locked under semver from v1; adding a `Slot.slotHints` field would break the freeze.
- **D3-25:** If an `annotate.components` key references a component name that does NOT exist in the IR, `annotate` `report`s an `info` Issue (`"annotate: no component matched name '<name>'"`) and continues. Not an error — config files often outlive IR drift, and the user usually wants to know.
- **D3-26:** `annotate` does NOT operate on tokens in v1. Backlog C5 only specifies `components` annotations. (A future `annotate.tokens` is plausible but is not required.)

### Cross-cutting transform conventions

- **D3-27:** Every transform implementation:
  - Uses `mapComponents` / `mapTokens` from `src/ir/helpers.ts` for IR walks (immutable, ref-preserving on the untouched branch — relied on by Phase 4 normalizer composition).
  - Uses `warn`/`error`/`info` from `src/interfaces/issue.ts` to construct issue payloads passed to `ctx.report(...)` — never constructs an `Issue` literal directly.
  - Type signature: `(ir: Ir, ctx: TransformContext) => Ir` (matches `src/pipeline/types.ts:38`). The factory functions exported from `src/transforms/*.ts` return this signature; e.g. `export function filter(opts: FilterOpts): Transform { ... }`.
- **D3-28:** Built-in transforms NEVER use `console.*`. Logging routes through `ctx.log` (the `Logger` from `src/interfaces/logger.ts`). `consoleLogger` is the default; CLI substitutes a chalk-formatted Logger in Phase 7.

### Test layout, fixtures, TDD

- **D3-29:** Tests under `packages/core/tests/`:
  ```
  tests/
  ├── pipeline/
  │   └── runner.test.ts        # C1 acceptance: two no-op transforms; reported Issue stamped 'transform'
  └── transforms/
      ├── filter.test.ts        # C2 acceptance: filter components by name predicate; cleanup reported
      ├── rename.test.ts        # C3 acceptance: Btn/Primary → Button; refs update; alias.ref untouched
      ├── groupVariants.test.ts # C4 acceptance: 3 loose components → 1 parametric with axis
      └── annotate.test.ts      # C5 acceptance: annotate component description + slotHints → notes
  ```
- **D3-30:** TDD mode is on (`.planning/config.json` `tdd_mode: true`). Each atomic plan in Phase 3 writes its tests BEFORE the implementation, in the same plan/commit unit. Mirror the `tests/ir/helpers.test.ts` patterns: explicit `describe`-per-function, `expect(...).toBe(...)` for referential identity assertions, `expect(...).toEqual(...)` for structural assertions.
- **D3-31:** Fixtures under `packages/core/tests/fixtures/`:
  - **Reuse** `empty-ir.ts`, `single-button.ts`, `multi-mode-tokens.ts`.
  - **Add** `loose-variants.ts` — at least 3 loose components named `Button/Primary`, `Button/Secondary`, `Button/Danger` (or similar) for `groupVariants` happy-path test. Designed for Phase 4 reuse (Figma normalizer test fixtures).
  - **Add** a fixture for `rename` ref-update tests — either extend `single-button` to include the referenced components (`IconStar`, `IconArrow`) so they exist in `components[]`, OR add `multi-component-with-refs.ts`. Planner picks; default to extending `single-button` (less fixture proliferation; the existing `instanceSwap.allowedComponents` and `preferredComponents` arrays already have the structure).
  - **Add** an "invalid-after-filter" expectation fixture — i.e. an IR with intentional dangling references that `filter` is expected to clean. Planner picks shape.

### Public surface drift test, changeset, version bump

- **D3-32:** `tests/public-surface.test.ts` MUST be updated:
  - Add `runPipeline` and `transforms` to `expectedRuntimeNames`.
  - Bump `expect(expectedRuntimeNames).toHaveLength(<N>)` count accordingly (the existing 22 grows by exactly 2 — `runPipeline` and `transforms` — assuming named `filter`/`rename`/etc. are NOT independently exported; if planner ships them as flat top-level exports too, count grows by 6).
  - Decision: planner picks whether to flat-export individual built-ins (`filter`, `rename`, `groupVariants`, `annotate`) at top-level alongside the `transforms` namespace. Default: NO — the namespace is the documented public API; flat exports add 4 names that nobody is shown to use. If a future user wants tree-shaking, they can `import { transforms } from 'designspec'` and bundlers can DCE the unused branch.
- **D3-33:** Changeset: ONE bundled changeset at end of phase. Bump type: **`minor`** (additive surface). Under fixed-versioning (D1-14) all five packages bump to `0.2.0` even though only `@designspec/core` actually changed — per ADR-0007 synchronized releases. Narrative: one paragraph summarizing "Phase 3: Pipeline runner + four built-in transforms (`filter`, `rename`, `groupVariants`, `annotate`)."
- **D3-34:** No new dependencies. Zod is already a peerDep + devDep on `@designspec/core` (D2-01); Phase 3 does NOT add Zod schemas for transform options (transforms accept user-supplied predicates/mappers/objects directly; runtime validation of opts is the user's TS compiler's job, not core's). If a transform's opts shape needs validation later (e.g. when Phase 4 surfaces a `transforms.inferTokens()` factory), it can be added without breaking Phase 3's surface.

### Folded Todos

None — `gsd-sdk query todo.match-phase 3` returned `todo_count: 0`.

### Claude's Discretion

- Exact `Issue` message format strings for `report`ed cleanups in `filter` / `rename` / `groupVariants` / `annotate` (D3-12, D3-17, D3-22, D3-25): planner picks; default to the formats sketched above.
- `groupVariantsHelper` exact name and export location (D3-21): default to public re-export from `src/transforms/groupVariants.ts` so Phase 4 imports `{ groupVariantsHelper } from '@designspec/core'`. Planner may instead choose `src/ir/group-variants.ts` if helper-not-transform feels like a better fit.
- The exact deterministic-ordering rule used by `groupVariants` to pick the "first" matched component (D3-20): default to `[...matches].sort((a, b) => a.name.localeCompare(b.name))[0]`.
- Whether `annotate` deduplicates `notes` entries by exact-match string (D3-23): default YES; planner may choose stricter dedup (e.g. case-insensitive) if it adds value.
- Whether the `tests/fixtures/loose-variants.ts` fixture uses the names `Button/Primary` literal or another shape: planner picks; default to `Button/Primary`, `Button/Secondary`, `Button/Danger` to match the `Btn/Primary → Button` example in backlog C3.
- Whether to add `runPipeline` to a sub-namespace `pipeline.run` instead of flat-exporting it: planner picks; default to flat (`runPipeline` is a single function, namespacing one symbol adds zero clarity).
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `docs/technical-spec.md` — **Transforms section (lines 303-323)** for `Transform`/`TransformContext` shapes and the four built-ins; **`Component.notes` vs `ctx.report` distinction (lines 186-193)** for where slot-hint annotations land; **stability rules (lines 297-301)** that constrain transform output determinism; **error handling (lines 412-421)** for the exit-code-6 rule that justifies D3-04 (no swallow); **Project Structure (lines 423-435)** showing `pipeline/` and `transforms/` as sibling subdirectories under `src/`; **IR shape (lines 92-182)** for the locked field references `rename`/`filter` walk.
- `docs/backlog.md` — **Epic C (lines 134-170)**: C1 (`Transform`/runner), C2 (`filter`), C3 (`rename` with reference-update), C4 (`groupVariants`), C5 (`annotate`).
- `docs/adr/0004-functional-pipeline.md` — Confirms transforms are pure synchronous `(ir, ctx) => ir`; rules out plugin loader and async transforms in v1.
- `docs/adr/0007-multi-package-architecture.md` — Synchronized fixed-versioning (Phase 3's bundled changeset bumps all five packages to `0.2.0`); `SourceAdapter`/`Emitter` semver from v1; relevant because Phase 4's Figma adapter will reuse `groupVariants` core logic.
- `docs/examples/designspec.config.ts` — Canonical user-facing usage of `transforms.filter`, `transforms.rename`, `transforms.annotate` — the API Phase 3 must satisfy verbatim.
- `.planning/PROJECT.md` — Constraints section (lines 70-84) for tech-stack lockings; `<decisions>` block for the seven LOCKED ADR decisions; D-06 (functional pipeline) directly governs this phase.
- `.planning/REQUIREMENTS.md` — REQ-pipeline-transforms (the requirement Phase 3 delivers).
- `.planning/ROADMAP.md` — Phase 3 entry (lines 47-55) for the goal statement and four success criteria.
- `.planning/phases/01-repo-scaffolding/01-CONTEXT.md` — D1-05 (tsconfig with `verbatimModuleSyntax: true`, `noUncheckedIndexedAccess`), D1-08 (vitest `projects` field), D1-14 (changesets `fixed` mode).
- `.planning/phases/02-core-ir-interfaces/02-CONTEXT.md` — D2-08 (split-form barrel pattern under `verbatimModuleSyntax`), D2-09 (Phase 3 ships `runner.ts` at `src/pipeline/runner.ts`), D2-11 (`warn`/`error`/`info` helpers + `Omit<Issue, 'source'>` contract for `ctx.report`), D2-18 (`TransformContext` already shipped), D2-19/D2-20 (`mapComponents`/`mapTokens` immutability invariants), D2-21/D2-22 (top-level barrel must add `runPipeline` and `transforms`), D2-25/D2-26 (test layout + fixture reuse), D2-28 (one bundled changeset at end of phase).
- `.planning/intel/SYNTHESIS.md`, `.planning/intel/decisions.md`, `.planning/intel/constraints.md` — Pre-roadmap synthesis cross-references.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

Phase 2 shipped the entire core surface Phase 3 consumes:

- **Pipeline types** (`packages/core/src/pipeline/types.ts`): `Transform = (ir: Ir, ctx: TransformContext) => Ir` and `TransformContext = { config: ResolvedConfig; report: (issue: Omit<Issue, 'source'>) => void; log: Logger }` — Phase 3's `runner.ts` materializes the runtime that satisfies these types.
- **Pipeline barrel** (`packages/core/src/pipeline/index.ts`): currently re-exports types only — Phase 3 adds `export { runPipeline } from './runner.js'`.
- **IR helpers** (`packages/core/src/ir/helpers.ts`): `findComponent`, `findToken`, `mapComponents` (preserves `tokens` ref), `mapTokens` (preserves `components` ref). Built-in transforms compose around these per D2-19/D2-20; the ref-preservation invariants matter because the runner threads transforms in sequence and downstream code may rely on identity checks for caching.
- **Issue helpers** (`packages/core/src/interfaces/issue.ts`): `warn`/`error`/`info` returning `Omit<Issue, 'source'>`. Built-in transforms construct issue payloads via these (D3-27); the runner's `report` closure stamps `source: 'transform'` automatically.
- **Logger** (`packages/core/src/interfaces/logger.ts`): synchronous `Logger` interface + `consoleLogger` reference impl. Transforms route logging through `ctx.log` (D3-28).
- **Config types** (`packages/core/src/config/types.ts`): `ResolvedConfig` extends `Config`. The runner's `ctx` carries `config: ResolvedConfig` per D2-18.
- **IR types** (`packages/core/src/ir/types.ts`): `Ir`, `Component`, `Prop`, `Slot`, `TokenReference`, `VariantMatrix`, `TokenCollection`, `TokenMode`, `TokenVariable`, `TokenValue`. Phase 3's transforms walk these — particularly note inline comments at lines 65 (`alias.ref` is `TokenVariable.id`, not name), 98 (`allowedComponents` is `Component.name` values), 106 (`preferredComponents` is `Component.name` values), 122 (`tokenName` is `TokenVariable.name` dot-path).
- **Public-surface drift test** (`packages/core/tests/public-surface.test.ts`): Phase 3 extends `expectedRuntimeNames` with `runPipeline` and `transforms`; bumps the count assertion.
- **Existing fixtures** (`packages/core/tests/fixtures/{empty-ir,single-button,multi-mode-tokens,invalid-ir}.ts`): designed for cross-phase reuse per D2-26. Phase 3 reuses the first three; possibly adds two more (D3-31).
- **Test patterns** (`packages/core/tests/ir/helpers.test.ts`): the canonical "describe-per-function, ref-preservation assertion via `.toBe`, content assertion via `.toEqual`" pattern Phase 3 mirrors.

### Established Patterns

These Phase 1+2 patterns constrain Phase 3:

- **`verbatimModuleSyntax: true`** (D1-05) — every type-only import uses `import type` AND `.ts` specifier; runtime imports use `.js` specifier. Built-in transforms split type-only and runtime imports cleanly (`import type { Component, Ir } from '../ir/types.ts'` vs `import { mapComponents } from '../ir/helpers.js'`).
- **Split-form barrels** (D2-08, evidenced in `src/index.ts`): when a barrel exports both types and runtime values, use TWO `export type { … }` + `export { … }` lines — not `export * from`.
- **No `console.*` in non-CLI packages** (D2-13): `consoleLogger` is the reference impl; production code routes through `ctx.log`.
- **Tests live under `packages/<pkg>/tests/<concept>/`** (D1-08, D2-25): Phase 3 adds `tests/pipeline/` and `tests/transforms/`.
- **Fixtures are TypeScript objects, not JSON** (D2-26): typecheck catches drift when the IR shape evolves.
- **One bundled changeset per phase, minor bump** (D2-28's pattern): replicated in D3-33.

### Integration Points

- **Phase 4 (`@designspec/figma`)** imports `groupVariantsHelper` (or whatever name Phase 3 picks per D3-21) from `@designspec/core` to power its default normalizer (`docs/technical-spec.md:320` — same logic). Phase 4's adapter also constructs `Issue`s via the same `warn`/`error`/`info` helpers, runs through the SAME pipeline runner once Phase 7 wires it up.
- **Phase 5 (`@designspec/mdx`)** consumes the post-pipeline IR (after `runPipeline` runs) — relies on transforms cleaning up dangling references (D3-11) so the emitted MDX doesn't render broken links.
- **Phase 7 (`designspec` CLI G1/G7)** invokes `runPipeline(ir, resolvedConfig.pipeline, { config: resolvedConfig, log: configuredLogger })` and aggregates the returned `issues[]` into the change manifest. Catches transform throws and translates to exit code 6 (CON-error-handling).
- **`tests/public-surface.test.ts`** (locked drift-guard from Phase 2 D2-21) MUST be extended with `runPipeline` and `transforms` runtime exports OR the test breaks (which is the point — the test catches forgotten public-surface updates).
</code_context>

<specifics>
## Specific Ideas

- **Strong preference: pure-helper extraction for `groupVariants`** (D3-21). The same algorithm runs as both a user-callable transform AND as part of Phase 4's Figma default normalizer (`docs/technical-spec.md:320`). Copy-paste would drift; a single source of truth re-exported publicly is the only sustainable shape.
- **`filter` reports cleanups via `ctx.report` rather than silently fixing** (D3-12). Two reasons: (a) `validate` (Phase 7) surfaces these to the user; (b) determinism contract (CON-mdx-stability-rules) requires that emitter behavior be predictable from the IR — silent IR-correction means users see an emitter outcome they can't trace back.
- **`annotate` slot-hints route through `Component.notes`, NOT a new IR field** (D3-24). The IR was committed under semver in Phase 2 (D2-21); adding `Slot.slotHints` would force a schema change and a coordinated bump. The existing `Component.notes` channel was designed for exactly this (`docs/technical-spec.md:190`).
- **No try/catch in the runner** (D3-04). Transforms throwing means the user's transform code has a bug; the cleanest experience is a stack trace with the transform identified, and that lives in Phase 7's CLI, not in core. Catching would silently degrade UX.
- **`groupVariants` v1 is single-axis** (D3-19). Multi-axis is plausible but underspecified; v1.x can extend the API additively (`axis` becomes `axes[0].name` if `axes` is provided; both forms accepted).
- **Token aliases are by-id, not by-name** (D3-13, D3-16). The inline comment at `src/ir/types.ts:65` (`/* TokenVariable.id */`) is the source of truth — `rename` does NOT rewrite alias `ref` fields, and `filter` does NOT auto-fix dangling alias refs (only `warn`s).
</specifics>

<deferred>
## Deferred Ideas

- **Async transforms** (`Promise<Ir>`-returning) — explicitly deferred by ADR-0004; v1.x candidate. The IR contract does not preclude it.
- **Multi-axis `groupVariants`** — single-axis ships in v1; multi-axis (e.g. `size × tone`) is a v1.x additive extension once a real-world need emerges.
- **`transforms.inferTokens()`** opt-in for value-based token-reference inference in pre-variable Figma files — Phase 4 D9 (lives in the figma adapter package, not core).
- **Per-transform Zod schemas for opts validation** — not in Phase 3. Transforms accept user-supplied predicates/mappers/objects directly; TS compile-time checks are sufficient until a real-world misuse case justifies runtime validation.
- **Plugin system** (lifecycle hooks, plugin discovery, plugin metadata) — explicitly rejected by ADR-0004; v2 candidate at most (V2-plugin-system in REQUIREMENTS.md).
- **`annotate` operating on tokens** — backlog C5 only specifies `components` annotations. A future `annotate.tokens` is plausible but not required for v1.
- **Transform-error categorization in core** (auto-attach transform name/index to thrown errors) — Phase 7 G7's CLI integration handles this. Core stays thin.
- **`runPipeline` accepting a fully-resolved Config** instead of just `Transform[]` — rejected (D3-05). The runner is decoupled from `ResolvedConfig` for testability; CLI does the unpacking.
- **Auto-rewriting dangling token aliases when the aliased token is filtered** (D3-13) — rejected; lossy, surprising. `warn` Issue is enough.
- **Stricter dedup in `annotate` notes** (e.g. case-insensitive) — Claude's Discretion default is exact-match; planner can revisit.
- **Per-atomic-plan changesets** — rejected per Phase 2 D2-28 precedent; one bundled changeset at end of phase.

### Reviewed Todos (not folded)

None — no pending todos matched Phase 3 scope.
</deferred>
</content>
