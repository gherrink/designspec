---
phase: 02
status: findings_found
reviewed_at: 2026-05-07
file_count: 33
critical_count: 0
warning_count: 2
info_count: 6
---

# Phase 2: Code Review Report

**Reviewed:** 2026-05-07
**Depth:** standard
**Files Reviewed:** 33
**Status:** findings_found

## Summary

Phase 2 ships a tightly-scoped, well-documented public surface for `@designspec/core`: 10 IR types/schemas, 4 contract interfaces, the Issue/Logger surface with reference impl, the config helpers, and the pipeline type skeleton. Schema/type drift is guarded by `Equals<...>` assertions for every IR root and `Config`. The barrel re-exports the full D2-21 list and the `public-surface.test.ts` smoke-checks the runtime names. Doc-comment contracts D2-23 (`Slot.nodeId`) and D2-24 (`source.pulledAt`) are present byte-exact. No `z.transform` / `z.preprocess` / `z.coerce` (D2-03 holds). Helpers are immutable and the components/tokens referential-equality invariant (Pattern 5) is tested. No critical correctness or security defects found.

The findings below are quality / consistency / robustness improvements — nothing blocks Phase 2 from shipping. The two warnings concern (a) a missing format check on the `pulledAt` ISO-timestamp string that `validateIr` currently lets through, and (b) the public-surface smoke test only covers the 22 *runtime* exports, leaving the 22 *type-only* re-exports of the top-level barrel uncovered against accidental drop.

## Warnings

### WR-01: `Ir.source.pulledAt` schema accepts any string — TSDoc claims "ISO timestamp"

**File:** `packages/core/src/ir/schema.ts:121-127`
**Issue:** `IrSchema.source.pulledAt` is declared as `z.string()` with no format validation, but `Ir.source.pulledAt`'s TSDoc (`packages/core/src/ir/types.ts:23-28`) states it is an "ISO timestamp" and is "Consumed by the change manifest only" (D2-24). A malformed `pulledAt` (e.g. `'tomorrow'`, `''`, or `'2026-13-99'`) currently passes `validateIr` silently. Because the change manifest treats this field as a comparable timestamp downstream (Phase 5/7), bogus values would not be caught at the validation boundary — they'd surface as silent change-detection misbehaviour later.

D2-03 forbids `z.transform`/`z.preprocess`/`z.coerce` because they break the `satisfies z.ZodType<T>` cross-check under input/output asymmetry; however `z.iso.datetime()` (or `z.string().refine(...)`) is a *pure validator* and does not introduce I/O asymmetry, so it does not violate D2-03.

**Fix:**
```ts
// packages/core/src/ir/schema.ts
export const IrSchema = z.object({
  source: z.object({
    fileId: z.string(),
    fileName: z.string(),
    fileVersion: z.string(),
    // Validate the ISO-timestamp invariant the type's TSDoc already promises.
    // Pure validation — no transform/preprocess/coerce, so D2-03 holds and the
    // `satisfies z.ZodType<Ir>` cross-check on line 130 stays sound.
    pulledAt: z.iso.datetime(),
    designspecVersion: z.string(),
  }),
  tokens: z.array(TokenCollectionSchema),
  components: z.array(ComponentSchema),
}) satisfies z.ZodType<Ir>
```
Add a negative case to `tests/fixtures/invalid-ir.ts` (e.g. `invalidSourcePulledAt: { ..., pulledAt: 'not-iso' }`) and a corresponding `validate.test.ts` assertion that pretty-error output points at `source.pulledAt`.

If the planner intentionally wants `pulledAt` parsing-loose for v1 (e.g., to accept Figma-quirky timestamps), document the deliberate gap in the TSDoc and update D2-24 to drop the "ISO timestamp" claim.

---

### WR-02: `public-surface.test.ts` only covers 22 runtime names; the 22 type-only re-exports are unguarded against accidental drop

**File:** `packages/core/tests/public-surface.test.ts:22-49`
**Issue:** The smoke test enumerates 22 runtime exports (`IrSchema`, `validateIr`, `defineConfig`, etc.) and asserts each is `defined`. This catches half of D2-21's drift: barrel-re-export bugs that resolve to `undefined` at runtime. It does *not* catch the other half — a missing `export type { ... }` line in `src/index.ts` or any sub-barrel. If `Ir`, `Config`, `Transform`, or any of the other 22 type-only names is dropped, every consumer (`@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary`, `designspec`) breaks at install-time with a TS2305 import error — exactly the regression class the smoke test is supposed to prevent (per its own header at lines 11–13: "A name accidentally dropped from the top-level barrel (D2-21 drift)").

