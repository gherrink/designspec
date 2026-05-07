# Phase 3: Pipeline & built-in transforms — Pattern Map

**Mapped:** 2026-05-07
**Files analyzed:** 14 (12 NEW + 4 MODIFIED, with `loose-variants.ts` and `single-button.ts` extension classified once)
**Analogs found:** 13 / 14 (the runner has no exact analog; closest pattern excerpts assembled from `validate.ts` + `mapComponents`)
**Mode:** TDD (per D3-30) — every test plan precedes its implementation in the same plan/commit unit.

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `packages/core/src/pipeline/runner.ts` (NEW) | runner / orchestrator | request-response (sync transform) | `packages/core/src/config/validate.ts` (closure + throw) + `packages/core/src/ir/helpers.ts::mapComponents` (sync `Ir → Ir` reduce) | composite (no exact analog) |
| `packages/core/src/transforms/filter.ts` (NEW) | transform factory | transform (sync `Ir → Ir`) | `packages/core/src/ir/helpers.ts::mapComponents` + `mapTokens` | role-and-flow match |
| `packages/core/src/transforms/rename.ts` (NEW) | transform factory | transform (sync `Ir → Ir`) | `packages/core/src/ir/helpers.ts::mapComponents` | role-and-flow match |
| `packages/core/src/transforms/groupVariants.ts` (NEW) | transform factory + pure helper | transform (sync `Ir → Ir`) | `packages/core/src/ir/helpers.ts::mapComponents` (helper-vs-transform split mirrors helper-vs-validator split in `ir/`) | role match |
| `packages/core/src/transforms/annotate.ts` (NEW) | transform factory | transform (sync `Ir → Ir`) | `packages/core/src/ir/helpers.ts::mapComponents` | role-and-flow match |
| `packages/core/src/transforms/index.ts` (NEW) | sub-barrel | barrel re-export (split-form) | `packages/core/src/interfaces/index.ts` (mixed type+runtime barrel) | exact |
| `packages/core/src/pipeline/index.ts` (MODIFIED) | sub-barrel | barrel re-export (add runtime) | `packages/core/src/config/index.ts` (mixed type+runtime barrel) | exact |
| `packages/core/src/index.ts` (MODIFIED) | top-level barrel | barrel re-export (add runtime) | `packages/core/src/index.ts` itself (Pipeline block at lines 30-33, 49-66) | exact (in-place pattern) |
| `packages/core/tests/pipeline/runner.test.ts` (NEW) | unit test | test (describe-per-fn, ref-preservation) | `packages/core/tests/ir/helpers.test.ts` | exact |
| `packages/core/tests/transforms/filter.test.ts` (NEW) | unit test | test | `packages/core/tests/ir/helpers.test.ts` | exact |
| `packages/core/tests/transforms/rename.test.ts` (NEW) | unit test | test | `packages/core/tests/ir/helpers.test.ts` | exact |
| `packages/core/tests/transforms/groupVariants.test.ts` (NEW) | unit test | test | `packages/core/tests/ir/helpers.test.ts` | exact |
| `packages/core/tests/transforms/annotate.test.ts` (NEW) | unit test | test | `packages/core/tests/ir/helpers.test.ts` | exact |
| `packages/core/tests/fixtures/loose-variants.ts` (NEW) | test fixture | data | `packages/core/tests/fixtures/single-button.ts` | exact |
| `packages/core/tests/fixtures/single-button.ts` (MODIFIED, optional per D3-31) | test fixture | data | `packages/core/tests/fixtures/single-button.ts` itself | exact (in-place) |
| `packages/core/tests/public-surface.test.ts` (MODIFIED) | drift-guard test | test | `packages/core/tests/public-surface.test.ts` itself | exact (in-place) |
| `.changeset/phase-3-pipeline-transforms.md` (NEW) | changeset | data | `.changeset/phase-2-core-ir-interfaces.md` | exact |

---

## Pattern Assignments

### `packages/core/src/pipeline/runner.ts` (runner, request-response)

**Role:** Owns the `report` closure that stamps `source: 'transform'`; threads transforms in order; returns `{ ir, issues }`. Per D3-02/D3-03/D3-04 — no try/catch.

**No exact analog** — closest hybrids:
1. **Closure pattern** for the `report` helper: same shape as how `consoleLogger.debug` (`packages/core/src/interfaces/logger.ts:38-42`) closes over `console.debug`. The runner's local `issues: Issue[]` is closed over by the `report` callback inserted into `TransformContext`.
2. **Reduce-style sequential application** of pure functions over `Ir`: same shape as `mapComponents` in `packages/core/src/ir/helpers.ts:36-38`, but reduces `transforms[]` instead of `components[]`.
3. **`{ written, removed, issues }` return convention**: see `EmitResult` in `packages/core/src/interfaces/emitter.ts:25-32` — D3-03 explicitly cites this as the model for `{ ir, issues }`.

**Imports pattern** (compose from `packages/core/src/pipeline/types.ts:1-4` + `packages/core/src/config/validate.ts:1-3`):
```typescript
import type { Issue } from '../interfaces/issue.ts'
import type { Ir } from '../ir/types.ts'
import type { Transform, TransformContext } from './types.ts'
```

**Signature** (locked by D3-02):
```typescript
export function runPipeline(
  ir: Ir,
  transforms: Transform[],
  ctx: Omit<TransformContext, 'report'>,
): { ir: Ir; issues: Issue[] } { /* … */ }
```

