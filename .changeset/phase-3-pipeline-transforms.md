---
"@designspec/core": minor
"@designspec/figma": minor
"@designspec/mdx": minor
"@designspec/style-dictionary": minor
"designspec": minor
---

Phase 3 — Pipeline runner and four built-in transforms. `@designspec/core` now ships `runPipeline(ir, transforms, ctx)` (synchronous, returns `{ ir, issues }`; owns the `report` closure that stamps `source: 'transform'` per the locked Phase 2 `Issue` shape; lets transform exceptions propagate per ADR-0004 / CON-error-handling so Phase 7's CLI can attach the offending transform's name and exit 6) and the `transforms` namespace exposing the four built-ins: `filter` (predicate-based inclusion plus dangling-reference cleanup across `Prop.allowedComponents`, `Slot.preferredComponents`, and `tokensUsed[]`, with cleanup audited via `info` Issues and dangling alias refs surfaced via `warn`); `rename` (component- and token-name mappers that update IR-internal references — `Prop.allowedComponents`, `Slot.preferredComponents`, `TokenReference.tokenName` — in lockstep, with collisions reported as `warn`; token aliases are NOT rewritten because `TokenValue.alias.ref` is by `TokenVariable.id`, not name); `groupVariants` (collapses loose Figma variant components into a parametric `Component` with a populated `VariantMatrix.axes[0]` — the same algorithm Phase 4's Figma default normalizer reuses via the publicly re-exported `groupVariantsHelper`); and `annotate` (component description override plus `slotHints` rendered into `Component.notes[]` so the locked Phase 2 IR shape stays unchanged). Under fixed-versioning all five packages bump from `0.1.0` to `0.2.0`; only `@designspec/core` actually changed in this phase.
