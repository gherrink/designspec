---
phase: quick-260515-h0l
verified: 2026-05-15T13:25:00Z
status: passed
score: 10/10 must-haves verified
overrides_applied: 0
---

# Quick Task 260515-h0l: Per-Cell Token Tracking Verification Report

**Phase Goal:** Populate `VariantMatrix.entries[cellKey].tokensUsed` and render MDX `## Tokens` nested-by-axis for variant-set Components; atomic-Component path unchanged.
**Verified:** 2026-05-15T13:25:00Z
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| #  | Truth | Status | Evidence |
|----|-------|--------|----------|
| 1  | `groupVariantsHelper` populates `entries[cellKey].tokensUsed` for every sorted variant child; cellKey = comma-joined `${name}=${value}` in opts.into.axes order | VERIFIED | `groupVariants.ts:187-197` — per-sibling loop builds cellKey via `.join(',')` and assigns `{ tokensUsed: [...c.tokensUsed] }` |
| 2  | Top-level `Component.tokensUsed` remains the Set-dedup union | VERIFIED | `groupVariants.ts:127-138` — seenTokens Set-dedup loop unchanged; `groupVariants.test.ts` test 3 asserts 4 distinct tuples in union |
| 3  | Atomic Components render `## Tokens` byte-identical to single-button.mdx snapshot | VERIFIED | `render.test.ts` test 11 + test 5 in the new per-cell block: `expect(r.fileContent).toBe(readFixture('single-button.mdx'))` — passes; `single-button.mdx:82` contains `**Color**` bucket |
| 4  | Variant-set Components render `## Tokens` as nested headings `### / #### / #####` with per-cell bullet list; NO `**Other**` / bucket headings | VERIFIED | `compose.ts:133-167` — `renderAxisLevel` recursive walk; `render.test.ts` tests 1 and 2 assert presence of `### variant=primary`, `#### size=l`, `##### state=hover` bullets and absence of `**Other**`/`**Color**`/`**Spacing**` |
| 5  | Variant-set rendering skips cells absent from entries or with empty tokensUsed — no empty leaf headings | VERIFIED | `compose.ts:147-148` — `if (cellTokens.length === 0) continue`; `compose.ts:160-161` — whole subtree pruned when inner is empty; `render.test.ts` test 4 asserts no `##### state=focus` or `### variant=tertiary` |
| 6  | `renderNonDefaultCombinations` filters out entries whose only field is `tokensUsed` | VERIFIED | `compose.ts:97-101` — `!(fields.length === 1 && fields[0] === 'tokensUsed')` filter; `render.test.ts` test 7 asserts no `### Non-default combinations` for multi-axis Button |
| 7  | `tokenFieldsHit` delimiter scan (WR-04) now walks `entries[*].tokensUsed` | VERIFIED | `compose.ts:365-371` — OR branch walks `Object.values(c.variants.entries).some(e => (e.tokensUsed ?? []).some(...))` ; `compose.test.ts` test 20b asserts warn fires for delimiter in entries cell |
| 8  | No new exported `VariantEntry` type; public-surface drift test stays green | VERIFIED | No `export.*VariantEntry` found in any source file; `packages/core/tests/public-surface.test.ts` 35/35 passes |
| 9  | Bundled MINOR changeset across all 6 fixed-versioned packages | VERIFIED | `.changeset/per-cell-token-tracking.md` exists with all 6 packages at `minor` |
| 10 | Figma end-to-end: REST-shape multi-axis fixture with `boundVariables` → `defaultNormalizer` → `entries[cellKey].tokensUsed` populated | VERIFIED | `figma/tests/normalizer/index.test.ts:739-820` — 3-test describe block asserts `entries['variant=primary,state=default'].tokensUsed` + union + defensive zero-tokens case; all 181 figma tests pass |

**Score:** 10/10 truths verified

### Locked Context Decisions