**Closure / threading pattern to copy** (composed from `mapComponents` shape + closure-over-array pattern):
```typescript
const issues: Issue[] = []
const report: TransformContext['report'] = issue => {
  issues.push({ ...issue, source: 'transform' })
}
const fullCtx: TransformContext = { ...ctx, report }
let current = ir
for (const t of transforms) current = t(current, fullCtx)
return { ir: current, issues }
```

**No try/catch** (D3-04, locked) — the `for` loop above lets exceptions propagate. Phase 7 attaches the transform name/index. Mirrors the same "no swallow" stance as `validateIr` / `validateConfig` (`packages/core/src/config/validate.ts:30`) which throw plain `Error` and let the caller decide.

**No `console.*`** (D3-28 / D2-13) — the runner only uses the `log` field that `ctx` already carries; it does not log itself in v1.

---

### `packages/core/src/transforms/filter.ts` (transform factory, sync `Ir → Ir`)

**Analog:** `packages/core/src/ir/helpers.ts::mapComponents` + `mapTokens` (lines 36-55) — the IR walks `filter` performs are exactly two `mapComponents`/`mapTokens` calls plus a follow-up `mapComponents` for cleanup.

**Imports pattern** (apply the project's split-import convention from D1-05 + RESEARCH.md):
```typescript
import type { Component, Ir, TokenVariable } from '../ir/types.ts'
import type { Transform } from '../pipeline/types.ts'
import { warn, info } from '../interfaces/issue.js'
import { mapComponents, mapTokens } from '../ir/helpers.js'
```
- Type-only imports use `.ts` specifier with `import type`.
- Runtime imports use `.js` specifier.
- Same convention as every existing barrel (e.g. `packages/core/src/config/index.ts:12-15`).

**Factory signature** (D3-10, D3-27):
```typescript
type FilterOpts = {
  components?: (c: Component) => boolean
  tokens?: (t: TokenVariable) => boolean
}
export function filter(opts: FilterOpts): Transform {
  return (ir, ctx) => { /* … */ }
}
```

**IR-walk pattern to copy** (verbatim from `packages/core/src/ir/helpers.ts:36-55`):
```typescript
// First pass: drop entries whose predicate returns false.
const filtered = mapComponents(
  mapTokens(ir, t => /* predicate or unchanged */),
  c => /* predicate or unchanged */,
)
// Note: mapComponents/mapTokens cannot DROP entries directly. Use Array.filter
// + spread, OR the planner adds a `filterComponents`/`filterTokens` helper to
// `src/ir/helpers.ts`. (The current helpers preserve length; deletion needs
// a different shape.)
```

**Issue construction pattern** (D3-12, D3-27 — **never** construct Issue literals; always use `warn`/`error`/`info`):
```typescript
ctx.report(info(
  `filter: dropped reference to '${droppedName}' from Prop.allowedComponents on '${ownerName}'`,
  { componentName: ownerName },
))
```
Pattern excerpted directly from `packages/core/src/interfaces/issue.ts:50-52` (the `info` helper signature) + `tests/interfaces/issue.test.ts:11-13` (`location` usage).

**Token alias warn pattern** (D3-13):
```typescript
ctx.report(warn(
  `filter: token alias on '${aliasingTokenName}' references filtered-out token id '${ref}'`,
  { tokenName: aliasingTokenName },
))
```

**Determinism reminder:** When iterating over filtered-out names for cleanup messages, sort the list (`[...names].sort()`) before reporting so issue order is deterministic. Mirrors the deterministic-ordering rule cited for `groupVariants` in D3-20 / Claude's Discretion default.

---

### `packages/core/src/transforms/rename.ts` (transform factory, sync `Ir → Ir`)

**Analog:** `packages/core/src/ir/helpers.ts::mapComponents` (lines 36-38) — `rename` is a pair of `mapComponents` + `mapTokens` walks, both lookup-driven.

**Imports pattern:**
```typescript
import type { Ir } from '../ir/types.ts'
import type { Transform } from '../pipeline/types.ts'
import { warn } from '../interfaces/issue.js'
import { mapComponents, mapTokens } from '../ir/helpers.js'
```

**Factory signature** (D3-14):
```typescript
type RenameOpts = {
  components?: (name: string) => string
  tokens?: (path: string) => string
}
export function rename(opts: RenameOpts): Transform {
  return (ir, ctx) => { /* … */ }
}
```

**Lookup-build pattern to copy** (from D3-17 — build once, walk once):
```typescript
// 1. Build component name lookup ONCE per name (mapper may not be idempotent).
const componentMap = new Map<string, string>()
for (const c of ir.components) {
  const next = opts.components ? opts.components(c.name) : c.name
  if (next !== c.name) componentMap.set(c.name, next)
}
// 2. Detect collisions (D3-17): two distinct old names → same new name.
const seen = new Map<string, string>()
for (const [oldN, newN] of componentMap) {
  const collidedWith = seen.get(newN)
  if (collidedWith !== undefined) {
    ctx.report(warn(
      `rename: components '${collidedWith}' and '${oldN}' both map to '${newN}'`,
    ))
  }
  seen.set(newN, oldN)
}
// 3. Walk IR ONCE using the lookup.
const renamed = mapComponents(ir, c => /* rewrite c.name and ref arrays via componentMap */)
```

**Walk pattern to copy** (verbatim from `packages/core/src/ir/helpers.ts:36-38`):
```typescript
return mapComponents(ir, c => ({
  ...c,
  name: componentMap.get(c.name) ?? c.name,
  // also rewrite c.props (instanceSwap.allowedComponents) and c.slots (preferredComponents)
  // using componentMap; these are pure string-array rewrites.
}))
```

**Token rename pattern:**
```typescript
return mapTokens(ir, t => ({ ...t, name: tokenMap.get(t.name) ?? t.name }))
// Then a follow-up mapComponents walk to rewrite tokenName in tokensUsed[].
```

**Pre-existing dangling refs untouched** (D3-18) — when mapping `Prop.allowedComponents`, leave names that were never registered as `Component.name` alone. Cleanup is `filter`'s responsibility, not `rename`'s.

**Token aliases NOT rewritten** (D3-16, D3-13) — `TokenValue.alias.ref` is a `TokenVariable.id` (per inline comment at `packages/core/src/ir/types.ts:65`), not a name. Renaming names doesn't change ids.

---

### `packages/core/src/transforms/groupVariants.ts` (transform factory + pure helper, sync `Ir → Ir`)

**Analog:** `packages/core/src/ir/helpers.ts` — same "pure helper, no closure over state" shape. The exported `groupVariantsHelper` (D3-21, name TBD by planner) sits side-by-side with the factory in this file.

**Imports pattern:**
```typescript
import type { Component, Ir, VariantMatrix } from '../ir/types.ts'
import type { Transform } from '../pipeline/types.ts'
import { warn, info } from '../interfaces/issue.js'
```
(No `mapComponents` here — `groupVariants` rebuilds `components[]` itself rather than walking it.)

**Opts signature** (D3-19, locked):
```typescript
type GroupVariantsOpts = {
  match: (c: Component) => boolean
  into: {
    name: string
    axis: string
    valueFromName: (c: Component) => string
  }
}
```

**Pure helper signature** (D3-21):
```typescript
// Phase 4 imports THIS function from @designspec/core.
export function groupVariantsHelper(ir: Ir, opts: GroupVariantsOpts): {
  ir: Ir
  issues: ReturnType<typeof warn>[]   // factory wraps + reports via ctx.report
}
```
The helper returns `issues[]` rather than calling `ctx.report` directly — so Phase 4's normalizer can route them through whatever context it has (the figma adapter has no `TransformContext`).

**Factory** wraps the helper:
```typescript
export function groupVariants(opts: GroupVariantsOpts): Transform {
  return (ir, ctx) => {
    const { ir: next, issues } = groupVariantsHelper(ir, opts)
    for (const i of issues) ctx.report(i)
    return next
  }
}
```

**Determinism rule** (Claude's Discretion default in D3-20, also in D3-22):
```typescript
const matches = ir.components.filter(opts.match)
const sorted = [...matches].sort((a, b) => a.name.localeCompare(b.name))
const first = sorted[0]   // deterministic "first match"
```

**Empty/single-match no-op pattern** (D3-22):
```typescript
if (sorted.length < 2) {
  // Return IR unchanged + emit info Issue.
  return {
    ir,
    issues: [info(`groupVariants: matched ${sorted.length} components for axis '${opts.into.axis}'; nothing to group`)],
  }
}
```

**VariantMatrix construction pattern** (matches `packages/core/tests/fixtures/single-button.ts:60-63` — the canonical example of populated `axes` + sparse `entries`):
```typescript
const variants: VariantMatrix = {
  axes: [{ name: opts.into.axis, values: sorted.map(opts.into.valueFromName) }],
  entries: { /* sparse — populate only when a per-variant component differs from merged default */ },
}
```

**Conflict-warn pattern** for prop/slot shape mismatches (D3-20):
```typescript
ctx.report(warn(
  `groupVariants: prop '${propName}' shape differs across grouped components; first wins`,
  { componentName: opts.into.name },
))
```

---

### `packages/core/src/transforms/annotate.ts` (transform factory, sync `Ir → Ir`)

**Analog:** `packages/core/src/ir/helpers.ts::mapComponents` (lines 36-38) — single walk, lookup by component name.

**Imports pattern:**
```typescript
import type { Component, Ir } from '../ir/types.ts'
import type { Transform } from '../pipeline/types.ts'
import { info } from '../interfaces/issue.js'
import { mapComponents } from '../ir/helpers.js'
```

**Factory signature** (D3-23):
```typescript
type AnnotateOpts = {
  components: Record<string, { description?: string; slotHints?: Record<string, string> }>
}
export function annotate(opts: AnnotateOpts): Transform {
  return (ir, ctx) => { /* … */ }
}
```

**Walk pattern to copy** (from `packages/core/src/ir/helpers.ts:36-38`):
```typescript
// 1. Track unmatched annotation keys (D3-25 — emit info per unmatched name).
const matched = new Set<string>()

// 2. Walk components, applying overrides where keys match.
const next = mapComponents(ir, c => {
  const ann = opts.components[c.name]
  if (!ann) return c
  matched.add(c.name)
  const description = ann.description ?? c.description
  const newNotes = ann.slotHints
    ? Object.entries(ann.slotHints).map(([slotName, hint]) => `${slotName}: ${hint}`)
    : []
  // Append new notes, dedupe by exact-match string (D3-23 default).
  const seen = new Set(c.notes)
  const notes = [...c.notes]
  for (const n of newNotes) if (!seen.has(n)) { notes.push(n); seen.add(n) }
  return { ...c, description, notes }
})

// 3. Report unmatched annotation keys (D3-25).
for (const key of Object.keys(opts.components)) {
  if (!matched.has(key)) ctx.report(info(`annotate: no component matched name '${key}'`))
}
return next
```

**Slot-hint format** (D3-23, locked) — string format `"${slotName}: ${hint}"`. The single-button fixture (`packages/core/tests/fixtures/single-button.ts:64`) exhibits a slot-hint-shaped string in `notes`: `'Use Title Case for button labels.'` — that file is the gold reference for note formatting.

**No new IR fields** (D3-24) — the IR shape is locked under semver from v1; routing slot-hints through existing `Component.notes[]` is the only available channel.

---

### `packages/core/src/transforms/index.ts` (sub-barrel, split-form)

**Analog:** `packages/core/src/interfaces/index.ts` (entire file, 6 lines) — the canonical mixed type+runtime sub-barrel. Note that `interfaces/index.ts` **does** mix `export type {…}` and runtime `export {…}` from the same file (e.g. `./issue.ts` provides both `Issue`/`IssueLocation` types and `error`/`info`/`warn` runtime values).

**Pattern to copy verbatim** (style + ordering rules from D3-08 + D2-08):
```typescript
// Named (tree-shake-friendly).
export { annotate } from './annotate.js'
export { filter } from './filter.js'
export { groupVariants } from './groupVariants.js'
export { rename } from './rename.js'

// Namespace export — matches docs/technical-spec.md:330 example & D2-22 prep.
import { annotate } from './annotate.js'
import { filter } from './filter.js'
import { groupVariants } from './groupVariants.js'
import { rename } from './rename.js'
export const transforms = { annotate, filter, groupVariants, rename } as const
```

**Optional public helper re-export** (D3-21 — Claude's Discretion default is `groupVariantsHelper` re-exported publicly so Phase 4 can import it):
```typescript
export { groupVariantsHelper } from './groupVariants.js'
```

**Alphabetical ordering** is required by `@antfu/eslint-config`'s sort-keys rule (mentioned at `packages/core/src/index.ts:23`); same convention applied here.

**`.js` specifier on every runtime line** under `verbatimModuleSyntax: true` (D1-05) — exactly mirrors `packages/core/src/interfaces/index.ts:3,5` and `packages/core/src/config/index.ts:12,13,15`.

---

### `packages/core/src/pipeline/index.ts` (sub-barrel, MODIFIED)

**Existing content** (current — `packages/core/src/pipeline/index.ts:1`):
```typescript
export type { Transform, TransformContext } from './types.ts'
```

**Closest analog for the modification:** `packages/core/src/config/index.ts:12-15` — a sub-barrel that re-exports BOTH a runtime function (`defineConfig`, `validateConfig`) AND its types (`Config`, `ResolvedConfig`) using the split-form pattern.

**Pattern to copy** (D3-06):
```typescript
export { runPipeline } from './runner.js'
export type { Transform, TransformContext } from './types.ts'
```
- Runtime line uses `.js` specifier.
- Type-only line uses `.ts` specifier with `export type`.
- Two lines, NOT `export *` (RESEARCH.md Pitfall 6 / D2-08).

---

### `packages/core/src/index.ts` (top-level barrel, MODIFIED)

**Closest analog:** itself — the existing pipeline block at lines 81-82 is the exact pattern to extend.

**Existing content** (`packages/core/src/index.ts:81-82`):
```typescript
// Pipeline — types only (runner is Phase 3)
export type { Transform, TransformContext } from './pipeline/index.ts'
```

**Pattern to apply** (D3-09 — replace the comment, ADD a runtime line, KEEP the type-only line):
```typescript
// Pipeline — runtime
export { runPipeline } from './pipeline/index.js'
// Pipeline — types
export type { Transform, TransformContext } from './pipeline/index.ts'

// Transforms — runtime (Phase 3 — D2-22 reserved the name)
export { transforms } from './transforms/index.js'
```

**Default surface decision** (D3-32, Claude's Discretion default): do NOT flat-export `filter`/`rename`/`groupVariants`/`annotate` at top level. The `transforms` namespace is the documented public API.

**Optional public helper line** (D3-21 default — required for Phase 4):
```typescript
export { groupVariantsHelper } from './transforms/index.js'
```
This adds 1 name to `expectedRuntimeNames` (so the count grows by 3, not 2).

**Comment-block update** (cosmetic; mirrors the existing comment style at `packages/core/src/index.ts:23-28`): update the "Sub-barrels covered" section to add `Transforms: transforms` (and `groupVariantsHelper` if shipped publicly).

---

### `packages/core/tests/pipeline/runner.test.ts` (unit test)

**Analog:** `packages/core/tests/ir/helpers.test.ts` (entire file, 92 lines) — the canonical test scaffold under D3-30: explicit `describe` per behavior, `.toBe` for ref-preservation, `.toEqual` for content.

**Imports pattern** (verbatim from `packages/core/tests/ir/helpers.test.ts:1-5`):
```typescript
import { describe, expect, it } from 'vitest'
import { runPipeline } from '../../src/pipeline/runner.js'
import { emptyIr } from '../fixtures/empty-ir.js'
import { singleButton } from '../fixtures/single-button.js'
```
- `.js` specifier on every runtime import (verbatimModuleSyntax).
- Fixtures imported under `../fixtures/`.

**Test structure** (acceptance for C1 per D3-29):
```typescript
import type { Transform, TransformContext } from '../../src/pipeline/types.ts'
import type { ResolvedConfig } from '../../src/config/types.ts'
import { consoleLogger } from '../../src/interfaces/logger.js'

const ctx: Omit<TransformContext, 'report'> = {
  config: { source: stubSource, emitters: [], pipeline: [] } as ResolvedConfig,
  log: consoleLogger,
}

describe('runPipeline — C1 acceptance', () => {
  it('returns { ir, issues } shape', () => { /* … */ })
  it('threads two no-op transforms in order, returning the input IR by content', () => { /* … */ })
  it('stamps source: "transform" on every reported Issue', () => {
    const t: Transform = (ir, c) => { c.report({ severity: 'info', message: 'hi' }); return ir }
    const { issues } = runPipeline(emptyIr, [t], ctx)
    expect(issues[0]?.source).toBe('transform')
  })
  it('lets transform exceptions propagate (no swallow — D3-04)', () => {
    const t: Transform = () => { throw new Error('boom') }
    expect(() => runPipeline(emptyIr, [t], ctx)).toThrow(/boom/)
  })
  it('refuses pre-supplied report at compile time (Omit guard — D3-02)', () => {
    // Compile-time assertion: passing { config, log, report } should not type-check.
    // Use a `// @ts-expect-error` comment to assert the type rejection; mirrors the
    // pattern documented in tests/types/equals.ts.
  })
})
```

**Stub `ResolvedConfig` pattern** copied from `packages/core/tests/config/validate.test.ts:7-22` (the `stubSource` / `stubEmitter` const blocks). Reuse those exact stubs to avoid drift.

---

### `packages/core/tests/transforms/filter.test.ts` (unit test)

**Analog:** `packages/core/tests/ir/helpers.test.ts:42-66` — the `mapComponents` block — for ref-preservation assertions.

**Test structure** (acceptance for C2 per D3-29):
```typescript
import { describe, expect, it } from 'vitest'
import { filter } from '../../src/transforms/filter.js'
import { singleButton } from '../fixtures/single-button.js'
import { multiModeTokens } from '../fixtures/multi-mode-tokens.js'
import { /* test ctx builder */ } from './_helpers' // OR inline ctx builder

