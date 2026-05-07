# Phase 1: Repo scaffolding - Discussion Log (Assumptions Mode)

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions captured in CONTEXT.md — this log preserves the analysis.

**Date:** 2026-05-07
**Phase:** 01-repo-scaffolding
**Mode:** assumptions
**Areas analyzed:** Workspace & Node version pinning, Inter-package wiring + tsconfig + tsup, Vitest layout + coverage, Package metadata + publish state + foundational docs + changesets, `.github/` content scope, Pre-commit hook layer

## Assumptions Presented

### A1 — Workspace & Node version pinning

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Pin pnpm via `packageManager` field, Corepack activation; `.nvmrc` for Node 20; `engine-strict=true` in `.npmrc`; `engines.node: ">=20"` per package | Likely | ROADMAP.md:31, technical-spec.md:500, backlog.md:42, .planning/intel/constraints.md (CON-build-release) |

### A2 — Inter-package wiring + tsconfig + tsup

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| `workspace:*` for adapter→core deps | Likely | technical-spec.md:481-483, ADR-0007 synchronized releases |
| One root `tsconfig.base.json` with `strict: true`, `moduleResolution: "Bundler"`, per-package extends | Likely | backlog.md:44, codebase greenfield |
| Per-package `tsup.config.ts` (uniform shape); no project references in Phase 1 | Likely | technical-spec.md:497, CLI subpath re-exports (technical-spec.md:482) |

### A3 — Vitest layout + coverage

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Root `vitest.workspace.ts` pointing at `packages/*/vitest.config.ts` | Likely | technical-spec.md:493, CON-testing-strategy |
| `@vitest/coverage-v8` opt-in, no CI gate | Likely | v1-scope.md acceptance criterion #7 (qualitative, not %) |
| Separate `pnpm test:live` filtered to `@designspec/figma`, excluded from CI | Likely | technical-spec.md:492, CON-testing-strategy |

### A4 — Package metadata, publish state, foundational docs, changesets

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| `version: "0.0.0"`, `private: false`, `publishConfig.access: "public"`, `sideEffects: false`, `engines.node: ">=20"` per package | Confident | backlog.md:49-57, ADR-0007 |
| Dual `exports` map (ESM+CJS+types) | Confident | technical-spec.md:497, ADR-0007:53 |
| CLI: `bin` + four subpath exports (`.`, `./figma`, `./mdx`, `./style-dictionary`) | Confident | ADR-0007:53, technical-spec.md:482 |
| Changesets `fixed: [[...all five...]]`, `baseBranch: "main"`, `access: "public"` | Confident | ADR-0007 synchronized releases |
| README placeholder + link to `/docs`; CONTRIBUTING covers monorepo + changesets + Biome note; CODE_OF_CONDUCT = Contributor Covenant 2.1 | Confident | backlog.md A5:80; ADR-0006 |

### A5 — `.github/` content scope (issue/PR templates, CODEOWNERS, Renovate/Dependabot)

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Phase 1 ships CI workflow + minimal CODEOWNERS only; defer templates and dependency bots | Unclear | Docs silent; recommendation by analyzer |

### A6 — Pre-commit hooks vs CI-only enforcement

| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| CI-only enforcement in Phase 1 (no husky/lefthook) | Unclear | Docs silent; recommendation by analyzer (lower contributor friction) |

## Corrections Made

### A2 — Inter-package wiring + tsconfig + tsup
- **Original assumption:** `tsconfig.base.json` uses `moduleResolution: "Bundler"`.
- **External research correction:** `moduleResolution: "NodeNext"` is required for libraries published to npm and consumed by both bundlers and Node ESM/CJS. `"Bundler"` would silently produce a package broken under native Node ESM consumers (TypeScript handbook modules reference).
- **Outcome captured in:** D1-05.

### A3 — Vitest layout
- **Original assumption:** Root `vitest.workspace.ts` pointing at `packages/*/vitest.config.ts`.
- **External research correction:** Vitest v3.2 deprecated `vitest.workspace.ts` in favor of `test: { projects: [...] }` inside a single root `vitest.config.ts`. Per-package configs use `defineProject({ extends: true })`.
- **Outcome captured in:** D1-08.

### A6 — Pre-commit hooks vs CI-only
- **Original assumption:** CI-only enforcement; no pre-commit hook layer in Phase 1.
- **User correction:** Add hook layer from the beginning ("get it right from the beginning").
- **Follow-up choice:** lefthook + lint-staged (over husky and simple-git-hooks).
- **Follow-up choice (checks):** ESLint --fix on staged JS/TS files + `pnpm -r typecheck` on full workspace. Rejected: vitest related-only (too slow); commitlint (not required by changesets workflow).
- **Outcome captured in:** D1-21 through D1-24.

### A5 — `.github/` content scope
- **Original assumption:** Minimal scope, defer templates and dependency bots.
- **User confirmation:** "yes minimal setup is good" — assumption accepted as-is.
- **Outcome captured in:** D1-29.

## External Research

- **Changesets fixed-versioning config (Q1):** Confirmed `fixed` (vs `linked`), canonical `.changeset/config.json` shape, `bumpVersionsWithWorkspaceProtocolOnly: true` advised when using `workspace:*`. Source: https://github.com/changesets/changesets/blob/main/docs/config-file-options.md
- **@antfu/eslint-config flat-config recipe (Q2):** Single root `eslint.config.mjs` is the documented monorepo pattern; ESLint v9.5+ required. Source: https://github.com/antfu/eslint-config
- **Vitest workspace API (Q3):** `vitest.workspace.ts` deprecated in v3.2; `test: { projects: [...] }` in root `vitest.config.ts` is the current API. Per-package `defineProject({ extends: true })`. Source: https://vitest.dev/guide/projects
- **tsup + TypeScript dual ESM+CJS+types (Q4):** Canonical tsup config (`format: ['esm','cjs'], dts: true, clean: true, sourcemap: true, target: 'node20'`). `exports` map requires types-first ordering per condition block. `moduleResolution: "NodeNext"` (NOT "Bundler") for libraries published to npm. Sources: https://github.com/egoist/tsup, https://www.typescriptlang.org/docs/handbook/modules/reference.html
</content>
