# Phase 3: Pipeline & Built-in Transforms — Research

**Researched:** 2026-05-07
**Domain:** `@designspec/core` pipeline runner + four pure synchronous transforms
**Confidence:** HIGH — all implementation decisions are locked in CONTEXT.md (D3-01..D3-34); research focuses on validation architecture and test design rather than technology selection.

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

All 34 implementation decisions (D3-01..D3-34) are locked. Summary:

- **D3-01..D3-06** — `runPipeline` lives at `src/pipeline/runner.ts`; signature `(ir, transforms, ctx: Omit<TransformContext, 'report'>): { ir, issues }`; no try/catch; no dependency on `ResolvedConfig.pipeline` directly; barrel updated per split-form pattern.
- **D3-07..D3-09** — New `src/transforms/` directory with one file per transform; `index.ts` exports both named functions AND a `transforms` namespace object; top-level `src/index.ts` adds `runPipeline` and `transforms` runtime lines.
- **D3-10..D3-13** — `filter` semantics: predicate-based inclusion; dangling-ref cleanup via `report(info(...))`; alias `ref` (by id) only `report(warn(...))`—not auto-fixed.
- **D3-14..D3-18** — `rename` semantics: name mappers; build lookup once then walk; update `allowedComponents`, `preferredComponents`, `tokensUsed[].tokenName`; alias `ref` fields untouched; pre-existing dangling refs left alone.
- **D3-19..D3-22** — `groupVariants` semantics: single-axis v1; `groupVariantsHelper` pure-helper extracted and re-exported publicly; `< 2` matches → no-op + `info` Issue; deterministic sort by `name.localeCompare`.
- **D3-23..D3-26** — `annotate` semantics: overrides `Component.description`; renders `slotHints` into `Component.notes[]` as `"${slotName}: ${hint}"`; dedup by exact-match string; unmatched keys → `info` Issue; no new IR fields.
- **D3-27..D3-28** — Cross-cutting: use `mapComponents`/`mapTokens` for all IR walks; construct issues via `warn`/`error`/`info` helpers; no `console.*`.
- **D3-29..D3-31** — TDD mode ON; test layout at `tests/pipeline/` and `tests/transforms/`; fixtures: reuse `empty-ir.ts`, `single-button.ts` (extended with `IconStar`/`IconArrow`), `multi-mode-tokens.ts`; add `loose-variants.ts`.
- **D3-32..D3-34** — Public-surface drift test extended (22 → 25 with `groupVariantsHelper`); one bundled changeset, minor bump `0.1.0 → 0.2.0`; no new runtime dependencies.

### Claude's Discretion

- Exact `Issue` message format strings for `filter` / `rename` / `groupVariants` / `annotate` cleanups (D3-12, D3-17, D3-22, D3-25): planner picks using the sketched formats in CONTEXT.md as defaults.
- `groupVariantsHelper` exact name and export location (D3-21): default — public re-export from `src/transforms/groupVariants.ts` → `src/transforms/index.ts` → `src/index.ts`.
- Exact deterministic-ordering rule in `groupVariants` (D3-20): default — `[...matches].sort((a, b) => a.name.localeCompare(b.name))[0]`.
- Whether `annotate` deduplicates `notes` by exact-match string (D3-23): default YES.
- Fixture names in `loose-variants.ts` (D3-31): default `Button/Primary`, `Button/Secondary`, `Button/Danger`.
- Whether to sub-namespace `runPipeline` as `pipeline.run`: default NO — flat export.
- Whether flat-export individual built-ins (`filter`/`rename`/`groupVariants`/`annotate`) at top level alongside the `transforms` namespace: default NO (D3-32 — namespace is the documented public API).

### Deferred Ideas (OUT OF SCOPE)

Async transforms, multi-axis `groupVariants`, `transforms.inferTokens()`, per-transform Zod validation, plugin system, `annotate.tokens`, transform-error categorization in core, per-atomic-plan changesets.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| REQ-pipeline-transforms | Run the IR through a configurable pipeline of transforms: `filter`, `rename`, `groupVariants`, `annotate`. A `Transform` is `(ir: Ir, ctx: TransformContext) => Ir` (pure, synchronous in v1). Pipeline composition is a plain array of transforms in `designspec.config.ts`. Built-in transforms exported from core; users may inline custom transforms. | All design decisions locked in D3-01..D3-34; CONTEXT.md `<code_context>` maps every reusable asset; PATTERNS.md provides exact code excerpts and file-by-file analog assignments. |
</phase_requirements>

---

## Summary

