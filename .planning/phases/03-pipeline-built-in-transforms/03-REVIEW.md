---
phase: 03-pipeline-built-in-transforms
reviewed: 2026-05-07T00:00:00Z
depth: standard
files_reviewed: 18
files_reviewed_list:
  - packages/core/src/pipeline/runner.ts
  - packages/core/src/pipeline/index.ts
  - packages/core/src/transforms/filter.ts
  - packages/core/src/transforms/rename.ts
  - packages/core/src/transforms/groupVariants.ts
  - packages/core/src/transforms/annotate.ts
  - packages/core/src/transforms/index.ts
  - packages/core/src/index.ts
  - packages/core/tests/_helpers.ts
  - packages/core/tests/fixtures/loose-variants.ts
  - packages/core/tests/fixtures/single-button.ts
  - packages/core/tests/pipeline/runner.test.ts
  - packages/core/tests/transforms/filter.test.ts
  - packages/core/tests/transforms/rename.test.ts
  - packages/core/tests/transforms/groupVariants.test.ts
  - packages/core/tests/transforms/annotate.test.ts
  - packages/core/tests/public-surface.test.ts
  - .changeset/phase-3-pipeline-transforms.md
findings:
  critical: 0
  warning: 0
  info: 1
  total: 1
status: clean
---

# Phase 3: Code Review Report

**Reviewed:** 2026-05-07T00:00:00Z
**Depth:** standard
**Files Reviewed:** 18
**Status:** clean (after Iteration 2 fixes)

## Summary

Phase 3 ships `runPipeline` and four built-in transforms (`filter`, `rename`, `groupVariants`, `annotate`). Iteration 1 found two critical correctness defects and one warning. All three have been resolved in commits `d1654ab` and `1191a47`. The remaining open item is the Iteration 1 INFO finding (IN-01: redundant double-import pattern in `transforms/index.ts`), which carries no correctness or security risk. No new issues were introduced by the fixes.

---

## Iteration 2 — Fix Verification

**Verified against commits:** `d1654ab` (CR-01 + WR-01 in `filter.ts`) and `1191a47` (CR-02 in `rename.ts` + new test in `rename.test.ts`)

### CR-01 — RESOLVED

`filter.ts` lines 98–125 now declare `propsChanged` and `slotsChanged` boolean flags (lines 98–99) inside the `mapComponents` callback. Each flag is set to `true` only when the corresponding `.map()` finds an actual change that passes the length check guard (lines 110 and 122 respectively). The rebuild guard at line 124 is `if (propsChanged || slotsChanged)`, replacing the previous always-true `newProps !== c.props` reference comparison. Components with no `instanceSwap` props and no affected slots are now returned by reference unchanged, restoring the Pattern 5 structural-sharing invariant.

### CR-02 — RESOLVED

`rename.ts` lines 78–96 contain a new `tokenMap` collision-detection block (section `// 3a. Detect token-name collisions (D3-17)`). The block is symmetric with the component collision block at lines 47–64: it builds a `tokenNewToOld` reverse map, collects names with `olds.length > 1`, sorts them for determinism, and emits a `warn` Issue via `ctx.report(warn(...))` with the same message format. A corresponding test at `rename.test.ts:74-83` maps `color.bg.primary` and `color.surface` both to `color.shared` using the `multiModeTokens` fixture, asserts a warn issue whose message contains both old names and the collision target, and asserts the rename is still applied. The token-collision path is now exercised.

### WR-01 — RESOLVED

`filter.ts` lines 56–59 restructure the per-collection logic to check `if (kept.length === collection.variables.length) return collection` before setting `tokensChanged = true`. The flag is now set only after the early-return guard, eliminating the contamination bug where a `tokensChanged = true` set by an earlier collection caused all subsequent collections to be needlessly rebuilt as `{ ...collection, variables: kept }` even when nothing was dropped from them.

---

## Iteration 1 Findings (Audit Trail)

### CR-01: `filter.ts` — `newProps !== c.props` is always `true` after `.map()`, collapsing every surviving component when any component was dropped

