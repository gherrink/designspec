---
phase: 6
slug: style-dictionary-emitter
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-05-10
---

# Phase 6 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 2.x (workspace `style-dictionary` project) |
| **Config file** | `packages/style-dictionary/vitest.config.ts` (Phase 1 scaffolded) |
| **Quick run command** | `pnpm --filter @designspec/style-dictionary test` |
| **Full suite command** | `pnpm test` (repo root — runs all five package projects via vitest workspace) |
| **Estimated runtime** | ~2–5s for `style-dictionary` project alone; ~10–15s for full suite |

---

## Sampling Rate

- **After every task commit:** Run `pnpm --filter @designspec/style-dictionary test` (~2-5s feedback)
- **After every plan wave:** Run `pnpm test` from repo root (full workspace + cross-package drift)
- **Before `/gsd-verify-work`:** Full suite must be green; `pnpm typecheck` and `pnpm lint` clean
- **Max feedback latency:** 5 seconds (per-package) / 15 seconds (full suite)

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 6-W0-* | 00 | 0 | (infra) | — | N/A | infra | `pnpm install` updates lockfile deterministically | ❌ W0 | ⬜ pending |
| 6-W1-strip | source-builder | 1 | REQ-style-dictionary-wrap (1) | — | `stripForEmit` drops `pulledAt`/`fileName`/`designspecVersion`; sorts deterministically | unit (TDD) | `pnpm --filter @designspec/style-dictionary test tests/source-builder/strip.test.ts` | ❌ W0 | ⬜ pending |
| 6-W1-mapTokens | source-builder | 1 | REQ-style-dictionary-wrap (1) | — | Token IR → DTCG envelope; alias resolution to dot-path; orphaned alias → error Issue | unit (TDD) | `pnpm --filter @designspec/style-dictionary test tests/source-builder/mapTokens.test.ts` | ❌ W0 | ⬜ pending |
| 6-W1-layout | source-builder | 1 | REQ-style-dictionary-wrap (1) | — | Filename sanitization (`[\W_]+` → `-`), collision detection + error Issue | unit (TDD) | `pnpm --filter @designspec/style-dictionary test tests/source-builder/layout.test.ts` | ❌ W0 | ⬜ pending |
| 6-W1-resolveConfig | runner | 1 | REQ-style-dictionary-wrap (2) | — | `.cjs` loaded via `createRequire(import.meta.url)`; missing path → `SdConfigMissingError` thrown | unit (TDD) | `pnpm --filter @designspec/style-dictionary test tests/runner/resolveConfig.test.ts` | ❌ W0 | ⬜ pending |
| 6-W1-missing-config | runner | 1 | REQ-style-dictionary-wrap (2) | — | `emit()` throws `SdConfigMissingError` with absolute path + `designspec init` hint | unit | `pnpm --filter @designspec/style-dictionary test tests/runner/missing-config.test.ts` | ❌ W0 | ⬜ pending |
| 6-W2-invoke | runner | 2 | REQ-style-dictionary-wrap (1) | — | `await new StyleDictionary(cfg).buildAllPlatforms()` invoked per config in array; SD invocation errors → `error`-Issues | integration | `pnpm --filter @designspec/style-dictionary test tests/runner/invoke.test.ts` | ❌ W0 | ⬜ pending |
| 6-W2-emitter | composition | 2 | REQ-style-dictionary-wrap (3) | — | `styleDictionaryEmitter(opts)` returns `{ name: 'style-dictionary', emit: function }`; full pipeline | integration | `pnpm --filter @designspec/style-dictionary test tests/emitter.test.ts` | ❌ W0 | ⬜ pending |
| 6-W2-defaultSdConfig | defaults | 2 | REQ-style-dictionary-wrap (3) | — | `defaultSdConfig` is real `Array<Config>` exported as `export const`, multi-mode (light + dark platforms) | unit | `pnpm --filter @designspec/style-dictionary test tests/defaultSdConfig.test.ts` | ❌ W0 | ⬜ pending |
| 6-W2-dryrun | composition | 2 | REQ-cli-commands (--dry-run propagation) | — | `dryRun: true` skips writes/builds; `EmitResult.{written,removed}` populated with planned paths | integration | `pnpm --filter @designspec/style-dictionary test tests/dryrun.test.ts` | ❌ W0 | ⬜ pending |
| 6-W2-cleanup | composition | 2 | REQ-non-functional (cleanup) | — | `fs.rm({ recursive, force })` of `<sourceDir>` on each emit; stale files removed across runs | integration | `pnpm --filter @designspec/style-dictionary test tests/cleanup.test.ts` | ❌ W0 | ⬜ pending |
| 6-W2-determinism | composition | 2 | REQ-non-functional (determinism) | — | Two runs produce byte-identical SD source JSON files (`Buffer.equals`) | integration | `pnpm --filter @designspec/style-dictionary test tests/determinism.test.ts` | ❌ W0 | ⬜ pending |
| 6-W3-round-trip | acceptance | 3 | REQ-style-dictionary-wrap (3) | — | `multi-mode-tokens` IR + `defaultSdConfig` produces `tokens.light.css` (`:root`) and `tokens.dark.css` (`[data-theme="dark"]`) with `--color-brand-primary` | integration | `pnpm --filter @designspec/style-dictionary test tests/round-trip.test.ts` | ❌ W0 | ⬜ pending |
| 6-W3-public-surface | acceptance | 3 | REQ-non-functional (semver) | — | Runtime exports exactly `['styleDictionaryEmitter', 'defaultSdConfig']`; type exports cover `SdEmitterOptions`; placeholder gone | unit | `pnpm --filter @designspec/style-dictionary test tests/public-surface.test.ts` | ❌ W0 | ⬜ pending |
| 6-W3-no-console | acceptance | 3 | Cross-cutting (no console) | — | No `console.*` in non-test source files | lint | `pnpm --filter @designspec/style-dictionary lint` | ✅ (Phase 1) | ⬜ pending |
| 6-W3-typecheck | acceptance | 3 | Cross-cutting (typecheck) | — | All TS source compiles strictly | typecheck | `pnpm --filter @designspec/style-dictionary typecheck` | ✅ (Phase 1) | ⬜ pending |
| 6-W3-changeset | release | 3 | REQ-versioning | — | One bundled minor changeset bumps all five packages 0.4.0 → 0.5.0 | manual | `pnpm changeset status --since main` shows the bundled minor entry | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `packages/style-dictionary/tests/helpers/silentLogger.ts` — copy from `packages/figma/tests/helpers/silentLogger.ts:1-30` verbatim
- [ ] `packages/style-dictionary/tests/fixtures/ir/multi-mode-tokens.ts` — copy from `packages/core/tests/fixtures/multi-mode-tokens.ts` (per D6-21)
- [ ] `packages/style-dictionary/tests/fixtures/ir/single-collection-single-mode.ts` — minimal happy-path fixture
- [ ] `packages/style-dictionary/tests/fixtures/ir/aliased-tokens.ts` — alias-resolution fixture
- [ ] `packages/style-dictionary/tests/fixtures/ir/orphaned-alias.ts` — orphaned-alias error-path fixture
- [ ] `packages/style-dictionary/tests/fixtures/ir/empty-ir.ts` — empty IR fixture
- [ ] `packages/style-dictionary/tests/fixtures/sd-source/` — directory; expected JSON committed AFTER Wave 1 implementation produces them (snapshot-bootstrap)
- [ ] `packages/style-dictionary/tests/fixtures/sd-config/valid.cjs` — array-of-configs mirroring `defaultSdConfig`
- [ ] `packages/style-dictionary/tests/fixtures/sd-config/single-mode.cjs` — single-config (no array wrap) for `Array.isArray()` branching test
- [ ] `packages/style-dictionary/tests/smoke.test.ts` removed/replaced with real `tests/public-surface.test.ts` (D6-25 / D6-03)
- [ ] `packages/style-dictionary/package.json` `scripts.test = "vitest run"` added (D6-28)
- [ ] `style-dictionary@^5.4.0` installed via `pnpm --filter @designspec/style-dictionary add 'style-dictionary@^5.4.0'` (D6-04)
- [ ] `pnpm install` updates `pnpm-lock.yaml` deterministically (zero-diff on second run)

*Framework infrastructure — vitest workspace, tsup config, package.json `type: module`, `engines.node: ">=22"` — already complete from Phase 1.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Changeset bundle correctness | REQ-versioning | Changeset entries are intentionally human-authored prose; Phase 1 D1-14 + ADR-0007 | After Wave 3, run `pnpm changeset status --since main` and visually confirm one minor bump per package |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references (fixtures, helpers, dep install, smoke→public-surface swap)
- [ ] No watch-mode flags (every command uses `vitest run` not `vitest`)
- [ ] Feedback latency < 15s (per-package ≤5s; full ≤15s)
- [ ] `nyquist_compliant: true` set in frontmatter after planner verifies coverage

**Approval:** approved 2026-05-10