Phase 3 has no open technology questions — every architectural and naming decision is locked by the 34 decisions in CONTEXT.md, all of which derive from ADR-0004 (functional pipeline, pure synchronous transforms) and the Phase 2 type surface. The research obligation for this phase is therefore almost entirely a **validation architecture problem**: how do we know the five new units (`runPipeline`, `filter`, `rename`, `groupVariants`, `annotate`) are correct, deterministic, and safe to ship?

The answer is a TDD test suite across six test files (one per unit) plus an extension to the existing public-surface drift guard. The Nyquist test density target — every `report`-triggering code path covered by an assertion, every ref-preservation invariant checked with `.toBe()` — is achievable with approximately 40–50 `it()` blocks total. All fixtures already exist or are fully specified in PATTERNS.md; no novel fixture design is needed.

**Primary recommendation:** Follow the 7-plan wave structure from ROADMAP.md Phase 3. Wave 0 (plan 03-01) ships `runPipeline` + its 9 acceptance tests before any transform is written; Wave 1 (plans 03-02..03-06, TDD) ships test infrastructure and the four transforms in parallel-safe order; Wave 2 (plan 03-07) closes the barrels, bumps the drift-guard count, and ships the changeset.

---

## Background

All design rationale lives in CONTEXT.md `<domain>`, `<decisions>`, `<canonical_refs>`, and `<specifics>`. ADR-0004 (`docs/adr/0004-functional-pipeline.md`) is the governing architectural decision. The PATTERNS.md file provides file-by-file code excerpts and analog assignments for every new or modified file in this phase. This section does not reproduce that material.

---

## Technology Choices

None open. All choices are locked by Phase 1 + Phase 2:
- TypeScript `^5.9.0` with `verbatimModuleSyntax: true`, `noUncheckedIndexedAccess` (D1-05)
- Vitest `^4.1.5`, root `vitest.config.ts` with `test.projects` array (no workspace file)
- `@antfu/eslint-config` with sort-keys rule (alphabetical barrel ordering required)
- No new runtime dependencies (D3-34)

---

## Validation Architecture

This section is the primary deliverable of this research. It drives VALIDATION.md generation downstream.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest ^4.1.5 |
| Config file | `packages/core/vitest.config.ts` (registered in root `vitest.config.ts` `test.projects[]`) |
| Quick run command | `pnpm --filter @designspec/core test` |
| Full suite command | `pnpm test` (runs all workspace projects) |

### Confidence Bands

Each unit is considered **defensibly correct** when all paths in the table below are covered by at least one green `it()` block. "Path" means: a distinct outcome in the source code — a different branch taken, a different Issue severity emitted, or a different IR transformation applied.

| Unit | Min `it()` count | Required paths for HIGH confidence |
|------|-----------------|-------------------------------------|
| `runPipeline` | 5 | (1) returns `{ ir, issues }` shape; (2) threads N transforms in order; (3) stamps `source: 'transform'` on every Issue; (4) propagates transform exceptions (no swallow); (5) `Omit<…, 'report'>` compile-time guard |
| `filter` | 8 | (1) keeps matching components; (2) removes non-matching; (3) cleanup: drops from `Prop.allowedComponents`; (4) cleanup: drops from `Slot.preferredComponents`; (5) cleanup: drops from `tokensUsed[]`; (6) reports `info` Issue for each cleanup; (7) reports `warn` Issue for dangling alias ref; (8) preserves `tokens` ref when only components changed |
| `rename` | 8 | (1) renames component names; (2) updates `Prop.allowedComponents` in same pass; (3) updates `Slot.preferredComponents`; (4) renames token dot-paths; (5) updates `TokenReference.tokenName` in same pass; (6) leaves `TokenValue.alias.ref` untouched; (7) warns on collision (two old names → same new); (8) leaves pre-existing dangling refs untouched |
| `groupVariants` | 7 | (1) collapses N matched components into 1 with `VariantMatrix`; (2) axis values sorted deterministically; (3) `< 2` matches → no-op + `info` Issue; (4) 0 matches → no-op + `info` Issue; (5) prop/slot shape conflict → `warn` + first wins; (6) `groupVariantsHelper` callable as a public export; (7) preserves unmatched components |
| `annotate` | 6 | (1) overrides `Component.description`; (2) appends `slotHints` as `"slotName: hint"` entries; (3) preserves existing `notes[]` entries; (4) deduplicates `notes[]` by exact-match string; (5) reports `info` when annotation key has no matching component; (6) preserves `tokens` ref (unchanged branch) |
| public-surface drift | 3 | (1) all 25 runtime names defined; (2) `toHaveLength(25)` count assertion; (3) `transforms` namespace exposes four built-ins as functions |

**Total minimum:** ~37 `it()` blocks across 6 test files. The TDD constraint (D3-30) means these blocks are written BEFORE the implementation in each plan/commit unit.

