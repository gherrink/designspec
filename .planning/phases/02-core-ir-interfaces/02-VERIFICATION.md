---
phase: 02
status: passed
verified_at: 2026-05-07
must_haves_total: 4
must_haves_verified: 4
---

# Phase 02: Core IR & Interfaces — Verification Report

**Phase Goal:** `@designspec/core` exposes the Intermediate Representation, the adapter/emitter contracts, the Issue/Logger types, and the config surface — everything downstream packages need to compile against.

**Verified:** 2026-05-07
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (= Phase 2 Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Token IR + Component IR exported as TypeScript types AND validated at runtime by `validateIr` (Zod-backed) | VERIFIED | All 10 IR types declared in `src/ir/types.ts` (lines 17–132); all 10 Zod schemas in `src/ir/schema.ts` paired via `satisfies z.ZodType<T>` (Pattern 1) and forward-reference cycle (`ComponentSchema` ↔ `VariantMatrixSchema` via `get variants()` getter, Pattern 2); `validateIr` in `src/ir/validate.ts` throws plain `Error` with `z.prettifyError`-formatted diagnostics; tests at `tests/ir/validate.test.ts` (8 cases) pass; compile-time drift detection via `Equals<z.infer<typeof XxxSchema>, T> = true` for all 10 roots in `tests/types/ir-types.test.ts`. Built dist `dist/index.d.mts` exposes every IR `interface`/`type` and every `*Schema` declaration. |
| 2 | `SourceAdapter`, `Emitter`, `Logger`, `Issue`, `IssueLocation` exported per CON-source-emitter-interfaces and CON-issue-shape; surface committed under semver from v1 (ADR-0007) | VERIFIED | `SourceAdapter` + `SourceContext` in `src/interfaces/adapter.ts`; `Emitter` + `EmitContext` + `EmitResult` in `src/interfaces/emitter.ts`; `Issue` + `IssueLocation` + helpers `warn`/`error`/`info` in `src/interfaces/issue.ts`; `Logger` + reference impl `consoleLogger` in `src/interfaces/logger.ts`; cross-subsystem identity test (`tests/interfaces/issue.test.ts:25-39`) compile-asserts `Issue` flows through `EmitResult.issues[number]` and `Omit<Issue,'source'>` flows through `TransformContext.report`. The Phase 2 changeset at `.changeset/phase-2-core-ir-interfaces.md` queues the 0.0.0 → 0.1.0 minor bump that locks this surface under semver. |
| 3 | `defineConfig` (identity helper) + `Config`/`ResolvedConfig` types + Zod-backed `validateConfig` exported | VERIFIED | `defineConfig` at `src/config/defineConfig.ts` is a one-liner identity helper (`return config`); `Config` + `ResolvedConfig` interfaces at `src/config/types.ts`; `ConfigSchema` at `src/config/schema.ts` uses `z.custom<T>(predicate)` for the function-valued `pull`/`emit`/`Transform` fields (Zod 4.x escape hatch since `z.function()` deprecated); `validateConfig` at `src/config/validate.ts` throws plain `Error` with `z.prettifyError` output; tests pass at `tests/config/defineConfig.test.ts` (3 cases) and `tests/config/validate.test.ts` (8 cases); compile-time drift assertion `Equals<z.infer<typeof ConfigSchema>, Config> = true` in `tests/types/config-types.test.ts`. Live runtime check (Node REPL against built `dist/index.cjs`) confirms `defineConfig(cfg) === cfg` (referential identity). |
| 4 | IR helpers `findComponent`, `findToken`, `mapComponents`, `mapTokens` exported and unit-tested against fixtures | VERIFIED | All four helpers implemented in `src/ir/helpers.ts` (56 lines, fully typed); exported via `src/ir/index.ts` and the top-level barrel `src/index.ts` (lines 50–66); 13-case test file `tests/ir/helpers.test.ts` covers happy path, no-match → `undefined`, empty IR, and the Pattern 5 immutability invariant (`mapComponents` preserves `result.tokens === ir.tokens` referential equality on the unchanged branch and vice versa for `mapTokens`); fixtures `empty-ir.ts`, `single-button.ts`, `multi-mode-tokens.ts` exist as required by D2-26. |

**Score:** 4/4 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `packages/core/src/ir/types.ts` | 10 IR types (Ir + 9 sub-types) | VERIFIED | All 10 declared, zero runtime imports (D2-08 invariant); 132 lines |
| `packages/core/src/ir/schema.ts` | 10 Zod schemas paired with types | VERIFIED | All 10 schemas; `ComponentSchema`/`VariantMatrixSchema` use Pattern 2 forward-reference (getter); rest use Pattern 1 postfix `satisfies` |
| `packages/core/src/ir/validate.ts` | `validateIr` throwing `Error` with prettified message | VERIFIED | `Invalid IR:` prefix, `z.prettifyError` output; tested with 8 cases |
| `packages/core/src/ir/helpers.ts` | 4 helpers, immutable, referential-equality on unchanged branch | VERIFIED | `findComponent`, `findToken`, `mapComponents`, `mapTokens`; immutability tested |
| `packages/core/src/ir/index.ts` | IR sub-barrel, type/runtime split per Pitfall 6 | VERIFIED | 38 lines; `export type {...}` separated from `export {...}` |
| `packages/core/src/interfaces/adapter.ts` | `SourceAdapter` + `SourceContext` | VERIFIED | Both interfaces present |
| `packages/core/src/interfaces/emitter.ts` | `Emitter` + `EmitContext` + `EmitResult` | VERIFIED | All three present |
| `packages/core/src/interfaces/issue.ts` | `Issue`, `IssueLocation`, `warn`/`error`/`info` helpers | VERIFIED | All present; helpers omit `source` field (Phase 3 runner stamps it) |
| `packages/core/src/interfaces/logger.ts` | `Logger` + `consoleLogger` reference impl | VERIFIED | 4 severity methods; meta forwarding tested with 6 cases |
| `packages/core/src/interfaces/index.ts` | Interfaces sub-barrel | VERIFIED | Type/runtime split |
| `packages/core/src/config/types.ts` | `Config`, `ResolvedConfig` | VERIFIED | `ResolvedConfig extends Config` with documented absolute-path invariant (D2-15) |
| `packages/core/src/config/schema.ts` | `ConfigSchema` (structural validation only, no transforms/coerce) | VERIFIED | Uses `z.custom<T>` for function values per RESEARCH.md guidance |
| `packages/core/src/config/validate.ts` | `validateConfig` returning `Config` (NOT `ResolvedConfig`) | VERIFIED | `Invalid Config:` prefix; resolve step deferred to Phase 7 G2 per D2-16 |
| `packages/core/src/config/defineConfig.ts` | Identity helper, no validation/resolution/defaults | VERIFIED | `return config` one-liner; identity verified at runtime |
| `packages/core/src/config/index.ts` | Config sub-barrel | VERIFIED | Type/runtime split |
| `packages/core/src/pipeline/types.ts` | `Transform`, `TransformContext` types only (runner is Phase 3) | VERIFIED | Pure synchronous `(ir, ctx) => Ir` typed; runner explicitly deferred per D2-18 |
| `packages/core/src/index.ts` | Top-level public-surface barrel (D2-21 flat re-export) | VERIFIED | 22 runtime names + 22 type names re-exported flat with mixed-extension specifiers (`.ts` for types, `.js` for runtime) |
| `.changeset/phase-2-core-ir-interfaces.md` | Bundled minor changeset for fixed-versioning bump | VERIFIED | All five packages listed; `pnpm changeset status` confirms minor bump |
| `packages/core/package.json` | `zod ^4.4.0` in `peerDependencies` + `devDependencies` | VERIFIED | Both fields present (lines 31–36) |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|----|--------|---------|
| `src/index.ts` | `src/ir/index.ts` | `export {...} from './ir/index.js'` + `export type {...} from './ir/index.ts'` | WIRED | 22 runtime names re-exported through the top-level barrel; verified by `tests/public-surface.test.ts` iterating an `as const` name list with `toHaveLength(22)` count guard |
| `src/ir/schema.ts` | `src/ir/types.ts` | `import type {...} from './types.js'` + `satisfies z.ZodType<T>` | WIRED | Compile-time drift detection in `tests/types/ir-types.test.ts` asserts `Equals<z.infer<typeof XxxSchema>, T> = true` for all 10 roots — a TS2322 error fires on any drift |
| `src/ir/validate.ts` | `src/ir/schema.ts` | `import { IrSchema } from './schema.js'` + `IrSchema.safeParse` | WIRED | Throws plain `Error` (not `ZodError`) with `z.prettifyError` output per D2-02 |
| `src/config/schema.ts` | `src/config/types.ts` | `satisfies z.ZodType<Config>` | WIRED | Compile-time drift assertion in `tests/types/config-types.test.ts` |
| `src/config/validate.ts` | `src/config/schema.ts` | `import { ConfigSchema } from './schema.js'` | WIRED | Same plain-`Error` + prettifyError pattern as `validateIr` |
| Top-level barrel | Built `dist/index.d.mts` | `tsup` rolling up sub-barrels | WIRED | `grep -E "^(export|interface|type|declare)" dist/index.d.mts` shows every public name; final `export {...}` re-exports 47 names; Pitfall 3 (incomplete dts rollup) negative |
| Built dist | Runtime consumers | `dist/index.cjs` + `dist/index.mjs` | WIRED | Live Node REPL test confirmed all 22 expected runtime names defined; `defineConfig(cfg) === cfg`; `validateIr({})` throws `Invalid IR:`-prefixed Error |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Full vitest suite green | `pnpm test` | 13 files, 81 cases, 81 passing, 285ms | PASS |
| All 5 packages typecheck clean | `pnpm typecheck` | core, figma, mdx, style-dictionary, cli — all exit 0 | PASS |
| Workspace lint clean | `pnpm lint` | "ESLint: No issues found" | PASS |
| Core package builds dual-format | `pnpm --filter @designspec/core build` | `dist/index.{mjs,cjs,d.mts,d.cts}` produced; tsup ESM 5.91 KB / CJS 8.85 KB / dts 21 KB | PASS |
| Changeset queued correctly | `pnpm changeset status` | All 5 fixed-versioning siblings bump at minor | PASS |
| Built dist exposes all 22 runtime names | `node -e "require('./dist/index.cjs')…"` | "Total expected: 22 / Missing: NONE" | PASS |
| `defineConfig` is identity (referential equality) | `node -e "core.defineConfig(cfg) === cfg"` | true | PASS |
| `validateIr({})` throws `Error` with `Invalid IR:` prefix | `node -e "core.validateIr({})"` | `Error: Invalid IR:\n…` (matches D2-02) | PASS |
| `warn('hello')` returns `{severity:'warn',message:'hello'}` (no `source`) | `node -e "core.warn('hello')"` | `{"severity":"warn","message":"hello"}` | PASS |
| `validateIr` round-trips a recursive Component with VariantMatrix.entries | Inline Node REPL with full fixture | Stable-stringify equal; `variants.entries['tone=s'].description` preserved | PASS |

### Requirements Coverage

| Requirement | Source Plans | Description | Status | Evidence |
|-------------|--------------|-------------|--------|----------|
| REQ-typescript-config | 02-03, 02-05, 02-06, 02-07 | TypeScript-based config (`designspec.config.ts`); type-safe via exported types; `defineConfig` for type inference | SATISFIED | `Config` + `ResolvedConfig` types exported; `defineConfig` exported (identity helper); `ConfigSchema` + `validateConfig` exported. Tested at `tests/config/defineConfig.test.ts` and `tests/config/validate.test.ts`. Drift assertion in `tests/types/config-types.test.ts`. |
| REQ-constraints (IR clause) | 02-01, 02-02, 02-04, 02-06, 02-07 | "IR schema and MDX schema must be defined in TypeScript and exported, so users can build tooling on top" — IR portion | SATISFIED | All 10 IR types defined in TypeScript at `src/ir/types.ts`; all 10 schemas + `validateIr` runtime validator exported through the top-level barrel; verified in `dist/index.d.mts`. MDX schema export remains future work for Phase 5 (MDX emitter), as the phase goal explicitly notes "the MDX schema export lands in Phase 5". |

No orphaned requirements. Both REQ-typescript-config and REQ-constraints (IR clause only — MDX clause is Phase 5) are explicitly listed in the Phase 2 ROADMAP entry and confirmed satisfied.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (none) | — | No TODO/FIXME/HACK/PLACEHOLDER tokens, no empty `return null` rendering paths, no orphaned exports | — | Phase 1 placeholder export `__designspec_core_placeholder` confirmed deleted from `src/index.ts` and the corresponding `tests/smoke.test.ts` confirmed removed (verified by grep). The single `eslint-disable-next-line ts/no-use-before-define` in `src/ir/schema.ts` is the intentional Pattern 2 forward-reference cycle for `Component` ↔ `VariantMatrix` documented inline (RESEARCH.md Pattern 2 / Pitfall 1) and is required for the schema to compile. |

### Human Verification Required

None for the four success criteria. The only manual gate flagged in `02-VALIDATION.md` is **`defineConfig` IDE auto-complete UX** in user `designspec.config.ts` files — this is a DX assertion that requires a published `@designspec/core` package and an example consumer repo, neither of which exists at Phase 2 close. VALIDATION.md and Plan 02-07 SUMMARY both explicitly defer this to **Phase 8 (worked example)**, where the `examples/basic` setup will exercise the type-inference behaviour against the published v0.1 surface. This is intentional deferral, not a Phase 2 gap.

### Gaps Summary

None. Every Phase 2 success criterion (#1 through #4) is observable in the codebase:

- **Criterion #1** (IR + `validateIr`): All 10 IR types ship as TypeScript declarations in `src/ir/types.ts` with paired Zod schemas and a `validateIr` validator that throws plain `Error` with `z.prettifyError` diagnostics. Compile-time drift between schema and type is asserted via `Equals<z.infer<typeof Schema>, T> = true` for every root.
- **Criterion #2** (semver-committed contracts): All 4 contracts (`SourceAdapter`, `Emitter`, `Logger`, `Issue` + `IssueLocation`) are exported, cross-subsystem-identity tested, and locked into the v0.1 release via the bundled changeset.
- **Criterion #3** (config surface): `defineConfig` is a one-liner identity helper (verified in built dist via `=== cfg`); `Config`/`ResolvedConfig` types are exported; `ConfigSchema` + `validateConfig` provide Zod-backed runtime validation that returns the user-written `Config` (not `ResolvedConfig`, per D2-16 — Phase 7 G2 owns the resolve step).
- **Criterion #4** (IR helpers): All 4 helpers ship with 13 unit-test cases that cover happy path, missing-match, empty IR, and the Pattern 5 immutability invariant (referential equality on the unchanged branch).

All workspace gates green: `pnpm test` (81/81), `pnpm typecheck` (5/5 packages), `pnpm lint` (0 issues), `pnpm --filter @designspec/core build` (4 dual-format artefacts), `pnpm changeset status` (5 packages queued for minor bump). The `Transform`/`TransformContext` types ship as type-only per Phase 2 plan; the runner lands in Phase 3 as scoped — this is correct phase boundary, not a gap.

---

*Verified: 2026-05-07*
*Verifier: Claude (gsd-verifier)*