describe('filter — C2 acceptance', () => {
  it('keeps components whose predicate returns true', () => {
    const t = filter({ components: c => c.name === 'Button' })
    const { ir } = runWithCtx(singleButton, t)  // helper that bundles report + log
    expect(ir.components).toHaveLength(1)
    expect(ir.components[0]?.name).toBe('Button')
  })
  it('reports info on dropped Prop.allowedComponents references', () => {
    /* assert ctx.report called with severity 'info', message format */
  })
  it('warns on dangling alias ref when the aliased token is filtered out', () => {
    /* multiModeTokens fixture has tok-surface aliasing tok-bg-primary;
       filtering OUT tok-bg-primary should produce a warn Issue */
  })
  it('preserves untouched IR branch by reference (Pattern 5 invariant)', () => {
    /* ref preservation expected — see helpers.test.ts:48-52 for the pattern */
  })
})
```

**`.toBe` vs `.toEqual` rule** (D3-30) — copy from `packages/core/tests/ir/helpers.test.ts:50-52` and `54-58`:
- `.toBe` for referential identity (e.g. `expect(result.tokens).toBe(input.tokens)` when only components changed).
- `.toEqual` for structural equality (e.g. `expect(result.components).toEqual([...])`).

**Test-local ctx builder pattern** — recommended planner-side helper:
```typescript
function makeCtx(): { ctx: TransformContext; issues: Issue[] } {
  const issues: Issue[] = []
  const report = (i: Omit<Issue, 'source'>) => { issues.push({ ...i, source: 'transform' }) }
  return { ctx: { config: stubResolvedConfig, log: consoleLogger, report }, issues }
}
```
Mirrors the `report` closure pattern in the runner itself; lives in `tests/_helpers.ts` (to be created by planner) OR inlined per test file.

---

### `packages/core/tests/transforms/rename.test.ts` (unit test)

**Analog:** Same as `filter.test.ts` — `packages/core/tests/ir/helpers.test.ts`.

**Test structure** (acceptance for C3: "`Btn/Primary → Button`; refs update; alias.ref untouched"):
```typescript
describe('rename — C3 acceptance', () => {
  it('renames components and updates Prop.allowedComponents references', () => { /* … */ })
  it('renames components and updates Slot.preferredComponents references', () => { /* … */ })
  it('renames tokens and updates TokenReference.tokenName in tokensUsed[]', () => { /* … */ })
  it('does NOT rewrite TokenValue.alias.ref (alias is by id, not name — D3-16)', () => {
    // multi-mode-tokens fixture has alias.ref: 'tok-bg-primary' — assert unchanged.
  })
  it('warns on collision (two old names → same new name)', () => { /* … */ })
  it('leaves pre-existing dangling refs untouched (D3-18)', () => { /* … */ })
})
```

**Fixture extension reminder** (D3-31 default) — extend `single-button.ts` to add `IconStar` and `IconArrow` as actual `Component[]` entries so rename's ref-update can walk a non-dangling reference. The existing `instanceSwap.allowedComponents: ['IconStar', 'IconArrow']` and `preferredComponents: ['IconStar']` arrays at `packages/core/tests/fixtures/single-button.ts:48,54` already reference these names — adding the components materializes them.

---

### `packages/core/tests/transforms/groupVariants.test.ts` (unit test)

**Analog:** `packages/core/tests/ir/helpers.test.ts:42-66`.

**Test structure** (acceptance for C4: "groups three loose components into one with a variant axis"):
```typescript
import { looseVariants } from '../fixtures/loose-variants.js'