### Test Surface Map

Concrete list of test files and the assertions each must produce:

#### `packages/core/tests/pipeline/runner.test.ts`

Certifies `runPipeline` (C1). Mirrors `tests/ir/helpers.test.ts` scaffold.

```
describe('runPipeline')
  it('returns { ir, issues } shape with an empty transforms array')
  it('threads two transforms in order, left to right')
  it('stamps source: "transform" on every Issue reported by a transform')
  it('lets transform exceptions propagate unchanged — no try/catch (D3-04)')
  it('refuses pre-supplied report at compile time via @ts-expect-error (D3-02)')
```

Fixture dependencies: `empty-ir.ts` (for the no-op + exception cases).
Stub dependency: `stubResolvedConfig` from `tests/config/validate.test.ts` (reuse — do NOT re-define).

#### `packages/core/tests/transforms/filter.test.ts`

Certifies `filter` (C2).

```
describe('filter — predicate-based inclusion')
  it('keeps components whose predicate returns true, drops others')
  it('keeps tokens whose predicate returns true, drops others')
  it('reports info Issue for each dropped Prop.allowedComponents reference (D3-12)')
  it('reports info Issue for each dropped Slot.preferredComponents reference (D3-12)')
  it('reports info Issue for each dropped tokensUsed[] entry (D3-12)')
  it('reports warn Issue when a filtered token id is referenced by an alias (D3-13)')
  it('issue messages are deterministic (sorted by name before reporting)')
  it('preserves tokens ref by identity when only components are filtered (Pattern 5)')
  it('preserves components ref by identity when only tokens are filtered (Pattern 5)')
```

Fixture dependencies: `single-button.ts` (component + instanceSwap + slot + tokensUsed), `multi-mode-tokens.ts` (alias ref → alias warn path).

#### `packages/core/tests/transforms/rename.test.ts`

Certifies `rename` (C3).

```
describe('rename — component name mapper')
  it('renames Component.name')
  it('updates Prop.allowedComponents references in the same pass (D3-15)')
  it('updates Slot.preferredComponents references in the same pass (D3-15)')
  it('warns on collision: two old names mapping to the same new name (D3-17)')
  it('leaves pre-existing dangling refs (names not in components[]) untouched (D3-18)')

describe('rename — token path mapper')
  it('renames TokenVariable.name dot-path')
  it('updates TokenReference.tokenName in tokensUsed[] in the same pass (D3-16)')
  it('does NOT rewrite TokenValue.alias.ref — alias is by id, not name (D3-16)')
```

Fixture dependencies: `single-button.ts` extended with `IconStar` and `IconArrow` as real `Component[]` entries (D3-31 default); `multi-mode-tokens.ts` for the alias-ref invariant assertion.

#### `packages/core/tests/transforms/groupVariants.test.ts`

Certifies `groupVariants` (C4) and the `groupVariantsHelper` public contract (D3-21).

```
describe('groupVariants — happy path')
  it('collapses 3 loose components into 1 parametric Component with a VariantMatrix')
  it('axis values are sorted deterministically (localeCompare) not by input order')
  it('unmatched components are preserved in the output IR')
  it('merged Component.description taken from the first matched component (sorted)')

describe('groupVariants — edge cases')
  it('emits info Issue when match selects exactly 1 component — nothing to group (D3-22)')
  it('emits info Issue when match selects 0 components — nothing to group (D3-22)')
  it('warns on prop/slot shape conflict; first match wins (D3-20)')

describe('groupVariantsHelper — Phase 4 contract (D3-21)')
  it('is exported as a callable from @designspec/core public surface')
  it('returns { ir, issues } — issues array separate from ctx.report')
```

Fixture dependencies: `loose-variants.ts` (3 loose `Button/Primary`, `Button/Secondary`, `Button/Danger` components).

#### `packages/core/tests/transforms/annotate.test.ts`

Certifies `annotate` (C5).

```
describe('annotate — description override')
  it('sets Component.description when annotation key matches (D3-23)')
  it('does not change Component.description when annotation omits it')

describe('annotate — slotHints → notes')
  it('appends "slotName: hint" entries to Component.notes[] (D3-23)')
  it('preserves existing notes[] entries — no truncation')
  it('deduplicates notes[] by exact-match string — no duplicates added (D3-23)')

describe('annotate — unmatched keys')
  it('reports info Issue for each annotation key with no matching component (D3-25)')
  it('preserves tokens ref by identity (Pattern 5 invariant)')
```

Fixture dependencies: `single-button.ts` (`notes: ['Use Title Case for button labels.']` is the gold reference for format; `description` field for override assertion).

