# Phase 2: Core IR & interfaces - Pattern Map

**Mapped:** 2026-05-07
**Files analyzed:** 32 (19 source + 13 tests, +2 modifications)
**Analogs found:** 13 / 32 (in-repo); the remaining 19 have NO in-repo analog and MUST follow RESEARCH.md Patterns 1–5.

---

## Headline

Phase 2 is the first real-code phase in this repo. The repository contains:

1. Five Phase 1 sibling-package skeletons (`packages/{core,figma,mdx,style-dictionary,cli}`) all sharing one identical scaffolding shape — `package.json`, `tsup.config.ts`, `tsconfig.json`, `vitest.config.ts`, a one-line `src/index.ts` placeholder export, and a single `tests/smoke.test.ts`.
2. A root `tsconfig.base.json` that locks `verbatimModuleSyntax: true` + `noUncheckedIndexedAccess: true` + `module: NodeNext`.
3. A root `vitest.config.ts` (Vitest 4 `projects` field) and a per-package `defineProject({ name, include })` shape.

That is the entire pattern inventory for Phase 2. There are **zero existing IR types, Zod schemas, validators, helpers, interfaces, config types, defineConfig identity helpers, fixtures, or unit tests** to copy from. Roughly 60 % of the new files (`ir/*`, `interfaces/*`, `config/*`, `pipeline/*`, `tests/fixtures/*`, type-drift tests, plus most unit tests) have no in-repo analog. Those files MUST follow the verified code patterns in `02-RESEARCH.md` Patterns 1–5 instead — the planner should reference RESEARCH.md by Pattern number in the per-file actions, not improvise.

The `packages/core/tests/smoke.test.ts` placeholder is the **only** test analog in the repo — it shows the canonical `import { describe, expect, it } from 'vitest'` + `describe → it → expect` shape — and Phase 2 deletes it. So the analog gets used to seed the test-shape skeleton in `tests/interfaces/issue.test.ts`, `tests/interfaces/logger.test.ts`, etc., and is then removed.

---

## File Classification

### Source files (19) — all under `packages/core/src/`

| New File | Role | Data Flow | Closest In-Repo Analog | Match Quality |
|----------|------|-----------|------------------------|---------------|
| `ir/types.ts` | model (type-only) | n/a (compile-time) | — | NO ANALOG — RESEARCH.md Pattern 1 (`satisfies` requires this file to exist) and `02-CONTEXT.md` D2-08 (zero runtime imports) |
| `ir/schema.ts` | model (Zod schema) | transform (parse) | — | NO ANALOG — RESEARCH.md Pattern 1 (`satisfies z.ZodType<T>`) and Pattern 2 (recursive `Component ↔ VariantMatrix`) |
| `ir/helpers.ts` | utility (pure fns) | transform (immutable map/find) | — | NO ANALOG — RESEARCH.md Pattern 5 (spread + map) |
| `ir/validate.ts` | validator | request-response (input → output\|throw) | — | NO ANALOG — RESEARCH.md Pattern 3 (`z.prettifyError`) |
| `ir/index.ts` | barrel | n/a | `packages/core/src/index.ts` (Phase 1 placeholder shape only) | weak — placeholder is one line, but the `verbatimModuleSyntax` rule in RESEARCH.md Pitfall 6 dictates the `export type { … }` + `export { … }` split |
| `interfaces/adapter.ts` | contract (type-only) | n/a | — | NO ANALOG — types-only file; ADR-0007 semver-from-v1 contract |
| `interfaces/emitter.ts` | contract (type-only) | n/a | — | NO ANALOG — types-only file; ADR-0007 semver-from-v1 contract |
| `interfaces/logger.ts` | contract + reference impl | event-driven (msg + meta) | — | NO ANALOG — RESEARCH.md "Don't Hand-Roll" (`console.X` two-arg form per D2-13) |
| `interfaces/issue.ts` | contract + helper functions | event-driven (issue creation) | — | NO ANALOG — D2-11 helper-shape spec |
| `interfaces/index.ts` | barrel | n/a | `packages/core/src/index.ts` (placeholder only) | weak — RESEARCH.md Pitfall 6 |
| `config/types.ts` | model (type-only) | n/a | — | NO ANALOG — D2-14, D2-15 |
| `config/schema.ts` | model (Zod schema) | transform (parse) | — | NO ANALOG — RESEARCH.md Pattern 1 (mirrors `ir/schema.ts`) |
| `config/defineConfig.ts` | utility (identity helper) | n/a | — | NO ANALOG — RESEARCH.md "Don't Hand-Roll" + D2-17 (one-liner) |
| `config/validate.ts` | validator | request-response | — | NO ANALOG — RESEARCH.md Pattern 3 (mirrors `ir/validate.ts`) |
| `config/index.ts` | barrel | n/a | `packages/core/src/index.ts` (placeholder only) | weak |
| `pipeline/types.ts` | contract (type-only) | n/a | — | NO ANALOG — D2-18 (types only — runner is Phase 3) |
| `pipeline/index.ts` | barrel | n/a | `packages/core/src/index.ts` (placeholder only) | weak |
| `index.ts` (modified) | public API barrel | n/a | `packages/core/src/index.ts` (replaces placeholder) AND `packages/cli/src/figma.ts` (`export *` re-export shape) | partial — same file kind, different content scope |
| `package.json` (modified) | config (dep manifest) | n/a | `packages/core/package.json` (Phase 1 shape) AND `packages/figma/package.json` (which already shows `dependencies: { @designspec/core: workspace:* }`) | exact — mod is additive (`peerDependencies` + `devDependencies` blocks) |

### Test files (13) — all under `packages/core/tests/`

