---
phase: 4
slug: figma-source-adapter
status: approved
nyquist_compliant: true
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

22 tasks across 10 plans (6 waves). Threat T-04-01 = token leakage via `Logger.meta`/error messages (load-bearing security boundary per `packages/core/src/interfaces/logger.ts:13-16` + D4-30).

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 04-01-01 | 01 | 0 | ALL | — | N/A (infra) | smoke | `pnpm --filter @designspec/figma typecheck && pnpm --filter @designspec/figma test -- tests/smoke.test.ts` | ❌ W0 | ⬜ pending |
| 04-01-02 | 01 | 0 | ALL | T-04-01 | silentLogger never echoes meta | smoke | `pnpm --filter @designspec/figma typecheck` | ❌ W0 | ⬜ pending |
| 04-01-03 | 01 | 0 | ALL | — | Fixtures contain no real `FIGMA_TOKEN` strings | smoke | `! grep -rE 'figd_[A-Za-z0-9_-]+' packages/figma/tests/fixtures/` | ❌ W0 | ⬜ pending |
| 04-02-01 | 02 | 1 | REQ-figma-fetch | T-04-01 | `FigmaApiError.toString()` does NOT contain token | unit (RED) | `pnpm --filter @designspec/figma test -- tests/client/retry.test.ts` (must FAIL) | ❌ W0 | ⬜ pending |
| 04-02-02 | 02 | 1 | REQ-figma-fetch | T-04-01 | Retry-After cap 60s; jittered backoff; 4xx no-retry | unit (GREEN) | `pnpm --filter @designspec/figma test -- tests/client/retry.test.ts` | ❌ W0 | ⬜ pending |
| 04-03-01 | 03 | 2 | REQ-figma-fetch | T-04-01 | Token in `X-Figma-Token` header only; never in `Logger.meta` or error messages | unit (RED) | `pnpm --filter @designspec/figma test -- tests/client/client.test.ts` (must FAIL) | ❌ W0 | ⬜ pending |
| 04-03-02 | 03 | 2 | REQ-figma-fetch | T-04-01 | `FigmaClient.getFile/getFileMeta/getLocalVariables` typed; baseUrl override scoped | unit (GREEN) | `pnpm --filter @designspec/figma test -- tests/client/client.test.ts` | ❌ W0 | ⬜ pending |
| 04-04-01 | 04 | 2 | REQ-token-extract | — | Aliases resolved via numeric→key Map; unsupported types `warn` not throw | unit (RED) | `pnpm --filter @designspec/figma test -- tests/normalizer/tokens.test.ts` (must FAIL) | ❌ W0 | ⬜ pending |
| 04-04-02 | 04 | 2 | REQ-token-extract | — | TokenCollection.id = key; multi-mode round-trip; unknown remote alias `warn` | unit (GREEN) | `pnpm --filter @designspec/figma test -- tests/normalizer/tokens.test.ts` | ❌ W0 | ⬜ pending |
| 04-05-01 | 05 | 2 | REQ-component-extract | — | Walks document tree; no recursion stack overflow | unit (RED) | `pnpm --filter @designspec/figma test -- 'tests/extractor/**' 'tests/normalizer/names.test.ts'` (must FAIL) | ❌ W0 | ⬜ pending |
| 04-05-02 | 05 | 2 | REQ-component-extract | — | Pass-1 lookup populated; trailing `=…` markers stripped from names | unit (GREEN) | `pnpm --filter @designspec/figma test -- 'tests/extractor/**' 'tests/normalizer/names.test.ts'` | ❌ W0 | ⬜ pending |
| 04-06-01 | 06 | 2 | REQ-component-extract | — | Empty slots[] is debug log only (NOT warn); out-of-scope refs `warn`+drop | unit (RED) | `pnpm --filter @designspec/figma test -- 'tests/normalizer/{props,slots}.test.ts'` (must FAIL) | ❌ W0 | ⬜ pending |
| 04-06-02 | 06 | 2 | REQ-component-extract | — | `#0:N` suffix stripped; dedup-with-warn on collision | unit (GREEN) | `pnpm --filter @designspec/figma test -- 'tests/normalizer/{props,slots}.test.ts'` | ❌ W0 | ⬜ pending |
| 04-07-01 | 07 | 2 | REQ-token-reference-detection | — | No value-based inference (D4-20); typography `node.style.boundVariables` ONLY | unit (RED) | `pnpm --filter @designspec/figma test -- 'tests/normalizer/tokenRefs.test.ts' 'tests/transforms/inferTokens.test.ts'` (must FAIL) | ❌ W0 | ⬜ pending |
| 04-07-02 | 07 | 2 | REQ-token-reference-detection | — | `boundVariables` only; styleOverrideTable iterated by key (Record); `inferTokens` returns sync Transform | unit (GREEN) | `pnpm --filter @designspec/figma test -- 'tests/normalizer/tokenRefs.test.ts' 'tests/transforms/inferTokens.test.ts'` | ❌ W0 | ⬜ pending |
| 04-08-01 | 08 | 3 | REQ-component-extract | — | Composition is pure; output IR fragments validated by `validateIr` | unit (RED) | `pnpm --filter @designspec/figma test -- tests/normalizer/components.test.ts` (must FAIL) | ❌ W0 | ⬜ pending |
| 04-08-02 | 08 | 3 | REQ-component-extract | — | `Component.description` verbatim; `notes` populated for non-universal members | unit (GREEN) | `pnpm --filter @designspec/figma test -- tests/normalizer/components.test.ts` | ❌ W0 | ⬜ pending |
| 04-09-01 | 09 | 4 | ALL | T-04-01 | defaultNormalizer imperative (NOT runPipeline); issues stamped `source: 'source'` | unit | `pnpm --filter @designspec/figma test -- tests/normalizer/index.test.ts` | ❌ W0 | ⬜ pending |
| 04-09-02 | 09 | 4 | ALL | T-04-01 | `figmaSource()` reads token from env; `it.skipIf` gates live test on env | unit + live-skipif | `pnpm --filter @designspec/figma test -- tests/source.test.ts` | ❌ W0 | ⬜ pending |
| 04-10-01 | 10 | 5 | ALL | — | Public surface drift test enforces exact runtime export shape | unit | `pnpm --filter @designspec/figma test -- tests/public-surface.test.ts` | ❌ W0 | ⬜ pending |
| 04-10-02 | 10 | 5 | ALL | — | Bundled minor changeset bumps all 5 packages → 0.3.0; ROADMAP updated | manifest | `cat .changeset/*.md \| grep -E '^\"@designspec/(core\|figma\|mdx\|style-dictionary\|cli)\"' \| wc -l` (= 5) | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

*File Exists: ❌ W0 = file/test will exist after Wave 0+ executes (test plans create files alongside fixtures); ✅ = exists today*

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

- [x] All tasks have `<automated>` verify or Wave 0 dependencies (per-task map populated above; Wave 0 = Plan 04-01)
- [x] Sampling continuity: no 3 consecutive tasks without automated verify (every TDD task has its own vitest invocation)
- [x] Wave 0 covers all MISSING references (Plan 04-01 creates 14 fixtures + 2 helpers + script patch + placeholder cleanup)
- [x] No watch-mode flags (all commands use `vitest run` semantics via `pnpm test`)
- [x] Feedback latency < 30s (figma project ~5–15s; full suite ~30s)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-05-08 (per-task map populated; ready for execution)
