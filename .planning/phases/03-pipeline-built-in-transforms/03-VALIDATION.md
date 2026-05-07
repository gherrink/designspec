---
phase: 3
slug: pipeline-built-in-transforms
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-05-07
---

# Phase 3 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `03-RESEARCH.md` `## Validation Architecture`.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest ^4.1.5 |
| **Config file** | `packages/core/vitest.config.ts` (registered in root `vitest.config.ts` `test.projects[]`) |
| **Quick run command** | `pnpm --filter @designspec/core test` |
| **Full suite command** | `pnpm test` |
| **Estimated runtime** | ~5s quick; ~15s full |

---

## Sampling Rate

- **After every task commit:** Run `pnpm --filter @designspec/core test`
- **After every plan wave:** Run `pnpm test`
- **Before `/gsd-verify-work`:** Full suite + `pnpm typecheck` + `pnpm lint` must be green
- **Max feedback latency:** 5 seconds (quick) / 15 seconds (full)

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 03-01-01 | 01 | 1 | REQ-pipeline-transforms | T-03-01 | Runner stamps `source: 'transform'`; transforms cannot tamper | unit (RED) | `pnpm --filter @designspec/core test tests/pipeline/runner.test.ts` | ❌ W0 | ⬜ pending |
| 03-01-02 | 01 | 1 | REQ-pipeline-transforms | T-03-01 | Runner propagates exceptions (no swallow per D3-04) | unit (GREEN) | `pnpm --filter @designspec/core test tests/pipeline/runner.test.ts` | ❌ W0 | ⬜ pending |
| 03-02-01 | 02 | 1 | REQ-pipeline-transforms | — | N/A — fixture | infra | `cat packages/core/tests/fixtures/loose-variants.ts` | ❌ W0 | ⬜ pending |
| 03-02-02 | 02 | 1 | REQ-pipeline-transforms | — | N/A — fixture extension | infra | `grep -c IconStar packages/core/tests/fixtures/single-button.ts` | ❌ W0 | ⬜ pending |
| 03-02-03 | 02 | 1 | REQ-pipeline-transforms | — | N/A — test helper | infra | `grep -c "^export function makeTransformCtx" packages/core/tests/_helpers.ts` | ❌ W0 | ⬜ pending |
| 03-03-01 | 03 | 2 | REQ-pipeline-transforms | T-03-02 | Cleanup info Issues stamped, deterministic order | unit (RED) | `pnpm --filter @designspec/core test tests/transforms/filter.test.ts` | ❌ W0 | ⬜ pending |
| 03-03-02 | 03 | 2 | REQ-pipeline-transforms | T-03-02 | Alias dangling → warn (no auto-fix) | unit (GREEN) | `pnpm --filter @designspec/core test tests/transforms/filter.test.ts` | ❌ W0 | ⬜ pending |
| 03-04-01 | 04 | 2 | REQ-pipeline-transforms | T-03-03 | Same-pass IR-internal ref updates; alias.ref untouched | unit (RED) | `pnpm --filter @designspec/core test tests/transforms/rename.test.ts` | ❌ W0 | ⬜ pending |
| 03-04-02 | 04 | 2 | REQ-pipeline-transforms | T-03-03 | Collision warn; first-wins | unit (GREEN) | `pnpm --filter @designspec/core test tests/transforms/rename.test.ts` | ❌ W0 | ⬜ pending |
| 03-05-01 | 05 | 2 | REQ-pipeline-transforms | T-03-04 | `groupVariantsHelper` public; deterministic axis sort | unit (RED) | `pnpm --filter @designspec/core test tests/transforms/groupVariants.test.ts` | ❌ W0 | ⬜ pending |
| 03-05-02 | 05 | 2 | REQ-pipeline-transforms | T-03-04 | Prop/slot conflict → warn; first wins | unit (GREEN) | `pnpm --filter @designspec/core test tests/transforms/groupVariants.test.ts` | ❌ W0 | ⬜ pending |
| 03-06-01 | 06 | 2 | REQ-pipeline-transforms | T-03-05 | Description override; slotHints → notes; dedup | unit (RED) | `pnpm --filter @designspec/core test tests/transforms/annotate.test.ts` | ❌ W0 | ⬜ pending |
| 03-06-02 | 06 | 2 | REQ-pipeline-transforms | T-03-05 | Unmatched key → info Issue | unit (GREEN) | `pnpm --filter @designspec/core test tests/transforms/annotate.test.ts` | ❌ W0 | ⬜ pending |
| 03-07-01 | 07 | 3 | REQ-pipeline-transforms | T-03-06 | Sub-barrel split-form pattern (D2-08) | unit | `pnpm --filter @designspec/core test tests/public-surface.test.ts` | ❌ W0 | ⬜ pending |
| 03-07-02 | 07 | 3 | REQ-pipeline-transforms | T-03-06 | Pipeline barrel adds `runPipeline` runtime export | unit | `pnpm --filter @designspec/core test tests/public-surface.test.ts` | ❌ W0 | ⬜ pending |
| 03-07-03 | 07 | 3 | REQ-pipeline-transforms | T-03-06 | Top-level barrel exports `runPipeline`, `transforms`, `groupVariantsHelper` | unit | `pnpm --filter @designspec/core test tests/public-surface.test.ts` | ❌ W0 | ⬜ pending |
| 03-07-04 | 07 | 3 | REQ-pipeline-transforms | T-03-06 | Drift count 22 → 25; namespace exposes 4 built-ins | unit | `pnpm --filter @designspec/core test tests/public-surface.test.ts` | ❌ W0 | ⬜ pending |
| 03-07-05 | 07 | 3 | REQ-pipeline-transforms | — | Bundled changeset, minor bump 0.1.0 → 0.2.0 (D2-28, D3-33) | infra | `ls .changeset/phase-3-*.md && grep -c '^- "@designspec/core": minor' .changeset/phase-3-*.md` | ❌ W0 | ⬜ pending |
| 03-07-06 | 07 | 3 | REQ-pipeline-transforms | — | Workspace-wide green | smoke | `pnpm install && pnpm lint && pnpm typecheck && pnpm build && pnpm test` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Confidence Bands