**File:** `packages/core/src/transforms/filter.ts:118`

**Issue:** The guard `if (newProps !== c.props || newSlots !== c.slots)` is designed to skip rebuilding a component when none of its props or slots were actually affected by the dropped-component cleanup. However, `newProps` is produced by `c.props.map(...)` and `newSlots` by `c.slots.map(...)`. `Array.prototype.map` **always returns a new array**, so `newProps !== c.props` is unconditionally `true` whenever `sortedDroppedComponents.length > 0`. The guard never short-circuits.

Consequence: every surviving component is rebuilt with `{ ...next, props: newProps, slots: newSlots }` even when it has no `instanceSwap` props and no slots referencing dropped components. This violates the Pattern 5 structural-sharing invariant (documented at `src/ir/helpers.ts:29-38` and relied upon by the test at `filter.test.ts:53-57`) for all components that touch neither `Prop.allowedComponents` nor `Slot.preferredComponents`. The existing test does not catch this because the test uses `filter({ tokens: () => true })` with no dropped components, keeping `sortedDroppedComponents.length === 0` and never entering the if-block.

`rename.ts` implements the equivalent check correctly at lines 120–128 by tracking `propsChanged` and `slotsChanged` boolean flags inside the mapper. `filter.ts` should use the same pattern.

**Fix:**
```typescript
// Track whether any actual change was made to props or slots
let propsChanged = false
let slotsChanged = false

const newProps = c.props.map((p) => {
  if (p.kind !== 'instanceSwap') return p
  const filtered = p.allowedComponents.filter(name => !droppedComponentNames.has(name))
  if (filtered.length === p.allowedComponents.length) return p
  for (const dropped of [...p.allowedComponents].filter(n => droppedComponentNames.has(n)).sort()) {
    ctx.report(info(`filter: dropped reference to '${dropped}' from Prop.allowedComponents on '${c.name}'`, { componentName: c.name }))
  }
  propsChanged = true
  return { ...p, allowedComponents: filtered }
})

const newSlots = c.slots.map((s) => {
  const filtered = s.preferredComponents.filter(name => !droppedComponentNames.has(name))
  if (filtered.length === s.preferredComponents.length) return s
  for (const dropped of [...s.preferredComponents].filter(n => droppedComponentNames.has(n)).sort()) {
    ctx.report(info(`filter: dropped reference to '${dropped}' from Slot.preferredComponents on '${c.name}'`, { componentName: c.name, slotName: s.name }))
  }
  slotsChanged = true
  return { ...s, preferredComponents: filtered }
})

if (propsChanged || slotsChanged)
  next = { ...next, props: newProps, slots: newSlots }
```

---

### CR-02: `rename.ts` — Token collision detection is absent (D3-17 spec violation)

**File:** `packages/core/src/transforms/rename.ts:66-76`

**Issue:** D3-17 states: "If two distinct old names map to the same new name, a `warn` Issue is emitted but the rename is still applied." The `rename` function docstring repeats this contract verbatim. Collision detection is implemented for component names (lines 47–64) but the equivalent block is missing for `tokenMap`. When two distinct token names are mapped to the same new name, no `warn` is emitted — the collision is silently applied. The existing test suite only exercises the component-collision path; there is no test for `tokens` collision (see `rename.test.ts:66-71`).

**Fix:** Add a parallel collision-detection block for `tokenMap` immediately after it is built (after line 76):

```typescript
// Detect token-name collisions (D3-17).
if (tokenMap.size > 0) {
  const tokenNewToOld = new Map<string, string[]>()
  for (const [oldN, newN] of tokenMap) {
    const list = tokenNewToOld.get(newN) ?? []
    list.push(oldN)
    tokenNewToOld.set(newN, list)
  }
  const tokenCollisions: string[] = []
  for (const [newN, olds] of tokenNewToOld) {
    if (olds.length > 1)
      tokenCollisions.push(newN)
  }
  tokenCollisions.sort()
  for (const newN of tokenCollisions) {
    const olds = tokenNewToOld.get(newN)!.slice().sort()
    ctx.report(warn(`rename: tokens ${olds.map(n => `'${n}'`).join(' and ')} both map to '${newN}'`))
  }
}
```