describe('groupVariants — C4 acceptance', () => {
  it('collapses 3 loose components into 1 parametric component with an axis', () => {
    const t = groupVariants({
      match: c => c.name.startsWith('Button/'),
      into: { name: 'Button', axis: 'tone', valueFromName: c => c.name.split('/')[1]!.toLowerCase() },
    })
    const { ir } = runWithCtx(looseVariants, t)
    expect(ir.components).toHaveLength(1)
    expect(ir.components[0]?.name).toBe('Button')
    expect(ir.components[0]?.variants?.axes[0]?.name).toBe('tone')
    expect(ir.components[0]?.variants?.axes[0]?.values).toEqual(['danger', 'primary', 'secondary']) // sorted
  })
  it('emits info Issue when match selects fewer than 2 components (D3-22)', () => { /* … */ })
  it('warns on prop/slot shape conflict; first wins (D3-20)', () => { /* … */ })
  it('exports groupVariantsHelper as a public function (D3-21 — Phase 4 contract)', () => {
    // Reachable via @designspec/core; phase-4 imports from src/index.ts.
  })
})
```

**Determinism reminder** (D3-20) — assertions on `axes[0].values` must use a sorted array. `[...matches].sort((a, b) => a.name.localeCompare(b.name))` is the locked rule.

---

### `packages/core/tests/transforms/annotate.test.ts` (unit test)

**Analog:** `packages/core/tests/ir/helpers.test.ts:42-66`.

**Test structure** (acceptance for C5: "annotate component description + slotHints → notes"):
```typescript
describe('annotate — C5 acceptance', () => {
  it('overrides Component.description (D3-23)', () => { /* … */ })
  it('appends slotHints to Component.notes[] formatted "<slotName>: <hint>"', () => {
    const t = annotate({ components: { Button: { slotHints: { content: 'Keep it short.' } } } })
    const { ir } = runWithCtx(singleButton, t)
    expect(ir.components[0]?.notes).toContain('content: Keep it short.')
  })
  it('preserves existing notes[] entries', () => {
    // singleButton.notes already contains 'Use Title Case for button labels.' — assert preserved.
  })
  it('deduplicates notes by exact-match string (D3-23 default)', () => { /* … */ })
  it('reports info when an annotate.components key has no matching component (D3-25)', () => { /* … */ })
})
```

---

### `packages/core/tests/fixtures/loose-variants.ts` (NEW fixture)

**Analog:** `packages/core/tests/fixtures/single-button.ts` (entire file, 67 lines) — the most comprehensive existing fixture; same `satisfies Ir` pattern, same source-block shape.

**Imports pattern** (verbatim from `packages/core/tests/fixtures/single-button.ts:1`):
```typescript
import type { Ir } from '../../src/ir/types.ts'
```
- `.ts` specifier with `import type` (D1-05).

**Shape pattern** (extend `single-button.ts` with 3 components instead of 1; planner picks names — Claude's Discretion default `Button/Primary`, `Button/Secondary`, `Button/Danger`):
```typescript
export const looseVariants = {
  source: {
    fileId: 'fixture-loose-variants',
    fileName: 'Loose Variants Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-07T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [
    {
      id: 'cmp-button-primary',
      name: 'Button/Primary',
      source: { figmaKey: 'k-primary', figmaName: 'Button/Primary', nodeId: '1:10' },
      props: [], slots: [], tokensUsed: [], variants: null, notes: [],
    },
    // … Button/Secondary, Button/Danger
  ],
} satisfies Ir
```

**Cross-phase reuse note** (D3-31 + D2-26) — designed for Phase 4 reuse (Figma normalizer test fixtures). Keep names + structure consistent with what Phase 4's normalizer would emit.

**TSDoc header pattern** (verbatim from `packages/core/tests/fixtures/single-button.ts:3-15`):
```typescript
/**
 * Loose variant components — exercises groupVariants happy path:
 * - 3 sibling components named "Button/<Tone>" — the canonical Figma loose-variant shape.
 * - All structurally identical except for `name` — minimal "merge into one" case.
 *
 * Used by:
 *   - tests/transforms/groupVariants.test.ts (C4 acceptance)
 *   - Phase 4 figma normalizer tests (D3-31 cross-phase reuse)
 */