| New File | Role | Data Flow | Closest In-Repo Analog | Match Quality |
|----------|------|-----------|------------------------|---------------|
| `types/equals.ts` | utility (type-helper) | n/a (compile-time) | — | NO ANALOG — RESEARCH.md Pattern 4 Approach B |
| `types/ir-types.test.ts` | type test (compile-time) | n/a | — | NO ANALOG — RESEARCH.md Pattern 4 Approach B (`Equals<…> = true` assertion) |
| `types/config-types.test.ts` | type test (compile-time) | n/a | — | NO ANALOG — RESEARCH.md Pattern 4 Approach B |
| `fixtures/empty-ir.ts` | fixture (typed object) | n/a | — | NO ANALOG — D2-26 (hand-written TS object, NOT JSON) |
| `fixtures/single-button.ts` | fixture (typed object) | n/a | — | NO ANALOG — D2-26 |
| `fixtures/multi-mode-tokens.ts` | fixture (typed object) | n/a | — | NO ANALOG — D2-26 |
| `fixtures/invalid-ir.ts` | fixture (multiple typed objects) | n/a | — | NO ANALOG — D2-26 (covers each major schema branch) |
| `ir/helpers.test.ts` | unit test | n/a | `packages/core/tests/smoke.test.ts` | role-match (vitest test shape only) |
| `ir/validate.test.ts` | unit test (happy + error) | request-response | `packages/core/tests/smoke.test.ts` | role-match (test shape only) |
| `interfaces/issue.test.ts` | unit test | n/a | `packages/core/tests/smoke.test.ts` | role-match |
| `interfaces/logger.test.ts` | unit test (with `vi.spyOn(console, …)`) | event-driven | `packages/core/tests/smoke.test.ts` | role-match (vitest shape only — spy usage is new) |
| `config/validate.test.ts` | unit test | request-response | `packages/core/tests/smoke.test.ts` | role-match |
| `config/defineConfig.test.ts` | unit test (identity + type inference) | n/a | `packages/core/tests/smoke.test.ts` | role-match |
| `public-surface.test.ts` | smoke test (barrel re-export check) | n/a | `packages/core/tests/smoke.test.ts` | exact — same `describe → it → expect` skeleton, expanded to assert presence of every public name |
| `tests/smoke.test.ts` (DELETED) | placeholder | n/a | — | n/a |

### Sibling Phase 1 packages (reference only — NOT modified by Phase 2)

`packages/figma/package.json`, `packages/mdx/package.json`, `packages/style-dictionary/package.json`, `packages/cli/package.json` are listed for context — they do not change in Phase 2 (only their *version* will bump under fixed-versioning when the changeset publishes per D2-28). Their identical `tsup.config.ts` / `tsconfig.json` / `vitest.config.ts` / `tests/smoke.test.ts` shape is the proof that the Phase 1 scaffold is uniform.

---

## Pattern Assignments

### `packages/core/package.json` (config, modified — additive only)

**Analog:** `packages/core/package.json` (current state, lines 1–31) AND `packages/figma/package.json` (lines 31–34 — shows the only block format used in this repo for non-empty deps)

**Existing scaffold to preserve verbatim** (lines 1–31 of current file):
```json
{
  "name": "@designspec/core",
  "type": "module",
  "version": "0.0.0",
  "sideEffects": false,
  "exports": {
    ".": {
      "import": { "types": "./dist/index.d.mts", "default": "./dist/index.mjs" },
      "require": { "types": "./dist/index.d.cts", "default": "./dist/index.cjs" }
    }
  },
  "main": "./dist/index.cjs",
  "module": "./dist/index.mjs",
  "files": ["LICENSE", "README.md", "dist"],
  "publishConfig": { "access": "public" },
  "engines": { "node": ">=22" },
  "scripts": {
    "build": "tsup && node ../../scripts/post-build.mjs index",
    "typecheck": "tsc --noEmit"
  }
}
```

**Pattern: dependency block format** — analog `packages/figma/package.json` lines 31–34 (only example of a populated deps block in the repo):
```json
"dependencies": {
  "@designspec/core": "workspace:*"
}
```
Phase 2 adds two new top-level blocks in the same flat-key style (NOT collapsed onto one line — match the four-space, expanded form in figma's `package.json`):
```json
"peerDependencies": {
  "zod": "^4.4.0"
},
"devDependencies": {
  "zod": "^4.4.0"
}
```

**Why these blocks and not `dependencies`:** see CONTEXT.md D2-01 + RESEARCH.md Pitfall 5 ("Schema poisoning via duplicate `zod` instance" — peerDeps prevents the duplicate-install hazard).

**Why floor `^4.4.0` and not `^4.0.0`:** RESEARCH.md Standard Stack section + Findings #1 — Zod 4.4.0 is what fixed the discriminator-error format the wrapper would otherwise have to hand-roll.

**Pre-modification check:** none of `packages/{figma,mdx,style-dictionary,cli}/package.json` change in Phase 2 (per CONTEXT.md "Reusable Phase 1 wiring" + D2-28 — fixed-versioning bumps their `version` automatically when the changeset publishes; their `package.json` is otherwise unchanged in this phase).

---

### `packages/core/src/index.ts` (barrel, modified — full rewrite)

**Analogs:**
- `packages/core/src/index.ts` (current — single placeholder export, to be deleted)
- `packages/cli/src/figma.ts` (line 1) — only existing example of an `export *` re-export pattern in this repo

**Current placeholder (DELETE)** (`packages/core/src/index.ts` line 1):
```ts
export const __designspec_core_placeholder = 'phase-1-scaffold' as const
```

**Re-export shape in repo** (`packages/cli/src/figma.ts` line 1):
```ts
export * from '@designspec/figma'
```

**Pattern to apply:** flat re-exports per D2-21, NOT a `export *` namespace re-export. RESEARCH.md Anti-Patterns ("Re-exporting schemas under a `schemas` namespace") + Pitfall 6 (`verbatimModuleSyntax` requires inline `type` modifier on type-only re-exports). See RESEARCH.md Pitfall 6's verified code (which is the only actual example):

```ts
// Source: RESEARCH.md Pitfall 6 (verified to compile under verbatimModuleSyntax: true)
// src/index.ts (after Phase 2)
export type {
  Component, Ir, Prop, Slot,
  TokenCollection, TokenMode, TokenReference, TokenValue, TokenVariable,
  VariantMatrix,
} from './ir/index.ts'
export {
  ComponentSchema, findComponent, findToken, IrSchema,
  mapComponents, mapTokens, PropSchema, SlotSchema, TokenCollectionSchema,
  TokenModeSchema, TokenReferenceSchema, TokenValueSchema,
  TokenVariableSchema, validateIr, VariantMatrixSchema,
} from './ir/index.ts'
export type { EmitContext, Emitter, EmitResult, Issue, IssueLocation, Logger, SourceAdapter, SourceContext } from './interfaces/index.ts'
export { consoleLogger, error, info, warn } from './interfaces/index.ts'
export type { Config, ResolvedConfig } from './config/index.ts'
export { ConfigSchema, defineConfig, validateConfig } from './config/index.ts'
export type { Transform, TransformContext } from './pipeline/index.ts'
```

**Why two `export … from './ir/index.ts'` lines (one `type`, one runtime):** RESEARCH.md Pitfall 6 — TS1484 fires under `verbatimModuleSyntax` if a type and a value are in the same `export { … }` statement without inline `type` modifiers.

**Sub-barrel shape inside `ir/index.ts`, `interfaces/index.ts`, `config/index.ts`, `pipeline/index.ts`** — same rule: split `export type { … } from './types.ts'` from `export { … } from './schema.ts' / './helpers.ts' / etc.`.

**File-extension `.ts` in import specifiers:** see "Shared Patterns → Import-specifier extensions" below.

---

### `packages/core/src/ir/types.ts` (model, type-only)

**Analog:** none in the repo.

**Pattern:** RESEARCH.md "Pattern 1" surrounding text + CONTEXT.md `<canonical_refs>` `docs/technical-spec.md` (lines 92–182) for the IR shape itself.

**Imports rule** (from RESEARCH.md Anti-Patterns + Architectural Responsibility Map, "Why this matters" callout): zero runtime imports in this file. No `import { z } from 'zod'`. Only `import type` from sibling type files if needed (none for `types.ts` since it is the leaf).

**Doc-comment requirements** (per CONTEXT.md):
- `Slot.nodeId?: string` — JSDoc MUST contain the exact phrase: *"Emitters MUST NOT serialize this field."* (D2-23)
- `Ir.source.pulledAt: string` — JSDoc MUST contain: *"Consumed by the change manifest only — emitters MUST strip it before writing."* (D2-24)

**Concrete shape (extracted from RESEARCH.md Pattern 1, verified against zod@4.4.3 + TS 5.9):**
```ts
// All ten IR roots ship as named exports here. Sample shapes:
export interface Slot {
  name: string
  description?: string
  preferredComponents: string[]
  hasDefaultContent: boolean
  /** Emitters MUST NOT serialize this field. */ // ← D2-23 verbatim
  nodeId?: string
}

export type Prop =
  | { kind: 'boolean', name: string, default: boolean }
  | { kind: 'text', name: string, default?: string }
  | { kind: 'instanceSwap', name: string, allowedComponents: string[] }
```

`noUncheckedIndexedAccess: true` (Phase 1 `tsconfig.base.json`) means `Component[]` indexing returns `Component | undefined` — design helper signatures (`findComponent` etc.) accordingly.

---

### `packages/core/src/ir/schema.ts` (model, Zod schema layer)

**Analog:** none in the repo.

**Patterns:** RESEARCH.md Pattern 1 (`satisfies z.ZodType<T>`) for non-recursive schemas; RESEARCH.md Pattern 2 (recursive `Component ↔ VariantMatrix` with explicit getter return types) for the one cycle in the IR.

**Imports rule:** `import type { … } from './types.ts'` (every type-only import must use the `type` modifier under `verbatimModuleSyntax: true` — RESEARCH.md Pitfall 6). The runtime `import { z } from 'zod'` is the only non-type import.

**Pattern 1 excerpt** (from RESEARCH.md, verified locally against zod@4.4.3):
```ts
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

**Pattern 2 excerpt — recursive `Component ↔ VariantMatrix`** (from RESEARCH.md, verified):
```ts
// Step 1: forward-declare the const with explicit z.ZodType<T> annotation.
export const ComponentSchema: z.ZodType<Component> = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  source: SourceSchema,
  props: z.array(PropSchema),
  slots: z.array(SlotSchema),
  tokensUsed: z.array(TokenReferenceSchema),
  notes: z.array(z.string()),
  // Step 2: getter resolves cycle at runtime.
  // Step 3: explicit return-type annotation on the getter.
  get variants(): z.ZodNullable<z.ZodType<VariantMatrix>> {
    return z.nullable(VariantMatrixSchema)
  },
})

