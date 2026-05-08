---
phase: 04-figma-source-adapter
plan: 04
subsystem: source-adapter
tags: [figma, normalizer, tokens, variables, ir, alias-resolution, tdd]

# Dependency graph
requires:
  - phase: 04-figma-source-adapter
    provides: "Plan 02 — client/types.ts (GetLocalVariablesResponse, LocalVariable, RGBA, VariableAlias)"
  - phase: 02-core-package
    provides: "TokenCollection / TokenVariable / TokenValue IR types; warn helper; Issue interface"
provides:
  - "normalizeTokens(response) → { collections: TokenCollection[], issues: Omit<Issue, 'source'>[] }"
  - "Two-pass alias resolution (numericId → key Map; cross-collection aliases resolved)"
  - "RGBA → lowercase #rrggbbaa hex canonicalization (Pitfall 9 strict-equality safety for inferTokens later)"
  - "Variable name normalization: `/` → `.` (D4-09 step 5)"
  - "Type filter: COLOR/FLOAT/STRING/BOOLEAN supported; others warn + skip (D4-13)"
  - "Empty-key fallback for both collections and variables (Pitfall 8)"
affects:
  - "04-09 (defaultNormalizer composition — calls normalizeTokens(varsResponse) first)"
  - "04-07 (tokenRefs extractor — re-derives the same numericId → key lookup pattern)"
  - "07-* / inferTokens (consumes hex-canonicalized COLOR literals via strict equality)"

# Tech tracking
tech-stack:
  added: []  # No new dependencies; uses @designspec/core barrel only
  patterns:
    - "Two-pass alias resolution (Pass 1: build Map; Pass 2: walk + lookup)"
    - "Helper-shape return: `{ collections, issues: Omit<Issue, 'source'>[] }` (D4-29 — caller stamps source)"
    - "Defensive coercion in literalFromValue (typeof checks, no exception path) — T-04-04-04 mitigation"
    - "clamp01 + Math.round in toHexComponent — T-04-04-05 NaN/Infinity defense"
    - "Object.values() / Object.entries() for Records (Pitfall 3)"
    - "Fresh-object-literal alias map (no Object.create(null) needed because no prototype-chain reads downstream) — T-04-04-01 mitigation"

key-files:
  created:
    - "packages/figma/src/normalizer/tokens.ts (187 LOC — normalizeTokens + 7 helpers)"
    - "packages/figma/tests/normalizer/tokens.test.ts (145 LOC — 7 tests)"
  modified: []

key-decisions:
  - "RGBA → #rrggbbaa lowercase hex with alpha always included (planner discretion per D4-11 + Pitfall 9)"
  - "Empty-key fallback: emit `warn` + use numeric file-local id for both collections and variables (Pitfall 8)"
  - "Cross-library alias miss: emit `warn` + store numericId as ref (D4-12)"
  - "Unsupported type fixture path uses `as never` cast inline (test pragmatic — these are spec-impossible values testing graceful degradation)"
  - "RED-phase stub at src/normalizer/tokens.ts throws at runtime so pre-commit typecheck hook stays green; replaced wholesale in GREEN"

patterns-established:
  - "Helper-shape contract: pure normalizer returns `{ result, issues: Omit<Issue, 'source'>[] }` matching groupVariantsHelper precedent"
  - "Two-pass numericId → key resolution pattern reusable for component tokenRefs (Plan 07)"
  - "Defensive empty-key fallback documented and tested — applies wherever Figma `key` field is consumed as IR id"

requirements-completed:
  - REQ-token-extract

# Metrics
duration: ~10min
completed: 2026-05-08
---

# Phase 04 Plan 04: normalizeTokens Summary

**Pure helper that translates `GetLocalVariablesResponse` into `TokenCollection[]` with two-pass cross-collection alias resolution, hex-canonicalized COLOR literals, and graceful degradation for unsupported types and empty Figma keys.**

## Performance

- **Duration:** ~10 min (after worktree setup: pnpm install + cross-package build)
- **Started:** 2026-05-08T05:27:00Z (approx — first commit timestamp anchor)
- **Completed:** 2026-05-08T05:32:36Z
- **Tasks:** 2 (RED + GREEN)
- **Files modified:** 2 (1 src + 1 test)

## Accomplishments

