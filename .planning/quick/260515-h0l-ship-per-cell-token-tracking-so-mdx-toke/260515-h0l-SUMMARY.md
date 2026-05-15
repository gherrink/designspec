---
phase: quick-260515-h0l
plan: 01
subsystem: core/transforms + mdx/body
tags: [mdx, variants, tokens, core, figma]
requires:
  - "@designspec/core: VariantMatrix.entries (Partial<Component>) already exported (D3-22)"
  - "@designspec/core: groupVariantsHelper multi-axis sort (260515-cfa)"
  - "@designspec/mdx: composeBody / SerializableComponent variants preserved verbatim through stripForEmit (D8-31)"
  - "@designspec/figma: extractTokenRefs walks per-child fills.boundVariables (D4-17) — unchanged"
provides:
  - "groupVariantsHelper.entries[cellKey].tokensUsed populated per sorted sibling"
  - "Variant-set MDX `## Tokens` rendered nested-by-axis (### / #### / #####)"
  - "WR-04 delimiter scan extended to variants.entries[*].tokensUsed"
  - "renderNonDefaultCombinations filters tokensUsed-only entries"
affects:
  - "Future per-cell IR fields (any new Partial<Component> field can ride entries[cellKey] without ripples)"
  - "Future MDX renderers consuming entries (frontmatter is body-only; future emitters reuse the cellKey contract)"
tech-stack:
  added: []
  patterns:
    - "Inline Partial<Component> for entries[cellKey] (no VariantEntry exported type) — zero public-surface drift"
    - "cellKey = `${axis.name}=${axis.value}` joined by `,` (no spaces) in opts.into.axes order — IR type doc precedent + matches single-button.mdx Non-default-combinations snapshot"
    - "Nested-by-axis rendering walks axes[i].values cartesian product; cells absent or empty skipped"
key-files:
  created:
    - .changeset/per-cell-token-tracking.md
  modified:
    - packages/core/src/transforms/groupVariants.ts
    - packages/core/tests/transforms/groupVariants.test.ts
    - packages/core/tests/fixtures/multi-axis-variants.ts
    - packages/mdx/src/body/compose.ts
    - packages/mdx/tests/fixtures/ir/multi-axis-button.ts
    - packages/mdx/tests/render.test.ts
    - packages/mdx/tests/body/compose.test.ts
    - packages/figma/tests/normalizer/index.test.ts
decisions:
  - "cellKey separator: `,` (no spaces) — honors IR type doc (`size=md,tone=primary`) + renderNonDefaultCombinations snapshot precedent; rejected `|` (overloaded inside MDX schematic/table rendering, RESEARCH §1)"
  - "Top-level Component.tokensUsed STAYS as the existing Set-deduped union (RESEARCH §3 — filter/rename/frontmatter/style-dictionary all read it). Entries is purely additive provenance."
  - "NO new exported `VariantEntry` type — inline Partial<Component> works (RESEARCH §8). Public-surface drift test stays green at 22 type + 25 runtime exports."
  - "Atomic Components render byte-identical to today's single-button.mdx snapshot (groupTokens() Color/Spacing/Border buckets preserved); variant-set leaves DROP the bucket layer (each cell already partitions semantically — CONTEXT discretion + RESEARCH §4)"
  - "renderNonDefaultCombinations filters entries whose only field is `tokensUsed` (Pitfall 6 of RESEARCH — otherwise every cell surfaces twice; single-button.mdx description-override snapshot stays byte-identical)"
  - "WR-04 delimiter scan extended to walk entries[*].tokensUsed (Pitfall 4 of RESEARCH — entries are a new token-bearing site)"
metrics:
  duration: ~25min
  completed: 2026-05-15
  commits: 6
  tasks: 3
  files_modified: 8
---

# Quick Task 260515-h0l: ship per-cell token tracking so MDX `## Tokens` relates tokens to variant slots — Summary

One-liner: `groupVariantsHelper` now populates `VariantMatrix.entries[cellKey].tokensUsed` during the multi-axis merge, and the MDX `## Tokens` section renders nested-by-axis (`### variant=` / `#### size=` / `##### state=`) for variant-set Components — giving every token its slot context instead of a flat 27-row bullet list.