```

---

### `packages/core/tests/fixtures/single-button.ts` (MODIFIED, optional per D3-31)

**Analog:** itself — the file is the in-place pattern to extend.

**Modification** (D3-31 default — extend rather than create a new fixture): add `IconStar` and `IconArrow` as actual `Component[]` entries so `instanceSwap.allowedComponents` and `preferredComponents` references resolve. Keep them minimal (no props, no slots, no variants) — only their `name` matters for rename ref-update tests.

**Pattern to copy** (verbatim from `packages/core/tests/fixtures/single-button.ts:39-66` for shape; APPEND 2 sibling entries AFTER `Button` — Button MUST stay at index 0; existing tests at `tests/ir/helpers.test.ts:9` and `tests/ir/validate.test.ts:22` assert `components[0].name === 'Button'`, so prepending would break them):
```typescript
{
  id: 'cmp-icon-star',
  name: 'IconStar',
  source: { figmaKey: 'figma-key-icon-star', figmaName: 'IconStar', nodeId: '2:1' },
  props: [], slots: [], tokensUsed: [], variants: null, notes: [],
},
```

**Test-impact reminder** — extending `single-button.ts` will affect the EXISTING `tests/ir/helpers.test.ts:9` (`findComponent(singleButton, c => c.id === 'cmp-button')`) and `tests/ir/validate.test.ts:19-26` assertions. The planner must update the `expect(result.components[0]?.name).toBe('Button')` line (and any `.length`-implying assertions) to either (a) sort-on-find OR (b) use `findComponent` rather than positional access. Existing assertions that use `find(p => p.kind === 'instanceSwap')` are positionally-agnostic and continue to work.

**Alternative** (planner's call) — create a new fixture `multi-component-with-refs.ts` instead. Less impact on existing tests; more fixture proliferation. Default per D3-31 is to extend `single-button.ts`.

---

### `packages/core/tests/public-surface.test.ts` (MODIFIED, drift guard)

**Analog:** itself — `packages/core/tests/public-surface.test.ts:92-130` is the in-place pattern.

**Modification 1: extend `expectedRuntimeNames`** (D3-32):
```typescript
const expectedRuntimeNames = [
  // … existing 22 entries unchanged …
  // Pipeline runtime (1)
  'runPipeline',
  // Transforms namespace (1)
  'transforms',
] as const
```

**Modification 2: bump count assertion** (`packages/core/tests/public-surface.test.ts:128-131`):
```typescript
it('exports all 24 expected runtime names', () => {
  // 22 from Phase 2 + runPipeline + transforms = 24
  expect(expectedRuntimeNames).toHaveLength(24)
})
```
*Note:* if planner ships `groupVariantsHelper` as a public re-export per D3-21 default, the count is **25**, not 24.

**Modification 3: add type-tuple entries** (`packages/core/tests/public-surface.test.ts:58-85`) — none. Phase 3 adds NO new types to the public surface (all transform option types are inlined into the factory signatures and not separately exported per D3-32). The `_AssertTypeExports` tuple is unchanged.

**Modification 4: add a callable-shape it()** following the pattern at `packages/core/tests/public-surface.test.ts:133-144`:
```typescript
it('runPipeline is a callable function', () => {
  expect(typeof core.runPipeline).toBe('function')
})
it('transforms namespace exposes the four built-ins (D3-08)', () => {
  expect(typeof core.transforms.filter).toBe('function')
  expect(typeof core.transforms.rename).toBe('function')
  expect(typeof core.transforms.groupVariants).toBe('function')
  expect(typeof core.transforms.annotate).toBe('function')
})
```

---

### `.changeset/phase-3-pipeline-transforms.md` (NEW)

**Analog:** `.changeset/phase-2-core-ir-interfaces.md` (entire file, 9 lines).

**Pattern to copy verbatim** (D3-33 + D1-14 fixed-versioning bumps all five packages):
```markdown
---
"@designspec/core": minor
"@designspec/figma": minor
"@designspec/mdx": minor
"@designspec/style-dictionary": minor
"designspec": minor
---