export const VariantMatrixSchema: z.ZodType<VariantMatrix> = z.object({
  axes: z.array(z.object({ name: z.string(), values: z.array(z.string()) })),
  entries: z.record(z.string(), z.lazy((): z.ZodType<Partial<Component>> =>
    z.object({
      id: z.string().optional(),
      name: z.string().optional(),
      // ... rest of Component fields each marked .optional()
      variants: z.lazy(() => VariantMatrixSchema).nullable().optional(),
    })
  )),
})
```

**Anti-pattern reminder** (RESEARCH.md Anti-Patterns): the `: z.ZodType<T>` const annotation MUST be reserved for the recursive cases only — applying it to `PropSchema` would strip `discriminatedUnion`-specific methods. Use plain `satisfies z.ZodType<T>` for every other schema.

**Forbidden constructs** (D2-03 + RESEARCH.md Anti-Patterns): no `z.transform`, `z.preprocess`, or `z.coerce` anywhere in this file. Normalization belongs in transforms (Phase 3) or adapter normalizers (Phase 4).

---

### `packages/core/src/ir/helpers.ts` (utility, immutable transforms)

**Analog:** none in the repo.

**Pattern:** RESEARCH.md Pattern 5 (immutable IR helpers via spread + map), verified locally for referential-equality invariant (`ir.tokens === mapped.tokens` after `mapComponents`).

**Imports rule:** type-only imports of every IR type used in signatures (`import type { Component, Ir, TokenVariable } from './types.ts'`).

**Verbatim verified excerpt** (from RESEARCH.md Pattern 5):
```ts
import type { Component, Ir, TokenVariable } from './types.ts'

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

**Why `for…of` rather than `flatMap().find()`:** `noUncheckedIndexedAccess: true` (`tsconfig.base.json`) makes `Array.find()` return `T | undefined`, which is honest. The `for…of` shape returns early on first match without allocating an intermediate array.

---

### `packages/core/src/ir/validate.ts` (validator, request-response)

**Analog:** none in the repo.

**Pattern:** RESEARCH.md Pattern 3 (`z.prettifyError` wrapper).

**Imports rule:** `import { z } from 'zod'` (runtime), `import { IrSchema } from './schema.ts'` (runtime), `import type { Ir } from './types.ts'` (type-only).

**Verbatim verified excerpt** (from RESEARCH.md Pattern 3):
```ts
import { z } from 'zod'
import { IrSchema } from './schema.ts'
import type { Ir } from './types.ts'

export function validateIr(input: unknown): Ir {
  const result = IrSchema.safeParse(input)
  if (result.success) return result.data
  // Use z.prettifyError for path + discriminator-option formatting (Zod 4.4 PR #5723).
  // Do NOT hand-roll path traversal — RESEARCH.md "Don't Hand-Roll" explicitly forbids it.
  throw new Error(`Invalid IR:\n${z.prettifyError(result.error)}`)
}
```