## What Changed

Three tasks, six atomic commits, all green:

| Commit  | Type | Scope                                                                                                                                  |
| ------- | ---- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 8fde3cd | test | Task 1 RED — extend `multiAxisVariants` fixture; add 4 per-cell tests; invert existing "emits empty entries" test                       |
| 8bbbc1e | feat | Task 1 GREEN — populate `entries[cellKey].tokensUsed` in `groupVariantsHelper` (per-sibling loop after localeCompare sort)               |
| 5a7e437 | test | Task 2 RED — extend `multi-axis-button` fixture with 3 populated cells; add 6 render assertions + WR-04 test 20b                        |
| 94889dc | feat | Task 2 GREEN — branch `renderTokensSection` on populated entries; add `renderAxisLevel`; extend WR-04; filter `renderNonDefaultCombinations` |
| f38f46e | test | Task 3 — end-to-end figma fixture with per-child `boundVariables` → `entries[cellKey].tokensUsed` populated                              |
| a6993f3 | chore | Task 3 — bundled MINOR changeset across all 6 fixed-versioned packages                                                                  |

### Files touched (8)

**Source (2):**
- `packages/core/src/transforms/groupVariants.ts` — per-sibling loop after sort builds `entries[cellKey] = { tokensUsed: [...c.tokensUsed] }`; cellKey from `opts.into.axes` index order.
- `packages/mdx/src/body/compose.ts` — `renderTokensSection(component)` signature change; new inline `renderAxisLevel` recursive walk; extended WR-04 `tokenFieldsHit`; `renderNonDefaultCombinations` filter for tokensUsed-only entries.

**Fixtures (2):**
- `packages/core/tests/fixtures/multi-axis-variants.ts` — `PER_CELL_TOKENS` map populates 3 representative cells of the 12-sibling 3-axis fixture.
- `packages/mdx/tests/fixtures/ir/multi-axis-button.ts` — 3 representative `entries` cells with populated tokensUsed.

**Tests (3):**
- `packages/core/tests/transforms/groupVariants.test.ts` — inverted Test 5; new "per-cell entries population" describe (4 tests).
- `packages/mdx/tests/render.test.ts` — new "per-cell ## Tokens rendering" describe (6 tests).
- `packages/mdx/tests/body/compose.test.ts` — WR-04 test 20b.
- `packages/figma/tests/normalizer/index.test.ts` — new "per-cell entries population end-to-end" describe (3 tests).

**Changeset (1):**
- `.changeset/per-cell-token-tracking.md` — bundled minor across all 6 packages (ADR-0007 / D4-31).

## cellKey Contract

```
cellKey = opts.into.axes.map(spec => `${spec.name}=${spec.valueFromName(c)}`).join(',')
```

- Segments come from `opts.into.axes` index order (NOT figma-name parse order or `Object.keys`).
- Joined by `,` (no spaces) — matches IR type doc precedent (`"size=md,tone=primary"`) and `renderNonDefaultCombinations` snapshot precedent.
- Example: `"variant=primary,size=l,state=hover"`.

Both the merge side (`groupVariants.ts`) and the render side (`compose.ts:renderAxisLevel`) build cellKey with the literal `.join(',')` encoding. Format drift between the two sides would silently break the lookup (`entries[cellKey]?.tokensUsed` returns undefined). The format is locked by:
- `groupVariants.test.ts` Test 2 — asserts exact cellKey strings on the merge side.
- `render.test.ts` Test 1 — asserts the rendered output contains the expected `### variant=primary` / `#### size=l` / `##### state=hover` headings + the per-cell bullet.

## Storage Shape

```ts
type VariantMatrix = {
  axes: Axis[]
  entries: Record<string, Partial<Component>>  // already declared since Phase 3 (D3-22)
}
```

`entries[cellKey]` is an **inline `Partial<Component>`** — NO new exported `VariantEntry` type. The `tokensUsed` field is already declared on `Component` (line 86 of `types.ts`) and already accepted by `Partial<Component>` and Zod (`schema.ts:122`).