Phase 3 — Pipeline runner + four built-in transforms. `@designspec/core` now ships `runPipeline(ir, transforms, ctx)` (synchronous, returns `{ ir, issues }`; owns the `report` closure that stamps `source: 'transform'`; lets transform exceptions propagate per ADR-0004 / CON-error-handling) and the `transforms` namespace exposing `filter` (predicate-based inclusion + dangling-reference cleanup), `rename` (component + token name mappers with IR-internal reference updates), `groupVariants` (collapses loose variant components into a parametric one — same helper Phase 4's Figma normalizer reuses), and `annotate` (component description override + slotHints → notes). Under fixed-versioning all five packages bump from `0.1.0` to `0.2.0`; only `@designspec/core` changed.
```

**Header field rules** (from `.changeset/phase-2-core-ir-interfaces.md:1-7`):
- Five packages listed, all `minor` (D3-33).
- Single paragraph narrative below the `---` fence (Phase 2's pattern).

---

## Shared Patterns

### Pattern A: split-form barrel exports under `verbatimModuleSyntax: true`

**Source:** `packages/core/src/interfaces/index.ts:1-6` (canonical mixed type+runtime sub-barrel).
**Apply to:** `src/transforms/index.ts`, `src/pipeline/index.ts`, `src/index.ts`.
```typescript
export type { SourceAdapter, SourceContext } from './adapter.ts'           // type-only: .ts specifier
export { error, info, warn } from './issue.js'                              // runtime: .js specifier
```
**Rule:** every barrel that re-exports BOTH types and runtime values uses TWO lines (one `export type {…}` + one `export {…}`), NEVER `export *`. RESEARCH.md Pitfall 6.

### Pattern B: type-imports use `.ts`, runtime imports use `.js` (D1-05)

**Source:** `packages/core/src/pipeline/types.ts:1-4` and `packages/core/src/ir/helpers.ts:1`.
**Apply to:** every `.ts` file under `packages/core/src/` and `packages/core/tests/`.
```typescript
import type { Component, Ir, TokenVariable } from './types.js'   // type-only: .js or .ts both compile-erase fine; .js is the established convention
import { warn } from '../interfaces/issue.js'                     // runtime: .js mandatory under module: NodeNext
```
**Note:** `helpers.ts` actually uses `.js` for type imports too (line 1: `from './types.js'`); both `.js` and `.ts` work for type-only when erased. The split-form barrel pattern uses `.ts` for `export type` lines and `.js` for `export` lines — that's the shape to mirror in barrels.

### Pattern C: Issue construction via `warn`/`error`/`info` helpers (D3-27, D2-11)

**Source:** `packages/core/src/interfaces/issue.ts:42-52`.
**Apply to:** every transform implementation file.
```typescript
import { warn, info, error } from '../interfaces/issue.js'
ctx.report(warn('msg', { componentName: 'X' }))   // returns Omit<Issue, 'source'>; runner stamps source
ctx.report(info('msg'))
```
**Rule:** transforms NEVER construct `Issue` literals directly — always go through helpers. The runner's closure stamps `source: 'transform'`.

### Pattern D: ref-preserving IR walks via `mapComponents` / `mapTokens` (D3-27, D2-19, D2-20)

**Source:** `packages/core/src/ir/helpers.ts:36-55`.
**Apply to:** every transform that walks the IR.
```typescript
import { mapComponents, mapTokens } from '../ir/helpers.js'
const next = mapComponents(ir, c => /* return c unchanged OR a structurally-shared copy */)
// next.tokens === ir.tokens  (referential identity preserved on the untouched branch)
```
**Rule:** Phase 3 composition relies on `result.tokens === ir.tokens` when only components changed (and vice versa). Hand-written walks that re-spread both branches violate this invariant.

### Pattern E: no `console.*` in non-CLI packages (D3-28, D2-13)

**Source:** `packages/core/src/interfaces/logger.ts:1` (`/* eslint-disable no-console */` is the ONLY allowed escape hatch — and only for `consoleLogger` itself).
**Apply to:** every transform file + `runner.ts`.
```typescript
ctx.log.info('starting filter pass')   // ✓
console.log('starting filter pass')    // ✗ — ESLint blocks this; `consoleLogger` is the only file allowed.
```

### Pattern F: TDD test scaffold — describe-per-function, `.toBe` for refs, `.toEqual` for content (D3-30)

**Source:** `packages/core/tests/ir/helpers.test.ts` (entire file, 92 lines).
**Apply to:** every test file under `tests/pipeline/` and `tests/transforms/`.
```typescript
describe('filter', () => { /* … */ })                        // one describe per exported function
expect(result.tokens).toBe(input.tokens)                      // referential identity
expect(result.components).toEqual([...])                      // structural equality
```

### Pattern G: fixtures are TypeScript objects with `satisfies Ir` (D2-26, D3-31)

**Source:** `packages/core/tests/fixtures/single-button.ts:67`.
**Apply to:** `loose-variants.ts` + any extension to `single-button.ts`.
```typescript
export const fixture = { /* … */ } satisfies Ir
```
**Rule:** `satisfies` (NOT `: Ir` annotation) so literal types are preserved + compile-time drift catches IR-shape evolution.

### Pattern H: `EmitResult`-style `{ named: …, fields: … }` aggregating return shape (D3-03)

**Source:** `packages/core/src/interfaces/emitter.ts:25-32`.
**Apply to:** `runPipeline` return type.
```typescript
return { ir, issues }   // not [ir, issues]
```

### Pattern I: deterministic ordering for collection-derived output (D3-20, Phase 4-relevant)

**Source:** Claude's Discretion default in D3-20 (no in-codebase analog yet — Phase 3 establishes it).
**Apply to:** `groupVariants` (matches sort), `filter` cleanup-issue order, `annotate` unmatched-key reporting.
```typescript
[...matches].sort((a, b) => a.name.localeCompare(b.name))
```

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `packages/core/src/pipeline/runner.ts` | runner | sync transform threading | First runner in the codebase. Pattern is composed from `mapComponents` (sync `Ir → Ir` shape), `consoleLogger` closures (closure-over-state), and `EmitResult` (aggregating return). No single existing file is an exact match — the planner assembles the pattern from the four cited excerpts. |

---

## Cross-Cutting Architectural Constraints (recap)

These constraints apply to every Phase 3 file and are NOT optional:

1. **`verbatimModuleSyntax: true`** (D1-05) — split-form imports/barrels everywhere.
2. **No new dependencies** (D3-34) — Zod is not used by transforms; option validation is the user's TS compiler's job.
3. **Synchronous transforms only** (ADR-0004) — `(ir, ctx) => Ir`, never `Promise<Ir>`.
4. **No try/catch in runner** (D3-04) — exceptions propagate to Phase 7.
5. **One bundled changeset at end of phase** (D3-33, D2-28 precedent) — NOT one per atomic plan.
6. **`tests/public-surface.test.ts` is the drift guard** (D3-32) — every new top-level runtime export MUST be added or the test breaks (which is the point).
7. **Public re-export of `groupVariantsHelper`** (D3-21 default) — Phase 4 contract; lives in `src/transforms/groupVariants.ts` and re-exports through `src/transforms/index.ts` and `src/index.ts`.
8. **IR shape is locked under semver from v1** (D2-21) — `annotate` MUST NOT add fields like `Slot.slotHints`; route through existing `Component.notes[]`.

---

## Metadata

**Analog search scope:**
- `packages/core/src/` (all subdirectories: `config/`, `interfaces/`, `ir/`, `pipeline/`)
- `packages/core/tests/` (all subdirectories: `config/`, `interfaces/`, `ir/`, `fixtures/`, `types/`)
- `.changeset/` (existing changeset format)

**Files scanned:** 24 (15 source files + 7 test files + 2 changesets).
**Files cited as analogs:** 14 (config/index.ts, interfaces/index.ts, interfaces/issue.ts, interfaces/logger.ts, interfaces/emitter.ts, ir/helpers.ts, ir/types.ts, pipeline/types.ts, config/validate.ts, config/types.ts, fixtures/empty-ir.ts, fixtures/single-button.ts, fixtures/multi-mode-tokens.ts, ir/helpers.test.ts, plus changeset).
**Pattern extraction date:** 2026-05-07.
