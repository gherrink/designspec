---
phase: 5
slug: mdx-emitter
status: approved
nyquist_compliant: true
wave_0_complete: false
created: 2026-05-08
approved: 2026-05-08
---

# Phase 5 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (workspace-level) |
| **Config file** | `packages/mdx/vitest.config.ts` (exists — `defineProject` with `include: ['src/**/*.test.ts', 'tests/**/*.test.ts']`) |
| **Quick run command** | `pnpm --filter @designspec/mdx test` |
| **Full suite command** | `pnpm test` |
| **Estimated runtime** | ~10–20 seconds for the package; ~30–60 seconds for the workspace |

---

## Sampling Rate

- **After every task commit:** Run `pnpm --filter @designspec/mdx test`
- **After every plan wave:** Run `pnpm test` (workspace)
- **Before `/gsd-verify-work`:** Full workspace suite must be green
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 5-01-01 | 01 | 0 | REQ-mdx-emit | — | Wave 0 fixtures + helpers + package.json | scaffold | `pnpm --filter @designspec/mdx test -- public-surface` | ❌ W0 | ⬜ pending |
| 5-02-01 | 02 | 1 | REQ-mdx-emit | T-5-01 | `Slot.nodeId` never serialized; `source.pulledAt` stripped | unit (TDD) | `pnpm --filter @designspec/mdx test -- stripForEmit` | ❌ W0 | ⬜ pending |
| 5-02-02 | 02 | 1 | REQ-mdx-emit | — | YAML key ordering (four-group + alphabetical fallback) | unit (TDD) | `pnpm --filter @designspec/mdx test -- keyOrder` | ❌ W0 | ⬜ pending |
| 5-02-03 | 02 | 1 | REQ-mdx-emit | — | Frontmatter serialization stable + escape correctness | unit (TDD) | `pnpm --filter @designspec/mdx test -- serialize` | ❌ W0 | ⬜ pending |
| 5-03-01 | 03 | 2 | REQ-mdx-emit | — | Body composition (description + reference + notes) | unit (TDD) | `pnpm --filter @designspec/mdx test -- compose` | ❌ W0 | ⬜ pending |
| 5-03-02 | 03 | 2 | REQ-mdx-emit | — | Tables render only when source array non-empty | unit (TDD) | `pnpm --filter @designspec/mdx test -- tables` | ❌ W0 | ⬜ pending |
| 5-03-03 | 03 | 2 | REQ-mdx-emit | T-5-02 | Delimiter regex round-trip + 4 edge cases (preserve user content) | unit (TDD) | `pnpm --filter @designspec/mdx test -- delimiter` | ❌ W0 | ⬜ pending |
| 5-04-01 | 04 | 3 | REQ-mdx-emit | T-5-03 | Kebab-case derivation + collision warns (path traversal protection) | unit (TDD) | `pnpm --filter @designspec/mdx test -- kebab` | ❌ W0 | ⬜ pending |
| 5-04-02 | 04 | 3 | REQ-mdx-emit | — | `renderComponent()` pure boundary; byte-identical determinism | unit (TDD) | `pnpm --filter @designspec/mdx test -- render` | ❌ W0 | ⬜ pending |
| 5-05-01 | 05 | 4 | REQ-mdx-emit | — | File writer FS round-trip (write + dryRun) | integration | `pnpm --filter @designspec/mdx test -- writer` | ❌ W0 | ⬜ pending |
| 5-05-02 | 05 | 4 | REQ-mdx-emit | — | Cleanup via frontmatter discriminator (no glob lib) | integration | `pnpm --filter @designspec/mdx test -- cleanup` | ❌ W0 | ⬜ pending |
| 5-05-03 | 05 | 4 | REQ-mdx-emit | — | dryRun: no FS, planned paths populated | integration | `pnpm --filter @designspec/mdx test -- dryrun` | ❌ W0 | ⬜ pending |
| 5-05-04 | 05 | 4 | REQ-mdx-emit | — | Round-trip preservation (user prose survives re-emit) | integration | `pnpm --filter @designspec/mdx test -- roundtrip` | ❌ W0 | ⬜ pending |
| 5-05-05 | 05 | 4 | REQ-mdx-emit | — | End-to-end determinism (`mdxEmitter().emit()` byte-identical) | integration | `pnpm --filter @designspec/mdx test -- determinism` | ❌ W0 | ⬜ pending |
| 5-06-01 | 06 | 5 | REQ-mdx-emit | — | Public-surface drift test asserts `['mdxEmitter']` runtime + `MdxEmitterOptions` type | smoke | `pnpm --filter @designspec/mdx test -- public-surface` | ❌ W0 | ⬜ pending |
| 5-06-02 | 06 | 5 | REQ-mdx-emit | — | Bundled minor changeset bumps all five packages to 0.4.0 | manual | n/a (changeset added) | n/a | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `packages/mdx/tests/fixtures/ir/single-button.ts` — covers REQ-mdx-emit (copy from `packages/core/tests/fixtures/`)
- [ ] `packages/mdx/tests/fixtures/ir/single-button-with-notes.ts` — `notes` section rendering
- [ ] `packages/mdx/tests/fixtures/ir/single-button-without-notes.ts` — notes omission
- [ ] `packages/mdx/tests/fixtures/ir/multi-component.ts` — cleanup test
- [ ] `packages/mdx/tests/fixtures/ir/slot-with-nodeid.ts` — `Slot.nodeId` stripping
- [ ] `packages/mdx/tests/fixtures/ir/with-pulledat.ts` — `source.pulledAt` stripping
- [ ] `packages/mdx/tests/fixtures/ir/empty-ir.ts` — `tokens: [], components: []` edge
- [ ] `packages/mdx/tests/fixtures/mdx/single-button.mdx` — committed expected output (one per IR fixture)
- [ ] `packages/mdx/tests/helpers/silentLogger.ts` — copy from `packages/figma/tests/helpers/`
- [ ] Test files under `packages/mdx/tests/`: `render.test.ts`, `writer.test.ts`, `cleanup.test.ts`, `dryrun.test.ts`, `roundtrip.test.ts`, `determinism.test.ts`, `delimiter-edge-cases.test.ts`, `kebab.test.ts`, `public-surface.test.ts`
- [ ] `packages/mdx/package.json`: add `yaml: ~2.8.0` to `dependencies` + `"test": "vitest run"` to `scripts`

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Bundled minor changeset bumps all five packages to `0.4.0` | REQ-mdx-emit | Changeset shape is reviewed during PR; not asserted in unit tests | `pnpm changeset status` after the changeset is added; verify `0.3.0` → `0.4.0` synchronized bump across all five packages |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-05-08