The fix is one block of compile-time assertions on the type side, at zero runtime cost.

**Fix:**
```ts
// packages/core/tests/public-surface.test.ts — add the type-side guard
import type {
  Component, Config, EmitContext, EmitResult, Emitter, Ir, Issue,
  IssueLocation, Logger, Prop, ResolvedConfig, Slot, SourceAdapter,
  SourceContext, TokenCollection, TokenMode, TokenReference, TokenValue,
  TokenVariable, Transform, TransformContext, VariantMatrix,
} from '../src/index.js'

// Compile-time assertion: every D2-21 type re-export resolves to a non-`never` type.
// Drop any one of these from src/index.ts or a sub-barrel and `pnpm typecheck` fails.
type _AssertTypeExports = [
  Ir, Component, Prop, Slot, TokenCollection, TokenMode, TokenReference,
  TokenValue, TokenVariable, VariantMatrix,
  SourceAdapter, SourceContext, Emitter, EmitContext, EmitResult,
  Logger, Issue, IssueLocation,
  Config, ResolvedConfig,
  Transform, TransformContext,
]
// Reference _AssertTypeExports to keep `unused-types` rules quiet.
type _Touch = _AssertTypeExports[number] extends never ? never : true
const _assertTypes: _Touch = true
void _assertTypes
```
This is a compile-time assertion only; no runtime tests need to change. Verify the count — D2-21 lists 10 IR types + 8 interfaces + 2 Config + 2 Pipeline = 22 type-only exports, matching the 22 runtime exports already covered.

## Info

### IN-01: Mixed `.ts` / `.js` extension convention for type-only relative imports inside `packages/core/src/`

**File:** Multiple — `packages/core/src/ir/schema.ts:1-12`, `packages/core/src/ir/helpers.ts:1`, `packages/core/src/ir/validate.ts:1`, `packages/core/src/config/schema.ts:1-4`, `packages/core/src/config/validate.ts:1`
**Issue:** The top-level barrel `packages/core/src/index.ts:13-17` documents the convention: *"Type-only re-exports use the `.ts` specifier (erased before NodeNext sees them). Runtime re-exports use the `.js` specifier."* The four sub-barrels (`ir/index.ts`, `interfaces/index.ts`, `config/index.ts`, `pipeline/index.ts`) and most non-barrel type-only imports follow this convention. However, six non-barrel files use `.js` for **type-only** relative imports:

- `src/ir/schema.ts:1-12` — `import type { Component, Ir, ... } from './types.js'`
- `src/ir/helpers.ts:1` — `import type { Component, Ir, TokenVariable } from './types.js'`
- `src/ir/validate.ts:1` — `import type { Ir } from './types.js'`
- `src/config/schema.ts:1-4` — four `import type` lines, all `.js`
- `src/config/validate.ts:1` — `import type { Config } from './types.js'`

Both forms compile correctly because `import type` is fully erased under `verbatimModuleSyntax: true` — but the inconsistency means a future contributor reading the convention in `src/index.ts:13-17` will not find it applied uniformly. This is purely a style/consistency nit; behaviour is identical.

**Fix:** Pick one convention and apply it across the package. Either:
1. Switch the six type-only imports above to use `.ts` (matches the documented convention in `src/index.ts:13-17`).
2. Update the convention comment in `src/index.ts:13-17` to clarify that the `.ts` rule applies only to *re-exports* in the barrels, while non-barrel `import type` statements may use either extension.

Option 1 is the more defensible default — the convention in `src/index.ts` is global-sounding.

---

### IN-02: `validate.test.ts` discriminator-options regex is order-sensitive (test fragility)

**File:** `packages/core/tests/ir/validate.test.ts:49`
**Issue:** The Prop discriminator assertion uses `/Expected.*'boolean'.*'text'.*'instanceSwap'/` which requires the three options to appear in that exact order. Zod 4.4.x is the documented format source (validate.ts:7-9 quotes "Zod 4.4.0 PR #5723 fixed the discriminator format") — but a future patch (4.4.5, 4.5.0) could re-sort discriminator option lists alphabetically or by frequency without breaking semver. The TokenValue assertion at line 58 already uses the more robust `/'literal'.*'alias'|'alias'.*'literal'/` order-tolerant pattern; the Prop assertion should match.

