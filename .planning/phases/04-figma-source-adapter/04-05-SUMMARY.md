---
phase: 04-figma-source-adapter
plan: 05
subsystem: figma-source-adapter
tags: [extractor, normalizer, components, tdd, wave-2]
requires:
  - 04-02  # FigmaNodeBase / FigmaComponentNode / GetFileResponse types
provides:
  - extractComponentNodes  # document-tree walker (Pass 1)
  - buildComponentKeyToName  # componentKey → name lookup
  - sanitizeSlotName  # strip trailing #N:M
  - normalizeComponentName  # strip trailing =…
affects:
  - 04-06  # props/slots resolver (consumes both extractor + sanitizeSlotName)
  - 04-08  # component normalizer (consumes both extractor + normalizeComponentName)
  - 04-09  # default normalizer wiring (consumes parentSetKey contract for groupVariantsHelper)
tech-stack:
  added: []
  patterns:
    - "RED stub-then-GREEN TDD against monorepo typecheck-on-commit hook"
    - "Document-tree recursion vs. metadata-Record (Pitfall 4 + 5)"
    - "Pure string-strip helpers with zero runtime imports"
key-files:
  created:
    - packages/figma/src/extractor/components.ts
    - packages/figma/src/normalizer/names.ts
    - packages/figma/tests/extractor/components.test.ts
    - packages/figma/tests/normalizer/names.test.ts
  modified: []
decisions:
  - "RED commit ships typed stubs (returns []/identity-pass) so lefthook typecheck passes while runtime tests fail. GREEN commit replaces stub bodies. This is the canonical TDD-with-monorepo-typecheck-hook pattern; without stubs, the RED commit is rejected with TS2307 module-not-found errors."
  - "buildComponentKeyToName merges response.components AND response.componentSets into a single Map. Plan 06's INSTANCE_SWAP allowedComponents resolver and Plan 06's slot resolver both need to look up names by key — preferredValues match by key (not by name), so the raw Figma name is sufficient (no normalization step here)."
  - "extractComponentNodes recursively descends through COMPONENT children (not just COMPONENT_SET children). This is defensive: Figma rarely nests COMPONENT inside COMPONENT, but it is legal in the REST schema, and missing one would silently drop nodes from Pass 1."
  - "Walker is recursive (not iterative). Threat T-04-05-01 (stack overflow on deeply nested trees) is ACCEPTED for v1 — Figma's REST API would 5xx before serving such a payload. Iterative rewrite deferred to v1.x."
metrics:
  duration: ~5 minutes (single executor wave)
  completed: 2026-05-08
  tasks_completed: 2 of 2
  tests_added: 9 (5 extractor + 4 names)
  total_tests_in_figma_project: 19 (was 10, plus 9 new)
---

# Phase 04 Plan 05: extractComponentNodes + Name Normalization Helpers Summary

Two pure helpers Plan 06 (props/slots resolver) and Plan 08 (component normalizer) consume: a recursive document-tree walker that produces the Pass-1 component lookup with `parentSetKey` discrimination, plus zero-dependency name-strip utilities for slot disambiguators and variant-value annotations.

## What Was Built

### `src/extractor/components.ts` (77 lines)

Two exports:

1. **`extractComponentNodes(document: FigmaNodeBase): ExtractedComponent[]`** — recursive walker. Descends `document.children` arrays, collecting every COMPONENT and COMPONENT_SET node. For COMPONENTs nested inside a COMPONENT_SET, sets `parentSetKey: string` on the result tuple — this is the contract Plan 09's `defaultNormalizer` needs to discriminate variant-set children for `groupVariantsHelper` (Pitfall 5). Top-level COMPONENTs and the COMPONENT_SET node itself have `parentSetKey: undefined`.

2. **`buildComponentKeyToName(response: GetFileResponse): Map<string, string>`** — Pass-1 lookup. Iterates `response.components` AND `response.componentSets` Records, mapping `key → name`. Plan 06's slot resolver uses this for INSTANCE_SWAP `preferredValues` resolution (preferredValues match by key, so the raw Figma name is sufficient — normalization is a Plan 08 concern).

The exported `ExtractedComponent` interface:

```typescript
export interface ExtractedComponent {
  node: FigmaComponentNode
  parentSetKey?: string  // set ONLY for COMPONENT children of COMPONENT_SET
}
```

### `src/normalizer/names.ts` (37 lines)

Two exports, zero runtime imports:

1. **`sanitizeSlotName(rawName: string): string`** — strips trailing `#N:M` disambiguator (D4-16). Pattern: `/#\d+:\d+$/`. Mid-string `#` tokens are preserved (`'content#tag'` passes through unchanged).

2. **`normalizeComponentName(figmaName: string): string`** — strips trailing variant-value annotation (D4-09 step 5, Open Question 5). The first `=` and everything after it are removed (`'Tone=Primary'` → `'Tone'`). Names without `=` pass through unchanged. Per Open Question 5: PascalCase enforcement is OUT OF SCOPE — that's a user-side `transforms.rename`, not a default-normalizer concern.

