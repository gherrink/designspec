---
phase: 2
slug: core-ir-interfaces
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-07
---

# Phase 2 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest 4.1.5 (Phase 1 D1-08) |
| **Config file** | `packages/core/vitest.config.ts` (uses `defineProject`) |
| **Quick run command** | `pnpm --filter @designspec/core test` |
| **Full suite command** | `pnpm test && pnpm typecheck && pnpm lint` |
| **Estimated runtime** | ~5–10 seconds (unit tests); typecheck adds ~3–5s |

---

## Sampling Rate

- **After every task commit:** `pnpm --filter @designspec/core test` (unit) + `pnpm --filter @designspec/core typecheck` when types/schemas were touched
- **After every plan wave:** `pnpm test && pnpm typecheck && pnpm lint`
- **Before `/gsd-verify-work`:** Full suite + `pnpm build` must be green
- **Max feedback latency:** ~10 seconds for the per-task sample

---

## Per-Task Verification Map

> Populated by the planner from RESEARCH.md §Validation Architecture. The Wave 0 column maps to `Wave 0 Requirements` below — every test file marked `❌ W0` must be created in Wave 0 of the plan.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| TBD | TBD | 0 | REQ-typescript-config | — | n/a | unit | `pnpm --filter @designspec/core test tests/config/defineConfig.test.ts` | ❌ W0 | ⬜ pending |
| TBD | TBD | 0 | REQ-typescript-config | — | `validateConfig` rejects malformed input with path-and-message error (V5 input validation) | unit | `pnpm --filter @designspec/core test tests/config/validate.test.ts` | ❌ W0 | ⬜ pending |
| TBD | TBD | 0 | REQ-typescript-config | — | n/a | type-only | `pnpm --filter @designspec/core typecheck` | ❌ W0 | ⬜ pending |
| TBD | TBD | 0 | REQ-constraints (IR export) | — | n/a (smoke) | unit | `pnpm --filter @designspec/core test tests/public-surface.test.ts` | ❌ W0 | ⬜ pending |
| TBD | TBD | 0 | REQ-constraints (IR export) | — | `validateIr` accepts valid fixtures (V5) | unit | `pnpm --filter @designspec/core test tests/ir/validate.test.ts` | ❌ W0 | ⬜ pending |
| TBD | TBD | 0 | REQ-constraints (IR export) | — | `validateIr` rejects malformed IR with `z.prettifyError` path/discriminator message (V5) | unit | `pnpm --filter @designspec/core test tests/ir/validate.test.ts` | ❌ W0 | ⬜ pending |
| TBD | TBD | 0 | REQ-constraints (IR export) | — | n/a | type-only | `pnpm --filter @designspec/core typecheck` | ❌ W0 | ⬜ pending |
| TBD | TBD | 0 | Phase success #1 | — | n/a | unit | `pnpm --filter @designspec/core test tests/ir/` | ❌ W0 | ⬜ pending |
| TBD | TBD | 0 | Phase success #2 (Issue cross-subsystem identity) | — | n/a | unit | `pnpm --filter @designspec/core test tests/interfaces/issue.test.ts` | ❌ W0 | ⬜ pending |
| TBD | TBD | 0 | Phase success #2 (Logger ref impl) | — | `consoleLogger` documents that callers MUST NOT pass secrets via `meta` | unit | `pnpm --filter @designspec/core test tests/interfaces/logger.test.ts` | ❌ W0 | ⬜ pending |
| TBD | TBD | 0 | Phase success #4 (helpers) | — | n/a | unit | `pnpm --filter @designspec/core test tests/ir/helpers.test.ts` | ❌ W0 | ⬜ pending |
| TBD | TBD | 0 | Phase success #4 (immutability) | — | n/a | unit | `pnpm --filter @designspec/core test tests/ir/helpers.test.ts` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

> Planner MUST replace each `Task ID` and `Plan` cell with the real plan/task IDs once the plan structure is fixed. The Test Type / Command / File columns are stable inputs from RESEARCH.md and SHOULD NOT change.

---

## Wave 0 Requirements

- [ ] `packages/core/tests/types/equals.ts` — `Equals<A, B>` helper (single line; reusable across drift tests)
- [ ] `packages/core/tests/types/ir-types.test.ts` — drift assertions for all ten IR types via `Equals` (failures surface as `pnpm typecheck` errors per RESEARCH.md Open Q1, recommendation 2)
- [ ] `packages/core/tests/types/config-types.test.ts` — drift assertion for `Config`
- [ ] `packages/core/tests/fixtures/empty-ir.ts` — minimal valid IR (D2-26)
- [ ] `packages/core/tests/fixtures/single-button.ts` — full-featured Component fixture with variants/props/slots/token references (D2-26)
- [ ] `packages/core/tests/fixtures/multi-mode-tokens.ts` — light/dark mode + alias (D2-26)
- [ ] `packages/core/tests/fixtures/invalid-ir.ts` — at least one invalid IR per major schema branch (D2-26)
- [ ] `packages/core/tests/ir/helpers.test.ts` — covers all four helpers + immutability (referential equality on unchanged branches)
- [ ] `packages/core/tests/ir/validate.test.ts` — happy path + per-fixture invalid path including `z.prettifyError` message assertion
- [ ] `packages/core/tests/interfaces/issue.test.ts` — Issue helper return-shape + cross-subsystem identity (B4 acceptance)
- [ ] `packages/core/tests/interfaces/logger.test.ts` — `consoleLogger` method routing + meta arg (two-arg form per CONTEXT.md default)
- [ ] `packages/core/tests/config/validate.test.ts` — happy + malformed
- [ ] `packages/core/tests/config/defineConfig.test.ts` — identity + type-inference smoke
- [ ] `packages/core/tests/public-surface.test.ts` — guards against barrel re-export drift (RESEARCH.md Open Q3, recommendation: yes)
- [ ] DELETE `packages/core/tests/smoke.test.ts` after public surface lands (placeholder export goes away)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| `defineConfig` IDE auto-complete works in user `designspec.config.ts` | REQ-typescript-config (UX criterion) | Type-inference UX cannot be asserted by an automated test — the only signal is "open the file in VS Code/cursor and confirm autocomplete shows IR-aware options" | After publish, `pnpm pack` `@designspec/core`, install in a sibling `examples/basic` repo, write `designspec.config.ts` with `import { defineConfig } from '@designspec/core'`, confirm autocomplete shows `source` / `emitters` / `pipeline` / `outDir`. Defer until Phase 8 worked example. |

*All other Phase 2 behaviors have automated verification.*

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references (15 files listed above)
- [ ] No watch-mode flags (`vitest run` semantics, not `vitest`)
- [ ] Feedback latency < 10s for per-task sample
- [ ] `nyquist_compliant: true` set in frontmatter once planner fills the Per-Task Verification Map

**Approval:** pending