**Fix:**
```ts
// packages/core/tests/ir/validate.test.ts:49 — order-tolerant
expect(() => validateIr(invalidPropDiscriminator)).toThrow(/'boolean'/)
expect(() => validateIr(invalidPropDiscriminator)).toThrow(/'text'/)
expect(() => validateIr(invalidPropDiscriminator)).toThrow(/'instanceSwap'/)
```
Or accept any permutation in a single regex. Either form survives a Zod patch that re-orders the options list without changing the underlying behaviour.

---

### IN-03: `mapTokens` does not assert the per-collection `modes` referential-equality invariant in tests

**File:** `packages/core/tests/ir/helpers.test.ts:86-90`
**Issue:** `mapTokens` rebuilds each collection via `{ ...collection, variables: ... }` (helpers.ts:49-54), which preserves `collection.modes` by reference (object spread is a shallow copy of property values). The Pattern 5 invariant comment in helpers.ts:42-43 is documented at the IR-branch level (`result.tokens === ir.tokens` for `mapComponents`, `result.components === ir.components` for `mapTokens`), but downstream Phase 3 transforms that operate on a single collection may also rely on `result.tokens[i].modes === ir.tokens[i].modes`. The current test only checks `modes.length === 2`, not referential equality. Adding the stricter assertion would lock the actual implementation behaviour and prevent a future "let's clone defensively" refactor from quietly breaking the structural-share invariant.

**Fix:**
```ts
// packages/core/tests/ir/helpers.test.ts — extend the existing test
it('preserves per-collection modes by reference (sub-branch invariant)', () => {
  const result = mapTokens(multiModeTokens, t => t)
  expect(result.tokens[0]?.modes).toBe(multiModeTokens.tokens[0]?.modes)
})
```

---

### IN-04: `consoleLogger.warn` test does not check that meta forwarding works for `warn`

**File:** `packages/core/tests/interfaces/logger.test.ts:31-39`
**Issue:** The four severity-routing tests cover (debug + meta), (debug + no-meta), (info + meta), (warn + no-meta), (error + meta). The `warn` branch is the only one tested without meta. If a future refactor of `logger.ts:48-52` accidentally drops the meta path for `warn` only (e.g., `warn(message) { console.warn(message) }`), the tests still pass. Symmetric coverage is cheap.

**Fix:**
```ts
// packages/core/tests/interfaces/logger.test.ts — add the symmetric case
it('warn routes to console.warn with meta when provided', () => {
  const spy = vi.spyOn(console, 'warn').mockImplementation(() => {})
  consoleLogger.warn('careful', { reason: 'rate-limit' })
  expect(spy).toHaveBeenCalledWith('careful', { reason: 'rate-limit' })
  spy.mockRestore()
})
```

---

### IN-05: `SourceSchema` (component-side, lines 67–71 of `ir/schema.ts`) is unexported and shares a confusable name with the IR-level `Ir.source` shape

**File:** `packages/core/src/ir/schema.ts:67-71`
**Issue:** `SourceSchema` is defined as the schema for `Component.source` (figmaKey/figmaName/nodeId). The IR-level `Ir.source` (fileId/fileName/fileVersion/pulledAt/designspecVersion) is inlined in `IrSchema`. Reading `schema.ts` cold, "SourceSchema" reads as "the schema for `Ir.source`" — but it's actually the component-source one. This is internal-only (not exported, not in D2-21), so it has no public-API impact, but it's a minor readability trap for future maintainers.

**Fix:** Rename the internal helper to `ComponentSourceSchema` for clarity. No public-surface impact — the name is only referenced inside `schema.ts` (lines 82, 105).

---

### IN-06: `consoleLogger` falsy-meta edge case — `meta = null` falls through to the no-meta branch

**File:** `packages/core/src/interfaces/logger.ts:38-57`
**Issue:** Each method gates on `if (meta !== undefined)`. If a caller passes `meta = null` (e.g. via untyped JS interop or a TypeScript escape), the strict-equality check passes — `null !== undefined` is `true` — and `console.X(message, null)` is called. This is technically the intended behaviour (`null` is forwarded verbatim), but the `meta?: Record<string, unknown>` signature does not model `null`, so callers who pass `null` are already off-spec. Lower priority than IN-04, but worth noting if anyone reaches for richer "is this an object?" gating later.

**Fix:** No change required — current behaviour is consistent with the typed signature. If desired, tighten the gate to `if (meta !== undefined && meta !== null)` and document that `null` is ignored. This is a defensive-programming preference, not a defect.

---

_Reviewed: 2026-05-07_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
