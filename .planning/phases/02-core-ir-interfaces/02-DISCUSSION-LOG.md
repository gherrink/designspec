# Phase 2: Core IR & interfaces - Discussion Log (Assumptions Mode)

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions captured in 02-CONTEXT.md — this log preserves the analysis.

**Date:** 2026-05-07
**Phase:** 02-core-ir-interfaces
**Mode:** assumptions
**Areas analyzed:** Validation library, Source-of-truth strategy, Internal file layout, Issue helpers + Logger, Config + ResolvedConfig, Public API surface + changeset

## Assumptions Presented

### A. Validation library
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Use Zod 4 (`^4.0.0`); declare as `peerDependencies` of `@designspec/core` (NOT `dependencies`); use `z.discriminatedUnion('kind', …)` for `Prop` and `TokenValue`; wrap `validateIr`/`validateConfig` to format error paths ourselves due to Zod 4 discriminated-union error regression | Likely | `docs/technical-spec.md` L92 names Zod; REQ-constraints requires schemas exported as semver-stable surface; `zod.dev/library-authors`; precedents drizzle-zod, tRPC, Astro PR #11576; Zod #5670 (error regression) |

### B. Source-of-truth strategy
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| TS types are canonical; Zod schemas hand-written and asserted via `satisfies z.ZodType<T>`; compile-time `Equals<z.infer<typeof IrSchema>, Ir>` test catches drift; schemas free of `z.transform`/`z.preprocess`/`z.coerce` | Confident | REQ-constraints; ADR-0007 (semver from v1); allthingstypescript / raulmelo guidance; `colinhacks/zod#3139` (satisfies + preprocess incompatibility) |

### C. Internal file layout
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Create `src/{ir,interfaces,config,pipeline}/`; defer `src/transforms/` to Phase 3; per-concept split (`types.ts`, `schema.ts`, `helpers.ts`); Phase 2 `pipeline/` ships only `types.ts` (Transform, TransformContext); concrete file map in D2-10 | Likely | `docs/technical-spec.md` L423–435 prescribes the layout; Phase 1 D1-05 (`verbatimModuleSyntax: true`) makes type/schema split mechanical |

### D. Issue helpers + Logger
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Helpers `warn/error/info` return `Omit<Issue, 'source'>`; `Logger` is sync with `debug/info/warn/error(message, meta?)`; ship `consoleLogger` reference impl | Likely | `docs/technical-spec.md` L312 (`report` signature is `Omit<Issue,'source'>`); ADR-0004 (pure sync transforms forbid async Logger); backlog B4 specifies console-backed reference |

### E. Config + ResolvedConfig
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Phase 2 ships both `Config` and `ResolvedConfig` as types; `validateConfig` returns `Config`; no `resolveConfig()` function in Phase 2 (filesystem concern → Phase 7 G2) | Confident | `docs/technical-spec.md` L311 (`TransformContext.config: ResolvedConfig`); backlog G2 places resolution in CLI; ADR-0007 keeps core zero-dep |

### F. Public API surface + changeset
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| `index.ts` exports types, named flat schemas, validators, helpers, Issue helpers, `consoleLogger`, `defineConfig`; one bundled changeset at phase end with `minor` bump → `0.1.0` | Likely | REQ-constraints (schemas exported); D1-14 fixed-versioning collapses per-plan changesets; `docs/examples/designspec.config.ts` L1 imports `defineConfig` from `'designspec'` (which re-exports from `core`) |

## Corrections Made

No corrections — user accepted all six assumptions verbatim ("Yes, proceed").

## External Research

Three topics flagged by `gsd-assumptions-analyzer` were resolved before presenting to the user:

- **Zod 4 vs Zod 3 (May 2026):** Zod 4 stabilized mid-2025 and is the actively maintained line. Caveat: `discriminatedUnion`'s default error messages regressed (issue #5670) — wrap to format errors ourselves. (Sources: `zod.dev/v4`, Zod #5024 / #5670.) Resolves D2-01 and D2-02 to **Likely**.
- **TS-types-as-SoT pattern with Zod cross-check:** `satisfies z.ZodType<T>` is the 2026 community-converged idiom; avoid codegen tools (`ts-to-zod`); avoid `z.ZodType<T>` direct annotation (loses inference). (Sources: `zod.dev/library-authors`, `allthingstypescript.dev`.) Resolves D2-04 to **Confident** and D2-03 to **Confident** (no transforms in schemas).
- **`zod` as `dependencies` vs `peerDependencies`:** Zod's library-author docs are unambiguous — schemas in the public API → `peerDependencies` (non-optional). Precedents: drizzle-zod, tRPC, Astro PR #11576. (Sources: `zod.dev/library-authors`, drizzle-zod package.json, Speakeasy blog.) Overrode the analyzer's initial `dependencies` recommendation; D2-01 updated to peerDeps.