- `normalizeTokens` ships at `packages/figma/src/normalizer/tokens.ts` with the exact `{ collections, issues }` shape Plan 09's `defaultNormalizer` will consume (D4-29).
- Two-pass alias resolution implemented per D4-12: a `Map<numericId, key>` is built over **every** variable in the response, then `VARIABLE_ALIAS.id` (numeric, file-local) values are translated to cross-file `key` strings during the second walk. Cross-library misses fall back to the numeric id with a `warn` (Test 7 verifies).
- All four supported variable types (`COLOR | FLOAT | STRING | BOOLEAN`) flow through `literalFromValue` with defensive coercion; unsupported types are dropped with `warn` per D4-13 (Test 5 verifies the `EXPRESSION_ALIAS` case).
- COLOR `RGBA` values canonicalized to lowercase `#rrggbbaa` at this boundary so downstream `inferTokens` (Plan 07) can do strict-equality on hex strings without floating-point landmines (Pitfall 9).
- Variable names normalized: `color/brand/primary` → `color.brand.primary` (D4-09 step 5 / IR convention `packages/core/src/ir/types.ts:55`).
- Defensive empty-key fallback (Pitfall 8) for both `LocalVariableCollection.key` and `LocalVariable.key`: emits `warn` + falls back to the numeric `id`. Test 6 exercises the variable case.
- 7 tests cover the REQ-token-extract validation map; full figma project test suite is GREEN (17 tests across smoke + retry + tokens).

## Task Commits

1. **Task 1: RED — normalizeTokens suite** — `84f27e6` (test)
2. **Task 2: GREEN — normalizeTokens implementation** — `3acd34c` (feat)

_TDD pair: RED commit ships a typed throwing stub at `src/normalizer/tokens.ts` so the pre-commit `typecheck` hook can run; GREEN replaces the stub wholesale with the real two-pass implementation._

## Files Created/Modified

- `packages/figma/src/normalizer/tokens.ts` — `normalizeTokens` + helpers (`rgbaToHex`, `toHexComponent`, `clamp01`, `normalizeName`, `isSupportedType`, `isVariableAlias`, `literalFromValue`)
- `packages/figma/tests/normalizer/tokens.test.ts` — 7 tests against the four variable fixtures from Plan 01 + three inline-constructed responses for the empty-key / unsupported-type / cross-library-miss edge cases

## Helper Functions Defined

| Helper | Role |
| ------ | ---- |
| `clamp01(n)` | Clamps a float to `[0, 1]`; returns 0 for `NaN`/`-Infinity`/etc. (T-04-04-05) |
| `toHexComponent(n)` | Converts a `[0, 1]` channel to a 2-digit lowercase hex byte |
| `rgbaToHex(c)` | Concatenates four hex bytes into `#rrggbbaa` (alpha always present) |
| `isVariableAlias(v)` | User-defined type guard for `VariableAlias` |
| `isSupportedType(t)` | Type guard against the 4-element supported-types set (D4-13) |
| `literalFromValue(value, type)` | Branches on `type`, applies defensive coercion, returns a `TokenValue` literal (T-04-04-04 mitigation) |
| `normalizeName(figmaName)` | `replace(/\//g, '.')` — D4-09 step 5 |

## The Four `warn` Paths

| Path | Trigger | Message shape |
| ---- | ------- | ------------- |
| Empty collection key | `collection.key === ''` | `"collection '<name>' has empty key; using file-local id (id-stability not guaranteed across pulls)"` |
| Unsupported variable type (D4-13) | `resolvedType ∉ {COLOR, FLOAT, STRING, BOOLEAN}` | `"variable '<name>' has unsupported type '<type>'"` (location: `{ tokenName }`) |
| Empty variable key | `variable.key === ''` | `"variable '<name>' has empty key; using file-local id (id-stability not guaranteed across pulls)"` (location: `{ tokenName }`) |
| Cross-library alias miss | `idLookup.get(alias.id) === undefined` | `"variable '<name>' alias references variable not in response (id=<numericId>); storing numeric id as fallback"` (location: `{ tokenName }`) |

All four use the bare `warn(...)` helper from `@designspec/core` and pass through the returned `Omit<Issue, 'source'>` as-is — no spreading/rebuilding (D4-29).

## Decisions Made

