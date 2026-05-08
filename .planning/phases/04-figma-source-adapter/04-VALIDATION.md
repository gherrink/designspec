---
phase: 4
slug: figma-source-adapter
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-08
---

# Phase 4 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest 3.x (Phase 1 D1-08 — root `vitest.config.ts` projects list) |
| **Config file** | `packages/figma/vitest.config.ts` (excludes `tests/live/**`); `packages/figma/vitest.live.config.ts` (live-only, NOT in root projects list) |
| **Quick run command** | `pnpm --filter @designspec/figma test` |
| **Full suite command** | `pnpm test` (root — runs all package vitest projects) |
| **Estimated runtime** | ~5–15 seconds for figma project; ~30s full root suite |

---

## Sampling Rate

- **After every task commit:** Run `pnpm --filter @designspec/figma test`
- **After every plan wave:** Run `pnpm test` (root) and `pnpm typecheck`
- **Before `/gsd-verify-work`:** Full suite must be green; `pnpm build` must succeed
- **Max feedback latency:** ~15 seconds (figma project) / ~30 seconds (root)

---

## Per-Task Verification Map

> Populated by the planner during Step 8. Each task plan emits rows here matching `{phase}-{plan}-{task}` IDs and the `<automated>` verify command.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| TBD     | TBD  | TBD  | TBD         | TBD        | TBD             | TBD       | TBD               | TBD         | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `packages/figma/tests/helpers/silentLogger.ts` — capturing `Logger` impl for assertions (no console output during tests)
- [ ] `packages/figma/tests/helpers/loadFixture.ts` — `fs.readFile` + `JSON.parse` helper for the JSON fixtures under `tests/fixtures/`
- [ ] `packages/figma/tests/fixtures/variables/{single-mode-collection,multi-mode-collection,aliased-variable,each-type}.json` — captured Variables API responses (D4-23)
- [ ] `packages/figma/tests/fixtures/components/{traversal,variant-set,boolean-prop,text-prop,instance-swap-prop,slot-with-defaults,slot-without-defaults,slot-out-of-scope-pref,bound-color,unbound-color}.json` — captured component-tree fixtures (D4-23)
- [ ] `packages/figma/package.json` — add `"test": "vitest run"` script (D4-27 — currently absent)
- [ ] Delete placeholder `packages/figma/src/index.ts` content + replace `tests/smoke.test.ts` with real `figmaSource()` shape assertion

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Live Figma file pull | REQ-figma-fetch (full E2E) | Live network calls forbidden in CI per CON-testing-strategy; needs real `FIGMA_TOKEN` + `FIGMA_TEST_FILE_ID` | Run `pnpm test:live` locally with both env vars set; assert `validateIr(result)` passes and IR contains ≥1 component AND ≥1 token (D4-24) |
| 429/Retry-After backoff observation | REQ-figma-fetch (CON-error-handling) | Real rate-limit responses are slow/flaky; unit-tested via injected mock | Synthetic 429 fixtures + injected `FigmaClient` mock cover algorithmic correctness; live behavior is validated by the live test only |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter (set by planner once per-task map is populated)

**Approval:** pending