#### `packages/core/tests/public-surface.test.ts` (MODIFIED)

Drift-guard extension (D3-32).

```
  // Additions to expectedRuntimeNames[]
  'runPipeline'       // Pipeline runtime — Phase 3
  'transforms'        // Transforms namespace — Phase 3
  'groupVariantsHelper'  // Pure helper — Phase 4 contract (D3-21 default)

  it('exports all 25 expected runtime names')  // bumped from 22
  it('runPipeline is a callable function')
  it('transforms namespace exposes the four built-ins (D3-08)')
    // typeof core.transforms.filter === 'function'
    // typeof core.transforms.rename === 'function'
    // typeof core.transforms.groupVariants === 'function'
    // typeof core.transforms.annotate === 'function'
```

Note on count: CONTEXT.md D3-32 says count goes from 22 to 24 if `groupVariantsHelper` is NOT a top-level export, or 25 if it IS. Default (D3-21) is to re-export it publicly, so the default count is **25**. The planner must pick one and apply it consistently.

### Fixture Reuse

| Fixture | Status | Used By | Notes |
|---------|--------|---------|-------|
| `tests/fixtures/empty-ir.ts` | Exists | `runner.test.ts` | Reuse as-is |
| `tests/fixtures/single-button.ts` | Exists, extend | `filter.test.ts`, `rename.test.ts`, `annotate.test.ts` | Add `IconStar` and `IconArrow` as real `Component[]` entries (D3-31 default); the existing `instanceSwap.allowedComponents: ['IconStar', 'IconArrow']` and `slot.preferredComponents: ['IconStar']` then resolve non-dangling. CAUTION: extending this fixture affects `tests/ir/helpers.test.ts:9` (positional `components[0]`) — planner must verify existing tests use `findComponent` or update positional access. |
| `tests/fixtures/multi-mode-tokens.ts` | Exists | `filter.test.ts` (alias-warn), `rename.test.ts` (alias-ref invariant) | Reuse as-is; fixture has `tok-surface` aliasing `tok-bg-primary` by id — sufficient for alias tests. |
| `tests/fixtures/loose-variants.ts` | NEW | `groupVariants.test.ts` | Three components: `Button/Primary`, `Button/Secondary`, `Button/Danger`; structurally identical except `name`; `satisfies Ir` pattern; designed for Phase 4 reuse. Gold expected output: one `Component` with `name: 'Button'`, `variants.axes[0].name: 'tone'`, `variants.axes[0].values: ['danger', 'primary', 'secondary']` (sorted). |

**"Gold" expected outputs for ref-update tests:**

For `rename` happy path: given `single-button.ts` (extended) with `components: [IconStar, IconArrow, Button]`, after `rename({ components: n => n === 'Button' ? 'Btn' : n })`:
- `components[2].name` → `'Btn'` (if sorted by input order)
- `components[2].props[2].allowedComponents` → `['IconStar', 'IconArrow']` (unchanged — those were not renamed)
- `components[2].slots[0].preferredComponents` → `['IconStar']` (unchanged)
- `components[2].tokensUsed[0].tokenName` → `'color.brand.primary'` (unchanged — token rename not applied)

For `filter` ref-cleanup: given `single-button.ts` (extended) after `filter({ components: c => c.name !== 'IconStar' })`:
- `components` does not contain `IconStar`
- An `info` Issue is reported for the dropped `allowedComponents` reference to `'IconStar'`
- An `info` Issue is reported for the dropped `preferredComponents` reference to `'IconStar'`
- `components` still contains `IconArrow` and `Button`

### Determinism / Stability Tests

These assertions are critical because Phase 5 MDX emitter (CON-mdx-stability-rules) depends on stable IR shape across runs. A test that passes once but not twice on the same input is a production defect.

| Unit | Determinism assertion | Test vehicle |
|------|-----------------------|-------------|
| `groupVariants` | `axes[0].values` equals `['danger', 'primary', 'secondary']` regardless of input array order in `loose-variants.ts` | `groupVariants.test.ts` — the `toEqual(['danger', 'primary', 'secondary'])` assertion IS the sort check |
| `filter` | Cleanup `info` Issues are emitted in name-sorted order when multiple references are dropped | `filter.test.ts` — assert `issues[0].message` contains alphabetically-first name |
| `rename` | Collision `warn` Issue message includes both colliding old names in a deterministic string | `rename.test.ts` — assert message content matches a fixed string |
| `annotate` | Unmatched-key `info` Issues emitted for all keys in `opts.components` that have no IR match; order should be deterministic (Object.keys order is insertion order in V8, acceptable for tests that assert subset presence) | `annotate.test.ts` — assert each unmatched key produces exactly one Issue |
| `runPipeline` | Two sequential identical-input runs return structurally equal `{ ir, issues }` (pure function invariant) | Can be expressed as: run pipeline twice on same IR, assert `toEqual` on both results |