**Verified output** (RESEARCH.md probe, 2026-05-07, against zod@4.4.3) — for an invalid `Prop.kind: 'switcher'`:
```
Invalid IR:
✖ Invalid discriminator value. Expected 'boolean' | 'text' | 'instanceSwap'
  → at components[0].props[1].kind
```

This is the user-facing format the test in `tests/ir/validate.test.ts` should pin (RESEARCH.md Open Question 4 recommendation: assert on the exact prettified message for the discriminator-failure case).

---

### `packages/core/src/ir/index.ts` (barrel)

**Analog:** weak — `packages/core/src/index.ts` (current placeholder) only models a single-line export.

**Pattern:** RESEARCH.md Pitfall 6 (verbatim re-export rule). Sub-barrel shape:
```ts
export type { Component, Ir, Prop, Slot, /* … all ten IR types … */ } from './types.ts'
export { ComponentSchema, IrSchema, PropSchema, SlotSchema, /* … all ten schemas … */ } from './schema.ts'
export { findComponent, findToken, mapComponents, mapTokens } from './helpers.ts'
export { validateIr } from './validate.ts'
```

**Why two `export … from './types.ts'` lines aren't needed here** but are needed in the top-level `src/index.ts`: this barrel only re-exports types from `./types.ts` and only runtime values from `./schema.ts` / `./helpers.ts` / `./validate.ts` — no overlap. The top-level barrel mixes types + values from the same sub-barrel, which is what triggers Pitfall 6.

---

### `packages/core/src/interfaces/adapter.ts` (contract, type-only)

**Analog:** none in the repo.

**Pattern:** RESEARCH.md Architectural Responsibility Map ("Public interface contracts") — pure types, no runtime exports. Backed by `docs/technical-spec.md` lines 35–80 / 393–410 for the canonical `SourceAdapter` / `SourceContext` shape (CONTEXT.md `<canonical_refs>`).

**Imports rule:** type-only imports (`import type { … } from '../ir/types.ts'` for the IR types `SourceContext` references).

**Skeleton** (planner fills in fields per technical-spec; this file authors no code excerpt because there is no analog):
```ts
import type { Ir } from '../ir/types.ts'
import type { Logger } from './logger.ts'

export interface SourceContext {
  // per docs/technical-spec.md lines 35–80
}

export interface SourceAdapter {
  // per docs/technical-spec.md lines 393–410
  pull: (ctx: SourceContext) => Promise<Ir>
}
```

---

### `packages/core/src/interfaces/emitter.ts` (contract, type-only)

**Analog:** none in the repo.

**Pattern:** mirrors `interfaces/adapter.ts` (same imports rule, same type-only nature). Spec source: `docs/technical-spec.md` lines 35–80 / 393–410.

**Imports rule:** `import type { Ir } from '../ir/types.ts'`, `import type { Issue } from './issue.ts'`, `import type { Logger } from './logger.ts'`.

**Public API surface (D2-21):** `Emitter`, `EmitContext`, `EmitResult`.

---

### `packages/core/src/interfaces/logger.ts` (contract + reference impl)

**Analog:** none in the repo.

**Pattern:** D2-12 (synchronous interface, four methods) + D2-13 (`consoleLogger` reference impl) + RESEARCH.md "Don't Hand-Roll" (use `console.X` two-arg form, no chalk/picocolors). RESEARCH.md "Open Question 2" recommendation: two-arg form (`console.X(msg, meta)`).

**Imports rule:** none (no IR types referenced).

**Skeleton** (no in-repo analog — derived from RESEARCH.md):
```ts
export interface Logger {
  debug: (message: string, meta?: Record<string, unknown>) => void
  info: (message: string, meta?: Record<string, unknown>) => void
  warn: (message: string, meta?: Record<string, unknown>) => void
  error: (message: string, meta?: Record<string, unknown>) => void
}

export const consoleLogger: Logger = {
  debug(message, meta) { meta ? console.debug(message, meta) : console.debug(message) },
  info(message, meta)  { meta ? console.info(message, meta)  : console.info(message)  },
  warn(message, meta)  { meta ? console.warn(message, meta)  : console.warn(message)  },
  error(message, meta) { meta ? console.error(message, meta) : console.error(message) },
}
```

**Security doc-comment** (per RESEARCH.md Security Domain table, threat row 4): the interface JSDoc for `Logger.meta` MUST contain a "Callers MUST NOT pass secrets to `meta`" warning so Phase 4 (Figma adapter) sees it before logging auth tokens.

---

### `packages/core/src/interfaces/issue.ts` (contract + helpers)

**Analog:** none in the repo.

**Pattern:** D2-11 (helpers return `Omit<Issue, 'source'>`) + technical-spec lines 312 inline comment ("three named functions are the documented public surface").

**Imports rule:** type-only.

**Skeleton:**
```ts
export interface IssueLocation {
  // per docs/technical-spec.md lines 35–80 / 393–410
}

export interface Issue {
  severity: 'info' | 'warn' | 'error'
  message: string
  source: 'transform' | 'adapter' | 'emitter' | 'validate'
  location?: IssueLocation
}

export function warn(message: string, location?: IssueLocation): Omit<Issue, 'source'> {
  return { severity: 'warn', message, ...(location ? { location } : {}) }
}
export function error(message: string, location?: IssueLocation): Omit<Issue, 'source'> {
  return { severity: 'error', message, ...(location ? { location } : {}) }
}
export function info(message: string, location?: IssueLocation): Omit<Issue, 'source'> {
  return { severity: 'info', message, ...(location ? { location } : {}) }
}
```

**Phase 2 success criterion #2** (RESEARCH.md "Phase Requirements → Test Map"): the shape MUST be such that "a single `Issue` value satisfies `EmitResult.issues[number]`, `TransformContext.report`'s arg, and the change manifest's `issues[number]`" — checked in `tests/interfaces/issue.test.ts`.

---

### `packages/core/src/interfaces/index.ts` (barrel)

**Pattern:** RESEARCH.md Pitfall 6 — type-only re-exports use inline `type` modifier:
```ts
export type { EmitContext, Emitter, EmitResult } from './emitter.ts'
export type { Issue, IssueLocation } from './issue.ts'
export { error, info, warn } from './issue.ts'
export type { Logger } from './logger.ts'
export { consoleLogger } from './logger.ts'
export type { SourceAdapter, SourceContext } from './adapter.ts'
```

---

### `packages/core/src/config/types.ts` (model, type-only)

**Analog:** none in the repo.

