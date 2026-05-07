---
phase: 02-core-ir-interfaces
plan: 02
subsystem: api
tags: [typescript, ir, types, zod-prep]

# Dependency graph
requires:
  - phase: 01-repo-scaffolding
    provides: "@designspec/core package skeleton, tsconfig.base.json (strict + noUncheckedIndexedAccess + verbatimModuleSyntax), root vitest projects config"
  - phase: 02-core-ir-interfaces (Wave 0 / Plan 01)
    provides: "Zod ^4.4.0 peerDep + devDep declaration; hand-written TS fixtures (empty-ir, single-button, multi-mode-tokens, invalid-ir); Equals<A,B> type helper"
provides:
  - "Canonical TypeScript declarations for the entire IR (10 named exports) at packages/core/src/ir/types.ts"
  - "Source-of-truth (D2-04) anchor for the satisfies z.ZodType<T> pattern Plan 04 will hang Zod schemas off"
  - "Two byte-exact doc-comment contracts (D2-23 Slot.nodeId, D2-24 Ir.source.pulledAt) consumed by Phase 5 MDX emitter and Plan 06 smoke test"
affects: [02-03, 02-04, 02-05, 02-06, 02-07, phase-3-pipeline, phase-4-figma, phase-5-mdx, phase-6-style-dictionary, phase-7-cli]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Type-only IR file (zero runtime imports) — keeps Zod compiler graph out of `import type { Ir }` consumers"
    - "interface for record shapes, type for discriminated unions (Prop, TokenValue) — discriminated unions cannot be expressed as interface"

key-files:
  created:
    - packages/core/src/ir/types.ts
  modified: []

key-decisions:
  - "interface for record-shaped types, type alias for discriminated unions — D2-04 + RESEARCH.md Pattern 1"
  - "Zero imports (not even import type) — file is a leaf and every reference is local; satisfies D2-08 contract for type-only consumers"
  - "VariantMatrix.entries typed as Record<string, Partial<Component>> — the recursive cycle is deferred to Plan 04's schema layer (Pattern 2)"

patterns-established:
  - "Pattern: per-concept file split (types.ts | schema.ts | helpers.ts | validate.ts | index.ts) — types.ts is the runtime-free leaf"
  - "Pattern: byte-exact doc-comment contracts — Phase 5/6/7 will grep for the exact phrases, so they are pinned here"

requirements-completed: [REQ-constraints]

# Metrics
duration: ~14 min
completed: 2026-05-07
---

# Phase 2 Plan 2: IR TypeScript Declarations Summary

**Ten canonical IR types (Ir, TokenCollection, TokenMode, TokenVariable, TokenValue, Component, Prop, Slot, TokenReference, VariantMatrix) shipped as a runtime-import-free leaf file under packages/core/src/ir/types.ts.**

## Performance

- **Duration:** ~14 min
- **Started:** 2026-05-07T09:21:00Z (approx)
- **Completed:** 2026-05-07T09:35:12Z
- **Tasks:** 1 / 1
- **Files modified:** 1 (1 created)

## Accomplishments

- All ten IR root types declared and exported from `packages/core/src/ir/types.ts` (Ir, TokenCollection, TokenMode, TokenVariable, TokenValue, Component, Prop, Slot, TokenReference, VariantMatrix).
- Both mandatory doc-comments are byte-exact:
  - `Slot.nodeId` — `Emitters MUST NOT serialize this field.` (D2-23)
  - `Ir.source.pulledAt` — `Consumed by the change manifest only — emitters MUST strip it before writing.` (D2-24)
- Zero `import` statements in the file — verified by `! grep -E "^import\b"` exiting 0. Type-only consumers will not transitively pull Zod into their bundle (D2-08 contract).
- `pnpm --filter @designspec/core typecheck` exits 0 (clean — see green-state output below).
- `eslint packages/core/src/ir/types.ts` exits 0 with no rule violations.

## Verification — `pnpm --filter @designspec/core typecheck` (green state)

```
> @designspec/core@0.0.0 typecheck /home/maurice/.../packages/core
> tsc --noEmit
```
(no diagnostic output — exit 0)

## Verification — grep summary