### Reference-Identity Invariants

These tests use `.toBe()` (referential equality), not `.toEqual()` (structural equality). They certify that `mapComponents`/`mapTokens` preserve the untouched branch by identity — a contract relied on by Phase 4 normalizer composition.

| Transform | Invariant | Assertion |
|-----------|-----------|-----------|
| `filter` (components only) | `result.tokens === input.tokens` | `expect(result.tokens).toBe(singleButton.tokens)` |
| `filter` (tokens only) | `result.components === input.components` | `expect(result.components).toBe(singleButton.components)` |
| `rename` (components only) | `result.tokens === input.tokens` | `expect(result.tokens).toBe(singleButton.tokens)` |
| `rename` (tokens only) | `result.components === input.components` | `expect(result.components).toBe(singleButton.components)` |
| `annotate` | `result.tokens === input.tokens` (annotate never touches tokens) | `expect(result.tokens).toBe(singleButton.tokens)` |
| `runPipeline` with no-op transforms | `result.ir` may differ from `input` (the runner always rebuilds via transform chain), but each transform that is a pure no-op (`c => c`) should produce a result where `mapComponents` ref-preservation still holds transitively | Per-transform ref assertion applies; runner itself does not add a ref-preservation guarantee |

**Test scaffold:** Copy verbatim from `tests/ir/helpers.test.ts:48-52` and `68-72`:
```typescript
it('preserves referential equality on the unchanged tokens branch', () => {
  const result = filter({ components: c => c.name !== 'Button' })(singleButton, ctx)
  expect(result.tokens).toBe(singleButton.tokens)
})
```

### Issue-Reporting Coverage

Every D3 decision that mandates a `report` call must have a corresponding test. The table below is the mapping the planner must not omit:

| D3 Decision | Trigger condition | Issue severity | Required test assertion |
|-------------|------------------|----------------|------------------------|
| D3-12 | `filter` drops a name from `Prop.allowedComponents` | `info` | `issues.some(i => i.severity === 'info' && i.message.includes('allowedComponents'))` |
| D3-12 | `filter` drops a name from `Slot.preferredComponents` | `info` | `issues.some(i => i.severity === 'info' && i.message.includes('preferredComponents'))` |
| D3-12 | `filter` drops a `tokensUsed[]` entry | `info` | `issues.some(i => i.severity === 'info' && i.message.includes('tokens-used'))` |
| D3-13 | `filter` leaves a dangling alias `ref` after its target token is filtered | `warn` | `issues.some(i => i.severity === 'warn' && i.message.includes('alias'))` |
| D3-17 | `rename` detects two old names mapping to the same new name | `warn` | `issues.some(i => i.severity === 'warn' && i.message.includes('both map to'))` |
| D3-22 | `groupVariants` match returns 0 components | `info` | `issues.some(i => i.severity === 'info' && i.message.includes('matched 0'))` |
| D3-22 | `groupVariants` match returns exactly 1 component | `info` | `issues.some(i => i.severity === 'info' && i.message.includes('matched 1'))` |
| D3-20 | `groupVariants` prop/slot name collision across matched components | `warn` | `issues.some(i => i.severity === 'warn' && i.message.includes('shape differs'))` |
| D3-25 | `annotate` key references component name not in IR | `info` | `issues.some(i => i.severity === 'info' && i.message.includes('no component matched'))` |

**Source stamp:** In `runner.test.ts`, additionally assert `issues[0].source === 'transform'` after a transform calls `ctx.report(...)`. This is the runner's unique responsibility — no transform test can cover it, because transform tests call `ctx.report` through the test-local `makeCtx()` helper (which also stamps `source: 'transform'` in the helper, so runner-level stamp must be verified via `runPipeline` directly).

All Issue payloads are constructed via `warn(msg, loc?)` / `info(msg, loc?)` helpers (D3-27) — tests should NOT assert on the raw object shape, only on `.severity` and `.message` substring matches, to stay decoupled from future `IssueLocation` field additions.

### Public Surface Drift Test

The existing `tests/public-surface.test.ts` is a locked drift guard (D2-21). Phase 3 changes:

1. **Add to `expectedRuntimeNames`:**
   ```typescript
   'runPipeline',         // Pipeline runtime
   'transforms',          // Transforms namespace
   'groupVariantsHelper', // Pure helper (D3-21 default — Phase 4 contract)
   ```