**Pattern:** D2-14 + D2-15 (`ResolvedConfig extends Config` with documented absolute-path invariant; structural-copy preferred over branded type per Claude's Discretion default).

**Imports rule:** type-only `import type { Transform } from '../pipeline/types.ts'`, plus any source/emitter types.

**Doc-comment requirement** (D2-15): `ResolvedConfig` MUST have a TSDoc explaining "all string paths are absolute" — the invariant is a contract, not a runtime brand.

---

### `packages/core/src/config/schema.ts` (model, Zod schema)

**Analog:** none in the repo (mirrors `ir/schema.ts` shape).

**Pattern:** RESEARCH.md Pattern 1 (`satisfies z.ZodType<Config>` — non-recursive, so no `: z.ZodType<Config>` const annotation per RESEARCH.md Pitfall 2).

```ts
import { z } from 'zod'
import type { Config } from './types.ts'

export const ConfigSchema = z.object({
  // per docs/technical-spec.md
}) satisfies z.ZodType<Config>
```

---

### `packages/core/src/config/defineConfig.ts` (utility, identity helper)

**Analog:** none in the repo.

**Pattern:** D2-17 + RESEARCH.md "Don't Hand-Roll" — pure one-line identity function. ANY logic (path resolution, env interpolation, default merging) is forbidden in Phase 2 (it lives in Phase 7 G2's `resolveConfig()`).

```ts
import type { Config } from './types.ts'

/**
 * Identity function whose only job is to give users type-completion in `designspec.config.ts`.
 * Does NOT validate, resolve paths, or merge defaults — that pipeline lives in the CLI loader.
 */
export function defineConfig(config: Config): Config {
  return config
}
```

**Why this is one line and not three:** RESEARCH.md Anti-Patterns ("Defining `defineConfig` as anything other than `(c: Config) => c`") — adding a body turns it into a runtime function with surprise semantics.

---

### `packages/core/src/config/validate.ts` (validator, request-response)

**Analog:** none in the repo (mirrors `ir/validate.ts`).

**Pattern:** RESEARCH.md Pattern 3 (`z.prettifyError` wrapper).
```ts
import { z } from 'zod'
import { ConfigSchema } from './schema.ts'
import type { Config } from './types.ts'

export function validateConfig(input: unknown): Config {
  const result = ConfigSchema.safeParse(input)
  if (result.success) return result.data
  throw new Error(`Invalid Config:\n${z.prettifyError(result.error)}`)
}
```

**Return type contract** (D2-16): returns `Config` (user-written shape), NOT `ResolvedConfig`. The CLI loader does the resolve step in Phase 7.

---

### `packages/core/src/config/index.ts` (barrel)

**Pattern:** RESEARCH.md Pitfall 6:
```ts
export type { Config, ResolvedConfig } from './types.ts'
export { ConfigSchema } from './schema.ts'
export { defineConfig } from './defineConfig.ts'
export { validateConfig } from './validate.ts'
```

---

### `packages/core/src/pipeline/types.ts` (contract, type-only)

**Analog:** none in the repo.

**Pattern:** D2-18 — types only, no runner. References imported as type-only.

```ts
import type { Ir } from '../ir/types.ts'
import type { Issue } from '../interfaces/issue.ts'
import type { Logger } from '../interfaces/logger.ts'
import type { ResolvedConfig } from '../config/types.ts'

export interface TransformContext {
  config: ResolvedConfig
  report: (issue: Omit<Issue, 'source'>) => void
  log: Logger
}

export type Transform = (ir: Ir, ctx: TransformContext) => Ir
```

**Why `Omit<Issue, 'source'>` matches `report`'s signature:** D2-11 — Phase 3's `runPipeline` will stamp `source: 'transform'` automatically; transforms must NOT supply it themselves.

---

### `packages/core/src/pipeline/index.ts` (barrel)

**Pattern:** RESEARCH.md Pitfall 6 — type-only re-export only (no runtime symbols in Phase 2):
```ts
export type { Transform, TransformContext } from './types.ts'
```

---

### `packages/core/tests/types/equals.ts` (utility — type helper)

**Analog:** none in the repo.

**Pattern:** RESEARCH.md Pattern 4 Approach B + CONTEXT.md `<specifics>` "Compile-time drift test (D2-05)".

**Verbatim from RESEARCH.md (verified compile-time failure mode):**
```ts
export type Equals<A, B>
  = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
```

**Why a `.ts` file (not `.test-d.ts`) and why this lives under `tests/types/`:** RESEARCH.md Open Question 1 recommendation — Approach B (`Equals` helper in plain `.ts`) avoids the `--typecheck` flag complication of Pitfall 4. Drift surfaces under `pnpm typecheck` (already in CI per Phase 1 D1-19), no vitest config change needed.

---

### `packages/core/tests/types/ir-types.test.ts` and `config-types.test.ts` (type tests)

**Analog:** none in the repo.

**Pattern:** RESEARCH.md Pattern 4 Approach B (verified failure mode `TS2322: Type 'true' is not assignable to type 'false'.`).

**Verbatim:**
```ts
import type { z } from 'zod'
import { ComponentSchema, IrSchema /* … all ten IR roots … */ } from '../../src/ir/schema.ts'
import type { Component, Ir /* … */ } from '../../src/ir/types.ts'
import type { Equals } from './equals.ts'

const _assertIr: Equals<z.infer<typeof IrSchema>, Ir> = true
const _assertComponent: Equals<z.infer<typeof ComponentSchema>, Component> = true
// … one assertion per IR root and per Config root.
void _assertIr; void _assertComponent
```

**File extension:** `.test.ts` (NOT `.test-d.ts`) — RESEARCH.md Pitfall 4 — this approach catches drift via `tsc`, not vitest's typecheck mode.

**Test runtime body:** can be empty `it('compiles', () => {})` or none at all (the assertion is in the constants). The `vitest.config.ts` `include: ['tests/**/*.test.ts']` glob will pick it up either way; if the file has no `describe`/`it`, vitest 4 logs a warning but does not fail. Recommend adding a single `it('Equals assertions hold at compile time', () => {})` no-op so the file shows up in the test summary.

---

### `packages/core/tests/fixtures/{empty-ir,single-button,multi-mode-tokens,invalid-ir}.ts` (fixtures)

**Analog:** none in the repo.

**Pattern:** D2-26 (hand-written TypeScript objects typed against the IR, NOT JSON).

**Imports rule:**
```ts
import type { Ir } from '../../src/ir/types.ts'
// `satisfies` (NOT `: Ir`) so the literal type is preserved for property-level assertions.
export const emptyIr = { source: { … }, tokens: [], components: [] } satisfies Ir
```

**Why `satisfies` over `: Ir`:** the `satisfies` literal-narrowing trick lets tests do `expect(emptyIr.components).toHaveLength(0)` without the type collapsing to `readonly Component[]`-or-broader.

**`invalid-ir.ts`** (D2-26 + RESEARCH.md Open Question 4 recommendation): export multiple deliberately-broken IRs — at least one per major schema branch — typed as `unknown` (since they don't satisfy `Ir`):
```ts
export const invalidPropDiscriminator: unknown = { /* one component with a Prop.kind: 'switcher' */ }
export const invalidTokenValueDiscriminator: unknown = { /* token with an unknown TokenValue.kind */ }
// etc.
```

---

### `packages/core/tests/ir/helpers.test.ts` (unit test)

**Analog:** `packages/core/tests/smoke.test.ts` (lines 1–8) — vitest-shape skeleton only.

**Imports excerpt to copy** (lines 1–2):
```ts
import { describe, expect, it } from 'vitest'
import { __designspec_core_placeholder } from '../src/index.js'
```

**Pattern:** the `describe → it → expect` shape (lines 4–8) is the only template. **Critical deviation:** the `'../src/index.js'` specifier in the smoke test uses the legacy `.js` extension (which TypeScript-NodeNext requires for runtime resolution). Phase 2 tests SHOULD use the corresponding source-relative form (`../../src/ir/helpers.ts` for direct imports OR `'@designspec/core'` once the public surface is wired through workspace resolution — but only when testing the public barrel; unit tests of internal modules import direct paths).

**Note on `.ts` vs `.js` extension:** RESEARCH.md does not contradict this — see "Shared Patterns → Import-specifier extensions" below for the planner's call.

**Pattern excerpt (smoke test lines 4–8) to be replaced wholesale** with:
```ts
import { describe, expect, it } from 'vitest'
import { findComponent, findToken, mapComponents, mapTokens } from '../../src/ir/helpers.ts'
import { multiModeTokens } from '../fixtures/multi-mode-tokens.ts'
import { singleButton } from '../fixtures/single-button.ts'

describe('ir/helpers', () => {
  it('findComponent returns the matching component', () => {
    expect(findComponent(singleButton, c => c.id === 'Button')?.name).toBe('Button')
  })
  it('mapComponents preserves referential equality on tokens', () => {
    const result = mapComponents(singleButton, c => c) // identity
    expect(result.tokens).toBe(singleButton.tokens) // RESEARCH.md Pattern 5 invariant
  })
  // … one test per helper × fixture matrix
})
```

**Why the `.tokens === ` invariant test:** RESEARCH.md "Phase Requirements → Test Map" criterion #4 — Phase 2 success criterion #4 (helpers) requires asserting `mapComponents` returns a new IR with referential equality on the unchanged branch.

---

### `packages/core/tests/ir/validate.test.ts` (unit test)

**Analog:** `packages/core/tests/smoke.test.ts` lines 1–8 (test skeleton only).

**Pattern:** RESEARCH.md "Verified `validateIr` output" (Code Examples section) — pin the exact prettified message for at least the discriminator-failure case (RESEARCH.md Open Question 4 recommendation).

**Test outline:**
```ts
import { describe, expect, it } from 'vitest'
import { validateIr } from '../../src/ir/validate.ts'
import { emptyIr } from '../fixtures/empty-ir.ts'
import { singleButton } from '../fixtures/single-button.ts'
import { multiModeTokens } from '../fixtures/multi-mode-tokens.ts'
import * as invalid from '../fixtures/invalid-ir.ts'

describe('validateIr', () => {
  it('accepts empty IR', () => { expect(() => validateIr(emptyIr)).not.toThrow() })
  it('accepts single-button fixture', () => { expect(validateIr(singleButton)).toEqual(singleButton) })
  it('accepts multi-mode tokens', () => { expect(validateIr(multiModeTokens)).toEqual(multiModeTokens) })

  it('rejects invalid Prop discriminator with prettified message', () => {
    expect(() => validateIr(invalid.invalidPropDiscriminator))
      .toThrow(/components\[0\]\.props\[1\]\.kind/)
    expect(() => validateIr(invalid.invalidPropDiscriminator))
      .toThrow(/Expected 'boolean' \| 'text' \| 'instanceSwap'/)
  })
  // … one negative test per major schema branch (D2-26)
})
```

---

### `packages/core/tests/interfaces/issue.test.ts` (unit test)

**Analog:** `packages/core/tests/smoke.test.ts` (test skeleton only).

**Pattern:** D2-11 + Phase 2 success criterion #2 — assert that `Issue`-shaped values flow through every consumer surface (`EmitResult.issues[number]`, `TransformContext.report` arg, change-manifest issue entries).

```ts
import { describe, expect, it } from 'vitest'
import { error, info, warn } from '../../src/interfaces/issue.ts'

describe('issue helpers', () => {
  it('warn returns Omit<Issue, source>', () => {
    expect(warn('msg')).toEqual({ severity: 'warn', message: 'msg' })
  })
  it('warn carries location when supplied', () => {
    expect(warn('msg', { file: 'a' })).toMatchObject({ location: { file: 'a' } })
  })
  // identity test — same value satisfies all three consumer slots (B4 acceptance)
})
```

---

### `packages/core/tests/interfaces/logger.test.ts` (unit test, event-driven)

**Analog:** `packages/core/tests/smoke.test.ts` (test skeleton only). NO existing example of `vi.spyOn(console, …)` in this repo.

**Pattern:** vitest's standard `vi.spyOn` shape (RESEARCH.md doesn't contain a verified excerpt — planner authors against vitest docs). Skeleton:

```ts
import { describe, expect, it, vi } from 'vitest'
import { consoleLogger } from '../../src/interfaces/logger.ts'

describe('consoleLogger', () => {
  it('routes debug → console.debug with two-arg meta', () => {
    const spy = vi.spyOn(console, 'debug').mockImplementation(() => {})
    consoleLogger.debug('msg', { foo: 1 })
    expect(spy).toHaveBeenCalledWith('msg', { foo: 1 })
    spy.mockRestore()
  })
  it('omits second arg when meta is undefined', () => {
    const spy = vi.spyOn(console, 'info').mockImplementation(() => {})
    consoleLogger.info('msg')
    expect(spy).toHaveBeenCalledWith('msg') // exactly one arg
    spy.mockRestore()
  })
  // one test per method × meta-presence matrix
})
```

---

### `packages/core/tests/config/{validate,defineConfig}.test.ts` (unit tests)

**Analog:** `packages/core/tests/smoke.test.ts` skeleton + the `ir/validate.test.ts` and helper-test patterns above (mirror them for Config).

**Pattern for `defineConfig.test.ts`** — D2-17 + identity check:
```ts
import { describe, expect, it } from 'vitest'
import { defineConfig } from '../../src/config/defineConfig.ts'

describe('defineConfig', () => {
  it('returns the input unchanged (identity)', () => {
    const cfg = { /* minimal valid Config */ } as const
    expect(defineConfig(cfg)).toBe(cfg) // referential equality, not just deep-equal
  })
  it('preserves type inference at the call site', () => {
    // type-level smoke: the assignment to `Config` typechecks
    const cfg: import('../../src/config/types.ts').Config = defineConfig({ /* … */ })
    expect(cfg).toBeDefined()
  })
})
```

---

### `packages/core/tests/public-surface.test.ts` (smoke test, NEW)

**Analog:** `packages/core/tests/smoke.test.ts` (lines 1–8) — closest match in the repo. New file overhauls the placeholder smoke into a public-API smoke (RESEARCH.md Open Question 3 recommendation: catches the entire class of barrel re-export bugs that Pitfall 3 describes).

**Pattern:**
```ts
import { describe, expect, it } from 'vitest'
import * as core from '../src/index.ts'

describe('@designspec/core public surface', () => {
  // Every name from D2-21 — the planner enumerates the full list.
  const expected = [
    // schemas (10) — runtime values
    'IrSchema', 'TokenCollectionSchema', 'TokenModeSchema', 'TokenVariableSchema',
    'TokenValueSchema', 'ComponentSchema', 'PropSchema', 'SlotSchema',
    'TokenReferenceSchema', 'VariantMatrixSchema',
    // validators + helpers (5)
    'validateIr', 'findComponent', 'findToken', 'mapComponents', 'mapTokens',
    // issue helpers + logger ref (4)
    'warn', 'error', 'info', 'consoleLogger',
    // config (3 runtime values)
    'ConfigSchema', 'validateConfig', 'defineConfig',
  ] as const

  for (const name of expected) {
    it(`exports ${name}`, () => {
      expect((core as Record<string, unknown>)[name]).toBeDefined()
    })
  }
})
```

**Pitfall 3 specifically:** if a sub-barrel uses `import { X } from './x.ts'; export { X }` instead of `export { X } from './x.ts'`, tsup's rolled-up `dist/index.d.mts` may be missing the type — the runtime test above would NOT catch that (it tests runtime, not types). The drift tests in `tests/types/` cover the type side.

---

### DELETE `packages/core/tests/smoke.test.ts`

The placeholder constant `__designspec_core_placeholder` is removed when `src/index.ts` is rewritten, so the test that asserts on it MUST be deleted in the same atomic plan that rewrites `src/index.ts`. The `public-surface.test.ts` (above) replaces its purpose with stronger semantics.

---

## Shared Patterns

### Authentication / Authorization

n/a. Phase 2 has no auth surface (RESEARCH.md Security Domain V2/V3/V4 = "no").

### Error Handling

**Source:** RESEARCH.md Pattern 3 (`z.prettifyError` wrapper).
**Apply to:** `src/ir/validate.ts`, `src/config/validate.ts`.

**Standard form** (verified verbatim — RESEARCH.md):
```ts
import { z } from 'zod'

const result = SomeSchema.safeParse(input)
if (result.success) return result.data
throw new Error(`Invalid ${LabelHere}:\n${z.prettifyError(result.error)}`)
```

**Throw `Error`, NOT `ZodError`** — the public contract is a single readable string, not a structured Zod error. Consumers downstream of `core` (Phase 4–7) catch `Error`.

### Validation

**Source:** RESEARCH.md Pattern 1 (`satisfies z.ZodType<T>`) — every Phase 2 schema follows this pattern.
**Apply to:** `src/ir/schema.ts`, `src/config/schema.ts`.

**Reminder:** see Anti-Patterns above — only annotate the const with `: z.ZodType<T>` on recursive schemas (`ComponentSchema`, `VariantMatrixSchema`); use `satisfies` everywhere else.

### Imports — type-only modifier under `verbatimModuleSyntax`

**Source:** RESEARCH.md Pitfall 6.
**Apply to:** every `.ts` file in `src/` and `tests/`.

**Rule:**
- `import type { … } from '…'` for types.
- `import { … } from '…'` for runtime values.
- In barrels: split into `export type { … } from './…'` + `export { … } from './…'` lines whenever a sub-module exports both.
- Failure mode: `error TS1484: 'Ir' is a type and must be imported using a type-only import when 'verbatimModuleSyntax' is enabled.`

### Imports — `.ts` extension in import specifiers

**Existing repo state:**
- `packages/core/src/index.ts` has no imports (placeholder).
- `packages/core/tests/smoke.test.ts` line 2 uses `'../src/index.js'` (legacy `.js` extension under `module: NodeNext`).
- `packages/cli/src/figma.ts` line 1 uses `'@designspec/figma'` (workspace-package import, no extension needed).

**Phase 2 decision the planner must make:** RESEARCH.md Pattern 1 / 2 / 3 / 5 examples all use `'./types.ts'` (`.ts` extension). Phase 1 only ships one cross-file import in tests, and it uses `.js`. Under `module: NodeNext` + `moduleResolution: NodeNext` + TS 5.9, both `.ts` and `.js` specifiers compile, but **`.ts` is NodeNext's documented form for first-party source files**, and Phase 2's RESEARCH.md examples all use `.ts`. **Recommend the planner standardize on `.ts` for all in-package source-and-test imports** and convert the smoke test's `.js` usage when it gets deleted (no migration needed — only the smoke test uses `.js`).

### Test file naming

**Source:** `packages/core/tests/smoke.test.ts` (file extension `.test.ts`) + `packages/core/vitest.config.ts` line 6 (`include: ['src/**/*.test.ts', 'tests/**/*.test.ts']`).
**Apply to:** every Phase 2 test, including type drift tests (`tests/types/ir-types.test.ts`, NOT `.test-d.ts`) — RESEARCH.md Pitfall 4 explains why `.test-d.ts` would be silently skipped without `--typecheck`.

### Test framework imports

**Source:** `packages/core/tests/smoke.test.ts` line 1.
**Apply to:** every Phase 2 unit test.

```ts
import { describe, expect, it } from 'vitest'
// + `vi` for spies (`tests/interfaces/logger.test.ts` adds vi)
```

### Package metadata (additive modifications only)

**Source:** `packages/core/package.json` (current — preserve verbatim) + `packages/figma/package.json` lines 31–34 (deps-block format).
**Apply to:** the only `package.json` Phase 2 modifies — `packages/core/package.json`.

**Phase 1 invariants Phase 2 MUST preserve:**
- `name`, `type: "module"`, `version: "0.0.0"`, `sideEffects: false`.
- `exports` block with the four `types`-first conditions (D1-12).
- `main` / `module` / `files` / `publishConfig` / `engines` / `scripts` blocks unchanged.

**Additions (and only these additions):**
```json
"peerDependencies": { "zod": "^4.4.0" },
"devDependencies": { "zod": "^4.4.0" }
```

### Doc-comment contracts (must-include phrases)

**Source:** CONTEXT.md D2-23, D2-24.
**Apply to:** `src/ir/types.ts` only.

| Field | Verbatim phrase required in TSDoc |
|-------|-----------------------------------|
| `Slot.nodeId` | `Emitters MUST NOT serialize this field.` |
| `Ir.source.pulledAt` | `Consumed by the change manifest only — emitters MUST strip it before writing.` |

These doc-comments are an enforcement target for Phase 5 (MDX emitter) and Phase 7 (CLI). Phase 2 doesn't enforce them at runtime; it ships the contract.

### Build configuration (NOT modified by Phase 2)

`packages/core/tsup.config.ts`, `tsconfig.json`, and `vitest.config.ts` are inherited from Phase 1 unchanged. Phase 2's source files MUST work with the existing config:
- `tsup.config.ts` line 12: `entry: ['src/index.ts']` — single entry; Phase 2's barrel structure rolls everything up under one `dist/index.{mjs,cjs,d.mts,d.cts}`.
- `tsup.config.ts` lines 18–22: `outExtension` callback handles dual-extension output (post-build script renames `.d.ts` → `.d.mts`/`.d.cts`).
- `tsconfig.json` line 7: `include: ["src/**/*", "tests/**/*"]` — Phase 2's new directories under both are picked up automatically.

---

## No Analog Found

19 of 32 files have no in-repo analog. Planner MUST reference RESEARCH.md by Pattern number in the per-file actions:

| File | Pattern Reference |
|------|-------------------|
| `src/ir/types.ts` | docs/technical-spec.md lines 92–182 (IR shape), CONTEXT.md D2-23/D2-24 (doc-comment contracts) |
| `src/ir/schema.ts` | RESEARCH.md Pattern 1 + Pattern 2 (recursive `Component ↔ VariantMatrix`) |
| `src/ir/helpers.ts` | RESEARCH.md Pattern 5 (verbatim) |
| `src/ir/validate.ts` | RESEARCH.md Pattern 3 (verbatim) |
| `src/interfaces/adapter.ts` | docs/technical-spec.md lines 35–80, 393–410 |
| `src/interfaces/emitter.ts` | docs/technical-spec.md lines 35–80, 393–410 |
| `src/interfaces/logger.ts` | CONTEXT.md D2-12, D2-13; RESEARCH.md "Don't Hand-Roll" |
| `src/interfaces/issue.ts` | CONTEXT.md D2-11; docs/technical-spec.md line 312 inline comment |
| `src/config/types.ts` | CONTEXT.md D2-14, D2-15 |
| `src/config/schema.ts` | RESEARCH.md Pattern 1 (mirrors `ir/schema.ts`) |
| `src/config/defineConfig.ts` | CONTEXT.md D2-17; RESEARCH.md Anti-Patterns |
| `src/config/validate.ts` | RESEARCH.md Pattern 3 (mirrors `ir/validate.ts`) |
| `src/pipeline/types.ts` | CONTEXT.md D2-18 |
| `tests/types/equals.ts` | RESEARCH.md Pattern 4 Approach B (verbatim) |
| `tests/types/ir-types.test.ts` | RESEARCH.md Pattern 4 Approach B + CONTEXT.md D2-05 |
| `tests/types/config-types.test.ts` | RESEARCH.md Pattern 4 Approach B |
| `tests/fixtures/empty-ir.ts` | CONTEXT.md D2-26 |
| `tests/fixtures/single-button.ts` | CONTEXT.md D2-26 + docs/technical-spec.md lines 92–182 |
| `tests/fixtures/multi-mode-tokens.ts` | CONTEXT.md D2-26 |
| `tests/fixtures/invalid-ir.ts` | CONTEXT.md D2-26 + RESEARCH.md Open Question 4 |

---

## Metadata

**Analog search scope (read-only):**
- `packages/core/` (full tree — 7 files)
- `packages/figma/` (full tree — 7 files)
- `packages/mdx/` (full tree — 6 files)
- `packages/style-dictionary/` (full tree — 6 files)
- `packages/cli/` (full tree — 8 files)
- `tsconfig.base.json`, root `vitest.config.ts`, root `package.json`
- CONTEXT.md, RESEARCH.md, Phase 1 CONTEXT.md (already in upstream input)

**Files scanned for analogs:** 38

**Analogs found by quality:**
- exact: 1 (`packages/core/package.json` for the additive modification)
- role-match: 8 (`packages/core/tests/smoke.test.ts` as test-shape skeleton, `packages/cli/src/figma.ts` partial for re-export shape)
- weak (placeholder-only): 4 sub-barrels seeded by `packages/core/src/index.ts` placeholder
- NO ANALOG: 19 (require RESEARCH.md Patterns 1–5 + technical-spec lines + CONTEXT.md D-decisions instead)

**Pattern extraction date:** 2026-05-07

**Key risks the planner must guard against:**
1. Forgetting RESEARCH.md Pitfall 6 in barrels → TS1484 errors across the public surface.
2. Annotating non-recursive schemas with `: z.ZodType<T>` const annotation → loses ZodObject methods (RESEARCH.md Pitfall 2).
3. Skipping the recursive-schema annotations in `ComponentSchema`/`VariantMatrixSchema` → TS7022/TS7023/TS2615 (RESEARCH.md Pitfall 1).
4. Naming type-drift tests `*.test-d.ts` → silently skipped without `--typecheck` (RESEARCH.md Pitfall 4). Use `.test.ts` per Approach B.
5. Forgetting to delete `packages/core/tests/smoke.test.ts` in the same atomic plan that rewrites `src/index.ts` → smoke test fails because `__designspec_core_placeholder` no longer exists.
6. `packages/core/tests/smoke.test.ts` line 2 uses `'../src/index.js'`; Phase 2 examples use `'…/types.ts'` — planner MUST pick a project-wide convention and apply it consistently in every new file.
