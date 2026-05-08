---
phase: 04-figma-source-adapter
plan: 07
subsystem: figma
tags: [token-references, normalizer, transform, tdd]
type: tdd
wave: 2
depends_on: [02]
requires:
  - "@designspec/figma client/types.ts (FigmaNodeBase, FigmaPaint, FigmaEffect, FigmaTypeStyle, StyleOverrideTable)"
  - "@designspec/core (TokenReference, Issue, Transform, warn helper)"
provides:
  - "extractTokenRefs(node, idLookup, issues) → TokenReference[] (D4-17/18/19/20)"
  - "inferTokens({ exact: true }) → Transform (D4-10/11)"
  - "InferTokensOpts public type"
affects:
  - "packages/figma/src/normalizer/ (new directory)"
  - "packages/figma/src/transforms/ (new directory)"
tech_stack:
  added: []
  patterns:
    - "Accumulator-with-issues — caller supplies refs[]/issues[] arrays; module pushes via fresh literals (Pitfall 4 prototype-pollution avoidance)."
    - "Transform-factory — `inferTokens(opts)` returns `(ir, ctx) => ir` per Phase 3 annotate.ts pattern."
    - "Recursive subtree walk — `extractTokenRefs` calls itself via `walkNodeForRefs` over `node.children`."
key_files:
  created:
    - "packages/figma/src/normalizer/tokenRefs.ts"
    - "packages/figma/src/transforms/inferTokens.ts"
    - "packages/figma/tests/normalizer/tokenRefs.test.ts"
    - "packages/figma/tests/transforms/inferTokens.test.ts"
  modified: []
decisions:
  - "Pass `fixture.document` directly into `extractTokenRefs` in fixture-backed tests rather than depending on a yet-to-exist `extractComponentNodes` helper. The recursive walker visits the bound nodes embedded several levels deep (DOCUMENT → CANVAS → COMPONENT → FRAME); no upstream filter is needed at this layer."
  - "Use `silentLogger()` (existing test helper) for the `inferTokens` Transform stub-context rather than `consoleLogger` to avoid noisy stderr in test output."
  - "TYPE_BV_FIELDS array literal with `as const` — narrows the field-name type to the OpenAPI-documented 8 fields and keeps the bound-variable iteration deterministic."
  - "RED stubs throw at runtime but typecheck cleanly — matches the convention established by Plan 04-02's `retry.ts` RED state. Pre-commit `pnpm -r typecheck` passes; tests fail by construction."
metrics:
  duration: "~7 minutes"
  completed: "2026-05-08"
  tasks_completed: "2/2"
  files_changed: 4
  tests_added: 11
---

# Phase 4 Plan 7: Token Reference Detection Summary

Wave 2 ships the two token-reference modules: a strict `boundVariables`-only walker (`extractTokenRefs`) and an opt-in value-based-backfill `Transform` factory (`inferTokens`). Together these satisfy REQ-token-reference-detection per ADR-0004 — design-source bindings drive references; raw-value inference only happens when the user opts in via the pipeline transform.

## What This Ships

### `packages/figma/src/normalizer/tokenRefs.ts` (~190 lines)

`extractTokenRefs(node, idLookup, issues)` recursively walks a `FigmaNodeBase` tree and returns `TokenReference[]`. The walker visits `fills`/`strokes`/`effects` on every node, and on `TEXT` nodes additionally visits `node.style.boundVariables` (D4-18 NESTED-under-style requirement) and every entry in `node.styleOverrideTable` (D4-19 Record iteration via `Object.entries`). Per D4-20, references are emitted ONLY when `boundVariables.<field>` is present; hardcoded RGBA/sizes/etc produce zero references.

**Property-string convention** (D4-17/18/19):