2. **Bump count assertion** from `toHaveLength(22)` to `toHaveLength(25)`:
   ```typescript
   it('exports all 25 expected runtime names', () => {
     // 22 from Phase 2 + runPipeline + transforms + groupVariantsHelper = 25
     expect(expectedRuntimeNames).toHaveLength(25)
   })
   ```
   If planner decides NOT to export `groupVariantsHelper` publicly, count is 24 — planner must decide first (CONTEXT.md D3-32 notes the ambiguity) and apply one count throughout.

3. **Add callable-shape `it()` blocks** following the pattern at `public-surface.test.ts:133-144`:
   ```typescript
   it('runPipeline is a callable function', () => {
     expect(typeof core.runPipeline).toBe('function')
   })
   it('transforms namespace exposes the four built-ins (D3-08)', () => {
     expect(typeof core.transforms.filter).toBe('function')
     expect(typeof core.transforms.rename).toBe('function')
     expect(typeof core.transforms.groupVariants).toBe('function')
     expect(typeof core.transforms.annotate).toBe('function')
   })
   ```

4. **`_AssertTypeExports` tuple unchanged** — Phase 3 adds no new exported types to the public surface (transform option types `FilterOpts`, `RenameOpts`, etc. are inlined and not separately exported per D3-32 default).

### Wave 0 Gaps

Per TDD mode (D3-30), tests are written BEFORE implementation in each plan/commit unit. Wave 0 (plan 03-01) establishes the `runPipeline` tests; plan 03-02 establishes the shared test infrastructure. The following items must exist BEFORE any implementation code is written:

- [ ] `packages/core/tests/pipeline/runner.test.ts` — 5 `it()` blocks covering C1 acceptance — Wave 0 (plan 03-01)
- [ ] `packages/core/tests/transforms/` directory — created in plan 03-02 (Wave 1 test infra)
- [ ] `packages/core/tests/_helpers.ts` — `makeTransformCtx()` helper exporting `{ ctx, issues }` — plan 03-02
- [ ] `packages/core/tests/fixtures/loose-variants.ts` — 3 loose `Button/*` components — plan 03-02
- [ ] Extension of `packages/core/tests/fixtures/single-button.ts` — `IconStar` + `IconArrow` components added — plan 03-02
- [ ] `packages/core/tests/transforms/filter.test.ts` — all `it()` blocks written before `filter.ts` exists — plan 03-03
- [ ] `packages/core/tests/transforms/rename.test.ts` — all `it()` blocks written before `rename.ts` exists — plan 03-04
- [ ] `packages/core/tests/transforms/groupVariants.test.ts` — all `it()` blocks written before `groupVariants.ts` exists — plan 03-05
- [ ] `packages/core/tests/transforms/annotate.test.ts` — all `it()` blocks written before `annotate.ts` exists — plan 03-06

**No framework install gap:** Vitest `^4.1.5` is already installed and `packages/core/vitest.config.ts` is already registered in the root `test.projects[]`. No setup work required.

### Sampling Rate

- **Per task commit (TDD cycle):** `pnpm --filter @designspec/core test` — runs the core package suite only (~5s); sufficient to confirm the current unit passes.
- **Per wave merge:** `pnpm test` — full workspace suite; confirms no cross-package regressions.
- **Phase gate:** Full workspace suite green (`pnpm test`) + typecheck green (`pnpm typecheck`) + lint green (`pnpm lint`) before `/gsd-verify-work`.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Pipeline runner (`runPipeline`) | `@designspec/core` / library | CLI (Phase 7) for error attachment | Core owns the pure threading logic; CLI owns error-code translation (D3-04/D3-05) |
| `filter` transform | `@designspec/core` / library | — | Pure function over IR; no I/O |
| `rename` transform | `@designspec/core` / library | — | Pure function over IR; no I/O |
| `groupVariants` transform + `groupVariantsHelper` | `@designspec/core` / library | `@designspec/figma` (consumer of helper) | Single source of truth for the grouping algorithm; both the user-facing transform and Phase 4's default normalizer import from core |
| `annotate` transform | `@designspec/core` / library | — | Pure function over IR; no I/O |
| Issue stamping (`source: 'transform'`) | `@designspec/core` / runner | — | Runner owns the `report` closure; transforms never see `source` |
| Public-surface drift guard | `@designspec/core` / test layer | — | Locked at Phase 2 (D2-21); extended here |

---

## Standard Stack

All locked. No new packages introduced.

| Library | Version | Purpose | Status |
|---------|---------|---------|--------|
| TypeScript | ^5.9.0 | Language | Phase 1 |
| Vitest | ^4.1.5 | Test runner | Phase 1 |
| Zod | ^4.4.0 | IR/Config validation (not used by transforms) | Phase 2 |

---