This keeps public-surface drift at **zero**: `@designspec/core` still exports 22 type-only symbols + 25 runtime symbols (`packages/core/tests/public-surface.test.ts` — 35/35 tests pass).

## Top-level `Component.tokensUsed` Remains the Union

`groupVariantsHelper`'s existing Set-dedup-union loop (lines 125-136 of `groupVariants.ts`) is **unchanged** and remains the source of truth for atomic Components and the union view for variant-set Components. Per RESEARCH §3:

| Consumer | Reads | Why we keep the union |
| -------- | ----- | --------------------- |
| `core/src/transforms/filter.ts:129` | top-level `tokensUsed` | dropped-token cleanup walks the union |
| `core/src/transforms/rename.ts:131` | top-level `tokensUsed` | rename walks the union |
| `mdx/src/render.ts:114` | top-level `tokensUsed` | YAML frontmatter emits the union (body-only entries don't surface in frontmatter) |
| `style-dictionary` consumers | top-level `tokensUsed` | grep confirms no consumer reads entries |
| `cli/validate`, `cli/manifest` | top-level `tokensUsed` | grep confirms no consumer reads entries |

`entries` is purely additive — body-only provenance for the per-cell MDX rendering.

## Rendering Layout

**Atomic Components** (variants === null OR no populated entries): UNCHANGED — `## Tokens` → `**Color**` / `**Spacing**` / `**Other**` group-headed bullet lists from `groupTokens()`. The `single-button.mdx` snapshot stays byte-identical (verified via Task 2 Test 5 + `render.test.ts` test 11 which compares against the snapshot fixture).

**Variant-set Components** (variants !== null AND at least one populated cell): nested-by-axis layout. Example output for the 2-cell `multiAxisButton` fixture:

```
## Tokens

### variant=primary

#### size=l

##### state=default
- `background` → `action.primary.background`
- `text` → `action.primary.text`

##### state=hover
- `background` → `action.primary.background-hover`

### variant=secondary

#### size=m

##### state=default
- `background` → `action.secondary.background`
```

Iteration walks `axes[i].values` cartesian-product order (NOT `Object.keys(entries)`), so cell order is derived from axis declaration and resilient to future entries-insertion-order changes. Absent cells AND cells with empty `tokensUsed` are SKIPPED — no empty `##### state=focus` headings; whole subtrees with no populated leaves are pruned too. Leaf bullets are ASCII-sorted by `(property, tokenName)` — matches `stripForEmit` precedent.

Bucket headings (`**Color**` / `**Spacing**` / `**Other**`) are intentionally DROPPED at variant-set leaves: each cell already partitions semantically (one bullet list per cell), and adding another heading layer would triple heading volume for marginal gain (CONTEXT discretion + RESEARCH §4).

## Pitfalls Documented

The plan's pitfall guards (from RESEARCH.md) all hold:

| Pitfall | Mitigation | Locked by |
|---------|-----------|-----------|
| #1 cellKey segment order drift | Merge builds via `opts.into.axes` index loop (NOT `Object.keys(figmaName)`) | groupVariants.test.ts Test 2 |
| #2 merge/render encoding drift | Both sides use literal `.join(',')` | groupVariants.test.ts Test 2 + render.test.ts Test 1 |
| #3 JSON key-order determinism | Renderer walks `axes[i].values`, NOT `Object.keys(entries)` | render.test.ts Test 3 (cell iteration order) |
| #4 WR-04 entries scan | `tokenFieldsHit` extended to walk `c.variants?.entries[*].tokensUsed` | compose.test.ts test 20b |
| #5 groupTokens import preservation | Atomic path untouched; `tokenGrouping.ts` untouched | render.test.ts Test 5 (single-button.mdx byte-identical) + render.test.ts test 11 (existing snapshot) |
| #6 Non-default-combinations bloat | renderNonDefaultCombinations filters tokensUsed-only entries | render.test.ts Test 7 + single-button.mdx snapshot byte-identical |

## Verification

| Layer | Command | Result |
|-------|---------|--------|
| Core unit | `pnpm --filter @designspec/core test` | 157/157 ✓ |
| MDX unit | `pnpm --filter @designspec/mdx test` | 199/199 ✓ |
| Figma unit | `pnpm --filter @designspec/figma test` | 181/181 ✓ |
| Style-dictionary | `pnpm --filter @designspec/style-dictionary test` | 110/110 ✓ |
| Figma-plugin | `pnpm --filter @designspec/figma-plugin test` | 20/20 ✓ |
| CLI | `pnpm --filter designspec test` | 261/261 ✓ |
| Public surface drift | `cd packages/core && pnpm exec vitest run tests/public-surface` | 35/35 ✓ (zero new exports) |
| Workspace build | `pnpm -r build` | All 6 packages build clean |

**Total: 928 tests green across all packages.**

## Manual Reverify (out of plan scope — documented per Task 3 done criteria)

```bash
cd sandbox/smoketest && designspec pull
```

**Expected:** `button.mdx` `## Tokens` section is grouped by `### variant=` / `#### size=` / `##### state=` with per-cell bullet lists. No flat `**Other**` / `**Color**` heading inside the multi-axis output. Atomic Components (if any) still render the legacy flat layout.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking issue] Pre-commit `pnpm -r typecheck` requires all packages to be pre-built**
- **Found during:** Task 1 RED commit (eslint surfaced + then typecheck failed across mdx/figma/cli with `Cannot find module '@designspec/core'`).
- **Issue:** Workspace packages typecheck against each other through `node_modules/.../dist`, but the worktree spawned with no built `dist/` anywhere. This is the pre-existing Phase 8.1 papercut documented in STATE.md ("Test build orchestration papercut" — quick-260511-mlv).
- **Fix:** Run `pnpm -r build` once before the first commit, then rebuild the touched package (`pnpm --filter @designspec/core build` after Task 1 GREEN, `pnpm --filter @designspec/mdx build` after Task 2 GREEN) so downstream typechecks resolve. NOT bypassing lefthook with `--no-verify` — the underlying type drift is correctly enforced; build orchestration is just stale.
- **Files modified:** none (build-only).
- **Commit:** spans the whole task (build runs were ephemeral).