Each unit is defensibly correct when all paths in the table below are covered by at least one green `it()` block.

| Unit | Min `it()` count | Required paths for HIGH confidence |
|------|-----------------|-------------------------------------|
| `runPipeline` | 5 | `{ ir, issues }` shape; threads N transforms in order; stamps `source: 'transform'`; propagates transform exceptions; `Omit<…, 'report'>` compile-time guard |
| `filter` | 8 | predicate keep/drop (components + tokens); cleanup of `allowedComponents` / `preferredComponents` / `tokensUsed[]`; info Issue per cleanup; warn for dangling alias `ref`; ref-preservation on untouched branch |
| `rename` | 8 | renames component names; updates `allowedComponents`/`preferredComponents` same pass; renames token paths; updates `TokenReference.tokenName`; leaves `alias.ref` untouched; collision warn; pre-existing dangling refs untouched |
| `groupVariants` | 7 | collapses N → 1 with `VariantMatrix`; deterministic `localeCompare` axis sort; `<2`/`0` matches → no-op + info Issue; prop/slot shape conflict → warn (first wins); `groupVariantsHelper` callable from public surface; preserves unmatched components |
| `annotate` | 6 | overrides `description`; appends slotHints to `notes`; preserves existing notes; dedup exact-match; info Issue for unmatched key; ref-preservation on tokens |
| public-surface drift | 3 | all 25 runtime names defined; `toHaveLength(25)`; `transforms` namespace exposes the four built-ins as functions |

**Total minimum:** ~37 `it()` blocks across 6 test files.

---

## Issue-Reporting Coverage

Every D3 decision that mandates a `report` call has a corresponding test:

| D3 Decision | Trigger | Severity | Test assertion |
|-------------|---------|----------|----------------|
| D3-12 | `filter` drops from `Prop.allowedComponents` | `info` | message contains `allowedComponents` |
| D3-12 | `filter` drops from `Slot.preferredComponents` | `info` | message contains `preferredComponents` |
| D3-12 | `filter` drops `tokensUsed[]` entry | `info` | message contains `tokens-used` |
| D3-13 | `filter` leaves dangling alias `ref` after target token filtered | `warn` | message contains `alias` |
| D3-17 | `rename` two old names → same new name | `warn` | message contains `both map to` |
| D3-22 | `groupVariants` match returns 0 components | `info` | message contains `matched 0` |
| D3-22 | `groupVariants` match returns exactly 1 component | `info` | message contains `matched 1` |
| D3-20 | `groupVariants` prop/slot shape collision | `warn` | message contains `shape differs` |
| D3-25 | `annotate` key references non-existent component | `info` | message contains `no component matched` |
| (runner) | Any transform calls `ctx.report(...)` | n/a | `issues[i].source === 'transform'` |

---

## Determinism / Stability Tests

| Unit | Determinism assertion | Vehicle |
|------|-----------------------|---------|
| `groupVariants` | `axes[0].values` equals `['danger','primary','secondary']` regardless of input order | `groupVariants.test.ts` toEqual |
| `filter` | Cleanup `info` Issues emitted in name-sorted order | `filter.test.ts` |
| `rename` | Collision `warn` Issue message includes both colliding old names deterministically | `rename.test.ts` |
| `annotate` | Unmatched-key info Issues — one per missing key | `annotate.test.ts` |
| `runPipeline` | Two identical-input runs return structurally equal `{ ir, issues }` | `runner.test.ts` toEqual |

---

## Reference-Identity Invariants

These tests use `.toBe()` (referential equality), per `tests/ir/helpers.test.ts:48-72` precedent. They certify Phase 4's normalizer composition contract.

| Transform | Invariant | Assertion |
|-----------|-----------|-----------|
| `filter` (components only) | `result.tokens === input.tokens` | `expect(result.tokens).toBe(input.tokens)` |
| `filter` (tokens only) | `result.components === input.components` | `expect(result.components).toBe(input.components)` |
| `rename` (components only) | `result.tokens === input.tokens` | `expect(result.tokens).toBe(input.tokens)` |
| `rename` (tokens only) | `result.components === input.components` | `expect(result.components).toBe(input.components)` |
| `annotate` | `result.tokens === input.tokens` (annotate never touches tokens) | `expect(result.tokens).toBe(input.tokens)` |

---

## Wave 0 Requirements

Per TDD mode (D3-30) — tests written BEFORE implementation in each plan/commit unit:

- [ ] `packages/core/tests/pipeline/runner.test.ts` — 5 `it()` blocks (plan 03-01)
- [ ] `packages/core/tests/_helpers.ts` — `makeTransformCtx()` (plan 03-02)
- [ ] `packages/core/tests/fixtures/loose-variants.ts` — 3 loose `Button/*` components (plan 03-02)
- [ ] `packages/core/tests/fixtures/single-button.ts` — append `IconStar`/`IconArrow` after Button (plan 03-02)
- [ ] `packages/core/tests/transforms/filter.test.ts` — 9 blocks (plan 03-03)
- [ ] `packages/core/tests/transforms/rename.test.ts` — 8 blocks (plan 03-04)
- [ ] `packages/core/tests/transforms/groupVariants.test.ts` — 9 blocks (plan 03-05)
- [ ] `packages/core/tests/transforms/annotate.test.ts` — 7 blocks (plan 03-06)
- [ ] `packages/core/tests/public-surface.test.ts` — drift extension (plan 03-07)

**No framework install gap:** Vitest already installed; `packages/core/vitest.config.ts` already registered.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Changeset narrative readability | REQ-pipeline-transforms (D3-33) | Prose review (one paragraph summarizing Phase 3 surface additions) | `cat .changeset/phase-3-*.md` and confirm narrative names the runner + four built-ins |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (loose-variants fixture, single-button extension, _helpers.ts)
- [x] No watch-mode flags
- [x] Feedback latency < 15s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-05-07
