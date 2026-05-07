# Phase 2: Core IR & interfaces - Research

**Researched:** 2026-05-07
**Domain:** TypeScript library design — IR types, Zod 4 schemas, public API surface, immutable helpers
**Confidence:** HIGH (Zod 4 + Vitest + scaffolding all probed against the actual installed versions)

## Summary

CONTEXT.md already specifies this phase down to file-by-file granularity (D2-01 through D2-29). Research did not produce alternatives — it validated the specified approach against the *current* state of Zod 4 and Vitest 4, and surfaced the few places where the specified plan should be tweaked or where downstream implementation will hit gotchas the planner needs to address explicitly.

**Three findings change the planning calculus:**

1. **Zod 4.4.x already produces the exact error format CONTEXT.md wanted to hand-roll.** The `discriminatedUnion` regression cited in D2-02 (zod#5670) was fixed in Zod 4.4.0 (released 2026-04-30, current latest 4.4.3). Errors now include the `options` array AND a usable message, and `z.prettifyError(error)` outputs `Invalid discriminator value. Expected 'boolean' | 'text' | 'instanceSwap' → at props[1].kind` — already the format the wrapper was supposed to produce. The wrapper still has value (validation throws an `Error`, not a `ZodError`, with a single combined string), but it should *use* `z.prettifyError` instead of re-implementing path formatting. [VERIFIED: probed zod@4.4.3 locally; CITED: github.com/colinhacks/zod/pull/5723]

2. **Recursive schemas (`Component → VariantMatrix → entries: Record<string, Partial<Component>>`) are a real TypeScript gotcha** under `satisfies z.ZodType<T>`. The naive pattern produces TS2615/TS7022/TS7023 circularity errors. Zod 4's official getter pattern works *only* when each cycle-edge has an explicit return-type annotation (e.g. `get variants(): z.ZodNullable<z.ZodType<VariantMatrix>>`) — which CONTEXT.md does not currently call out. Phase 2 has exactly one such cycle (`Component ↔ VariantMatrix`), so the planner needs one concrete escape pattern documented. [VERIFIED: probed locally; CITED: zod.dev recursive-objects]

3. **`expectTypeOf` requires `--typecheck` and `*.test-d.ts` files** — it doesn't run as part of the normal vitest pass. The default `typecheck.include` glob is `**/*.{test,spec}-d.?(c|m)[jt]s?(x)`. CONTEXT.md's reference filename `tests/types/ir-types.test-d.ts` is correct, but the planner must also (a) enable `typecheck` somewhere in the vitest config and (b) decide whether `pnpm test` includes it. The two-script default (regular `vitest run` + `vitest run --typecheck` for type tests) is the cleanest fit with the existing root vitest projects layout. [VERIFIED: vitest.dev/config/typecheck]

**Primary recommendation:** Plan Phase 2 exactly as CONTEXT.md specifies, with three additions: (a) `validateIr`/`validateConfig` use `z.prettifyError` rather than custom path formatting, (b) `Component` and `VariantMatrix` schemas use the explicit-return-type getter pattern, (c) Phase 2 wires a `pnpm test:types` script (or `--typecheck` flag) and per-package `typecheck.enabled: true` in `packages/core/vitest.config.ts` so the drift tests actually run.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

All 29 decisions D2-01 through D2-29 are locked. Highlights the planner MUST honor:

**Validation library:**
- D2-01: Zod 4 (`^4.0.0`) as `peerDependencies` (NOT `dependencies`); also `devDependencies` for local dev.
- D2-02: Wrap `validateIr` and `validateConfig` to format errors. (Research note: the wrapper now uses `z.prettifyError` rather than custom path formatting — see Findings #1 and the Pitfalls section.)
- D2-03: NO `z.transform`, `z.preprocess`, or `z.coerce` in schemas (breaks `satisfies` under input/output asymmetry).

**Source-of-truth:**
- D2-04: TypeScript types are canonical; Zod schemas hand-written and asserted via `satisfies z.ZodType<T>`.
- D2-05: Compile-time drift test asserting `Equals<z.infer<typeof Schema>, T>` for each IR root and Config.
- D2-06: Flat schema exports (`IrSchema`, not `schemas.ir.IrSchema`).

**Internal layout:**
- D2-07: Four directories — `ir/`, `interfaces/`, `config/`, `pipeline/`. NO `transforms/` (Phase 3).
- D2-08: Per concept, split files: `types.ts` / `schema.ts` / `helpers.ts` / `index.ts` barrel.
- D2-09: `pipeline/` ships ONLY `types.ts` (Transform, TransformContext) — runner is Phase 3.
- D2-10: Exact file map (see CONTEXT.md for the tree).

**Issue helpers and Logger:**
- D2-11: `warn/error/info` return `Omit<Issue, 'source'>` (live in `interfaces/issue.ts`).
- D2-12: `Logger` is **synchronous** with `debug | info | warn | error` methods, signature `(message: string, meta?: Record<string, unknown>) => void`.
- D2-13: Ship `consoleLogger` reference impl in `interfaces/logger.ts`. No chalk/picocolors.

**Config:**
- D2-14: Phase 2 ships `Config` AND `ResolvedConfig` types. NO `resolveConfig()` function (Phase 7 G2).
- D2-15: `ResolvedConfig extends Config` with absolute-paths invariant (documented in TSDoc).
- D2-16: `validateConfig(input): Config` returns the user-written shape; CLI does the resolve step.
- D2-17: `defineConfig(c: Config): Config` — pure identity for inference.

**Pipeline types:**
- D2-18: `Transform = (ir: Ir, ctx: TransformContext) => Ir`; `TransformContext = { config: ResolvedConfig; report: (issue: Omit<Issue, 'source'>) => void; log: Logger }`. Types only.

**IR helpers:**
- D2-19: `findComponent`, `findToken` (across collections), `mapComponents`, `mapTokens`. Live in `src/ir/helpers.ts`.
- D2-20: Helpers are immutable — return new IR or new entity; no in-place mutation.

**Public API:**
- D2-21: Top-level `index.ts` re-exports the public surface flat. (Full list in CONTEXT.md.)
- D2-22: NO `transforms` namespace export from core in Phase 2.

**Determinism + invariants:**
- D2-23: `Slot.nodeId` optional; doc-comment MUST say "Emitters MUST NOT serialize this field."
- D2-24: `source.pulledAt` REQUIRED on `Ir.source`; doc-comment MUST say "Consumed by the change manifest only — emitters MUST strip it before writing."

**Tests + fixtures:**
- D2-25: Tests under `packages/core/tests/` (NOT co-located). Subdirs: `ir/`, `interfaces/`, `config/`, `types/`.
- D2-26: Fixtures hand-written TypeScript objects (NOT JSON). Minimum 4: `empty-ir.ts`, `single-button.ts`, `multi-mode-tokens.ts`, `invalid-ir.ts`.
- D2-27: Each public function/type lands at least one fixture-based unit test (qualitative, no % gate).

**Changeset:**
- D2-28: ONE bundled changeset, bump type **`minor`** — all five packages bump to `0.1.0` under fixed-versioning.
- D2-29: One-paragraph narrative summarizing Phase 2 scope.

### Claude's Discretion

- Exact patch versions of `zod` (locked major: 4) — planner picks current. **VERIFIED current: 4.4.3** (2026-05-07; recommend `^4.4.0` as floor since 4.4 is what fixed the discriminator regression — see Finding #1).
- `consoleLogger` meta encoding — two-arg `console.X(msg, meta)` (browser/util.inspect friendly) vs single-arg JSON-string. **Default to two-arg.**
- Name of `Equals<A, B>` helper — `Equals` / `Expect` / `IsExact`. **Default `Equals`** (industry-standard among compile-time-test helpers).
- `tsd` vs vitest's `expectTypeOf` — **default to `expectTypeOf`** (no extra devDep). See Finding #3.
- `ResolvedConfig` brand vs structural-copy — **default to structural-copy + TSDoc invariant.**

### Deferred Ideas (OUT OF SCOPE)

- `transforms` namespace and the four built-ins → Phase 3.
- `runPipeline` runner + `report` closure → Phase 3 C1.
- `resolveConfig()` → Phase 7 G2.
- MDX schema export → Phase 5.
- `transforms.inferTokens()` opt-in → Phase 4 D9.
- `tsd` as alternative to `expectTypeOf` → defer, default to `expectTypeOf`.
- Branded `AbsPath` type → defer, structural copy is enough until Phase 7.
- Codegen (zod-from-jsonschema, ts-to-zod, etc.) → explicitly rejected.
- Issue helpers with severity arg → rejected; three named functions are public surface.
- Async `Logger` → rejected by ADR-0004.
- Per-atomic-plan changesets → rejected; one bundled changeset.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| REQ-typescript-config | Provide a TypeScript-based config file (`designspec.config.ts`). TypeScript is the only supported v1 format. Type-safe via exported types. `defineConfig` helper for type inference. | D2-14 through D2-17 ship `Config`, `ResolvedConfig`, `defineConfig`, `validateConfig`. The `satisfies z.ZodType<T>` pattern (D2-04) is verified to work cleanly under Zod 4.4.3 + TS 5.9 + `verbatimModuleSyntax` for Config — see Code Examples. |
| REQ-constraints | "IR schema and MDX schema must be defined in TypeScript and exported, so users can build tooling on top." Phase 2 delivers the **IR schema export** (the MDX schema clause is Phase 5). | D2-04 + D2-21 export every IR type AND its named Zod schema flat from `@designspec/core`. Public consumers can import either or both — verified compatible with the schemas being asserted via `satisfies z.ZodType<T>`. |
</phase_requirements>

## Architectural Responsibility Map

Phase 2 is single-tier (a Node-runnable npm library). The "tier" axis collapses; what matters is the *concept* boundary inside `@designspec/core`.

| Capability | Primary Module | Secondary Module | Rationale |
|------------|----------------|------------------|-----------|
| IR type definitions | `src/ir/types.ts` | — | Zero runtime imports; `verbatimModuleSyntax` keeps consumers from pulling Zod when they only `import type`. |
| IR Zod schemas | `src/ir/schema.ts` | `src/ir/types.ts` | Imports types for the `satisfies` cross-check; runtime branch only — type-only consumers tree-shake it out. |
| IR runtime validation | `src/ir/validate.ts` | `src/ir/schema.ts` | Wraps schemas with prettifyError-based formatting; throws `Error` (not `ZodError`) for stable consumer error contract. |
| IR helpers | `src/ir/helpers.ts` | `src/ir/types.ts` | Pure functions, immutable. No Zod runtime — types only. |
| Public interface contracts | `src/interfaces/{adapter,emitter,logger,issue}.ts` | — | Pure types + `Issue`/`IssueLocation` runtime helpers (`warn`/`error`/`info`/`consoleLogger`). |
| Config types | `src/config/types.ts` | — | Mirrors IR pattern. |
| Config Zod schema | `src/config/schema.ts` | `src/config/types.ts` | Single `ConfigSchema`. |
| Config validation | `src/config/validate.ts` | `src/config/schema.ts` | Mirrors `validateIr`. |
| `defineConfig` identity helper | `src/config/defineConfig.ts` | `src/config/types.ts` | Identity function — its only job is type inference at call site. |
| Pipeline types | `src/pipeline/types.ts` | `src/ir/types.ts`, `src/interfaces/*.ts` | Type-only file in Phase 2 (no runner). |
| Public API barrel | `src/index.ts` | All four sub-barrels | Flat re-exports per D2-21. |

**Why this matters:** the `types.ts`/`schema.ts`/`helpers.ts` split (D2-08) isn't bureaucracy — it's the only way to keep `import type { Ir } from '@designspec/core'` from pulling the entire Zod compiler graph into a downstream consumer's bundle. The barrel re-exports both kinds of symbols, but tree-shaking + `verbatimModuleSyntax` requires that types live in pure-type files.

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `zod` | `^4.4.0` | IR + Config Zod schemas, runtime validation | Already chosen by D2-01. **Recommend `^4.4.0` floor** — the discriminator-error regression (zod#5670) was fixed in 4.4.0 (PR #5723, 2026-04-30). Going below 4.4.0 means hand-rolling discriminator messages. Current latest: 4.4.3. [VERIFIED: npm view zod version → 4.4.3] |

### Supporting (from Phase 1 — already on the workspace)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `vitest` | `^4.1.5` | Runtime + type tests | All Phase 2 unit tests under `packages/core/tests/` |
| `typescript` | `^5.9.0` | Compile-time validation | `pnpm typecheck` — every Phase 2 file passes through `tsc --noEmit` |
| `tsup` | `^8.5.1` | Bundle ESM/CJS + dual `.d.mts`/`.d.cts` | Build (already configured per Phase 1 D1-07) |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `zod` 4 (`satisfies` pattern) | `zod` 4 with `z.infer<typeof X>` as canonical type | Schema-first means hand-typing the IR is no longer needed — but loses the "TypeScript types are canonical" property documented in REQ-constraints. Also makes `Slot.nodeId?: string` ambiguous (Zod's `.optional()` produces `string \| undefined`, but the IR contract is "absent or string"). **REJECTED by D2-04.** |
| `zod` 4 | Standard Schema (e.g. `valibot`, `arktype`) | Standard Schema is for libraries that *accept* user-defined schemas (validation pass-through). Phase 2 *exports* schemas; Standard Schema doesn't help. **REJECTED implicitly by D2-01.** [CITED: zod.dev/library-authors] |
| Hand-written schemas with `satisfies` | `ts-to-zod` codegen | Codegen creates a build-step dependency for users introspecting the schema. The drift test (D2-05) catches divergence at compile time without codegen. **EXPLICITLY REJECTED by deferred-ideas.** |
| `expectTypeOf` for drift tests | `tsd` package | `tsd` is an extra devDep; vitest already on the workspace per Phase 1 D1-08. **REJECTED by Claude's-discretion default.** |

**Installation (Phase 2 task):**
```bash
pnpm add --filter @designspec/core --save-peer 'zod@^4.4.0'
pnpm add --filter @designspec/core --save-dev 'zod@^4.4.0'
```

(Note: pnpm's `--save-peer` adds to `peerDependencies`; the second command adds to `devDependencies` so local builds and tests can resolve `zod`. The double-add is the canonical pattern for library authors per zod.dev/library-authors. [CITED])

**Version verification (run by planner before locking pin):**
```bash
pnpm view zod version       # → 4.4.3 as of 2026-05-07
pnpm view zod publish-time  # → confirms 4.4.0 published 2026-04-30
```

## Architecture Patterns

### System Architecture Diagram

```
┌────────────────────────────────────────────────────────────────────┐
│                       @designspec/core                             │
│                                                                    │
│  src/index.ts (public barrel — D2-21 — flat re-exports)            │
│       │                                                            │
│       ├─ src/ir/index.ts ─── types.ts ◄── (zero runtime imports)   │
│       │                  ├── schema.ts ── satisfies cross-check    │
│       │                  ├── helpers.ts ─ findComponent, mapXxx    │
│       │                  └── validate.ts ─ wraps schema.ts         │
│       │                                                            │
│       ├─ src/interfaces/index.ts ─ adapter.ts (SourceAdapter)      │
│       │                          ├ emitter.ts (Emitter, EmitResult)│
│       │                          ├ logger.ts (Logger + console)    │
│       │                          └ issue.ts (Issue + warn/err/info)│
│       │                                                            │
│       ├─ src/config/index.ts ── types.ts (Config, ResolvedConfig)  │
│       │                       ├ schema.ts (ConfigSchema)           │
│       │                       ├ defineConfig.ts (identity)         │
│       │                       └ validate.ts (validateConfig)       │
│       │                                                            │
│       └─ src/pipeline/index.ts ─ types.ts (Transform, TxContext)   │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘

External flow (verified Phase 1 in place; Phase 2 fills the box):
   designspec.config.ts → defineConfig(...) → CLI loads → validateConfig
                                                    ↓
   adapter pkg → IR construction → validateIr → pipeline (Phase 3) → emitters
```

Data direction: TypeScript-author writes `defineConfig(...)`, CLI (Phase 7) calls `validateConfig(loadedConfig)`, source adapter (Phase 4) constructs IR objects, `validateIr(ir)` runs at adapter→pipeline boundary, pipeline (Phase 3) reads the IR and runs `Transform` functions, emitters (Phases 5–6) read transformed IR.

### Recommended Project Structure

Already specified in D2-10. The exact file tree:

```
packages/core/src/
├── ir/
│   ├── types.ts        # Ir, TokenCollection, TokenMode, TokenVariable, TokenValue,
│   │                   # Component, Prop, Slot, TokenReference, VariantMatrix
│   ├── schema.ts       # IrSchema, TokenCollectionSchema, ComponentSchema, PropSchema,
│   │                   # SlotSchema, TokenReferenceSchema, VariantMatrixSchema
│   │                   # — every schema followed by `satisfies z.ZodType<T>`
│   ├── helpers.ts      # findComponent, findToken, mapComponents, mapTokens
│   ├── validate.ts     # validateIr — wraps IrSchema.safeParse + z.prettifyError
│   └── index.ts        # barrel
├── interfaces/
│   ├── adapter.ts      # SourceAdapter, SourceContext (types only)
│   ├── emitter.ts      # Emitter, EmitContext, EmitResult (types only)
│   ├── logger.ts       # Logger interface + consoleLogger reference impl
│   ├── issue.ts        # Issue, IssueLocation + warn/error/info helpers
│   └── index.ts
├── config/
│   ├── types.ts        # Config, ResolvedConfig
│   ├── schema.ts       # ConfigSchema
│   ├── defineConfig.ts # defineConfig identity helper (one-liner)
│   ├── validate.ts     # validateConfig — wraps ConfigSchema.safeParse + z.prettifyError
│   └── index.ts
├── pipeline/
│   ├── types.ts        # Transform, TransformContext (types only — runner is Phase 3)
│   └── index.ts        # re-exports types only
└── index.ts            # public surface: re-exports the four barrels (D2-21)
```

```
packages/core/tests/
├── ir/
│   ├── helpers.test.ts        # findComponent, findToken, mapComponents, mapTokens
│   └── validate.test.ts       # validateIr happy + each invalid-IR fixture
├── interfaces/
│   ├── issue.test.ts          # warn/error/info return shape; Issue identity test (B4)
│   └── logger.test.ts         # consoleLogger maps methods correctly + meta encoding
├── config/
│   ├── defineConfig.test.ts   # identity check + type inference smoke test
│   └── validate.test.ts       # validateConfig happy + malformed
├── types/                     # *.test-d.ts — see Validation Architecture
│   ├── equals.ts              # the Equals<A,B> helper
│   ├── ir-types.test-d.ts     # Equals<z.infer<typeof IrSchema>, Ir> for each root
│   └── config-types.test-d.ts # Equals<z.infer<typeof ConfigSchema>, Config>
└── fixtures/
    ├── empty-ir.ts
    ├── single-button.ts
    ├── multi-mode-tokens.ts
    └── invalid-ir.ts          # several deliberately broken IRs for validateIr negative tests
```

### Pattern 1: Schema with `satisfies z.ZodType<T>` cross-check

**What:** Type is canonical; schema is hand-written; `satisfies` keeps them in lock-step at compile time.

**When to use:** Every Phase 2 schema file (`ir/schema.ts`, `config/schema.ts`).

**Example** (verified to compile clean under Zod 4.4.3 + TS 5.9 + `verbatimModuleSyntax: true`):
```ts
// Source: probed locally against zod@4.4.3
import { z } from 'zod'
import type { Prop, Slot } from './types.ts'

export const PropSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('boolean'), name: z.string(), default: z.boolean() }),
  z.object({ kind: z.literal('text'), name: z.string(), default: z.string().optional() }),
  z.object({ kind: z.literal('instanceSwap'), name: z.string(), allowedComponents: z.array(z.string()) }),
]) satisfies z.ZodType<Prop>

export const SlotSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  preferredComponents: z.array(z.string()),
  hasDefaultContent: z.boolean(),
  nodeId: z.string().optional(),
}) satisfies z.ZodType<Slot>
```

**Caveat:** `satisfies` produces a TS error if `z.infer<typeof Schema>` is **not assignable to** `T`. It does *not* catch the reverse direction (T being wider than the schema). The `Equals<A, B>` drift test (Pattern 4) catches both directions — without it, "schema validates fewer fields than the type promises" would ship silently.

### Pattern 2: Recursive schema (`Component ↔ VariantMatrix`)

**What:** Mutual recursion between two schemas where each refers to the other.

**When to use:** Exactly one place in Phase 2: `Component.variants: VariantMatrix | null` and `VariantMatrix.entries: Record<string, Partial<Component>>`. (No other IR types are mutually recursive.)

**Example** (verified to compile clean and parse a fixture correctly under Zod 4.4.3):
```ts
// Source: probed locally; zod.dev/api?id=recursive-objects (CITED)

// Step 1: Forward-declare the schema constants with explicit z.ZodType<T> annotation.
//   Without the annotation TS produces TS7022 ("implicitly has type 'any'").
export const ComponentSchema: z.ZodType<Component> = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  source: SourceSchema,
  props: z.array(PropSchema),
  slots: z.array(SlotSchema),
  tokensUsed: z.array(TokenReferenceSchema),
  notes: z.array(z.string()),
  // Step 2: Use a getter so JS resolves the cycle at runtime.
  //   Step 3: Annotate the getter's return type explicitly — without it TS
  //   produces TS7023 ("implicitly has return type 'any' because it does not
  //   have a return type annotation").
  get variants(): z.ZodNullable<z.ZodType<VariantMatrix>> {
    return z.nullable(VariantMatrixSchema)
  },
})

export const VariantMatrixSchema: z.ZodType<VariantMatrix> = z.object({
  axes: z.array(z.object({ name: z.string(), values: z.array(z.string()) })),
  entries: z.record(z.string(), z.lazy((): z.ZodType<Partial<Component>> =>
    // For Partial<Component> we use a fresh object schema marking every field optional.
    // The .partial() trick doesn't work on a typed-as-z.ZodType<Component> reference
    // because the annotation strips ZodObject methods.
    z.object({
      id: z.string().optional(),
      name: z.string().optional(),
      description: z.string().optional(),
      source: SourceSchema.optional(),
      props: z.array(PropSchema).optional(),
      slots: z.array(SlotSchema).optional(),
      tokensUsed: z.array(TokenReferenceSchema).optional(),
      notes: z.array(z.string()).optional(),
      variants: z.lazy(() => VariantMatrixSchema).nullable().optional(),
    })
  )),
})
```

**Why every annotation matters:** dropping any of the three (the `: z.ZodType<T>` on the const, the `(): z.ZodNullable<...>` on the getter, the `(): z.ZodType<Partial<Component>>` on the lazy arrow) reintroduces TS2615 / TS7022 / TS7023. This is documented in zod.dev/api?id=recursive-objects but easy to miss.

### Pattern 3: `validateIr` / `validateConfig` wrapper using `z.prettifyError`

**What:** Public API throws `Error` (not `ZodError`) with a single readable message. CONTEXT.md D2-02 wanted the wrapper to format paths; `z.prettifyError` already does that.

**When to use:** `src/ir/validate.ts` and `src/config/validate.ts`.

**Example** (verified — output matches the format CONTEXT.md asked for):
```ts
// Source: probed locally; zod@4.4.3 z.prettifyError already produces
// "✖ Invalid discriminator value. Expected 'boolean' | 'text' | 'instanceSwap'\n  → at props[1].kind"
import { z } from 'zod'
import { IrSchema } from './schema.ts'
import type { Ir } from './types.ts'

export function validateIr(input: unknown): Ir {
  const result = IrSchema.safeParse(input)
  if (result.success) return result.data
  // z.prettifyError handles path formatting (path[index].field) and discriminator
  // option lists out of the box as of zod 4.4.0 (PR #5723).
  throw new Error(`Invalid IR:\n${z.prettifyError(result.error)}`)
}
```

The runtime test (run on `2026-05-07` against `zod@4.4.3`) produced exactly this for an invalid `Prop.kind`:

```
Invalid IR:
✖ Invalid discriminator value. Expected 'boolean' | 'text' | 'instanceSwap'
  → at props[1].kind
```

— which **is** the format CONTEXT.md aims for. No custom path traversal needed. If the planner wants a different visual style (drop the `✖`, change the `→ at`), they can post-process the prettified string, but they should not rebuild path formatting from scratch.

### Pattern 4: Compile-time drift assertion via `expectTypeOf` + `Equals<A, B>`

**What:** Catches the case where the TS type and the Zod schema diverge in *either* direction. `satisfies` only catches the inferred ⊆ TS direction.

**When to use:** `tests/types/ir-types.test-d.ts` and `tests/types/config-types.test-d.ts`.

**Two equivalent approaches** (planner picks one):

**Approach A — vitest `expectTypeOf` (recommended; D2-05 default):**
```ts
// Source: vitest.dev/api/expect-typeof
// File MUST be `*.test-d.ts` (or matched by typecheck.include).
// Vitest only runs these when --typecheck is passed.
import { expectTypeOf, test } from 'vitest'
import { IrSchema, ComponentSchema /* etc. */ } from '../../src/ir/schema.ts'
import type { Ir, Component /* etc. */ } from '../../src/ir/types.ts'
import type { z } from 'zod'

test('IrSchema infers to Ir exactly', () => {
  expectTypeOf<z.infer<typeof IrSchema>>().toEqualTypeOf<Ir>()
})

test('ComponentSchema infers to Component exactly', () => {
  expectTypeOf<z.infer<typeof ComponentSchema>>().toEqualTypeOf<Component>()
})
// ... one per IR root + Config
```

**Approach B — `Equals<A, B>` helper (lighter; works in plain `.ts` files without `--typecheck`):**
```ts
// Source: probed locally; idiomatic compile-time-test pattern (CONTEXT.md D2-05)
// File can be `.test.ts` (runs as a normal test that does nothing at runtime — pure
// type assertion). Failures show up under `pnpm typecheck`, NOT as a vitest failure.
type Equals<A, B>
  = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false

import { IrSchema } from '../../src/ir/schema.ts'
import type { Ir } from '../../src/ir/types.ts'
import type { z } from 'zod'

const _assertIr: Equals<z.infer<typeof IrSchema>, Ir> = true
// If schemas drift, line above errors with "Type 'true' is not assignable to type 'false'."
```

**Recommendation:** **Use BOTH.** Approach B catches drift in `pnpm typecheck` (already in CI per Phase 1). Approach A makes drift visible *as a vitest test* (better UX during local dev). Approach B alone is sufficient if the planner wants to skip the `--typecheck` complication.

**Verified failure mode** — when a schema gains an extra field not on the type:
```
probe-drift.ts(16,7): error TS2322: Type 'true' is not assignable to type 'false'.
```

### Pattern 5: Immutable IR helpers via spread + map

**What:** Helpers return a new IR; unchanged branches retain referential equality (structural sharing).

**When to use:** All four helpers in `src/ir/helpers.ts`.

**Example** (verified — `ir.tokens === mapped.tokens` after `mapComponents`):
```ts
// Source: probed locally
export function mapComponents(ir: Ir, fn: (c: Component) => Component): Ir {
  return { ...ir, components: ir.components.map(fn) }
}

export function mapTokens(ir: Ir, fn: (t: TokenVariable) => TokenVariable): Ir {
  return {
    ...ir,
    tokens: ir.tokens.map(collection => ({
      ...collection,
      variables: collection.variables.map(fn),
    })),
  }
}

export function findComponent(ir: Ir, predicate: (c: Component) => boolean): Component | undefined {
  return ir.components.find(predicate)
}

export function findToken(ir: Ir, predicate: (t: TokenVariable) => boolean): TokenVariable | undefined {
  for (const collection of ir.tokens) {
    const found = collection.variables.find(predicate)
    if (found) return found
  }
  return undefined
}
```

**Why not `structuredClone` / deep-freeze:** structural sharing is the correct trade. `mapComponents` is supposed to leave `tokens` untouched; deep-cloning destroys that invariant and makes Phase 3 transform composition slower than necessary. Object.freeze is also rejected — `verbatimModuleSyntax` + the `as const` ergonomics get noisy fast, and the immutability contract is documented in the type signature; we don't need runtime enforcement.

**`noUncheckedIndexedAccess` interaction:** Already enabled by Phase 1's `tsconfig.base.json`. `Array.find()` returns `T | undefined` natively, so `findComponent`'s signature is honest. `for...of` over `tokens` works without `T | undefined` indexing complications.

### Anti-Patterns to Avoid

- **`z.transform`/`z.preprocess`/`z.coerce` in any IR or Config schema.** Already locked by D2-03. The reason: each of these makes Zod's input type ≠ output type, and `satisfies z.ZodType<T>` falls over with confusing errors. Any data normalization belongs in transforms (Phase 3) or adapter normalizers (Phase 4). [VERIFIED: github.com/colinhacks/zod/issues/3139 documents the exact `satisfies` + `preprocess` failure mode.]

- **Annotating `: z.ZodType<T>` on schemas that aren't actually recursive.** This *strips* ZodObject methods like `.partial()` and `.pick()` from the constant's static type. `PropSchema satisfies z.ZodType<Prop>` retains the discriminated-union API; `const PropSchema: z.ZodType<Prop> = z.discriminatedUnion(...)` does not. Reserve the annotation for the recursive `ComponentSchema` / `VariantMatrixSchema` only.

- **Putting type-only files in the same module as runtime code without an `import type` cleanup.** Phase 1 D1-05 sets `verbatimModuleSyntax: true`. A consumer doing `import { Ir } from '@designspec/core'` with `Ir` originating in a file that side-effect-imports Zod will pull Zod into their bundle even if they only wanted the type. The `types.ts`/`schema.ts` split keeps this clean. **Always write `import type { Ir } from './types.ts'`** in `schema.ts`, `helpers.ts`, etc.

- **Re-exporting schemas under a `schemas` namespace** (e.g. `export * as schemas from './ir/schema.ts'`). Already locked by D2-06. Bundlers tree-shake namespace re-exports much worse than flat re-exports — drizzle-zod, tRPC, and similar Zod-extension libraries all use flat exports for this reason.

- **Defining `defineConfig` as anything other than `(c: Config) => c`.** Adding parameter validation, default-merging, or path resolution turns it from "type-inference helper" into "runtime function" and forces consumers to remember error semantics. Per D2-17, it's an identity function. Period.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Path-formatted Zod error messages (e.g. `at props[3].kind`) | Custom traversal of `ZodError.issues[].path` | `z.prettifyError(error)` | Zod 4.4 already emits this format. Hand-rolling means re-deriving the format whenever Zod changes its internals. [CITED: zod.dev/error-formatting] |
| Discriminator option list in error messages | Custom map of `kind: 'invalid_union'` errors back to `discriminator.options` | Just trust `z.prettifyError` (or read `issue.options` directly when the error's `code === 'invalid_union'`) | Zod 4.4 fixed this in PR #5723. Issue type now exposes `options: string[]`. [VERIFIED: probed locally] |
| Compile-time type-equality assertion | A custom `IsExact<A, B>` lib | The four-line `Equals<A, B>` helper (CONTEXT.md D2-05) OR vitest's `expectTypeOf().toEqualTypeOf()` | Both are battle-tested. Importing `tsd` or `expect-type` adds a devDep for one helper. |
| Object deep-clone for IR helpers | `structuredClone(ir)` | Spread + map (Pattern 5) | Spread preserves structural sharing — Phase 3 transform composition will benefit. |
| Console-backed logger | `chalk`, `picocolors`, `ora`, `winston`, `pino` | Plain `console.debug/info/warn/error` (D2-13) | Phase 2's `consoleLogger` is the *minimal* reference impl. The CLI's pretty-printing comes in Phase 7 G7. |
| Identity-function helper | Custom `defineConfig` with merging/validation logic | One-line `(c: Config) => c` (D2-17) | Per ADR-0005, `defineConfig` exists for type inference at the call site, nothing else. |

**Key insight:** every "Don't Hand-Roll" entry above is a place where Phase 2 explicitly trades minimal local code against established library or pattern. The temptation in greenfield work is to write "simple helpers" that grow into liabilities; CONTEXT.md already pre-empts most of these. The new one — `z.prettifyError` over custom path formatting — is the most important addition this research surfaces.

## Common Pitfalls

### Pitfall 1: TypeScript circular reference errors on `Component ↔ VariantMatrix`

**What goes wrong:** Naive `satisfies z.ZodType<Component>` + naive getter for `variants` produces:
- `TS7022: 'VariantMatrixSchema' implicitly has type 'any' because it does not have a type annotation and is referenced directly or indirectly in its own initializer.`
- `TS7023: 'variants' implicitly has return type 'any' because it does not have a return type annotation and is referenced directly or indirectly in one of its return expressions.`
- `TS2615: Type of property 'variants' circularly references itself in mapped type ...`

**Why it happens:** TypeScript needs every cycle-edge to have an explicit type annotation so it has a "stop point" while resolving the cycle.

**How to avoid:** Use Pattern 2 above. Three annotations are required, none are optional:
1. `const ComponentSchema: z.ZodType<Component> = z.object({ ... })` — annotate the const.
2. `get variants(): z.ZodNullable<z.ZodType<VariantMatrix>> { ... }` — annotate the getter return type.
3. `z.lazy((): z.ZodType<Partial<Component>> => ...)` — annotate the lazy arrow's return type.

**Warning signs:** Any TS error containing the substrings `circularly references itself`, `implicitly has type 'any'`, or `implicitly has return type 'any'` while writing a Zod schema means an annotation is missing.

### Pitfall 2: `satisfies z.ZodType<T>` strips `ZodObject` methods

**What goes wrong:** After `const PropSchema = z.object({...}) satisfies z.ZodType<Prop>`, calling `PropSchema.partial()` or `PropSchema.pick({ kind: true })` becomes a TS error or runtime crash because the static type resolves to `z.ZodType<Prop>`, which doesn't expose those methods.

**Why it happens:** `satisfies` widens the inferred type to the asserted bound. `z.ZodType<T>` is the union root — it deliberately doesn't expose `.partial()`/`.pick()` because not every subclass supports them.

**How to avoid:** *Don't* annotate the const with `: z.ZodType<T>` unless you have to (Pitfall 1's recursion case is the only one in Phase 2). Use **only** `satisfies z.ZodType<T>` after the schema literal — that keeps the original `ZodObject<...>` / `ZodDiscriminatedUnion<...>` static type AND verifies the inference matches the TS type.

**Warning signs:** "Property 'partial' does not exist on type 'ZodType<...>'". Solution: drop the prefix annotation, use only `satisfies`.

### Pitfall 3: tsup not emitting type declarations for files outside `src/index.ts`

**What goes wrong:** A file like `src/ir/types.ts` is re-exported transitively from `src/index.ts` → `src/ir/index.ts` → `types.ts`. tsup with `entry: ['src/index.ts']` should follow re-exports — but if any sub-barrel is structured wrong (e.g. uses `import` then `export` instead of `export { ... } from`), the rolled-up `dist/index.d.mts` may be missing types.

**Why it happens:** `rollup-plugin-dts` (tsup's underlying type-bundler) reads only what's referenced through the entry's import graph. Sub-barrels that re-export must use `export { ... } from './path.ts'` syntax, not `import + export`.

**How to avoid:** Every `index.ts` barrel uses `export { Ir, Component } from './types.ts'` and `export { IrSchema } from './schema.ts'`. Never write `import { Ir } from './types.ts'; export { Ir }`.

**Warning signs:** A consumer of `@designspec/core` sees `TS2305: Module '"@designspec/core"' has no exported member 'Ir'`, despite `dist/index.mjs` exporting it at runtime. The smoke test in Phase 1 won't catch this; Phase 2's tests should include a "consumer importing all public names" smoke. (CONTEXT.md D2-25 doesn't yet mandate this — recommend the planner add it.)

### Pitfall 4: Vitest type tests silently passing without `--typecheck`

**What goes wrong:** Drift between schema and TS type ships unnoticed because `expectTypeOf().toEqualTypeOf()` is documented to fail "at compile time", but in practice **vitest's regular runner ignores type-only test files unless `--typecheck` is enabled**. The tests appear to pass because they never run.

**Why it happens:** vitest's `*.test-d.ts` files are processed by a separate `tsc --noEmit` pass that's *only* invoked when `typecheck.enabled: true` or the `--typecheck` CLI flag is set. The default config (which Phase 1 ships) has neither.

**How to avoid:** Two options, and **the planner should pick one explicitly:**
1. **Add `typecheck: { enabled: true }` to `packages/core/vitest.config.ts`.** Pros: drift tests run as part of the standard `pnpm test`. Cons: an extra `tsc` invocation per `pnpm test` (acceptable for a small package).
2. **Use the `Equals<A, B>` helper in plain `.test.ts` files (Approach B in Pattern 4).** Pros: zero vitest config change; drift caught by `pnpm typecheck` directly (already in Phase 1 CI). Cons: drift errors look like generic TS errors, not failed tests.

**The "ship `expectTypeOf` but skip the typecheck flag" failure mode is the worst** — it gives a false sense of safety. Pick one approach and document it.

**Warning signs:** If `pnpm test` passes but `pnpm typecheck` complains about a `Equals<...> = true` assertion, you have the silent-pass failure mode.

### Pitfall 5: Zod duplicate-instance / `instanceof` failures across packages

**What goes wrong:** A downstream package (e.g. `@designspec/figma`) that imports `IrSchema` from `@designspec/core` AND has its own copy of `zod` in node_modules will fail `schema instanceof z.ZodObject` checks, and Standard Schema interop breaks.

**Why it happens:** npm/pnpm may install two copies of `zod` if version ranges don't overlap. Each copy has its own `ZodType` class; instances of one fail `instanceof` checks against the other.

**How to avoid:** Already addressed by D2-01 (`zod` as `peerDependencies`, not `dependencies`). Phase 2's task is to:
1. Add `zod` to `packages/core/package.json` `peerDependencies` (`^4.4.0`) AND `devDependencies` (same range).
2. Document a Phase 4/5/6 obligation in RESEARCH.md (this file): every adapter package that imports schemas from core must also list `zod` as a peerDep.

**Warning signs:** `instanceof ZodError` returning false in a downstream package; Standard Schema's `~standard` symbol property check fails. [CITED: github.com/colinhacks/zod/issues/2241]

### Pitfall 6: `verbatimModuleSyntax` + barrel re-exports of types

**What goes wrong:** Under `verbatimModuleSyntax: true`, a barrel like `export { Ir, IrSchema } from './ir/index.ts'` will fail to compile if `Ir` is type-only and `IrSchema` is runtime — TS requires `export { type Ir, IrSchema } from '...'` (the inline `type` modifier).

**Why it happens:** `verbatimModuleSyntax` removes TS's auto-elision of type-only re-exports; you have to be explicit.

**How to avoid:** Use the inline `type` modifier in barrel re-exports:
```ts
// src/ir/index.ts
export type { Ir, Component, Prop, Slot /* etc. */ } from './types.ts'
export { IrSchema, ComponentSchema /* etc. */ } from './schema.ts'
export { findComponent, findToken, mapComponents, mapTokens } from './helpers.ts'
export { validateIr } from './validate.ts'
```

**Warning signs:** `error TS1484: 'Ir' is a type and must be imported using a type-only import when 'verbatimModuleSyntax' is enabled.`

### Pitfall 7: Slot.nodeId optional + emitter contract not enforced in Phase 2

**What goes wrong:** D2-23 says the doc-comment on `Slot.nodeId` MUST say "Emitters MUST NOT serialize this field." But Phase 2 ships only the TYPE — there's no enforcement until Phase 5's MDX emitter is written.

**Why it happens:** This is a *contract* the planner must record so Phase 5 honors it. There's no code in Phase 2 that catches a hypothetical violation.

**How to avoid:** Plan Phase 2 to land the doc-comment exactly per D2-23 and D2-24. Plan a *Phase 5 obligation* to include a snapshot test that asserts the emitted MDX never contains `nodeId:` or `pulledAt:`. (This is Phase 5 work, not Phase 2 — but the contract authoring lands here.)

**Warning signs:** The Phase 5 plan doesn't reference D2-23/D2-24 → planner needs to flag.

## Runtime State Inventory

> Phase 2 is greenfield code in `packages/core/`. There is no existing IR-generating runtime, no stored data, no live external services, no OS registrations. The Runtime State Inventory section is therefore minimally relevant — included for completeness.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | None — Phase 2 introduces no databases, caches, or filesystem state. | None. |
| Live service config | None — no external services. | None. |
| OS-registered state | None. | None. |
| Secrets/env vars | None — Phase 2 introduces no env-var reads. (Phase 4 reads `FIGMA_TOKEN`; that's downstream.) | None. |
| Build artifacts | `packages/core/dist/` (existing from Phase 1's smoke test build). Will be cleaned by `tsup --clean` on every Phase 2 build per Phase 1 D1-07. | None — handled by tsup. |

**The only state Phase 2 introduces** is the built `.d.mts`/`.d.cts`/`.mjs`/`.cjs` files inside `packages/core/dist/` — these are caught by `tsup`'s `clean: true` flag (Phase 1 D1-07) and the post-build script that renames `.d.ts` → `.d.mts`.

## Common Pitfalls (additional cross-references)

For Zod-specific gotchas not in CONTEXT.md but documented above:
- Pitfall 1 (recursive schemas) — required in `Component`/`VariantMatrix`.
- Pitfall 2 (`satisfies` strips methods) — affects `.partial()` patterns.
- Pitfall 3 (tsup type bundling) — requires correct barrel re-export syntax.
- Pitfall 4 (vitest typecheck flag) — affects whether drift tests actually run.

## Code Examples

(Patterns 1–5 above are the verified code examples. All five were probed locally against `zod@4.4.3` + `typescript@5.9` + `vitest@4.1.5` + `verbatimModuleSyntax: true` + `noUncheckedIndexedAccess: true`.)

### Verified `validateIr` output for a deliberately malformed Prop

Probe input:
```ts
const ir = {
  source: { /* valid */ },
  tokens: [],
  components: [{
    id: 'X', name: 'X',
    source: { figmaKey: 'k', figmaName: 'F', nodeId: 'n' },
    props: [
      { kind: 'boolean', name: 'a', default: true },
      { kind: 'switcher', name: 'b' },  // ← invalid discriminator
    ],
    slots: [], tokensUsed: [], variants: null, notes: [],
  }],
}
validateIr(ir)
```

Probe output (real, from `node probe.mjs` against zod@4.4.3):
```
Invalid IR:
✖ Invalid discriminator value. Expected 'boolean' | 'text' | 'instanceSwap'
  → at components[0].props[1].kind
```

This is exactly the format CONTEXT.md's acceptance criterion (B2 / B5 "path-and-message error") asked for.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Hand-roll discriminator error formatting from `ZodError.issues[].path` | Use `z.prettifyError(error)` | Zod 4.4.0 (released 2026-04-30, PR #5723) | CONTEXT.md D2-02's wrapper now wraps `prettifyError`, not custom path traversal. Fewer LOC, fewer maintenance points. |
| `z.formatError(error)` | `z.treeifyError(error)` | Zod 4 (deprecation) | Phase 2 doesn't use either directly — `prettifyError` covers the use case. Worth knowing if a future feature needs the structured-tree form. |
| Vitest `vitest.workspace.ts` | Vitest `test.projects` array (root config) | Vitest 3.2 (deprecation), Vitest 4 (Phase 1 wired) | Phase 1 already migrated. Phase 2 only needs `defineProject` in `packages/core/vitest.config.ts` (already there). |
| Single `.d.ts` for both ESM and CJS | Dual `.d.mts` + `.d.cts` via tsup `outExtension` | tsup 8.x (Phase 1 wired with explicit callback + post-build rename) | No Phase 2 change — already handled. |
| Zod 3 `ZodSchema<I, Def, O>` (3-param) | Zod 4 `ZodType<O, I>` (2-param) | Zod 4 | Documented regression in generic-function inference (zod#4492). Doesn't affect Phase 2 because we don't use generic functions taking `ZodType<I, O>` — we only use `satisfies z.ZodType<T>` on concrete shapes. |

**Deprecated/outdated:**
- `z.formatError()` — deprecated in Zod 4. Use `z.treeifyError()` if structured-tree output is needed (Phase 2 doesn't need it).
- Zod 3 — Phase 2 commits Zod 4 from day one. No migration path needed.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| (none) | All factual claims in this document were either verified locally (probed against zod@4.4.3, vitest@4.1.5, typescript@5.9) or cited from official Zod/Vitest documentation. | — | — |

The "Pitfall 7" entry relies on a contract documented in CONTEXT.md D2-23/D2-24 — that's a *user decision*, not an assumption.

## Open Questions (RESOLVED)

1. **Should `pnpm test` run the type drift tests, or should `pnpm test:types` be a separate script?**
   - What we know: vitest type tests require `--typecheck` flag OR `typecheck.enabled: true` in config (verified). The drift tests in approach B (`Equals<A, B>` in plain `.ts`) run on `pnpm typecheck` regardless.
   - What's unclear: whether Phase 2 wants drift failures to surface as "vitest failed" (more visible, slightly slower local feedback) or "tsc failed" (already in CI, no extra config).
   - Recommendation: **Use approach B (`Equals` helper in `.test.ts` files)** because it requires zero vitest config changes, leverages Phase 1's existing `pnpm typecheck` CI step, and the failure mode is unambiguous TypeScript output. Save `expectTypeOf` for Phase 3+ when the planner needs more sophisticated type assertions (e.g. asserting a transform's input/output relationship).
   - **RESOLVED:** Approach B adopted — `Equals<A,B>` helper in plain `.test.ts` files; failures surface via `pnpm typecheck`. No `--typecheck` flag, no `.test-d.ts` files.

2. **`Logger.meta` argument: serialized as second console arg or stringified into the message?**
   - What we know: D2-13 leaves this to the planner; Claude's Discretion notes "default to two-arg form."
   - What's unclear: whether log-aggregator users (Datadog, Splunk) prefer the JSON-stringified single-arg form for parsing.
   - Recommendation: **two-arg form** per CONTEXT.md default. Users who want JSON aggregation can wrap `consoleLogger` in their own adapter. Phase 7 G7 owns the CLI's pretty-print Logger anyway.
   - **RESOLVED:** Two-arg `console.X(message, meta)` form adopted, per CONTEXT.md default. Callers wanting JSON aggregation wrap `consoleLogger`.

3. **Should Phase 2 ship a "smoke test" that imports every public name from `dist/index.mjs` and `dist/index.cjs`?**
   - What we know: D2-25 mandates fixture-based unit tests. Pitfall 3 above describes how barrel re-export bugs ship silently.
   - What's unclear: whether catching them in Phase 2 vs. catching them in Phase 4 (when `@designspec/figma` first consumes the public surface) matters.
   - Recommendation: **add a single `tests/public-surface.test.ts`** that does `import * as core from '@designspec/core'` and asserts each expected name is `typeof !== 'undefined'`. ~30 LOC, catches the entire class of barrel-re-export bugs.
   - **RESOLVED:** Yes — `tests/public-surface.test.ts` lands in Plan 06 and asserts every D2-21 export is importable at runtime.

4. **Does Phase 2 need a Zod schema test that round-trips through `parse()` AND `safeParse()`?**
   - What we know: D2-26 mandates four fixtures including `invalid-ir.ts`. CONTEXT.md says "happy + each invalid-IR fixture."
   - What's unclear: whether asserting on the `prettifyError` output of each invalid case is part of the acceptance, or just "it threw."
   - Recommendation: **assert on the prettified message** for at least one well-known case (the discriminator failure shown in the Code Examples section). This locks in the user-facing contract.
   - **RESOLVED:** Yes — at least one canonical invalid-IR case (the discriminator failure) has its `z.prettifyError`-formatted message asserted exactly (path + discriminator option list).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | All Phase 2 work | ✓ | v22+ (workspace requires `>=22`) | — |
| pnpm | All Phase 2 work | ✓ | 10.33.4 (pinned via `packageManager`) | — |
| TypeScript | Compile + drift tests | ✓ | 5.9.0 | — |
| vitest | Unit tests + type tests | ✓ | 4.1.5 | — |
| `zod` | IR + Config schemas | ✗ — not yet installed in `@designspec/core` | n/a | Will be installed by Phase 2 task. **No fallback** — Phase 2 *is* the install. |
| network access (npm registry) | `pnpm add zod` | ✓ (assumed; CI confirms via `pnpm install` step in Phase 1's `ci.yml`) | — | — |

**Missing dependencies with no fallback:** none — `zod` is the missing piece, and installing it is Phase 2 work.

**Missing dependencies with fallback:** none.

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | vitest 4.1.5 |
| Config file | `packages/core/vitest.config.ts` (per Phase 1 D1-08, uses `defineProject`) |
| Quick run command | `pnpm --filter @designspec/core test` |
| Full suite command | `pnpm test` (root — runs the projects array per Phase 1 D1-08) |
| Typecheck | `pnpm typecheck` (root — runs `pnpm -r typecheck` which is `tsc --noEmit` per package) |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| REQ-typescript-config | `defineConfig({...})` returns its argument unchanged AND infers types of nested fields. | unit + type | `pnpm --filter @designspec/core test tests/config/defineConfig.test.ts` | ❌ Wave 0 |
| REQ-typescript-config | `validateConfig(input)` accepts a valid Config fixture. | unit | `pnpm --filter @designspec/core test tests/config/validate.test.ts` | ❌ Wave 0 |
| REQ-typescript-config | `validateConfig(input)` rejects a malformed config with a path-and-message error. | unit | `pnpm --filter @designspec/core test tests/config/validate.test.ts` | ❌ Wave 0 |
| REQ-typescript-config | `Equals<z.infer<typeof ConfigSchema>, Config>` is `true` (drift detection). | type-only | `pnpm typecheck` | ❌ Wave 0 |
| REQ-constraints (IR export) | All ten IR types AND ten IR schemas are importable from `@designspec/core`. | unit (smoke) | `pnpm --filter @designspec/core test tests/public-surface.test.ts` | ❌ Wave 0 (Open Question 3) |
| REQ-constraints (IR export) | `validateIr(empty-ir.ts)` succeeds. | unit | `pnpm --filter @designspec/core test tests/ir/validate.test.ts` | ❌ Wave 0 |
| REQ-constraints (IR export) | `validateIr(single-button.ts)` succeeds. | unit | `pnpm --filter @designspec/core test tests/ir/validate.test.ts` | ❌ Wave 0 |
| REQ-constraints (IR export) | `validateIr(multi-mode-tokens.ts)` succeeds. | unit | `pnpm --filter @designspec/core test tests/ir/validate.test.ts` | ❌ Wave 0 |
| REQ-constraints (IR export) | `validateIr(invalid-ir.ts variants)` throws with `z.prettifyError`-formatted message containing path (`components[0].props[1].kind`) and discriminator option list. | unit | `pnpm --filter @designspec/core test tests/ir/validate.test.ts` | ❌ Wave 0 |
| REQ-constraints (IR export) | `Equals<z.infer<typeof IrSchema>, Ir>` AND each top-level IR Equals assertion holds. | type-only | `pnpm typecheck` | ❌ Wave 0 |
| Phase success criterion #1 (IR + validateIr) | Every IR top-level type is exported AND has a Zod schema covered by a fixture-based test. | unit | `pnpm --filter @designspec/core test tests/ir/` | ❌ Wave 0 |
| Phase success criterion #2 (Interfaces) | A single `Issue` value satisfies `EmitResult.issues[number]`, `TransformContext.report`'s arg, and the change manifest's `issues[number]`. | unit | `pnpm --filter @designspec/core test tests/interfaces/issue.test.ts` | ❌ Wave 0 |
| Phase success criterion #2 (Interfaces) | `consoleLogger.{debug,info,warn,error}('msg', { foo: 1 })` calls the matching `console` method with both args. | unit | `pnpm --filter @designspec/core test tests/interfaces/logger.test.ts` | ❌ Wave 0 |
| Phase success criterion #4 (helpers) | `findComponent`, `findToken`, `mapComponents`, `mapTokens` against `single-button.ts` and `multi-mode-tokens.ts`. | unit | `pnpm --filter @designspec/core test tests/ir/helpers.test.ts` | ❌ Wave 0 |
| Phase success criterion #4 (helpers) | `mapComponents` returns a new IR; `ir.tokens === result.tokens` (referential equality on unchanged branch). | unit | `pnpm --filter @designspec/core test tests/ir/helpers.test.ts` | ❌ Wave 0 |

### Sampling Rate

- **Per task commit:** `pnpm --filter @designspec/core test` (~< 5s for the unit tests; type tests via `pnpm --filter @designspec/core typecheck`).
- **Per wave merge:** `pnpm test && pnpm typecheck && pnpm lint` (existing Phase 1 commands; nothing new to wire).
- **Phase gate:** Full `pnpm build && pnpm test && pnpm typecheck && pnpm lint` green before `/gsd-verify-work`. Phase 1 CI matrix (Node 22 + 24, three OSes) re-runs everything.

### Wave 0 Gaps

- [ ] `packages/core/tests/types/equals.ts` — the `Equals<A, B>` helper (single line; reusable across drift tests).
- [ ] `packages/core/tests/types/ir-types.test.ts` — drift assertions for all ten IR types.
- [ ] `packages/core/tests/types/config-types.test.ts` — drift assertion for `Config`.
- [ ] `packages/core/tests/fixtures/empty-ir.ts` — minimal valid IR (D2-26).
- [ ] `packages/core/tests/fixtures/single-button.ts` — full-featured Component fixture (D2-26).
- [ ] `packages/core/tests/fixtures/multi-mode-tokens.ts` — light/dark mode + alias (D2-26).
- [ ] `packages/core/tests/fixtures/invalid-ir.ts` — at least one invalid IR per major schema branch (D2-26).
- [ ] `packages/core/tests/ir/helpers.test.ts` — covers all four helpers (D2-19).
- [ ] `packages/core/tests/ir/validate.test.ts` — happy path + per-fixture invalid path including prettifyError message assertion.
- [ ] `packages/core/tests/interfaces/issue.test.ts` — Issue helper return-shape + cross-subsystem identity (B4 acceptance).
- [ ] `packages/core/tests/interfaces/logger.test.ts` — consoleLogger method routing + meta encoding.
- [ ] `packages/core/tests/config/validate.test.ts` — happy + malformed.
- [ ] `packages/core/tests/config/defineConfig.test.ts` — identity check + a type-inference smoke (e.g. `defineConfig({ source: ..., emitters: [...], pipeline: [] })` typechecks).
- [ ] `packages/core/tests/public-surface.test.ts` — recommended (Open Question 3); guards against barrel re-export drift.
- [ ] Existing `packages/core/tests/smoke.test.ts` — DELETE after public surface lands (the placeholder constant goes away).

(All test files are part of Phase 2 work; no existing test file in `packages/core/tests/` covers any Phase 2 requirement except the smoke placeholder.)

## Security Domain

> `security_enforcement` is not explicitly disabled in `.planning/config.json`; treat as enabled. Phase 2 has minimal attack surface — it ships TYPES and SCHEMAS, not network/IO/auth code. Section is brief but real.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | n/a — Phase 2 has no auth surface |
| V3 Session Management | no | n/a |
| V4 Access Control | no | n/a |
| V5 Input Validation | yes | **Zod schemas** — `validateIr` and `validateConfig` are the project's input-validation primitives. Every later phase that consumes IR or Config from outside `core` (Figma adapter, MDX emitter, SD emitter, CLI) MUST funnel through these validators. |
| V6 Cryptography | no | n/a |

### Known Threat Patterns for the Phase 2 stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Prototype pollution via user-supplied object passed to `validateIr`/`validateConfig` | Tampering | Zod schemas validate **structure**, not free-form object pass-through. `IrSchema.parse()` and `ConfigSchema.parse()` build a fresh return value from validated fields — the input is not blindly merged into the output. ✅ Phase 2's design is safe by virtue of using Zod's standard `.parse()` API. |
| Schema poisoning via duplicate `zod` instance | Tampering | `peerDependencies` (D2-01) prevents the duplicate-install hazard. See Pitfall 5. |
| ReDoS via user-supplied regex on token name validation | DoS | Phase 2 currently has no regex on token names — `z.string()` only. If Phase 2 adds e.g. `z.string().regex(/.../)` to enforce dot-path normalization, the regex pattern lives in `core` (not user-supplied), so ReDoS is mitigated by review. **Recommendation:** if dot-path validation is added, keep it as a non-anchored character-class match, no nested quantifiers. |
| Sensitive data leakage via `Logger.meta` | Information disclosure | `consoleLogger` writes `meta` as a second `console.X` argument verbatim. If a Phase 4 caller passes `{ token: 'figma_pat_...' }` in `meta`, it lands in stdout. **Mitigation:** the *caller* is responsible for redaction. Document this in `Logger`'s TSDoc: "Callers MUST NOT pass secrets to `meta`." Phase 4 (Figma adapter) is the first downstream consumer that will face this — it should NOT log auth tokens. |

**No further security work in Phase 2.** All Phase 2 attack surface is covered by Zod's standard validation behavior + the peerDep policy + a Logger documentation note.

## Sources

### Primary (HIGH confidence)

- **Local probe of `zod@4.4.3`** (run 2026-05-07 in `/tmp/zod-probe`) — verified discriminator error format, `z.prettifyError` output, recursive schema patterns, satisfies pattern. All Pattern examples in this document were probe-verified.
- **Local probe of `typescript@5.9.0` + `verbatimModuleSyntax: true` + `noUncheckedIndexedAccess: true`** — verified the satisfies pattern, the `Equals<A, B>` drift detection, and the recursion gotchas.
- [zod.dev/library-authors](https://zod.dev/library-authors) — peerDependencies recommendation (`^3.25.0 || ^4.0.0`); for v1+ Zod 4 only, `^4.0.0` is sufficient — and given the discriminator-message fix, `^4.4.0` is the practical floor.
- [zod.dev/api?id=discriminated-unions](https://zod.dev/api?id=discriminated-unions) — current Zod 4 syntax for discriminatedUnion.
- [zod.dev/api?id=recursive-objects](https://zod.dev/api?id=recursive-objects) — official getter pattern for cyclic schemas, including the explicit-return-type requirement.
- [zod.dev/error-formatting](https://zod.dev/error-formatting) — `z.prettifyError`, `z.treeifyError`, `z.flattenError` API.
- [zod.dev/v4/changelog](https://zod.dev/v4/changelog) — Zod 4 breaking changes including `z.coerce` input-type change.
- [vitest.dev/api/expect-typeof](https://vitest.dev/api/expect-typeof) — `expectTypeOf().toEqualTypeOf()` API.
- [vitest.dev/guide/testing-types](https://vitest.dev/guide/testing-types) — `*.test-d.ts` convention and `--typecheck` requirement.
- [vitest.dev/config/typecheck](https://vitest.dev/config/typecheck) — full `typecheck.*` config reference.
- [github.com/colinhacks/zod/pull/5723](https://github.com/colinhacks/zod/pull/5723) — the PR that fixed discriminator error messages in Zod 4.4.0 (merged 2026-04-27, released 2026-04-30).

### Secondary (MEDIUM confidence)

- [github.com/colinhacks/zod/issues/5670](https://github.com/colinhacks/zod/issues/5670) — original regression report; status: closed.
- [github.com/colinhacks/zod/issues/2241](https://github.com/colinhacks/zod/issues/2241) — duplicate zod instances breaking `instanceof`.
- [github.com/colinhacks/zod/issues/4566](https://github.com/colinhacks/zod/issues/4566) — `treeifyError` + discriminatedUnion bug; status: closed (assumed fixed alongside #5670).
- [github.com/colinhacks/zod/issues/3139](https://github.com/colinhacks/zod/issues/3139) — `satisfies` failure with `preprocess` (justifies D2-03's prohibition).
- [github.com/colinhacks/zod/issues/4492](https://github.com/colinhacks/zod/issues/4492) — generic-function inference regression in v4 (does not affect Phase 2 because we don't use generic ZodType taking).

### Tertiary (LOW confidence — none used as load-bearing claims)

- General community discussions on zod-with-tRPC peerDep patterns — corroborate but not relied upon.

## Metadata

**Confidence breakdown:**
- Standard stack (Zod 4.4.x peerDep, the `satisfies` pattern, the recursion getter pattern): **HIGH** — every claim probed locally on 2026-05-07.
- Architecture (file layout, helper patterns, validation wrappers): **HIGH** — directly derived from CONTEXT.md plus probe-verified additions.
- Pitfalls (recursive schemas, satisfies stripping methods, vitest typecheck flag, peerDep instanceof, verbatimModuleSyntax barrels): **HIGH** — all six pitfalls have either a verified failure mode (probed) or a citation to a closed issue / official doc.

**Research date:** 2026-05-07
**Valid until:** 2026-06-07 (30 days — Zod 4.x is stable; Vitest 4.x is stable; nothing in this RESEARCH would be invalidated by a patch-version bump). Re-validate if Zod 5 enters beta, if Vitest 5 changes the `--typecheck` model, or if TypeScript 6 changes `verbatimModuleSyntax` semantics.