| Source | Property string |
|--------|-----------------|
| `fills[0]` | `background` |
| `fills[i]` (i > 0) | `fills[i].color` |
| `strokes[0]` | `border` |
| `strokes[i]` (i > 0) | `strokes[i].color` |
| `effects[i]` | `effects[i].color` |
| `style.boundVariables.<field>` | `typography.<field>` |
| `styleOverrideTable[<key>].boundVariables.<field>` | `typography.overrides[<key>].<field>` |

**`TYPE_BV_FIELDS`** (the 8 fields per Figma OpenAPI `TypeStyle.boundVariables`, lines 5592-5612):

```ts
['fontFamily', 'fontSize', 'fontStyle', 'fontWeight',
 'letterSpacing', 'lineHeight', 'paragraphSpacing', 'paragraphIndent'] as const
```

**Missing-id handling.** `lookupAliasName(numericId, idLookup, issues)` reports a `warn` Issue with the numeric `VariableID:N:M` echoed verbatim and returns `undefined`, which the caller treats as a skip. Plan 09's `defaultNormalizer` will surface these via the source-context Issue channel.

**Open-question 1 disposition (color-only effects in v1):** non-color shadow bindings (radius/spread/offsetX/offsetY) are silently skipped. The implementation only inspects `effect.boundVariables.color`.

### `packages/figma/src/transforms/inferTokens.ts` (~45 lines)

`inferTokens(opts: InferTokensOpts): Transform` returns a sync `(ir, ctx) => ir`. v1 implementation is intentionally minimal — it returns the IR unchanged. The function exists to (a) reserve the public-API surface (`import { inferTokens } from 'designspec/figma'`) and (b) reserve `opts.exact: false` (literal-true type) for a future tolerance mode without breaking the API.

Rationale (per `04-CONTEXT.md` / `04-RESEARCH.md` Open Q): by the time `inferTokens` runs as a pipeline transform, the IR no longer carries raw Figma RGBA paint data — that lives in `FigmaNodeBase` upstream. The actual reference-detection mechanism is `extractTokenRefs` running BEFORE the IR is built. Anything richer than the v1 minimal would require either re-pulling the Figma data inside the transform or threading raw paint through the IR, both rejected by ADR-0004.

## Tests Added (11 across 2 files)

**`tokenRefs.test.ts`** (8 tests):

1. Bound color on first fill → `property: 'background'` (against `bound-color.json` fixture).
2. Unbound fill (no `boundVariables`) → no reference (against `unbound-color.json` fixture; D4-20 enforcement).
3. Multi-fill index > 0 → `fills[1].color`.
4. Stroke binding → `border` (single).
5. Effect color binding → `effects[0].color`.
6. Typography `boundVariables` NESTED under `style` → `typography.<field>` (D4-18 enforcement; both `fontSize` and `fontWeight`).
7. `styleOverrideTable` iterated as Record → `typography.overrides[<key>].<field>` (D4-19 enforcement).
8. Bound id missing from lookup → `warn` Issue + skip the binding.

**`inferTokens.test.ts`** (3 tests):

1. Returns a Transform-shaped function (sync, ir → ir).
2. `opts.exact: true` is accepted (TypeScript prevents `false` via the literal-true type).
3. Existing `tokensUsed` is preserved unchanged for components without obvious matches (D4-11 v1 behavior).

## Verification

- `pnpm --filter @designspec/figma typecheck` → exits 0.
- `pnpm --filter @designspec/figma test` → 21/21 tests pass (8 new + 3 new + 10 pre-existing).
- `pnpm -r typecheck` → all packages exit 0.
- Zero `console.*` references in either source file (D4-30).
- Zero `async`/`await` in `inferTokens.ts` (ADR-0004 sync requirement).

## Deviations from Plan

### `[Rule 3 — Blocking issue]` Test imports `extractComponentNodes` from a not-yet-existing module