| # | Decision | Status | Evidence |
|---|----------|--------|----------|
| A | cellKey separator is `,` (no spaces) | COVERED | `groupVariants.ts:193` `.join(',')` ; `compose.ts:145` `.join(',')` ; `groupVariants.test.ts` test 2 negative assertion `.not.toMatch(/,\s/)` |
| B | Schema version stays at 1; `Ir.source.designspecVersion` unchanged | COVERED | No schema version changes found; `compose.ts` emits `schemaVersion: 1` unchanged |
| C | Top-level `Component.tokensUsed` kept as dedup-union | COVERED | `groupVariants.ts:127-138` unchanged; see Truth 2 |
| D | Atomic path unchanged | COVERED | `compose.ts:188-198` — `if (!hasNestedEntries)` branch preserves `groupTokens()` path exactly; see Truth 3 |
| E | No collapsing — per-cell rendering even when bindings repeat | COVERED | Each sibling gets its own `entries[cellKey]` regardless of token repetition |
| F | Nested-by-axis layout, no flat sub-headings, no table | COVERED | `renderAxisLevel` builds `###` / `####` / `#####` headings; no table emitted |

### Required Artifacts

| Artifact | Status | Evidence |
|----------|--------|---------|
| `packages/core/src/transforms/groupVariants.ts` | VERIFIED | Contains `entries[cellKey] = { tokensUsed:` at line 197; substantive 263-line file |
| `packages/mdx/src/body/compose.ts` | VERIFIED | Contains `renderVariantTokensSection` (called as `renderAxisLevel`), `renderTokensSection(component)` branch, extended WR-04, `renderNonDefaultCombinations` filter |
| `packages/core/tests/transforms/groupVariants.test.ts` | VERIFIED | New `per-cell entries population` describe with 4 tests (tests 1-4); existing "emits empty entries" test inverted at line 58 |
| `packages/mdx/tests/fixtures/ir/multi-axis-button.ts` | VERIFIED | `entries` populated with 3 representative cells at lines 44-61; contains `tokensUsed: [` |
| `packages/mdx/tests/render.test.ts` | VERIFIED | New `per-cell ## Tokens rendering` describe (tests 1-5, 7) inside multi-axis block; negative assertion for `**Other**` |
| `packages/mdx/tests/body/compose.test.ts` | VERIFIED | Test 20b at line 260 asserts WR-04 delimiter warn for `entries[*].tokensUsed` |
| `packages/figma/tests/normalizer/index.test.ts` | VERIFIED | New `per-cell entries population end-to-end` describe at line 595 with 3 tests |
| `.changeset/per-cell-token-tracking.md` | VERIFIED | Exists; all 6 packages at `minor`; body accurately describes the change |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `groupVariants.ts` (merge) | `compose.ts` (render) | `.join(',')` cellKey encoding on both sides | WIRED — `groupVariants.ts:193` and `compose.ts:145` both use identical literal `.join(',')` |
| `compose.ts` `renderTokensSection` branch | `renderAxisLevel` | `hasNestedEntries` gate calls `renderAxisLevel` | WIRED — `compose.ts:182-201` |
| `figma normalizer` → `groupVariantsHelper` | `entries[cellKey].tokensUsed` | per-child `tokensUsed` from `extractTokenRefs` flows into merge entries | WIRED — no figma-side changes needed; Task 1 picks up pre-existing per-child `tokensUsed` |
| `compose.ts` `renderNonDefaultCombinations` | `single-button.mdx` snapshot | filter removes tokensUsed-only entries | WIRED — filter at `compose.ts:101`; `render.test.ts` test 5 + test 11 confirm snapshot byte-identical |

### Behavioral Spot-Checks

| Behavior | Result | Status |
|----------|--------|--------|
| Core: 157 tests all pass | 157/157 | PASS |
| MDX: 199 tests all pass | 199/199 | PASS |
| Figma: 181 tests all pass | 181/181 | PASS |
| Style-dictionary: 110 tests pass | 110/110 | PASS |
| Figma-plugin: 20 tests pass | 20/20 | PASS |
| CLI: 261 tests pass | 261/261 | PASS |
| Total: 928 tests | 928/928 | PASS |
| `pnpm -r build` | All 6 packages build clean | PASS |
| Public-surface drift: 35/35 | No new exported symbols | PASS |

### Anti-Patterns Found

No blockers. No `TBD`, `FIXME`, or `XXX` markers were added in modified files. No placeholder returns or empty stubs in the implementation paths.

### Human Verification Required

None. All must-haves verified programmatically.

---

_Verified: 2026-05-15T13:25:00Z_
_Verifier: Claude (gsd-verifier)_