## Architecture Patterns

All patterns are documented with code excerpts in PATTERNS.md. This section references them by name:

- **Pattern A** — split-form barrel exports under `verbatimModuleSyntax: true`
- **Pattern B** — type imports use `.ts` specifier; runtime imports use `.js` specifier
- **Pattern C** — Issue construction via `warn`/`error`/`info` helpers; never raw object literals
- **Pattern D** — ref-preserving IR walks via `mapComponents`/`mapTokens`; `.toBe()` for ref invariants
- **Pattern E** — no `console.*` in non-CLI packages
- **Pattern F** — TDD test scaffold: `describe`-per-function, `.toBe` for refs, `.toEqual` for content
- **Pattern G** — fixtures are TypeScript objects with `satisfies Ir`
- **Pattern H** — `EmitResult`-style named-field return shape for `runPipeline`
- **Pattern I** — deterministic ordering: `[...arr].sort((a, b) => a.name.localeCompare(b.name))`

### System Architecture Diagram

```
User config array ──► runPipeline(ir, transforms[], ctx)
                              │
                              ├─ builds report closure (stamps source:'transform')
                              ├─ builds fullCtx = { ...ctx, report }
                              │
                              ▼
                     for (t of transforms):
                       ir = t(ir, fullCtx)   ◄─── each transform is (ir, ctx) => Ir
                              │
                    ┌─────────┼──────────────────────────┐
                    ▼         ▼          ▼                ▼
                 filter    rename   groupVariants      annotate
                    │         │          │                │
             mapComponents mapComponents  rebuilds    mapComponents
             mapTokens    mapTokens    components[]   (identity on
                    │         │          │             tokens branch)
                    └─────────┴──────────┴────────────────┘
                              │
                              ▼
                     { ir: Ir, issues: Issue[] }
                              │
                  Phase 7 CLI aggregates issues into change manifest
                  Phase 5 MDX emitter consumes final ir
```

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| IR walking | Custom `for` loops over `components[]` and `tokens[]` | `mapComponents` / `mapTokens` from `src/ir/helpers.ts` | Ref-preservation invariant (D2-19/D2-20) is baked in; hand-rolled walks will violate `.toBe()` assertions and break Phase 4 composition |
| Issue object construction | `{ severity: 'warn', message: '...' }` literals | `warn(msg, loc?)` / `info(msg, loc?)` / `error(msg, loc?)` from `src/interfaces/issue.ts` | Runner stamps `source: 'transform'` on the `Omit<Issue, 'source'>` result; direct literals bypass this contract |
| Deterministic sort | Assuming JS iteration order is stable | `[...arr].sort((a, b) => a.name.localeCompare(b.name))` | Object key iteration order and array iteration order differ between engines and input shapes; explicit sort is the only safe guarantee for CON-mdx-stability-rules |

---

## Common Pitfalls

### Pitfall 1: `mapComponents` does not drop entries

**What goes wrong:** `filter` attempts to use `mapComponents(ir, c => condition ? c : null)` to remove components; TypeScript rejects `null` returns; developer falls back to a hand-written walk.

**Why it happens:** `mapComponents` is a map function (1-to-1), not a filter function (n-to-m). It was not designed for deletion.

**How to avoid:** The correct pattern is `{ ...ir, components: ir.components.filter(predicate) }` for deletion, followed by `mapComponents` for reference cleanup in a second pass. PATTERNS.md `filter.ts` section notes this explicitly: "mapComponents/mapTokens cannot DROP entries directly."

**Warning signs:** A `filter` implementation that returns `undefined` or `null` from the map callback.

### Pitfall 2: Extending `single-button.ts` breaks existing tests

**What goes wrong:** Adding `IconStar` and `IconArrow` as `Component[]` entries changes `ir.components.length` from 1 to 3; existing tests in `tests/ir/helpers.test.ts` and `tests/ir/validate.test.ts` that use positional access (`components[0]`) now point at `IconArrow` instead of `Button`.

**Why it happens:** `components[0]` returns the first element; with the new components prepended, `Button` is no longer first.

**How to avoid:** PATTERNS.md notes: "The planner must update `expect(result.components[0]?.name).toBe('Button')` line ... to either (a) sort-on-find OR (b) use `findComponent`." The default recommendation: insert `IconStar` and `IconArrow` AFTER `Button` in the components array to preserve `components[0].name === 'Button'`.

**Warning signs:** `tests/ir/helpers.test.ts:9` failing after `single-button.ts` is modified.

### Pitfall 3: Token alias `ref` is by id, not by name

**What goes wrong:** `rename` rewrites `TokenValue.alias.ref` using the token name map; this silently corrupts aliases because `ref` stores a `TokenVariable.id` string, not a name.