- **Found during:** Task 1 — writing the RED test file.
- **Issue:** The plan-as-written imports `extractComponentNodes` from `../../src/extractor/components.js`, a module that does not exist in this repo state (the `extractor/` directory has not been scaffolded; that lands in a later plan).
- **Fix:** Pass `fixture.document` directly into `extractTokenRefs` in Tests 1 and 2. The recursive walker visits the bound `FRAME` several levels deep (`DOCUMENT → CANVAS → COMPONENT → FRAME`) and surfaces the same `TokenReference` set the planner expected. No coverage lost; one fewer cross-module dependency in the unit-test layer.
- **Files modified:** `packages/figma/tests/normalizer/tokenRefs.test.ts` (Tests 1 + 2 only — inline-node tests 3-8 unaffected).
- **Commit:** `3e3630d` (Task 1 RED).

### `[Rule 3 — Blocking issue]` RED commit pre-commit hook required source stubs

- **Found during:** First commit attempt for Task 1.
- **Issue:** The pre-commit hook runs `pnpm -r typecheck`, which fails when test files import from a not-yet-existing source module. Standard TDD RED would have nothing in `src/`.
- **Fix:** Created stub source files (`src/normalizer/tokenRefs.ts`, `src/transforms/inferTokens.ts`) that lock the public signatures at typecheck time but throw `Error('not implemented yet (Task 2 GREEN)')` at runtime, keeping all 11 tests RED. Same convention used by Plan 04-02's `retry.ts` (commit `86e2ab0`).
- **Files modified:** Two new stub source files added to the Task 1 commit.
- **Commit:** `3e3630d` (Task 1 RED) — RED stubs included; replaced wholesale in Task 2's GREEN commit `258353b`.

### `[Rule 3 — Infrastructure]` Built dependent packages so root typecheck passes

- **Found during:** First commit attempt for Task 1.
- **Issue:** `pnpm -r typecheck` consumes built `dist/` artifacts of sibling workspace packages via the `exports` field in each `package.json`. The CLI package's typecheck failed because `@designspec/figma`/`@designspec/mdx`/`@designspec/style-dictionary` had no `dist/`.
- **Fix:** Ran `pnpm -r --filter '!designspec' build` once before committing. Pre-existing infrastructure issue, not caused by this plan.
- **Files modified:** None (build artifacts are gitignored).
- **Commit:** N/A.

### Linter normalization on test names

The lint-staged pre-commit step lowercased `Test 1`/`Test 2`/... → `test 1`/`test 2`/... in the test descriptions. No semantic change; honored as `intentional` per the system reminder.

## TDD Gate Compliance

| Gate | Commit |
|------|--------|
| RED  | `3e3630d` — `test(04-07): RED — tokenRefs + inferTokens test suites (11 tests)` |
| GREEN | `258353b` — `feat(04-07): GREEN — extractTokenRefs + inferTokens public API` |

Sequence valid: `test(...)` precedes `feat(...)`; both target this plan; tests passed in GREEN that failed in RED.

## What This Unblocks

- **Plan 04-08** — value normalizers (color/dimension formatters) consume the `TokenReference` shape this plan emits.
- **Plan 04-09** — `defaultNormalizer` constructs the `idLookup` Map and calls `extractTokenRefs` per-component to populate `Component.tokensUsed`.
- **Plan 04-10** — `figmaSource` barrel re-exports `inferTokens` so users can compose it into `designspec.config.ts` pipelines.

## Self-Check: PASSED

**Files:**
- `packages/figma/src/normalizer/tokenRefs.ts` — FOUND
- `packages/figma/src/transforms/inferTokens.ts` — FOUND
- `packages/figma/tests/normalizer/tokenRefs.test.ts` — FOUND
- `packages/figma/tests/transforms/inferTokens.test.ts` — FOUND

**Commits:**
- `3e3630d` — FOUND (RED)
- `258353b` — FOUND (GREEN)

**Verifications:**
- `pnpm --filter @designspec/figma test` → 21/21 pass.
- `pnpm -r typecheck` → all packages green.