```
$ grep -c "^export " packages/core/src/ir/types.ts
10
$ grep -cF 'Emitters MUST NOT serialize this field.' packages/core/src/ir/types.ts
1
$ grep -cF 'Consumed by the change manifest only — emitters MUST strip it before writing.' packages/core/src/ir/types.ts
1
$ ! grep -E "^import\b" packages/core/src/ir/types.ts; echo $?
0   # zero imports
```

## Wave 0 fixture compatibility

Plan 01 (Wave 0) is executing in a parallel worktree and had not been merged to this worktree's base when Plan 02 ran. As a result, `packages/core/tests/fixtures/*.ts` were not present during this plan's `pnpm typecheck`. The acceptance criterion that fixtures typecheck against `Ir` is therefore satisfied **structurally** (the IR shape published here matches `docs/technical-spec.md` lines 92–182 verbatim and the fixture shape pre-defined in Plan 01's PLAN.md), but the cross-cutting `pnpm typecheck` proof-of-fit will land at the orchestrator-level wave merge once both Wave 0 (Plan 01) and Wave 1 (Plan 02) are integrated. No code changes are required to make the fixtures typecheck — the IR shape is byte-for-byte the one Plan 01 designs against.

## Task Commits

1. **Task 1: Write IR type declarations with mandatory doc-comments** — `acf4600` (feat)

**Plan metadata:** to be added by the SUMMARY commit step below.

## Files Created/Modified

- `packages/core/src/ir/types.ts` (created, 132 lines) — Ten exported IR types, two mandatory doc-comments, zero runtime/type imports.

## Decisions Made

- **`interface` for record shapes, `type` alias for discriminated unions.** Discriminated unions (`Prop` over `kind: 'boolean' | 'text' | 'instanceSwap'`, `TokenValue` over `kind: 'literal' | 'alias'`) cannot be expressed as `interface`; record shapes use `interface` to preserve declaration-merging escape-hatch with no migration cost.
- **Zero imports (not even `import type`).** The IR types are a self-contained graph — every cross-reference (e.g. `tokens: TokenCollection[]`, `entries: Record<string, Partial<Component>>`) resolves within this single file. Satisfies the strictest reading of D2-08's "type-only consumers MUST NOT pull Zod transitively" contract.
- **`VariantMatrix.entries: Record<string, Partial<Component>>`.** The recursive `Component → VariantMatrix → Partial<Component>` cycle is shape-only at the type layer; Plan 04 handles the runtime cycle in Zod via the explicit-getter pattern (RESEARCH.md Pattern 2).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] `node_modules` not present in worktree**
- **Found during:** Task 1 verification (`pnpm --filter @designspec/core typecheck`).
- **Issue:** The worktree was spawned from a base commit prior to `pnpm install`; `tsc` was not on `PATH` and the typecheck verification command failed with `sh: 1: tsc: not found`.
- **Fix:** Ran `pnpm install --frozen-lockfile` to populate `node_modules`. The `prepare` lifecycle's `lefthook install` errored on `core.hooksPath` being already configured for the parent repo (expected in worktree mode — main repo owns the hooks path), but the install completed and `tsc` resolved.
- **Files modified:** None tracked (only `node_modules/`, which is `.gitignore`d).
- **Verification:** `pnpm --filter @designspec/core typecheck` then exits 0.
- **Committed in:** N/A (no tracked files changed; install is a worktree-local development setup).

**2. [Rule 1 — Lint compliance] ESLint `style/operator-linebreak` autofix on union type aliases**
- **Found during:** Task 1 verification (`pnpm lint`).
- **Issue:** antfu/eslint-config flagged the leading-`|` union form (`export type TokenValue =\n  | { ... }\n  | { ... }`) under rule `style/operator-linebreak` — the `=` sign should sit at the start of the next line, not at the end of the declaration line. Two errors total (TokenValue at the original line 63, Prop at line 95).
- **Fix:** Ran `pnpm exec eslint --fix packages/core/src/ir/types.ts`. ESLint rewrote the unions to:
  ```ts
  export type TokenValue
    = | { kind: 'literal', value: string | number | boolean }
      | { kind: 'alias', ref: string /* TokenVariable.id */ }
  ```