### Tests

- **`tests/extractor/components.test.ts`** — 5 tests using `traversal.json` (depth-3 walk verification) and `variant-set.json` (parentSetKey on variant children + lookup over set metadata).
- **`tests/normalizer/names.test.ts`** — 4 tests covering both string operations + edge cases (no-suffix passthrough, mid-string `#` preservation).

All 9 tests pass. Full figma project: 19 tests across 4 files, all green.

## TDD Gate Compliance

- **RED gate (commit `efd1b69`)** — `test(04-05): RED — ...` — adds both test files plus typed stubs returning empty/identity values. Tests fail at runtime; typecheck passes.
- **GREEN gate (commit `36ae053`)** — `feat(04-05): GREEN — ...` — replaces stub bodies with the real walker + lookup + string strippers. All 9 tests pass.
- **REFACTOR gate** — none needed; helpers are already minimal.

Both gates committed in the correct order on branch `worktree-agent-ae42f5a6a68e7ea09`.

## parentSetKey Contract for Plan 06's Slot Resolver

For Plan 06 + Plan 09 consumers:

| Node                                | `parentSetKey`         |
|-------------------------------------|------------------------|
| COMPONENT_SET (e.g. `Button`)       | `undefined`            |
| COMPONENT child of SET (`Tone=Primary`) | parent SET's `key`  |
| Top-level COMPONENT (no SET parent) | `undefined`            |
| COMPONENT nested inside another COMPONENT | inherits ancestor's parentSetKey (or `undefined`) |

Plan 09's `defaultNormalizer` reads this to call `groupVariantsHelper` with a `match` predicate filtering by `parentSetKey` per variant-set (D4-09 step 6).

## Plans Unblocked

- **Plan 06 (props/slots resolver)** — can now import `extractComponentNodes` for the walker plus `sanitizeSlotName` for SLOT property naming.
- **Plan 08 (component normalizer)** — can now import `extractComponentNodes` plus `normalizeComponentName` for the IR Component.name field.
- **Plan 09 (default normalizer wiring)** — consumes the `parentSetKey` contract documented above.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] RED commit blocked by lefthook pre-commit typecheck**

- **Found during:** Task 1 commit attempt
- **Issue:** lefthook runs `pnpm -r typecheck` on every commit (across all workspace packages). The plan's RED state assumed `Cannot find module` would be acceptable, but TypeScript's TS2307 errors gate the commit. Additionally, `@designspec/core` types weren't built (no `dist/` artifacts), so `packages/figma` typecheck failed pre-existing on `import type { Logger } from '@designspec/core'`.
- **Fix:**
  1. Ran `pnpm --filter @designspec/core build` and `pnpm -r build` to populate `dist/*.d.ts` for all workspace packages. This is one-time environment setup that should arguably live in a setup script, but is out-of-scope for this plan.
  2. Adjusted RED state to ship typed stubs (returns `[]` / identity-pass) so the modules resolve at typecheck time but tests still fail at runtime. This is the canonical TDD pattern for monorepos with `typecheck`-gated commit hooks.
- **Files modified:** Both source files committed in the RED commit as typed stubs (replaced with real implementations in GREEN).
- **Commits:** `efd1b69` (RED), `36ae053` (GREEN)

**2. [Linter] eslint reformatted `it()` block names from `'Test 1: …'` to `'test 1: …'`**

- **Found during:** lefthook lint-staged run (eslint --fix)
- **Issue:** eslint config preference for lowercase test descriptors.
- **Fix:** Accepted automatic linter rewrite. Tests still pass; descriptors are still readable.
- **Files modified:** `tests/extractor/components.test.ts`
- **Commit:** `efd1b69`

**3. [Linter] eslint reformatted `if (eq === -1) return figmaName` to multiline**

- **Found during:** lefthook lint-staged run on Task 2
- **Issue:** eslint config preference for multiline early-returns.
- **Fix:** Accepted automatic linter rewrite. Behavior unchanged.
- **Files modified:** `src/normalizer/names.ts`
- **Commit:** `36ae053`

### Auth Gates

None.

## Verification Output

```
pnpm --filter @designspec/figma typecheck   # exits 0
pnpm --filter @designspec/figma test extractor normalizer/names   # 9 passed
pnpm --filter @designspec/figma test   # 19 passed across 4 files
grep -cE "console\\." packages/figma/src/extractor/components.ts packages/figma/src/normalizer/names.ts   # 0:0
grep -cE "^import " packages/figma/src/normalizer/names.ts   # 0
grep -c "import type" packages/figma/src/extractor/components.ts   # 1
```

## Self-Check: PASSED

- Files exist: `packages/figma/src/extractor/components.ts`, `packages/figma/src/normalizer/names.ts`, both test files.
- Commits exist: `efd1b69` (RED), `36ae053` (GREEN). Verified via `git log --oneline -4`.
- All acceptance criteria for both tasks satisfied.
- Plan 06 + Plan 08 + Plan 09 unblocked.