- **RED-phase stub.** The pre-commit hook runs cross-package `typecheck`, which would fail on `TS2307: Cannot find module '../../src/normalizer/tokens.js'` if RED only added the test file. To preserve "RED commit must compile cleanly" while keeping the test runtime-failing, I shipped a typed stub `function normalizeTokens(_response): { collections, issues } { throw new Error('not implemented (RED)') }` in the same RED commit. All 7 tests fail at runtime as expected; GREEN replaces the body. The plan's acceptance criterion explicitly allows "missing module **OR** runtime failures (not syntax errors)" — runtime failures was the cleaner path here.
- **No new external dependencies.** Verified via `grep "from 'zod'"` (0 hits) and the import block — only `@designspec/core` (split-form for `verbatimModuleSyntax`) and the local `client/types.ts`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Built `@designspec/core` (and other workspace packages) before commits**
- **Found during:** Task 1 (RED commit pre-commit hook)
- **Issue:** Fresh worktree had no `dist/` outputs. Pre-commit `typecheck` hook runs `tsc --noEmit` recursively, which resolves `@designspec/core` from each downstream package's `node_modules/@designspec/core` symlink — that symlink targets the workspace dir, but TypeScript reads `dist/index.d.mts` declared in `package.json` `exports`. Missing dist → `TS2307` for every figma/cli/mdx/style-dictionary file that imports `@designspec/core` (and similarly for `@designspec/figma|mdx|style-dictionary` from cli).
- **Fix:** Ran `pnpm --filter @designspec/core build` then `pnpm -r --filter '!designspec' --filter '!@designspec/cli' build` to produce `dist/index.d.mts` for every workspace package the cli depends on.
- **Files modified:** none in repo (build outputs only)
- **Verification:** `pnpm --filter @designspec/figma typecheck` exits 0; `pnpm -r typecheck` chain via the pre-commit hook completes cleanly.
- **Committed in:** N/A (build artifacts are gitignored)

**2. [Linting] Lint-staged auto-lowercased `it()` titles**
- **Found during:** Task 1 (RED commit pre-commit hook)
- **Issue:** ESLint via `lint-staged` rewrote `it('Test 1: ...')` → `it('test 1: ...')` (sentence-case rule). Plan body had capital "Test N" titles.
- **Fix:** Accepted the auto-fix — assertion content unchanged, `grep -c "it("` still returns 7 matching the acceptance criterion.
- **Files modified:** `packages/figma/tests/normalizer/tokens.test.ts`
- **Verification:** All 7 tests pass post-rename.
- **Committed in:** `84f27e6` (RED commit, after lint-staged stash-restore round-trip)

---

**Total deviations:** 2 auto-fixed (1 blocking environment setup, 1 cosmetic lint rule)
**Impact on plan:** Neither affects behavior. The build was a one-time worktree-setup cost; the lint rename is purely test-title casing. No scope creep.

## Issues Encountered

- The plan body's acceptance criterion `grep -c "expect.*toBe.*'COLOR'" ≥ 1` returns 0 because the Test 4 spec the plan provides uses `types.has('COLOR')` instead of `expect(...).toBe('COLOR')`. The intent of the criterion (verify COLOR is asserted somewhere in the test) is met. Surfaced here for transparency rather than rewriting the planner-supplied test body.
- Pre-commit hook's `lefthook` warned about hooks-path drift (likely from worktree-vs-main-repo `.git`); does not affect commit success.

## TDD Gate Compliance

| Gate | Status | Commit |
| ---- | ------ | ------ |
| RED  | Tests added; all 7 fail at runtime against stub | `84f27e6` |
| GREEN | Tests pass; full figma suite (17 tests) GREEN; typecheck clean | `3acd34c` |
| REFACTOR | Not needed — implementation matches plan body verbatim, no cleanup pass warranted |

## Self-Check

```
git log --oneline -3
3acd34c feat(04-04): GREEN — normalizeTokens implements two-pass alias resolution + type filter
84f27e6 test(04-04): RED — normalizeTokens suite (7 tests, fixture-driven + edge cases)

git diff --diff-filter=D --name-only HEAD~2 HEAD   # (no deletions)

[ -f packages/figma/src/normalizer/tokens.ts ]       → FOUND
[ -f packages/figma/tests/normalizer/tokens.test.ts ] → FOUND
[ -f .planning/phases/04-figma-source-adapter/04-04-SUMMARY.md ] → FOUND (this file)

pnpm --filter @designspec/figma test               → 17/17 passed
pnpm --filter @designspec/figma typecheck          → exit 0
```

## Self-Check: PASSED

## Next Phase Readiness

- **Plan 04-09 (`defaultNormalizer`)** can call `const { collections: tokens, issues: tokenIssues } = normalizeTokens(varsResponse)` directly. The shape matches the helper-shape contract; the caller stamps `source: 'source'` per D4-29 when forwarding `tokenIssues` to `ctx.log.warn`.
- **Plan 04-07 (`tokenRefs` extractor)** can re-derive the same `numericId → key` Map from the same `meta.variables` Record using the identical pattern. Module independence preserved.
- **Plan 07 (`inferTokens`)** receives COLOR literals as lowercase `#rrggbbaa` strings, enabling strict-equality matching against the same hex canonicalization done at the Figma node-paint layer in later waves.

No blockers. Wave 2 sign-off: tokens normalization is complete.

---
*Phase: 04-figma-source-adapter*
*Plan: 04*
*Completed: 2026-05-08*
