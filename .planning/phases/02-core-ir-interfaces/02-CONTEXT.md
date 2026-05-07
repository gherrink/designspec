# Phase 2: Core IR & interfaces - Context

**Gathered:** 2026-05-07 (assumptions mode)
**Status:** Ready for planning

<domain>
## Phase Boundary

Fill `@designspec/core` with the entire surface that downstream packages compile against:

- The full IR (Token IR + Component IR) as TypeScript types AND Zod schemas, with a `validateIr` runtime validator.
- The four public interfaces — `SourceAdapter`, `Emitter`, `Logger`, `Issue` (+ `IssueLocation`) — committed under semver from v1 (ADR-0007).
- The config surface — `Config`, `ResolvedConfig`, `defineConfig`, `validateConfig` — wired so user `designspec.config.ts` files type-check.
- The `Transform` and `TransformContext` *types* (skeleton only — Phase 3 ships the runner and built-in transforms).
- IR helpers (`findComponent`, `findToken`, `mapComponents`, `mapTokens`) used by built-in transforms and exposed to custom-transform authors.
- Issue convenience helpers (`warn`, `error`, `info`) and a console-backed `Logger` reference implementation.

After Phase 2, every later phase (3 → 7) compiles against frozen public APIs in `@designspec/core`.

Out of scope for this phase:
- The pipeline runner (`runPipeline`) — Phase 3.
- The four built-in transforms (`filter`, `rename`, `groupVariants`, `annotate`) — Phase 3.
- A `resolveConfig()` function that interpolates env vars / resolves paths — Phase 7's CLI config-loader (G2).
- Any Figma adapter, MDX emitter, SD emitter logic, or CLI commands — Phases 4–7.
- The MDX schema export itself — Phase 5 (REQ-constraints clause about exporting the MDX schema lands there).
</domain>

<decisions>
## Implementation Decisions

### Validation library (B2 + B5)

