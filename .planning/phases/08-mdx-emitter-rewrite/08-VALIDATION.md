---
phase: 8
slug: mdx-emitter-rewrite
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-11
---

# Phase 8 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest |
| **Config file** | `packages/mdx/vitest.config.ts` (and per-package configs) |
| **Quick run command** | `pnpm --filter @designspec/mdx test -- --run` |
| **Full suite command** | `pnpm test` (workspace root, includes typecheck + lint) |
| **Estimated runtime** | ~5–10 seconds (mdx package); ~30s full workspace |

---

## Sampling Rate

- **After every task commit:** Run `pnpm --filter @designspec/mdx test -- --run`
- **After every plan wave:** Run `pnpm --filter @designspec/mdx test -- --run` plus the affected sibling-package suites (core/figma/cli) when IR or fixtures change
- **Before `/gsd-verify-work`:** `pnpm test` must be green at workspace root
- **Max feedback latency:** 30 seconds

---

## Per-Task Verification Map

> Populated by planner during plan-phase. Tasks list goes here with one row per task, each citing its REQ-ID, automated test command, and Wave 0 dependency state.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| TBD | TBD | TBD | REQ-mdx-emit | — | N/A | unit | `pnpm --filter @designspec/mdx test` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

> See RESEARCH.md § Validation Architecture for the canonical list. Likely entries:

- [ ] `packages/mdx/tests/body/schematic.test.ts` — new test file for XML-DSL serializer (D8-38)
- [ ] `packages/mdx/tests/body/tokenGrouping.test.ts` — new test file for 6-bucket grouping (D8-38)
- [ ] `packages/mdx/tests/body/source.test.ts` — new test file for source section (D8-38)
- [ ] `packages/mdx/tests/fixtures/ir/header-mobile.ts` — new IR fixture (D8-35)
- [ ] `packages/mdx/tests/fixtures/mdx/header-mobile.mdx` — new MDX golden (D8-35)

*Wave 0 tasks must land before the implementation tasks they cover; planner assigns concrete file lists.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| `header-mobile` smoketest reads cleanly to an LLM coding agent | Success Criterion #4 | Subjective readability check by reviewer | Open `packages/mdx/tests/fixtures/mdx/header-mobile.mdx`; confirm no descendant data leaks, schematic is parseable, frontmatter is well-structured |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