A corresponding test should be added to `rename.test.ts` mirroring the component-collision case.

---

### WR-01: `filter.ts` — `tokensChanged` flag set inside `.map()` callback causes unnecessary spreads on subsequent unchanged collections

**File:** `packages/core/src/transforms/filter.ts:56-58`

**Issue:** The `tokensChanged` flag is declared in the outer scope and mutated inside the `.map()` callback. The return expression on line 58 reads the flag after it may have been set by the current iteration:

```typescript
if (kept.length !== collection.variables.length)
  tokensChanged = true
return tokensChanged ? { ...collection, variables: kept } : collection
```

This is correct for the collection that triggered the change. However, once `tokensChanged` is `true` from an earlier collection, every subsequent collection — even one with no dropped variables — will be returned as `{ ...collection, variables: kept }` instead of the original `collection` reference. `kept` is a new array produced by `.filter()` containing the same elements, so the values are correct, but the collection object is unnecessarily rebuilt and reference equality to `ir.tokens[i]` is lost.

This is a minor Pattern 5 structural-sharing violation for multi-collection token IRs. The single-collection case (the only case exercised by tests) is unaffected.

**Fix:** Compute per-collection change detection and set a collection-local flag, or use a per-iteration comparison:

```typescript
const newTokens = opts.tokens
  ? ir.tokens.map((collection) => {
      const kept = collection.variables.filter((v) => {
        const keep = opts.tokens!(v)
        if (!keep) {
          droppedTokenNames.add(v.name)
          droppedTokenIds.add(v.id)
        }
        return keep
      })
      if (kept.length === collection.variables.length)
        return collection            // nothing dropped from this collection
      tokensChanged = true
      return { ...collection, variables: kept }
    })
  : ir.tokens
```

---

## Info

### IN-01: `transforms/index.ts` — Redundant double-import pattern; named transforms not exposed on the top-level barrel

**File:** `packages/core/src/transforms/index.ts:22-35`

**Issue:** The four transform functions are imported at lines 22–25 (`import { annotate } from './annotate.js'` etc.) solely to construct the `transforms` namespace object at line 35. They are also re-exported via separate `export { … } from` lines at lines 28–31, which causes each module to be referenced twice in the same file. This is functionally harmless under Node.js ESM module caching (both references resolve to the same function object), but the pattern is redundant. The conventional approach is to import once and use both as a local binding and as an export.

Separately, the four flat transform names (`annotate`, `filter`, `groupVariants`, `rename`) are NOT re-exported from `packages/core/src/index.ts` (line 88 exports only `groupVariantsHelper` and `transforms`). Users who attempt `import { filter } from '@designspec/core'` will get a compile error. This is documented as intentional per D3-08, but it means the tree-shake-friendly named exports from `transforms/index.ts` are only accessible via the sub-path `@designspec/core/transforms` — which may surprise users expecting named imports from the package root. The public-surface test does not cover this gap, so a regression (accidentally exposing or accidentally hiding a flat export from the sub-barrel) would go undetected.

**Fix:** Consolidate the import/re-export pattern:
```typescript
// Option A: import once, export explicitly
import { annotate } from './annotate.js'
import { filter } from './filter.js'
import { groupVariants, groupVariantsHelper } from './groupVariants.js'
import { rename } from './rename.js'

export { annotate, filter, groupVariants, groupVariantsHelper, rename }
export const transforms = { annotate, filter, groupVariants, rename } as const
```

Consider adding a public-surface test for `core.filter`, `core.annotate`, `core.rename`, and `core.groupVariants` if these are intended to be accessible from the package root, or add a comment to `src/index.ts` explicitly documenting that flat transforms are sub-path-only to prevent future contributors from accidentally adding them.

---

_Reviewed: 2026-05-07T00:00:00Z_
_Iteration 2 verified: 2026-05-07T00:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