- **D2-01:** Use **Zod 4** (`^4.0.0`). Declare it as a `peerDependencies` entry of `@designspec/core` (plus `devDependencies` for local dev). NOT `dependencies`. Zod's official library-author guidance and precedents (drizzle-zod, tRPC, Astro PR #11576) require peerDeps when schemas cross the public API surface — duplicate-instance bugs break `instanceof` checks and Standard Schema interop. Adapter packages (`figma`, `mdx`, `style-dictionary`) that consume schemas should also list `zod` under their own peerDeps.
- **D2-02:** Use `z.discriminatedUnion('kind', [...])` for `Prop` (boolean | text | instanceSwap) and `TokenValue` (literal | alias) — both already carry `kind` literal discriminators in the technical-spec. **Wrap `validateIr` and `validateConfig` to format error paths ourselves** rather than relying on Zod 4's defaults; Zod 4 regressed `discriminatedUnion`'s error messages vs Zod 3 (zod#5670) — emitted errors are now generic `invalid_union` without a discriminator hint, which would undermine the "path-and-message error" acceptance criterion (backlog B2/B5).
- **D2-03:** Schemas MUST stay free of `z.transform`, `z.preprocess`, and `z.coerce`. The `satisfies z.ZodType<T>` pattern (D2-04) breaks under input/output type asymmetry. Any normalization belongs in transforms (Phase 3) or adapter normalizers (Phase 4), not the schema layer.

### Source-of-truth strategy (B1 + B2)

- **D2-04:** TypeScript types are the canonical exported surface. Zod schemas are hand-written and asserted via:
  ```ts
  export const IrSchema = z.object({ /* ... */ }) satisfies z.ZodType<Ir>;
  ```
  Each top-level IR type (`Ir`, `TokenCollection`, `TokenMode`, `TokenVariable`, `TokenValue`, `Component`, `Prop`, `Slot`, `TokenReference`, `VariantMatrix`) gets its own named schema with the same `satisfies` cross-check.
- **D2-05:** Add a compile-time drift test (e.g. `tests/types/ir-types.test-d.ts` or a `.ts` file under `tests/` that uses an `Equals<A, B>` helper) that asserts `Equals<z.infer<typeof IrSchema>, Ir>` for each IR root. Same for `Config`. Drift between the TS type and the schema becomes a typecheck failure, not a runtime surprise. Reference helper:
  ```ts
  type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
  ```
- **D2-06:** Do NOT export schemas under a sub-namespace (`schemas.ir.IrSchema`); export them flat (`IrSchema`, `ComponentSchema`, `ConfigSchema`, etc.). Flat exports tree-shake reliably and match the conventions of drizzle-zod and similar Zod-extension packages.

### Internal file layout (under `packages/core/src/`)

- **D2-07:** Create four directories now: `src/ir/`, `src/interfaces/`, `src/config/`, `src/pipeline/`. Defer `src/transforms/` to Phase 3 (no occupants in Phase 2).
- **D2-08:** Per concept, split files: `types.ts` (TS only, zero runtime imports), `schema.ts` (Zod schemas + the `satisfies` cross-checks), `helpers.ts` (functions where applicable), and a barrel `index.ts`. This keeps Phase 1's `verbatimModuleSyntax: true` (D1-05) clean for type-only consumers — `import type { Ir } from '@designspec/core'` should not pull Zod's compiler graph.
- **D2-09:** Phase 2's `src/pipeline/` ships ONLY `types.ts` containing the `Transform` and `TransformContext` type definitions (since `Config.pipeline: Transform[]` references them). The pipeline runner (`runPipeline`) and the per-transform `report` implementation move into `src/pipeline/runner.ts` in Phase 3 — no file moves required.
- **D2-10:** Concrete file map for Phase 2 (every file Phase 2 creates):
  ```
  packages/core/src/
  ├── ir/
  │   ├── types.ts        # Ir, TokenCollection, TokenMode, TokenVariable, TokenValue, Component, Prop, Slot, TokenReference, VariantMatrix
  │   ├── schema.ts       # Zod schemas + satisfies cross-checks
  │   ├── helpers.ts      # findComponent, findToken, mapComponents, mapTokens
  │   ├── validate.ts     # validateIr (wraps schema with custom error formatter)
  │   └── index.ts        # barrel
  ├── interfaces/
  │   ├── adapter.ts      # SourceAdapter, SourceContext
  │   ├── emitter.ts      # Emitter, EmitContext, EmitResult
  │   ├── logger.ts       # Logger interface + consoleLogger reference impl
  │   ├── issue.ts        # Issue, IssueLocation + warn/error/info helpers
  │   └── index.ts        # barrel
  ├── config/
  │   ├── types.ts        # Config, ResolvedConfig
  │   ├── schema.ts       # ConfigSchema + satisfies cross-check
  │   ├── defineConfig.ts # defineConfig identity helper
  │   ├── validate.ts     # validateConfig (wraps schema with custom error formatter)
  │   └── index.ts        # barrel
  ├── pipeline/
  │   ├── types.ts        # Transform, TransformContext (types only — runner is Phase 3)
  │   └── index.ts        # barrel (re-exports types)
  └── index.ts            # public surface: re-exports the four barrels
  ```

### Issue helpers and Logger (B4)

- **D2-11:** Issue convenience helpers `warn(message, location?)`, `error(message, location?)`, `info(message, location?)` each return `Omit<Issue, 'source'>` — designed to feed `ctx.report(...)` directly (where the runner stamps `source: 'transform'`). The `EmitResult.issues[]` and `validate` paths use the helpers + supply their own `source` separately. Live in `src/interfaces/issue.ts` alongside the `Issue`/`IssueLocation` types.
- **D2-12:** `Logger` is a **synchronous** interface with four methods: `debug | info | warn | error`, each signature `(message: string, meta?: Record<string, unknown>) => void`. Sync because ADR-0004 mandates pure synchronous transforms — an async Logger would force transforms to swallow or `.then` the result. The `meta` argument lets adapters surface structured context (fileId, version, retry count) without packing it into the message string.
- **D2-13:** Ship a `consoleLogger` reference implementation in `src/interfaces/logger.ts`. It maps to `console.debug/info/warn/error`; when called with a `meta` object, it appends a JSON-stringified second argument so structured fields land in stdout/stderr. No formatting libraries (chalk, picocolors) — this is the *minimal* reference implementation; the CLI's `chalk`/`ora` lives in Phase 7 G7.

### Config and ResolvedConfig (B5)

- **D2-14:** Phase 2 ships `Config` (what users write) AND `ResolvedConfig` (what `TransformContext.config` references) as TypeScript types. **No `resolveConfig()` function in Phase 2.** Path-resolution + env-interpolation belong in Phase 7's CLI config-loader (G2), since they're filesystem-runtime concerns that would pollute `core`'s zero-internal-dep boundary (ADR-0007).
- **D2-15:** `ResolvedConfig extends Config` with the additional invariant that all string paths are absolute (e.g. `outDir: string` in `Config` becomes "absolute path" in `ResolvedConfig`'s contract — same TS structure, different documented invariant). Phase 2 documents this distinction in the type's TSDoc comment; Phase 7 enforces it at runtime.
- **D2-16:** `validateConfig(input): Config` returns the user-written shape; it does NOT return `ResolvedConfig`. The CLI's loader pipeline is: `validateConfig(rawInput) → resolveConfig(validated, configFilePath) → ResolvedConfig`. The middle step is Phase 7.
- **D2-17:** `defineConfig(c: Config): Config` is a pure identity function for type-inference at the call site. Lives in `src/config/defineConfig.ts`. Re-exported from `designspec` (CLI) at Phase 7 G1 — Phase 2 only ships the implementation in `@designspec/core`.

### Pipeline types (B5 + C1 prep)

- **D2-18:** `Transform = (ir: Ir, ctx: TransformContext) => Ir` (pure synchronous, per ADR-0004 / CON-transform-contract). `TransformContext` is `{ config: ResolvedConfig; report: (issue: Omit<Issue, 'source'>) => void; log: Logger }`. Both are types only in Phase 2 — no implementation. Phase 3 C1 wires `runPipeline(ir, transforms, ctx)` and the actual `report` closure that stamps `source: 'transform'`.

### IR helpers (B3)

- **D2-19:** Helpers in `src/ir/helpers.ts`:
  - `findComponent(ir: Ir, predicate: (c: Component) => boolean): Component | undefined`
  - `findToken(ir: Ir, predicate: (t: TokenVariable) => boolean): TokenVariable | undefined` — searches across all collections.
  - `mapComponents(ir: Ir, fn: (c: Component) => Component): Ir` — returns a new IR (immutable update) with components mapped; tokens untouched.
  - `mapTokens(ir: Ir, fn: (t: TokenVariable) => TokenVariable): Ir` — same shape, applied across collections, preserving collection/mode structure.
- **D2-20:** Helpers are immutable (return new IR or new entity); no in-place mutation. Necessary because Phase 3 transforms compose by re-running helpers — mutation would break "pure synchronous `(ir, ctx) => ir`" contract.

### Public API surface (`src/index.ts`)

- **D2-21:** Top-level `index.ts` re-exports the public surface (flat, no namespacing):
  - **IR types:** `Ir`, `TokenCollection`, `TokenMode`, `TokenVariable`, `TokenValue`, `Component`, `Prop`, `Slot`, `TokenReference`, `VariantMatrix`.
  - **IR schemas (named):** `IrSchema`, `TokenCollectionSchema`, `TokenModeSchema`, `TokenVariableSchema`, `TokenValueSchema`, `ComponentSchema`, `PropSchema`, `SlotSchema`, `TokenReferenceSchema`, `VariantMatrixSchema`.
  - **IR validators + helpers:** `validateIr`, `findComponent`, `findToken`, `mapComponents`, `mapTokens`.
  - **Interfaces:** `SourceAdapter`, `SourceContext`, `Emitter`, `EmitContext`, `EmitResult`, `Logger`, `Issue`, `IssueLocation`.
  - **Issue helpers + Logger ref:** `warn`, `error`, `info`, `consoleLogger`.
  - **Config:** `Config`, `ResolvedConfig`, `ConfigSchema`, `validateConfig`, `defineConfig`.
  - **Pipeline types:** `Transform`, `TransformContext`.
- **D2-22:** No `transforms` namespace export from `@designspec/core` in Phase 2 (the four built-ins are Phase 3 — Phase 3 will add `transforms.filter`, `transforms.rename`, `transforms.groupVariants`, `transforms.annotate` and re-export them). Phase 2 leaves the namespace name reserved.

### Determinism + IR invariants Phase 2 enforces

- **D2-23:** `Slot.nodeId` is `optional` in the IR type (matches technical-spec line 169) and is REQUIRED to remain in the IR through the pipeline. Phase 2's MDX schema is not yet shipped, but the doc-comment on `Slot.nodeId` MUST state explicitly: *"Emitters MUST NOT serialize this field."* Phase 5 enforces this in the MDX emitter.
- **D2-24:** `source.pulledAt` is REQUIRED in the `Ir.source` type (matches technical-spec line 102). The doc-comment MUST state: *"Consumed by the change manifest only — emitters MUST strip it before writing."* This contract is documented in Phase 2 even though enforcement is Phase 5/7.

### Tests + fixtures

- **D2-25:** Tests live under `packages/core/tests/` (not co-located with source — matches Phase 1 D1-08 layout where `vitest.config.ts` already exists). Subdirectories: `tests/ir/`, `tests/interfaces/`, `tests/config/`, `tests/types/` (compile-time drift checks).
- **D2-26:** Fixtures live under `packages/core/tests/fixtures/`. Hand-written TypeScript objects (typed against the IR), NOT raw JSON — this lets the TS compiler catch fixture drift when the IR shape evolves. Shared between Phase 2 (helpers + validators) and Phase 3 (transforms) — so fixtures should be designed for reuse, not single-test-file scope. Minimum fixtures Phase 2 ships:
  - `tests/fixtures/empty-ir.ts` — minimal valid IR (no tokens, no components).
  - `tests/fixtures/single-button.ts` — one component with variants, props, slots, and token references.
  - `tests/fixtures/multi-mode-tokens.ts` — token collection with light/dark modes and an alias.
  - `tests/fixtures/invalid-ir.ts` — deliberately broken IRs for `validateIr` negative tests (one per major schema branch).
- **D2-27:** Each public function/type in Phase 2 lands at least one fixture-based unit test (counts toward v1 acceptance criterion #7). Coverage is qualitative — no percentage gate per Phase 1 D1-09.

### Changeset + version bump

- **D2-28:** Phase 2 ships **one bundled changeset** at the end of the phase, written by the planner/executor. Bump type: **`minor`** (Phase 1 left versions at `0.0.0`; first real public surface justifies `0.1.0`). Under fixed-versioning (D1-14), all five packages bump together to `0.1.0` even though only `@designspec/core` actually changed — this is correct per ADR-0007 synchronized releases.
- **D2-29:** The changeset's narrative is one paragraph summarizing "Phase 2: Core IR and interfaces" — IR types + schemas, four contract interfaces, `defineConfig` and config validation, IR helpers, Issue helpers, console Logger. Per-atomic-plan changesets are NOT needed (fixed-versioning collapses them anyway, and one paragraph is more readable than five fragments).

### Folded Todos

None — no pending todos matched Phase 2 scope.

### Claude's Discretion

- Exact patch versions of `zod` (locked major: 4): planner picks current latest patch within `^4.0.0` at planning time.
- Whether `consoleLogger` writes meta as `console.X(message, meta)` (two-arg, browser-compatible) or as `console.X(\`${message} ${JSON.stringify(meta)}\`)` (single-arg, log-aggregator-friendly): planner picks; default to two-arg form (Node `util.inspect`-friendly).
- The exact name of the `Equals<A, B>` type-test helper: planner picks (`Equals`, `Expect`, `IsExact` — all idiomatic). Lives in `tests/types/equals.ts` so it can be reused by other compile-time tests.
- Whether to add a `tsd` or `vitest`'s built-in `expectTypeOf` for the compile-time drift check: planner picks; default to `expectTypeOf` (no extra devDep — vitest already on the workspace per D1-08).
- Whether `ResolvedConfig` is a type alias of `Config` with intersected absolute-path branding (e.g. `type AbsPath = string & { __brand: 'absPath' }`) or just a structural copy with documented invariant: planner picks; default to structural-copy + TSDoc invariant (less ceremony, no brand boilerplate).
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `docs/technical-spec.md` — **IR shape (lines 92–182)**, **Source/Emitter/Logger/Issue interfaces (lines 35–80, 393–410)**, **`Component.notes` vs `ctx.report` distinction (lines 186–193)**, **stability rules (lines 297–301)**, **Project Structure (lines 423–435)** for the `src/{ir,interfaces,config,pipeline}/` layout, **Resolved Technical Questions (lines 549–557)** — especially #1 (slots), #3 (variant union + notes), #5 (`Slot.nodeId`).
- `docs/backlog.md` — **Epic B (lines 88–130)**: B1 (IR types), B2 (Zod schemas + `validateIr`), B3 (IR helpers), B4 (`SourceAdapter`/`Emitter`/`Logger`/`Issue` + helpers), B5 (`Config`/`defineConfig`/`validateConfig`). **C1 acceptance (lines 138–143)** — establishes that `Transform`/`TransformContext` types ship in Phase 2 even though the runner is Phase 3.
- `docs/adr/0004-functional-pipeline.md` — Confirms transforms are pure synchronous `(ir, ctx) => ir`; rules out async Logger.
- `docs/adr/0005-typescript-config.md` — Confirms `defineConfig` is identity for type inference, TypeScript-only config.
- `docs/adr/0007-multi-package-architecture.md` — `SourceAdapter`/`Emitter` semver from v1; `core` has zero internal deps; synchronized fixed-versioning means one phase = one bumped version across all five packages.
- `docs/examples/designspec.config.ts` — How users invoke `defineConfig` and import `transforms` from `'designspec'` (which re-exports from `core`).
- `.planning/PROJECT.md` — Constraints section (lines 70–84) for tech-stack lockings; `<decisions>` block for the seven LOCKED ADR decisions (D-01 through D-07).
- `.planning/REQUIREMENTS.md` — REQ-typescript-config and REQ-constraints (the part that mandates "IR schema must be defined in TypeScript and exported, so users can build tooling on top").
- `.planning/ROADMAP.md` — Phase 2 entry (lines 37–46) for the goal statement and four success criteria.
- `.planning/phases/01-repo-scaffolding/01-CONTEXT.md` — D1-05 (tsconfig with `verbatimModuleSyntax: true`), D1-07 (tsup `outExtension` callback for dual `.d.mts`/`.d.cts`), D1-08 (vitest `projects` field), D1-14 (changesets `fixed` mode).
- `.planning/intel/SYNTHESIS.md`, `.planning/intel/decisions.md`, `.planning/intel/constraints.md` — Pre-roadmap synthesis cross-references; consult if a contradiction with technical-spec arises.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

Phase 1 shipped a complete monorepo skeleton; Phase 2 fills `packages/core/`. Reusable Phase 1 wiring:

- **Build:** `packages/core/tsup.config.ts` already produces dual ESM/CJS + `.d.mts`/`.d.cts` via the locked `outExtension` callback (D1-07). Adding entrypoints to `entry: ['src/index.ts']` is the only build-config change needed if Phase 2 ever splits the entry.
- **Typecheck:** `packages/core/tsconfig.json` extends `tsconfig.base.json` with `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`. The latter forces `import type { ... }` for type-only imports — relevant when consumers split types from schemas (D2-08).
- **Tests:** `packages/core/vitest.config.ts` exists (per D1-08 root `projects` config). `packages/core/tests/smoke.test.ts` is the only existing test — Phase 2 expands `tests/` into the four-subdirectory layout (D2-25).
- **Package metadata:** `packages/core/package.json` has `engines.node: ">=22"`, types-first `exports`, `sideEffects: false`. Phase 2 adds `peerDependencies: { zod: "^4.0.0" }` and `devDependencies: { zod: "^4.0.0" }` (D2-01).
- **Greenfield source:** `packages/core/src/index.ts` is a single placeholder export (`__designspec_core_placeholder`). Phase 2 deletes the placeholder and replaces it with the real public-surface barrel.

### Established Patterns

These Phase 1 patterns constrain Phase 2:

- **`verbatimModuleSyntax: true`** — every type-only import must use `import type`. Splitting `types.ts` from `schema.ts` (D2-08) keeps this mechanical.
- **No top-level `types` field in package.json** (Phase 1 D1-12) — modern resolvers read `exports.*.types`. Phase 2 keeps the existing `exports` block in `packages/core/package.json` unchanged (it already points at `dist/index.d.mts` / `dist/index.d.cts`, both of which tsup will produce from the new `src/index.ts`).
- **Synchronized fixed-versioning (D1-14)** — Phase 2's bundled changeset (D2-28) bumps all five packages to `0.1.0` even though only core changed. The figma/mdx/sd/cli `dist/index.mjs` files don't change behaviorally; their version field bumps.
- **Foundational tsup pattern (D1-07)** — every package shares the same `tsup.config.ts` shape. If Phase 2 adds a sub-entry (e.g. only-types entrypoint), use the established shape.

### Integration Points

- **Phase 3 (`@designspec/core/pipeline/runner.ts`)** picks up the `Transform`/`TransformContext` types from `src/pipeline/types.ts` — runner adds the closure that stamps `source: 'transform'` on issues.
- **Phase 3 (`@designspec/core/transforms/`)** creates a new directory whose four built-ins use the IR helpers from `src/ir/helpers.ts` (D2-19). They re-export under a `transforms` namespace (per `docs/examples/designspec.config.ts` line 1 — `import { defineConfig, transforms } from 'designspec'`).
- **Phase 4 (`@designspec/figma`)** declares `@designspec/core: workspace:*` (already in place per Phase 1 D1-04) AND `zod` under `peerDependencies` (per D2-01). Imports IR types and `validateIr`; constructs IRs against `ComponentSchema`/`TokenCollectionSchema`.
- **Phase 5 (`@designspec/mdx`)** imports `Component`, `Slot`, `TokenReference`, `Ir` types AND the contract that `Slot.nodeId` and `source.pulledAt` MUST NOT reach output (D2-23, D2-24).
- **Phase 6 (`@designspec/style-dictionary`)** imports `TokenCollection`, `TokenVariable`, `TokenValue` types and ignores the component side of the IR.
- **Phase 7 (`designspec` CLI G1/G2)** re-exports `defineConfig`, `transforms`, public types from core; G2's config-loader is where `resolveConfig()` lives — Phase 2 deliberately leaves that gap (D2-14 through D2-16).
</code_context>

<specifics>
## Specific Ideas

- **Zod 4 caveat — wrap error formatting** (D2-02): the user-facing acceptance criterion in backlog B2 / B5 is "path-and-message error". Zod 4's `discriminatedUnion` errors are now too generic; planner should prototype the error formatter early to ensure it produces messages like `at props[3].kind: expected 'instanceSwap', got 'switcher'` rather than `invalid_union`.
- **`peerDependencies` not `dependencies`** (D2-01): research surfaced this as a hard constraint — Zod's library-author docs are explicit, and the duplicate-instance hazard is real (breaks `instanceof` checks in `Standard Schema` interop).
- **Compile-time drift test** (D2-05): `expectTypeOf` from vitest is the recommended path (no new devDep). The drift test is what makes the `satisfies z.ZodType<T>` pattern (D2-04) safe under semver — without it, a refactor that changes the TS type but not the schema (or vice versa) ships silently.
- **No `transform`/`preprocess` in schemas** (D2-03): research-driven constraint. The `satisfies` pattern breaks under input/output asymmetry. Any IR normalization (e.g. dot-path normalization for token names) MUST happen in Phase 4's adapter normalizer, not in the schema layer.
- **Hand-written fixtures, not JSON** (D2-26): preserves typecheck-time fixture validation. JSON fixtures break silently when the IR shape evolves; TS fixtures fail to compile.
</specifics>

<deferred>
## Deferred Ideas

- **`transforms` namespace export and the four built-ins** — Phase 3 (Epic C). Phase 2 only ships the `Transform`/`TransformContext` types.
- **`runPipeline` runner + the `report` closure that stamps `source: 'transform'`** — Phase 3 C1.
- **`resolveConfig()` function** (env-var interpolation + path resolution) — Phase 7 G2.
- **MDX schema export** (the second clause of REQ-constraints about exporting the MDX schema) — Phase 5.
- **The `transforms.inferTokens()` opt-in transform** for value-based token reference inference — Phase 4 D9 (sits in the figma adapter, not core), but the *type* may live in core if it ends up exported. Defer the decision.
- **`tsd` as an alternative to `expectTypeOf`** for type-level tests — defer; default to vitest's built-in.
- **Branded `AbsPath` type** for `ResolvedConfig` paths — defer; structural copy + TSDoc invariant is enough until Phase 7 actually constructs `ResolvedConfig` and discovers it needs the brand.
- **Zod-from-JSON-Schema codegen, `ts-to-zod`, or any codegen** for keeping types and schemas in sync — explicitly rejected (D2-04). Drift caught by `expectTypeOf` test instead.
- **Issue helpers that take a `severity` arg** (e.g. `issue('warn', msg, loc?)`) — rejected; three named functions are the documented public surface (technical-spec line 312 inline comment).
- **Async `Logger`** — rejected; ADR-0004's pure-sync transforms forbid it.
- **Per-atomic-plan changesets** — rejected; one bundled changeset at end of phase (D2-28).

### Reviewed Todos (not folded)

None — no pending todos matched Phase 2 scope.
</deferred>
</content>