**Why it happens:** The field name `ref` is ambiguous; without reading the inline comment at `src/ir/types.ts:65` (`/* TokenVariable.id */`), a developer assumes it holds the name.

**How to avoid:** Lock the invariant in `rename.test.ts` with an explicit `.toBe()` assertion that `alias.ref` is unchanged after renaming the token whose name it semantically references. The `multi-mode-tokens.ts` fixture has `tok-surface` aliasing `tok-bg-primary` by id; use that.

**Warning signs:** `rename` test that checks `alias.ref` and finds it modified.

### Pitfall 4: Runner issues array not reset between calls

**What goes wrong:** If the `issues: Issue[]` array is allocated outside the `runPipeline` function body (e.g. at module scope), subsequent calls accumulate issues from previous runs.

**Why it happens:** Developer moves the array declaration outside for "efficiency."

**How to avoid:** The `issues: Issue[]` array MUST be declared inside `runPipeline` on every call. PATTERNS.md shows `const issues: Issue[] = []` inside the function body.

**Warning signs:** `runner.test.ts` calling `runPipeline` twice and finding issues from the first call in the second result.

### Pitfall 5: Namespace export order doesn't match alphabetical sort

**What goes wrong:** `@antfu/eslint-config` enforces sort-keys; if the `transforms` namespace object is `{ filter, rename, groupVariants, annotate }` (non-alphabetical), lint fails.

**Why it happens:** Natural grouping order vs. alphabetical order differ.

**How to avoid:** Use `{ annotate, filter, groupVariants, rename }` (alphabetical). PATTERNS.md `transforms/index.ts` section shows the correct order.

---

## Open Questions

None of substance. CONTEXT.md `## Claude's Discretion` enumerates the only flexibility areas (message format strings, `groupVariantsHelper` name, exact deterministic-ordering expression, `annotate` dedup strategy, fixture naming, `runPipeline` namespace). These are all resolved by the defaults stated in CONTEXT.md and do not require user confirmation.

---

## Environment Availability

Step 2.6: No external dependencies beyond the project's own code. Phase 3 is purely code/config changes within `packages/core`. All required tools (Node.js, pnpm, vitest, TypeScript, eslint) are already installed and operational from Phases 1 and 2.

---

## Security Domain

`security_enforcement` is not explicitly set to `false` in `.planning/config.json`. However, Phase 3 introduces no authentication, no session management, no external I/O, no cryptography, and no user input surfaces. All five units (`runPipeline`, `filter`, `rename`, `groupVariants`, `annotate`) are pure in-memory functions operating on typed IR objects. No ASVS controls apply.

The sole security-adjacent concern: transforms accept user-supplied predicates and mapper functions (`(c: Component) => boolean`, `(name: string) => string`). These are TypeScript function values compiled by the user's own toolchain — no runtime deserialization, no eval, no network boundary. No validation is needed at the core layer (D3-34 rationale).

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| — | — | — | — |

All claims in this research are either VERIFIED against the codebase (existing files read directly) or CITED from CONTEXT.md decisions that the user has explicitly locked. No assumptions required.

---

## Sources

### Primary (HIGH confidence)

- `packages/core/tests/public-surface.test.ts` — current runtime name count (22), test scaffold pattern
- `packages/core/tests/ir/helpers.test.ts` — canonical TDD scaffold (describe-per-function, `.toBe`/`.toEqual` discipline)
- `packages/core/tests/fixtures/single-button.ts` — gold reference for fixture shape and `notes[]` format
- `packages/core/vitest.config.ts` + root `vitest.config.ts` — test framework configuration
- `package.json` — test commands (`pnpm test`, `pnpm --filter @designspec/core test`)
- `.planning/phases/03-pipeline-built-in-transforms/03-CONTEXT.md` — 34 locked implementation decisions
- `.planning/phases/03-pipeline-built-in-transforms/03-PATTERNS.md` — file-by-file code excerpts and analog assignments
- `.planning/REQUIREMENTS.md` — REQ-pipeline-transforms specification
- `.planning/ROADMAP.md` — Phase 3 success criteria and 7-plan structure

---

## Metadata

**Confidence breakdown:**

- Standard stack: HIGH — all choices locked by Phase 1+2; no new dependencies
- Architecture: HIGH — all structural decisions locked in D3-01..D3-34; PATTERNS.md provides exact code excerpts
- Validation architecture: HIGH — test surface fully specified; existing test patterns verified from codebase
- Pitfalls: HIGH — all derived from locked decisions and existing codebase inspection

**Research date:** 2026-05-07
**Valid until:** Stable (decisions locked; no fast-moving external dependencies)