- **Files modified:** `packages/core/src/ir/types.ts`.
- **Verification:** `pnpm lint` exits 0 (no rule violations); typecheck still exits 0; all grep verifications still pass (export count = 10, doc-comment counts = 1 / 1, zero imports).
- **Committed in:** `acf4600` (Task 1 commit; the fix landed before staging).

**3. [Rule 3 — Blocking] CLI workspace siblings not built, breaks pre-commit `typecheck` hook**
- **Found during:** First commit attempt of Task 1.
- **Issue:** The lefthook `pre-commit` hook runs `pnpm -r typecheck`, which includes `packages/cli`. The CLI package imports `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary` whose `dist/` outputs and `.d.mts` declarations had not been built in this fresh worktree, so the CLI typecheck failed with TS2307 module-not-found errors. This is pre-existing scaffolding behaviour from Phase 1 (the CLI consumes built sibling packages, not source) — not introduced by this plan.
- **Fix:** Ran `pnpm -r --filter '!designspec' build` to populate `packages/{core,figma,mdx,style-dictionary}/dist/`. CLI typecheck then resolves the workspace imports.
- **Files modified:** None tracked (only `dist/` directories, which are `.gitignore`d).
- **Verification:** Re-ran the commit; lefthook pre-commit (lint-staged + typecheck) passed.
- **Committed in:** N/A (build artifacts are not tracked).

---

**Total deviations:** 3 auto-fixed (2 blocking environment setup, 1 lint-compliance autofix).
**Impact on plan:** No scope creep. All three deviations are environmental setup or mechanical lint compliance — none change the IR shape, doc-comment text, or export surface.

## Issues Encountered

- The pre-commit `lefthook prepare` script reports "core.hooksPath is set locally" inside the worktree. This is harmless in worktree mode (the main repo's hooks path is shared) and does not affect the commit hooks running on this branch. Not a deviation; flagged for orchestrator awareness.

## User Setup Required

None — no external service configuration introduced by this plan.

## Threat Flags

None — this plan introduces type declarations only; no new network endpoints, auth paths, file access patterns, or schema changes at trust boundaries.

## Known Stubs

None — `packages/core/src/index.ts` still exports the Phase 1 placeholder `__designspec_core_placeholder`. Plan 06 (public-surface barrel) replaces that placeholder with the real re-exports of every IR type, schema, helper, interface, and config artefact. The placeholder is expected to remain through Wave 2 and is not a regression introduced by this plan.

## Next Phase Readiness

- **Plan 04 (`packages/core/src/ir/schema.ts`)** can now hang Zod schemas off these types via `import type { Component, Ir, ... } from './types.ts'` and the `satisfies z.ZodType<T>` pattern.
- **Plan 03 (`packages/core/src/ir/helpers.ts`)** has all the type imports it needs (`Component`, `Ir`, `TokenVariable`).
- **Plan 06 (public surface barrel)** can re-export every type from this file via `export type { ... } from './types.ts'`.
- **Phase 5 MDX emitter (future):** the `Slot.nodeId` and `Ir.source.pulledAt` doc-comment contracts are now pinned in TypeScript source; Phase 5's emitter strip-list and snapshot tests can grep for the exact phrases.

## Self-Check

- File existence:
  - `packages/core/src/ir/types.ts` → FOUND
- Commit hashes:
  - `acf4600` (Task 1) → FOUND on branch `worktree-agent-a8870f3455564bf96`
- Verifications re-run after lefthook lint-staged ran on staged files:
  - `grep -c "^export " packages/core/src/ir/types.ts` = 10
  - `grep -cF 'Emitters MUST NOT serialize this field.' packages/core/src/ir/types.ts` = 1
  - `grep -cF 'Consumed by the change manifest only — emitters MUST strip it before writing.' packages/core/src/ir/types.ts` = 1
  - `! grep -E "^import\b" packages/core/src/ir/types.ts` exits 0 (zero imports)
  - `pnpm --filter @designspec/core typecheck` exits 0
  - `pnpm exec eslint packages/core/src/ir/types.ts` exits 0

## Self-Check: PASSED

---
*Phase: 02-core-ir-interfaces*
*Plan: 02*
*Completed: 2026-05-07*
