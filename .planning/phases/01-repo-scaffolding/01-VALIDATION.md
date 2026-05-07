---
phase: 1
slug: repo-scaffolding
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-07
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> Phase 1 is scaffolding — packages contain no real code. Validation is mostly
> contract-level (build artifacts exist; CI matrix passes; lockfile installs)
> plus one trivial smoke test per package so `pnpm -r test` exits 0.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.x |
| **Config file** | `vitest.config.ts` (root, with `test.projects: ['packages/*']`) + per-package `vitest.config.ts` (with `defineProject({ test: { name, include } })`) |
| **Quick run command** | `pnpm -r test` |
| **Full suite command** | `pnpm install --frozen-lockfile && pnpm -r lint && pnpm -r typecheck && pnpm -r build && pnpm -r test` |
| **Estimated runtime** | ~60–90 seconds local; ~3–4 minutes on CI matrix |

---

## Sampling Rate

- **After every task commit:** `pnpm -r test` (only after Wave 0 lands; before that the test command does not exist).
- **After every plan wave:** `pnpm -r lint && pnpm -r typecheck && pnpm -r build && pnpm -r test`.
- **Before `/gsd-verify-work`:** Full CI matrix green (lint, typecheck, build, test on `[ubuntu-latest, macos-latest, windows-latest]` × `[22, 24]`).
- **Max feedback latency:** 90 seconds local; 5 minutes CI.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 1-XX-01 | XX | 0 | REQ-non-functional/install | — | N/A | smoke | `pnpm install --frozen-lockfile` (CI step) | ❌ W0 | ⬜ pending |
| 1-XX-02 | XX | 0 | REQ-non-functional/lint | — | N/A | smoke | `pnpm -r lint` | ❌ W0 | ⬜ pending |
| 1-XX-03 | XX | 0 | REQ-non-functional/typecheck | — | N/A | smoke | `pnpm -r typecheck` | ❌ W0 | ⬜ pending |
| 1-XX-04 | XX | 0 | REQ-non-functional/build | — | N/A | contract | `pnpm -r build && node scripts/check-dist.mjs` | ❌ W0 | ⬜ pending |
| 1-XX-05 | XX | 0 | REQ-non-functional/test | — | N/A | smoke | `pnpm -r test` | ❌ W0 | ⬜ pending |
| 1-XX-06 | XX | 1 | success-criterion-#1 (CI matrix) | — | N/A | contract | `actionlint .github/workflows/*.yml` (optional) + GitHub-side green run | ❌ W0 | ⬜ pending |
| 1-XX-07 | XX | 1 | success-criterion-#2 (5 packages valid) | — | N/A | contract | `pnpm ls --json --depth=-1 \| jq '[.[] \| .name] \| sort \| length == 5'` | ❌ W0 | ⬜ pending |
| 1-XX-08 | XX | 1 | success-criterion-#3 (foundational docs + changesets) | — | N/A | contract | `test -f LICENSE && test -f README.md && test -f CONTRIBUTING.md && test -f CODE_OF_CONDUCT.md && jq -e '.fixed' .changeset/config.json` | ❌ W0 | ⬜ pending |
| 1-XX-09 | XX | 1 | success-criterion-#4 (antfu eslint-config governs) | — | N/A | smoke | `pnpm lint` succeeds | ❌ W0 | ⬜ pending |
| 1-XX-10 | XX | 1 | tsup outExtension correctness (Pattern 5 / C1) | — | dual ESM+CJS+dts emit | contract | `node scripts/check-dist.mjs` (asserts `dist/index.{mjs,cjs,d.mts,d.cts}` per package) | ❌ W0 | ⬜ pending |

*Task IDs are placeholder XX — planner replaces with real plan numbers.*
*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Wave 0 lays the test infrastructure that all subsequent verification depends on. Every item below MUST land in Wave 0 (or earlier in Wave 1 if foundational).

- [ ] `vitest.config.ts` (root) — `test.projects: ['packages/*']`
- [ ] `packages/core/vitest.config.ts` — `defineProject({ test: { name: 'core', include: ['tests/**/*.test.ts'] } })`
- [ ] `packages/figma/vitest.config.ts` — same shape, name `'figma'`
- [ ] `packages/figma/vitest.live.config.ts` — separate config for live tests (Phase 4 fills it; Phase 1 ships the file with a placeholder include matcher and the `pnpm test:live` script wiring)
- [ ] `packages/mdx/vitest.config.ts` — name `'mdx'`
- [ ] `packages/style-dictionary/vitest.config.ts` — name `'style-dictionary'`
- [ ] `packages/cli/vitest.config.ts` — name `'cli'`
- [ ] `packages/core/tests/smoke.test.ts` — `expect(true).toBe(true)` (or imports the placeholder symbol)
- [ ] `packages/figma/tests/smoke.test.ts` — same
- [ ] `packages/mdx/tests/smoke.test.ts` — same
- [ ] `packages/style-dictionary/tests/smoke.test.ts` — same
- [ ] `packages/cli/tests/smoke.test.ts` — same
- [ ] `scripts/check-dist.mjs` — asserts every package has emitted `dist/index.mjs`, `dist/index.cjs`, `dist/index.d.mts`, `dist/index.d.cts` after `pnpm -r build`
- [ ] Framework install (root devDeps): `vitest`, `@vitest/coverage-v8`, `eslint`, `@antfu/eslint-config`, `tsup`, `typescript`, `lefthook`, `lint-staged`, `@changesets/cli`, `@types/node`
- [ ] `eslint.config.mjs` — root, `@antfu/eslint-config` flat config
- [ ] `lefthook.yml` — pre-commit `lint-staged` + `pnpm -r typecheck` (parallel)
- [ ] `lint-staged.config.mjs` — `eslint --fix` on staged `*.{js,ts,mjs,cjs,tsx,jsx}`
- [ ] `.gitattributes` — cross-platform EOL safety (research A9)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Cross-platform CI matrix actually green | success-criterion-#1 | Cannot fully run macOS / Windows runners locally | After PR is opened, observe the GitHub Actions matrix view: 6 cells (3 OSes × 2 Node versions) all green |
| `pnpm changeset` opens an editor and writes a changeset file | success-criterion-#3 | Interactive prompt | Run `pnpm changeset` locally and follow the prompts; assert a file lands in `.changeset/` |
| `lefthook install` activated git hooks | D1-21 | Must be observed in `.git/hooks/` | After `pnpm install` runs `prepare`, check `.git/hooks/pre-commit` exists and is the lefthook shim |
| Release workflow does NOT publish without `NPM_TOKEN` | D1-15 | Cannot test publishing without secret | Open a PR, observe release workflow either skips publish step silently or fails at the publish step (the latter is the locked behavior) |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 90s local
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