**2. [Rule 3 - Blocking issue] eslint `no-template-curly-in-string` on new test name string**
- **Found during:** Task 1 RED commit (lefthook lint-staged surfaced).
- **Issue:** Test name `'test 2 — cellKey format is `${axis.name}=${axis.value}` joined by `,`'` contained `${...}` inside a single-quoted string — eslint flagged as likely typo (string was meant to be a literal documentation of the cellKey shape).
- **Fix:** Added `// eslint-disable-next-line no-template-curly-in-string` with rationale comment ("documentation string describing cellKey shape; not an interpolation").
- **Files modified:** `packages/core/tests/transforms/groupVariants.test.ts`.
- **Commit:** 8fde3cd (Task 1 RED — folded in).

### Authentication Gates

None. Worktree is offline; figma tests use synthesized fixtures.

### Architectural changes (Rule 4)

None. Plan executed exactly as specified — every decision was already LOCKED in CONTEXT.md and RESEARCH.md.

## Known Stubs

None. The task fully populates a previously-declared-but-unpopulated IR field (`VariantMatrix.entries` — declared since Phase 3 / D3-22). All emitter paths are wired.

## Self-Check: PASSED

**Created files verified:**
- `.changeset/per-cell-token-tracking.md` — FOUND

**Modified files verified:**
- `packages/core/src/transforms/groupVariants.ts` — entries population block at line 167-198; `variants: { axes: mergedAxes, entries }` at line 224.
- `packages/mdx/src/body/compose.ts` — `renderTokensSection(component)` branching; `renderAxisLevel` recursive walk; extended WR-04 scan; `renderNonDefaultCombinations` filter.
- All 6 test/fixture files modified per plan.

**Commits verified (git log --oneline | grep h0l):**
- 8fde3cd — FOUND
- 8bbbc1e — FOUND
- 5a7e437 — FOUND
- 94889dc — FOUND
- f38f46e — FOUND
- a6993f3 — FOUND
