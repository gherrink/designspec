---
phase: 04
plan: 01
subsystem: figma-source-adapter
tags: [wave-0, test-infrastructure, fixtures, helpers]
dependency_graph:
  requires:
    - "@designspec/core (Logger interface)"
  provides:
    - "tests/helpers/loadFixture.ts (JSON fixture loader, D4-25)"
    - "tests/helpers/silentLogger.ts (capturing Logger, D4-30)"
    - "tests/fixtures/variables/*.json (4 token fixtures, D4-23)"
    - "tests/fixtures/components/*.json (10 component fixtures, D4-23)"
    - "packages/figma vitest test script (D4-27)"
  affects:
    - "Plans 04-02 through 04-09 (TDD plans depend on Wave 0 helpers + fixtures)"
    - "Plan 04-10 (replaces src/index.ts placeholder doc-stub with real barrel)"
tech_stack:
  added: []
  patterns:
    - "Hand-written minimal JSON fixtures (no HTTP-mocking lib per D4-25)"
    - "Capturing Logger mirrors consoleLogger conditional-meta idiom (D4-30)"
key_files:
  created:
    - packages/figma/tests/helpers/loadFixture.ts
    - packages/figma/tests/helpers/silentLogger.ts
    - packages/figma/tests/fixtures/variables/single-mode-collection.json
    - packages/figma/tests/fixtures/variables/multi-mode-collection.json
    - packages/figma/tests/fixtures/variables/aliased-variable.json
    - packages/figma/tests/fixtures/variables/each-type.json
    - packages/figma/tests/fixtures/components/traversal.json
    - packages/figma/tests/fixtures/components/variant-set.json
    - packages/figma/tests/fixtures/components/boolean-prop.json
    - packages/figma/tests/fixtures/components/text-prop.json
    - packages/figma/tests/fixtures/components/instance-swap-prop.json
    - packages/figma/tests/fixtures/components/slot-with-defaults.json
    - packages/figma/tests/fixtures/components/slot-without-defaults.json
    - packages/figma/tests/fixtures/components/slot-out-of-scope-pref.json
    - packages/figma/tests/fixtures/components/bound-color.json
    - packages/figma/tests/fixtures/components/unbound-color.json
  modified:
    - packages/figma/package.json
    - packages/figma/src/index.ts
    - packages/figma/tests/smoke.test.ts
decisions: []
metrics:
  duration: "~4 minutes"
  completed: "2026-05-08"
  tasks_completed: 3
  files_created: 16
  files_modified: 3
---

# Phase 04 Plan 01: Wave 0 — Test Infrastructure Summary

Wave 0 lays down the test harness (helpers + 14 hand-written Figma REST fixtures + package.json `test` script + placeholder cleanup) so every Wave 1+ TDD plan can `loadFixture()` against real Figma response shapes from RED step 1.

## Objective Achieved

All three Wave 0 deliverables landed:

1. **package.json patched** — `"test": "vitest run"` added between `build` and `typecheck` (D4-27). `pnpm --filter @designspec/figma test` now exits 0.
2. **Phase 1 placeholder removed** — `packages/figma/src/index.ts` now contains only a doc-comment + `export {}` (preserves module-ness under `verbatimModuleSyntax: true`). Plan 10 (Wave 5) ships the real `figmaSource` / `inferTokens` barrel.
3. **Smoke test replaced** — old test imported the now-gone placeholder; the replacement is a trivial `expect(true).toBe(true)` that keeps the figma vitest project at exit-code-0 across the Wave 0 → Wave 5 gap.
4. **Helpers created** — `loadFixture<T>(relativePath)` (D4-25, fs+JSON) and `silentLogger()` (D4-30, capturing Logger that mirrors `consoleLogger`'s `meta !== undefined` idiom from `packages/core/src/interfaces/logger.ts:37-58`).
5. **14 fixtures committed** — 4 variable fixtures + 10 component fixtures, each minimal-valid JSON conforming to the Figma OpenAPI shape cited in `04-RESEARCH.md` "Sources" (lines 916-933).

## Final State of `packages/figma/src/index.ts`

```typescript
/**
 * Public API of `@designspec/figma`.
 *
 * Phase 1 placeholder has been removed (Phase 4 Plan 01). The real barrel —
 * `figmaSource`, `inferTokens`, `FigmaSourceOptions`, `InferTokensOpts` —
 * lands in Phase 4 Plan 10 (Wave 5) once all internal modules exist.
 *
 * Per D4-07 / D2-21: flat top-level exports (no namespacing). Per D2-08
 * split-form barrels (separate `export type { ... }` and `export { ... }`
 * lines under `verbatimModuleSyntax: true`).
 */
export {}
```

The `export {}` is required so the file remains a module under `verbatimModuleSyntax: true` even with no concrete exports yet.

## Fixture Inventory — Decision Coverage

### Variables (`tests/fixtures/variables/`, 4 files)

| Fixture | D4-XX coverage | Scenario |
|---------|----------------|----------|
| `single-mode-collection.json` | D4-09 step 5 (name normalization), D4-12 (key-stable id) | One Brand collection, one mode, two COLOR variables. Variable names use `/` separator so the future normalizer's `/` → `.` step is exercised. |
| `multi-mode-collection.json` | D4-09 step 1 (modes round-trip) | One Theme collection with `modeId: "2:0" / "2:1"` (Light/Dark) and one COLOR variable carrying distinct `valuesByMode` per mode. |
| `aliased-variable.json` | D4-12 (cross-collection alias resolution) | Two collections; `Semantic.action.primary` aliases `Primitives.color.blue.500` via `{ type: "VARIABLE_ALIAS", id: "VariableID:1:1" }`. |
| `each-type.json` | `packages/core/src/ir/types.ts:54` type surface | One collection, one mode, four variables — one each of COLOR (`{r,g,b,a}`), FLOAT (`16`), STRING (`"Inter"`), BOOLEAN (`true`). |

### Components (`tests/fixtures/components/`, 10 files)

| Fixture | D4-XX coverage | Scenario |
|---------|----------------|----------|
| `traversal.json` | Pitfall 4 (document-tree walker) | CANVAS > FRAME > COMPONENT (depth 3 from document root). Component metadata Record includes `description: "A card component"`. |
| `variant-set.json` | D4-09 step 6 (variant grouping) | COMPONENT_SET with `Tone` VARIANT property and TWO COMPONENT children (`Tone=Primary` / `Tone=Secondary`). `componentSets` Record carries parent set metadata; `components` Record carries both children. |
| `boolean-prop.json` | D4-09 (BOOLEAN prop) | One COMPONENT with `componentPropertyDefinitions: { isDisabled: { type: "BOOLEAN", defaultValue: false } }`. |
| `text-prop.json` | D4-09 (TEXT prop) | One COMPONENT with `label: { type: "TEXT", defaultValue: "Click me" }`. |
| `instance-swap-prop.json` | D4-09 (INSTANCE_SWAP), Plan 04-05 (allowedComponents resolution) | INSTANCE_SWAP property's `preferredValues[0].key = "icon-star-key"` resolves to `IconStar` because that key exists in the `components` Record. |
| `slot-with-defaults.json` | D4-16 (hasDefaultContent: true) | SLOT property `content#0:1`; document tree contains a `type: "SLOT"` node `id: "1:42"` with one TEXT child. |
| `slot-without-defaults.json` | D4-16 (hasDefaultContent: false) | Same shape but the SLOT node `id: "1:43"` has `children: []`. |
| `slot-out-of-scope-pref.json` | D4-16 (warn-and-drop) | `preferredValues[0].key = "icon-missing-key"` is NOT in the `components` Record → resolver should report out-of-scope. |
| `bound-color.json` | D4-17 (boundVariables.color → TokenReference) | FRAME with `fills[0].boundVariables.color = { type: "VARIABLE_ALIAS", id: "VariableID:1:1" }`. |
| `unbound-color.json` | D4-20 (strict no-inference) | FRAME with `fills[0]` raw color only — NO `boundVariables` field. Verifies normalizer emits NO TokenReference. |

All fixtures are minimal-valid JSON: include `name`, `version`, `lastModified`, `schemaVersion: 0`, `styles: {}`, `componentSets: {}`, `components: {}` at the top level even when empty so the (future) `client/types.ts` type guards see required fields populated.

## Wave 1 Unblock Confirmation

Per `04-VALIDATION.md` "Wave 0 Gaps", the following pre-conditions are now satisfied:

- [x] `tests/helpers/silentLogger.ts` exists
- [x] `tests/helpers/loadFixture.ts` exists
- [x] `tests/fixtures/variables/*.json` — 4 token fixtures present
- [x] `tests/fixtures/components/*.json` — 10 component fixtures present
- [x] Phase 1 placeholder content removed from `src/index.ts`
- [x] Phase 1 smoke test replaced
- [x] `packages/figma/package.json` carries `"test": "vitest run"`

**Plans 04-02 through 04-09 (TDD waves) are unblocked.** They can now write RED tests against `loadFixture('variables/single-mode-collection.json')` etc. without scaffolding test infrastructure inside their own plan boundary.

## Tasks → Commits

| Task | Description | Commit |
|------|-------------|--------|
| 1 | Patch package.json + delete placeholder + replace smoke test | `b74c703` |
| 2 | Create test helpers (loadFixture + silentLogger) | `a12ae6a` |
| 3 | Create 14 captured Figma API JSON fixtures | `8c11851` |

## Verification Run (post-task-3)

```bash
pnpm --filter @designspec/figma test       # 1 passed (Wave 0 smoke)
pnpm --filter @designspec/figma typecheck  # exits 0
ls packages/figma/tests/fixtures/variables/*.json   # 4
ls packages/figma/tests/fixtures/components/*.json  # 10
ls packages/figma/tests/helpers/*.ts                # 2
grep -F '"test": "vitest run"' packages/figma/package.json   # 1 match
grep -F '__designspec_figma_placeholder' packages/figma/src/index.ts \
  packages/figma/tests/smoke.test.ts   # 0 matches (placeholder gone)
```

All checks pass.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 — Bug] Reverted premature requirements completion in REQUIREMENTS.md**
- **Found during:** State-update step (post-Task-3)
- **Issue:** Plan 01's frontmatter declares `requirements: [REQ-figma-fetch, REQ-token-extract, REQ-component-extract, REQ-token-reference-detection]`. The executor's standard state-update routine ran `gsd-sdk query requirements.mark-complete` against all four, which flipped them to `[x] Complete` in REQUIREMENTS.md. But Plan 01 is **Wave 0 — test infrastructure only**; none of these functional requirements are implemented yet (they land across Plans 02-09). Marking them Complete now would mislead the verifier and the project-progress dashboard.
- **Fix:** Manually reverted the four checkboxes (lines 14-17) and the four traceability-table rows (lines 94-97) in `.planning/REQUIREMENTS.md` from `[x] / Complete` back to `[ ] / Pending`. They will be re-marked Complete by the executor that closes the wave delivering each requirement.
- **Files modified:** `.planning/REQUIREMENTS.md`
- **Commit:** Included in the final metadata commit alongside the SUMMARY and STATE updates.

The root cause is that Plan 01's frontmatter inherits the phase-level requirement list rather than scoping to "requirements satisfied by this plan." This is a planning-template ergonomics issue worth raising — Wave 0 plans should have an empty `requirements:` list (or scoped to infrastructure-only requirements). Flagged for verifier consideration in subsequent Wave 0 plans across other phases.

## Decisions Made

None — this plan ships against pre-locked Phase 4 decisions (D4-23 fixture inventory, D4-25 loadFixture pattern, D4-27 scripts patch, D4-28 Logger import path, D4-30 silentLogger pattern). No new architectural decisions surfaced during execution.

## Known Stubs

None — every file shipped serves its stated purpose. The `src/index.ts` `export {}` is a documented placeholder (Plan 10 ships the real barrel) and the smoke test is a documented placeholder (Plan 10 replaces it with `figmaSource()` shape assertions); both are required for the figma project to remain test-runnable across Wave 0 → Wave 5 per the per-wave sampling-rate gate.

## Self-Check: PASSED

**Files verified to exist:**
- packages/figma/tests/helpers/loadFixture.ts — FOUND
- packages/figma/tests/helpers/silentLogger.ts — FOUND
- packages/figma/tests/fixtures/variables/{single-mode-collection,multi-mode-collection,aliased-variable,each-type}.json — FOUND (4)
- packages/figma/tests/fixtures/components/{traversal,variant-set,boolean-prop,text-prop,instance-swap-prop,slot-with-defaults,slot-without-defaults,slot-out-of-scope-pref,bound-color,unbound-color}.json — FOUND (10)

**Commits verified in git log:**
- `b74c703` — FOUND
- `a12ae6a` — FOUND
- `8c11851` — FOUND
