# Phase 1: Repo scaffolding - Research

**Researched:** 2026-05-07
**Domain:** Node.js TypeScript monorepo tooling (pnpm + tsup + Vitest + Changesets + ESLint + lefthook + GitHub Actions)
**Confidence:** HIGH

## Summary

Phase 1 stands up a five-package pnpm workspace with tsup-built dual ESM/CJS+dts output, Vitest 3.2+ `projects`-based test layout, `@antfu/eslint-config` flat config, Changesets in fixed-versioning mode, lefthook+lint-staged pre-commit, and GitHub Actions CI on Node 20+22 across mac/linux/windows. CONTEXT.md is exhaustive (29 locked decisions); the planner's job here is to (a) pin concrete current versions, (b) write correct config snippets the locked decisions don't fully specify, and (c) flag a few CONTEXT.md assumptions that don't match current tool behavior.

**Three findings the planner MUST act on:**

1. **Node 20 reached EOL on 2026-04-30** (already past). CONTEXT.md D1-03 mandates `engines.node: ">=20"` and the CI matrix is Node 20+22. This is not "wrong" — just a known liability the user already accepted (REQ-non-functional/portability says "active LTS — currently Node 20+"). **Recommend adding Node 24 to the matrix** alongside 20+22 to cover the current active LTS line.
2. **CONTEXT.md D1-12 incorrectly claims tsup auto-emits `.d.mts`/`.d.cts`** when both formats are configured and `type: "module"` is set. **It does not.** tsup emits `.d.ts` by default for both formats; emitting `.d.mts`+`.d.cts` requires an explicit `outExtension` callback in `tsup.config.ts`. The `exports` shape in D1-12 (`./dist/index.d.mts`, `./dist/index.d.cts`) is correct — but the planner must include the `outExtension` callback in every package's `tsup.config.ts` to make those paths real.
3. **Vitest 4.1.5 is current stable** (released 2026-04-21). CONTEXT.md D1-08 references "Vitest 3.2+" which is correct — Vitest 3.2.0 (2025-06-02) introduced the `test.projects` field, and the syntax is identical in 4.x. There is no urgent reason to pin to 3.x; 4.x is the current line and `defineProject` still works.

**Primary recommendation:** Treat CONTEXT.md as authoritative for architecture; treat this RESEARCH.md as authoritative for concrete versions, config snippets, and the three corrections above. Do not change CONTEXT.md decisions in PLAN.md — surface them as plan annotations the user can confirm during plan review.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Workspace & Node version pinning (A1)**
- D1-01: Pin pnpm via the `packageManager` field in root `package.json` (e.g. `"packageManager": "pnpm@9.x.x"` — planner picks current stable). Activation is via Corepack; CI enables Corepack before install.
- D1-02: Add a `.nvmrc` file at the repo root pinning Node `20` for local dev convenience. CI matrix (20 + 22) is the authority — `.nvmrc` is for fast-onboarding contributors.
- D1-03: Root `.npmrc` sets `engine-strict=true`. Every package declares `engines.node: ">=20"` (active LTS).

**Inter-package wiring + tsconfig + tsup (A2)**
- D1-04: Inter-package dependencies use `workspace:*` protocol. With synchronized fixed-versioning the protocol always rewrites to the same exact version on publish.
- D1-05: One root `tsconfig.base.json` with `strict: true`, `target: "ES2022"`, `module: "NodeNext"`, `moduleResolution: "NodeNext"`, `esModuleInterop: true`, `skipLibCheck: true`, `noUncheckedIndexedAccess: true`. Per-package `tsconfig.json` extends the base and sets `include`/`outDir`/`rootDir`.
- D1-06: No TypeScript project references (`composite: true`) in Phase 1. tsup handles emit; `pnpm -r typecheck` runs `tsc --noEmit` per package.
- D1-07: Per-package `tsup.config.ts`. All packages use the same shape: `entry: ['src/index.ts']`, `format: ['esm', 'cjs']`, `dts: true`, `clean: true`, `sourcemap: true`, `target: 'node20'`. CLI extends with bin entrypoint and four subpath entrypoints.

**Vitest layout + coverage (A3)**
- D1-08: Single root `vitest.config.ts` with `test: { projects: ['packages/*'] }` using the modern `projects` field. Per-package `vitest.config.ts` files use `defineProject({ extends: true, ... })` to inherit root settings.
- D1-09: Add `@vitest/coverage-v8` as a root devDependency. Coverage is opt-in via `pnpm test:coverage`; **no CI coverage gate in Phase 1**.
- D1-10: Separate `pnpm test:live` script filtered to `@designspec/figma` only. CI excludes it. Phase 1 ships the script wiring; the actual live tests land in Phase 4.

**Package metadata & publish state (A4)**
- D1-11: Every package starts at `version: "0.0.0"`, `private: false`, `type: "module"`, `publishConfig.access: "public"`, `sideEffects: false`, `files: ["dist", "README.md", "LICENSE"]`, `engines.node: ">=20"`.
- D1-12: `exports` map uses types-first ordering per condition block. (See "Important contradiction" below — the auto-emit claim is wrong; the `exports` shape itself is correct.)
- D1-13: `designspec` (CLI) package additionally declares `bin: { designspec: "./bin/designspec.mjs" }` (placeholder script that prints "designspec v0.0.0 — not yet implemented") and four subpath exports.

**Changesets (A4)**
- D1-14: `.changeset/config.json` with `"fixed": [["@designspec/core", "@designspec/figma", "@designspec/mdx", "@designspec/style-dictionary", "designspec"]]` and `"bumpVersionsWithWorkspaceProtocolOnly": true`.
- D1-15: Release workflow at `.github/workflows/release.yml` using `changesets/action` — gated on a missing `NPM_TOKEN` secret in Phase 1.

**Lint & format (A4)**
- D1-16: Single root `eslint.config.mjs` using `@antfu/eslint-config` with default options. Requires ESLint v9.5+.
- D1-17: No separate Prettier config in v1.
- D1-18: The "Biome is a future revisit candidate" note lives in `CONTRIBUTING.md`, not inside `eslint.config.mjs`.

**CI (A4)**
- D1-19: GitHub Actions workflow at `.github/workflows/ci.yml`. Triggers: PR to `main`, push to `main`. Matrix: `os: [ubuntu-latest, macos-latest, windows-latest]`, `node-version: [20, 22]`. Steps: checkout → enable Corepack → setup-node with pnpm cache → `pnpm install --frozen-lockfile` → `pnpm -r lint` → `pnpm -r typecheck` → `pnpm -r build` → `pnpm -r test`.
- D1-20: Cache pnpm store via `actions/setup-node@v4`'s `cache: 'pnpm'`.

**Pre-commit hooks (A6)**
- D1-21: Use lefthook + lint-staged. Single Go binary, parallel execution, declarative YAML config.
- D1-22: `lefthook.yml` defines a `pre-commit` hook with TWO parallel commands: (1) `lint-staged` runs `eslint --fix` on staged `*.{js,ts,mjs,cjs,tsx,jsx}`. (2) `pnpm -r typecheck`.
- D1-23: No `vitest related` hook. No `commitlint` hook.
- D1-24: lefthook installs the git hooks via a `prepare` script in root `package.json` (`"prepare": "lefthook install"`).

**Foundational documents (A4)**
- D1-25: `LICENSE` — MIT, year 2026, copyright holder "gherrink" (per ADR-0006).
- D1-26: `README.md` — placeholder + brief intro + link to `/docs`. **No quickstart in Phase 1**.
- D1-27: `CONTRIBUTING.md` — covers local dev setup, workspace conventions, changesets workflow, tooling notes (including Biome-future-revisit note), CI expectations.
- D1-28: `CODE_OF_CONDUCT.md` — Contributor Covenant 2.1 verbatim.

**`.github/` content scope (A5)**
- D1-29: Phase 1 ships only the two workflow files (`ci.yml`, `release.yml`) plus a minimal `CODEOWNERS`. **Defer** issue templates, PR template, Renovate/Dependabot configuration.

### Claude's Discretion

- Exact pnpm version pin (D1-01): planner picks current stable major.
- Exact `actions/setup-node` and other GitHub Action versions: planner pins to latest stable major.
- ESLint version (D1-16 needs v9.5+): planner pins concrete version.
- Whether to use `eslint.config.mjs` or `eslint.config.ts`: default to `.mjs` (no `jiti` dependency).

### Deferred Ideas (OUT OF SCOPE)

- Issue templates / PR templates
- Renovate or Dependabot configuration
- Coverage thresholds enforced in CI
- TypeScript project references (`composite: true`)
- Independent versioning of the five packages
- Biome migration
- commitlint / conventional commits enforcement
- vitest related-only pre-commit hook
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| REQ-non-functional | CI / portability / determinism gates: macOS+Linux+Windows on Node LTS; CI runs lint, typecheck, tests on every PR (v1 acceptance criterion #9). | This research pins exact versions for the CI toolchain (pnpm, Node, GH Actions), shows the matrix YAML shape, and surfaces three concrete deviations from CONTEXT.md the planner must reconcile. The "Validation Architecture" section maps the four Phase 1 success criteria to concrete checks. |
</phase_requirements>

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Workspace orchestration | Build / Tooling | — | pnpm workspaces own package resolution, hoisting, and recursive script execution. |
| Compilation & bundling | Build / Tooling | — | tsup (per-package) compiles TS → ESM+CJS+dts. `tsc --noEmit` is the typecheck gate, not the emit path. |
| Test orchestration | Build / Tooling | — | Vitest root config orchestrates per-package `defineProject` configs. No browser tier in Phase 1. |
| Lint + format | Build / Tooling | — | Single root `eslint.config.mjs` governs all packages. No per-package ESLint config. |
| Pre-commit gating | Local Dev (Git) | — | lefthook installs Git hooks; lint-staged scopes ESLint to staged files. Pure local-machine concern. |
| Continuous integration | CI (GitHub Actions) | — | `.github/workflows/ci.yml` enforces the same lint→typecheck→build→test gate the user runs locally, on the OS+Node matrix. |
| Release versioning | CI (GitHub Actions) | Build / Tooling | Changesets manages changelogs and version bumps. `changesets/action` runs in CI, gated on `NPM_TOKEN`. |
| Documentation surface | Repo Root | — | LICENSE, README, CONTRIBUTING, CODE_OF_CONDUCT, CODEOWNERS — flat files in repo root. |

**Planner sanity check:** No tier crosses are expected in Phase 1. Every artifact lives in one tier; nothing in Phase 1 ships runtime code that would need browser/server/API splits.

## Standard Stack

### Core (verified versions, 2026-05-07)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| pnpm | 10.33.4 | Workspace package manager | [VERIFIED: npm registry] Current stable; pnpm 10 is the active major (10.0.0 released 2025-01-07). pnpm 9.x last release was 9.9.0 on 2024-08-26. **Note: CONTEXT.md D1-01 says "9.x.x" — see "Contradictions with CONTEXT.md" below.** |
| Node.js | 22 LTS (active), 24 LTS (current) | Runtime | [VERIFIED: nodejs.org] Node 20 EOL 2026-04-30 (passed). Node 22 active LTS until 2026-10. Node 24 LTS since 2025-10-28. |
| TypeScript | 5.9.x (LTS-style) or 6.0.3 (latest) | Type system | [VERIFIED: npm registry] TS 6.0.3 published 2026-04-16. Recommend TS 5.9.x for stability if 6.x is too fresh; both work with `moduleResolution: NodeNext`. |
| tsup | 8.5.1 | Bundler (ESM+CJS+dts) | [VERIFIED: npm registry] Published 2025-11-12. Stable; the de-facto monorepo bundler for Node-targeted TS libs. |
| Vitest | 4.1.5 | Test runner | [VERIFIED: npm registry] Published 2026-04-21. Vitest 4 requires Node ≥20 and Vite ≥6. The `projects` field syntax is identical to 3.2+. |
| @vitest/coverage-v8 | 4.1.5 | Coverage provider | [VERIFIED: npm registry] Version-locked to vitest. |
| ESLint | 9.39.4 (maintenance) or 10.3.0 (latest) | Linter | [VERIFIED: npm registry] ESLint 10.3.0 published recently; maintenance line `9.39.4`. `@antfu/eslint-config` 8.x peer-dep is `^9.10.0 \|\| ^10.0.0` so either works. **Recommend ESLint 9.x for stability** (matches antfu's primary support window). |
| @antfu/eslint-config | 8.2.0 | Flat config preset | [VERIFIED: npm registry] Published 2026-04-13. Peer-dep `eslint: ^9.10.0 \|\| ^10.0.0`. |
| @changesets/cli | 2.31.0 | Versioning + changelog | [VERIFIED: npm registry] Published 2026-04-17. Mature stable line. |
| lefthook | 2.1.6 | Git hooks manager | [VERIFIED: npm registry] Published 2026-04-16. Single Go binary; npm package wraps the binary. |
| lint-staged | 17.0.2 | Stage-scoped command runner | [VERIFIED: npm registry] Published 2026-05-06 (one day before this research). Latest. |

### GitHub Actions versions (verified 2026-05-07)

| Action | Tag | Published | Purpose |
|--------|-----|-----------|---------|
| `actions/checkout` | `v6` (resolves to v6.0.2) | 2026-01-09 | [VERIFIED: gh api] Repo checkout. |
| `actions/setup-node` | `v6` (resolves to v6.4.0) | 2026-04-20 | [VERIFIED: gh api] Node install + pnpm cache. |
| `pnpm/action-setup` | `v6` (resolves to v6.0.5) | 2026-05-02 | [VERIFIED: gh api] pnpm install on runner. |
| `changesets/action` | `v1` (resolves to v1.7.0) | 2026-02-12 | [VERIFIED: gh api] Version PR + publish. |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@types/node` | 22.x or 24.x | Node typings | One devDep at root; matches the Node 22 LTS target (avoid Node 20 typings since it's EOL). |
| `tsx` (only if needed) | latest | Run TS without compile | Not required Phase 1 — `eslint.config.mjs` and `vitest.config.ts` and `tsup.config.ts` are loaded by their respective tools natively. Phase 7 may need `tsx` for the CLI. |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| pnpm 10 | pnpm 9 | CONTEXT.md says "9.x" — backwards-compat fine, but 10 is the active line in 2026 and Corepack signature keys have rotated since. |
| tsup | unbuild, tsc, rollup | tsup is locked by CONTEXT.md/PROJECT.md (CON-build-release). Don't reconsider. |
| Vitest 4 | Vitest 3.2.4 | 3.2.4 (2025-06-17) is stable and supports `projects`. 4.x is fine; recommend 4.x for Node 22+ alignment. |
| ESLint 10 | ESLint 9 | Both compatible with antfu 8.x. 9.x line is more battle-tested across 2026. Recommend 9.39.4. |
| lefthook + lint-staged | lefthook alone (using `{staged_files}` + `glob` + `stage_fixed`) | lefthook can scope to staged files natively (see Code Examples below). lint-staged is technically redundant for ESLint-only. CONTEXT.md D1-21/22 specifies BOTH — keep them per the locked decision; the redundancy is not harmful. |
| pnpm/action-setup + setup-node cache:'pnpm' | corepack enable + setup-node cache:'pnpm' | pnpm team's official 2026 recommendation is `pnpm/action-setup@v6` (per pnpm.io/continuous-integration). Corepack is no longer the primary recommendation; pnpm 10 has built-in `manage-package-manager-versions` that respects `packageManager` in `package.json`. CONTEXT.md D1-19 says "enable Corepack" — see "Contradictions" below. |

**Installation (root):**
```bash
pnpm add -D -w \
  typescript@^5.9.0 \
  tsup@^8.5.1 \
  vitest@^4.1.5 \
  @vitest/coverage-v8@^4.1.5 \
  eslint@^9.39.4 \
  @antfu/eslint-config@^8.2.0 \
  @changesets/cli@^2.31.0 \
  lefthook@^2.1.6 \
  lint-staged@^17.0.2 \
  @types/node@^22
```

**Version verification commands** (run once at planning time to confirm freshness):
```bash
npm view pnpm version && npm view tsup version && npm view vitest version && \
npm view eslint version && npm view @antfu/eslint-config version && \
npm view @changesets/cli version && npm view lefthook version && npm view lint-staged version
```

## Architecture Patterns

### System Architecture Diagram

```
                         ┌────────────────────────────────────────┐
                         │  pnpm-workspace.yaml ('packages/*')    │
                         └──────────────────┬─────────────────────┘
                                            │
                ┌───────────────────────────┴───────────────────────────┐
                │                                                       │
        ┌───────▼─────────────────────────────────────┐    ┌────────────▼────────────┐
        │  packages/                                  │    │  Root config            │
        │  ├── core/         (zero internal deps)     │    │  ├── tsconfig.base.json │
        │  ├── figma/        (deps: core)             │    │  ├── eslint.config.mjs  │
        │  ├── mdx/          (deps: core)             │    │  ├── vitest.config.ts   │
        │  ├── style-dict.../(deps: core)             │    │  ├── lefthook.yml       │
        │  └── cli/          (deps: all four ↑)       │    │  ├── .changeset/config  │
        │     each:                                   │    │  └── package.json       │
        │       ├── package.json (exports + bin)      │    │     scripts: -r build / │
        │       ├── tsconfig.json (extends base)      │    │     -r test / -r lint   │
        │       ├── tsup.config.ts                    │    └─────────────────────────┘
        │       ├── vitest.config.ts (defineProject)  │
        │       └── src/index.ts (placeholder)        │
        └──────────────────┬──────────────────────────┘
                           │
                           ▼
            ┌──────────────────────────────────────┐
            │  Per-package build outputs (dist/)   │
            │  ├── index.mjs    (ESM)              │
            │  ├── index.cjs    (CJS)              │
            │  ├── index.d.mts  (ESM types)        │
            │  ├── index.d.cts  (CJS types)        │
            │  └── index.d.ts   (legacy fallback)  │
            └──────────────────┬───────────────────┘
                               │
            ┌──────────────────┴────────────────────────┐
            │                                           │
   ┌────────▼─────────┐                       ┌─────────▼──────────┐
   │ Local: lefthook  │                       │ CI: GitHub Actions │
   │ pre-commit       │                       │ ci.yml + release.yml│
   │  ├ lint-staged   │                       │ matrix:            │
   │  └ -r typecheck  │                       │  os × node-version │
   └──────────────────┘                       └────────────────────┘
```

### Recommended Project Structure

```
.
├── .changeset/
│   ├── config.json
│   └── README.md
├── .github/
│   ├── workflows/
│   │   ├── ci.yml
│   │   └── release.yml
│   └── CODEOWNERS
├── .nvmrc
├── .npmrc
├── .gitignore
├── packages/
│   ├── core/
│   │   ├── src/
│   │   │   └── index.ts
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── tsup.config.ts
│   │   └── vitest.config.ts
│   ├── figma/      (same shape)
│   ├── mdx/        (same shape)
│   ├── style-dictionary/   (same shape)
│   └── cli/        (same shape + bin/designspec.mjs)
├── eslint.config.mjs
├── lefthook.yml
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── vitest.config.ts
├── LICENSE
├── README.md
├── CONTRIBUTING.md
└── CODE_OF_CONDUCT.md
```

**Note on directory naming:** `docs/backlog.md` A2 says `packages/cli` but PROJECT.md / CONTEXT.md D1-13 specify the **published** name as `designspec` (no scope). The package directory name is independent of the published name. Recommend `packages/cli/` (matches backlog) with `package.json#name: "designspec"`. The planner should pick one and be consistent across all five packages.

### Pattern 1: Root `pnpm-workspace.yaml`

```yaml
# pnpm-workspace.yaml
packages:
  - 'packages/*'
```

### Pattern 2: Root `package.json`

```json
{
  "name": "designspec-monorepo",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.33.4",
  "engines": {
    "node": ">=22"
  },
  "scripts": {
    "build": "pnpm -r build",
    "lint": "eslint .",
    "lint:fix": "eslint . --fix",
    "typecheck": "pnpm -r typecheck",
    "test": "vitest run --project '!figma-live'",
    "test:live": "vitest run --project figma-live",
    "test:coverage": "vitest run --coverage",
    "changeset": "changeset",
    "version-packages": "changeset version",
    "release": "pnpm -r build && changeset publish",
    "prepare": "lefthook install"
  },
  "devDependencies": {
    "@antfu/eslint-config": "^8.2.0",
    "@changesets/cli": "^2.31.0",
    "@types/node": "^22",
    "@vitest/coverage-v8": "^4.1.5",
    "eslint": "^9.39.4",
    "lefthook": "^2.1.6",
    "lint-staged": "^17.0.2",
    "tsup": "^8.5.1",
    "typescript": "^5.9.0",
    "vitest": "^4.1.5"
  }
}
```

**Note on D1-03:** CONTEXT.md says `engines.node: ">=20"` per package. Node 20 is EOL. The CI matrix already includes Node 22, and per-package engines should match what the user-facing package supports. Planner may keep `">=20"` to match CONTEXT.md or push back during plan review and switch to `">=22"`. Recommend `">=22"` based on REQ-non-functional/portability ("active LTS").

### Pattern 3: `tsconfig.base.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "noUncheckedIndexedAccess": true,
    "declaration": false,
    "declarationMap": false,
    "sourceMap": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "lib": ["ES2022"]
  },
  "exclude": ["**/node_modules", "**/dist"]
}
```

`declaration` is `false` because tsup emits declarations, not tsc. `tsc --noEmit` (the typecheck script) doesn't need to write `.d.ts`.

### Pattern 4: Per-package `tsconfig.json`

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "rootDir": "src",
    "outDir": "dist"
  },
  "include": ["src/**/*"],
  "exclude": ["dist", "node_modules"]
}
```

### Pattern 5: Per-package `tsup.config.ts` (CRITICAL — corrects CONTEXT.md D1-12)

```typescript
// packages/<name>/tsup.config.ts
import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  sourcemap: true,
  target: 'node22',  // CONTEXT.md says 'node20'; recommend 'node22'
  outExtension({ format }) {
    return format === 'esm'
      ? { js: '.mjs', dts: '.d.mts' }
      : { js: '.cjs', dts: '.d.cts' }
  },
})
```

[CITED: tsup README issue #939, johnnyreilly.com/dual-publishing-esm-cjs-modules-with-tsup, lirantal.com/blog/typescript-in-2025-with-esm-and-cjs-npm-publishing] The `outExtension` callback is REQUIRED to make tsup emit `.d.mts`+`.d.cts`. Without it tsup emits `.d.ts` for both formats. The exports map in CONTEXT.md D1-12 references `./dist/index.d.mts` and `./dist/index.d.cts` — those files don't exist unless `outExtension` is set.

**CLI package adds bin + subpaths:**
```typescript
// packages/cli/tsup.config.ts
import { defineConfig } from 'tsup'

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    figma: 'src/figma.ts',
    mdx: 'src/mdx.ts',
    'style-dictionary': 'src/style-dictionary.ts',
  },
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  sourcemap: true,
  target: 'node22',
  outExtension({ format }) {
    return format === 'esm'
      ? { js: '.mjs', dts: '.d.mts' }
      : { js: '.cjs', dts: '.d.cts' }
  },
})
```

The `bin/designspec.mjs` is a hand-written placeholder file (NOT bundled by tsup), per D1-13:
```javascript
// packages/cli/bin/designspec.mjs
#!/usr/bin/env node
console.log('designspec v0.0.0 — not yet implemented')
```

### Pattern 6: Per-package `package.json` (non-CLI)

```json
{
  "name": "@designspec/core",
  "version": "0.0.0",
  "type": "module",
  "main": "./dist/index.cjs",
  "module": "./dist/index.mjs",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "import": {
        "types": "./dist/index.d.mts",
        "default": "./dist/index.mjs"
      },
      "require": {
        "types": "./dist/index.d.cts",
        "default": "./dist/index.cjs"
      }
    }
  },
  "files": ["dist", "README.md", "LICENSE"],
  "sideEffects": false,
  "publishConfig": {
    "access": "public"
  },
  "engines": {
    "node": ">=22"
  },
  "scripts": {
    "build": "tsup",
    "typecheck": "tsc --noEmit"
  }
}
```

[CITED: TypeScript handbook, modules/reference.html] Types-first ordering inside each condition is the canonical pattern. The `main`/`module`/`types` fields are for legacy resolvers; the `exports` map is what modern tooling reads.

**Note on `types` field at top level:** It points to `./dist/index.d.ts`. tsup with `dts: true` and the `outExtension` callback above will NOT emit a plain `.d.ts` — only `.d.mts` and `.d.cts`. Two options:
1. Drop the top-level `"types"` field (modern resolvers use `exports`; only ancient tooling reads `types`).
2. Add `dts: { resolve: true }` and a manual copy step to emit `index.d.ts` as a fallback.

**Recommend option 1.** TypeScript 4.7+ resolvers prefer `exports.types`; the top-level `types` field is needed only for `moduleResolution: "node"` (pre-Node16). Phase 1 base tsconfig already pins `NodeNext`. Drop top-level `"types"` and confirm with `attw` (a follow-up enhancement, not a Phase 1 blocker).

### Pattern 7: CLI package.json (subpath exports, per ADR-0007)

```json
{
  "name": "designspec",
  "version": "0.0.0",
  "type": "module",
  "bin": {
    "designspec": "./bin/designspec.mjs"
  },
  "exports": {
    ".": {
      "import": { "types": "./dist/index.d.mts", "default": "./dist/index.mjs" },
      "require": { "types": "./dist/index.d.cts", "default": "./dist/index.cjs" }
    },
    "./figma": {
      "import": { "types": "./dist/figma.d.mts", "default": "./dist/figma.mjs" },
      "require": { "types": "./dist/figma.d.cts", "default": "./dist/figma.cjs" }
    },
    "./mdx": {
      "import": { "types": "./dist/mdx.d.mts", "default": "./dist/mdx.mjs" },
      "require": { "types": "./dist/mdx.d.cts", "default": "./dist/mdx.cjs" }
    },
    "./style-dictionary": {
      "import": { "types": "./dist/style-dictionary.d.mts", "default": "./dist/style-dictionary.mjs" },
      "require": { "types": "./dist/style-dictionary.d.cts", "default": "./dist/style-dictionary.cjs" }
    }
  },
  "dependencies": {
    "@designspec/core": "workspace:*",
    "@designspec/figma": "workspace:*",
    "@designspec/mdx": "workspace:*",
    "@designspec/style-dictionary": "workspace:*"
  },
  "files": ["dist", "bin", "README.md", "LICENSE"],
  "sideEffects": false,
  "publishConfig": { "access": "public" },
  "engines": { "node": ">=22" },
  "scripts": {
    "build": "tsup",
    "typecheck": "tsc --noEmit"
  }
}
```

The placeholder `src/figma.ts`, `src/mdx.ts`, `src/style-dictionary.ts` files in Phase 1 just `export *` from the corresponding `@designspec/*` package (Phase 1 has nothing to export, but the build needs the entrypoints to exist so tsup emits the dist files):

```typescript
// packages/cli/src/figma.ts
export * from '@designspec/figma'
```

### Pattern 8: Root `eslint.config.mjs`

```javascript
// eslint.config.mjs
import antfu from '@antfu/eslint-config'

export default antfu({
  type: 'lib',
  typescript: true,
  vue: false,
  react: false,
  ignores: [
    '**/dist',
    '**/node_modules',
    '**/coverage',
    '**/.changeset',
  ],
})
```

[CITED: github.com/antfu/eslint-config README] `type: 'lib'` is the documented option for libraries (vs. apps). `typescript: true` is also auto-detected if TS is in deps. Setting `vue: false` and `react: false` is defensive — they default to disabled but documented setting prevents future surprises.

**Per-package ESLint configs:** Not needed. One root config is the documented monorepo recipe.

**Ignore patterns:** Use the `ignores` option (NOT `.eslintignore`, which is removed in flat config).

### Pattern 9: Root `vitest.config.ts`

```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: ['packages/*'],
  },
})
```

### Pattern 10: Per-package `vitest.config.ts`

```typescript
// packages/core/vitest.config.ts
import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'core',  // becomes the project name for --project filtering
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
  },
})
```

For the figma package's live tests:
```typescript
// packages/figma/vitest.config.ts
import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'figma-live',  // matches `vitest --project figma-live` in test:live script
    include: ['tests/live/**/*.test.ts'],
  },
})
```

[CITED: vitest.dev/guide/projects.html] `extends: true` in `defineProject` inherits root config, but the root config in Pattern 9 has nothing to inherit other than `projects` (which doesn't propagate). For Phase 1 with empty packages, this is fine.

**CLI filtering (D1-10):** `vitest --project '!figma-live'` is the documented exclusion syntax via glob negation in the projects array — but **CLI-side `--project` only INCLUDES, it doesn't exclude.** Two options to make `pnpm test` skip the live project:
1. Name all non-live projects (`core`, `figma`, `mdx`, etc.) and run `vitest --project core --project figma --project mdx --project style-dictionary --project cli`. Verbose.
2. Have `pnpm test` run `vitest run` with the root config that uses `projects: ['packages/*', '!packages/figma/vitest.live.config.ts']` style negation, and put live tests in a SEPARATE config file — then `pnpm test:live` references that separate config.

**Recommend approach (cleaner):** Two vitest config files in `packages/figma/`:
- `vitest.config.ts` — name `'figma'`, the regular tests (empty in Phase 1, populated in Phase 4)
- `vitest.live.config.ts` — name `'figma-live'`, the live tests (none in Phase 1)

Root config:
```typescript
projects: [
  'packages/core',
  'packages/figma/vitest.config.ts',  // unit tests only
  'packages/mdx',
  'packages/style-dictionary',
  'packages/cli',
]
```
And `pnpm test:live` runs `vitest run --config packages/figma/vitest.live.config.ts`.

This gives the user clean separation. Phase 4 will populate the live config; Phase 1 just wires the script.

### Pattern 11: `lefthook.yml`

```yaml
# lefthook.yml
pre-commit:
  parallel: true
  jobs:
    - name: lint-staged
      run: pnpm exec lint-staged
    - name: typecheck
      run: pnpm -r typecheck
```

With `lint-staged.config.mjs`:
```javascript
// lint-staged.config.mjs
export default {
  '*.{js,ts,mjs,cjs,tsx,jsx}': ['eslint --fix'],
}
```

[CITED: lefthook README, evilmartians.com/chronicles/5-cool-and-surprising-ways-to-configure-lefthook] The `jobs:` syntax is the modern lefthook style (the older `commands:` syntax also works, both are documented).

**Alternative (lefthook-only, no lint-staged) — for reference:**
```yaml
pre-commit:
  parallel: true
  jobs:
    - name: eslint
      glob: '*.{js,ts,mjs,cjs,tsx,jsx}'
      run: pnpm exec eslint --fix {staged_files}
      stage_fixed: true
    - name: typecheck
      run: pnpm -r typecheck
```
This eliminates the lint-staged dependency. CONTEXT.md D1-21/22 explicitly chose lint-staged + lefthook, so use Pattern 11. The alternative is documented for "future revisit if lint-staged proves troublesome."

### Pattern 12: `.changeset/config.json`

```json
{
  "$schema": "https://unpkg.com/@changesets/config@3.0.0/schema.json",
  "changelog": "@changesets/cli/changelog",
  "commit": false,
  "fixed": [
    [
      "@designspec/core",
      "@designspec/figma",
      "@designspec/mdx",
      "@designspec/style-dictionary",
      "designspec"
    ]
  ],
  "linked": [],
  "access": "public",
  "baseBranch": "main",
  "updateInternalDependencies": "patch",
  "ignore": [],
  "bumpVersionsWithWorkspaceProtocolOnly": true
}
```

[CITED: github.com/changesets/changesets/blob/main/docs/config-file-options.md] Confirmed `fixed: [["..."]]` (array-of-arrays) is correct grouped-fixed-versioning syntax. `bumpVersionsWithWorkspaceProtocolOnly: true` skips bumps for non-workspace deps (irrelevant in Phase 1 since all internal deps use `workspace:*`).

### Pattern 13: `.github/workflows/ci.yml`

```yaml
name: CI

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

jobs:
  ci:
    name: Node ${{ matrix.node }} on ${{ matrix.os }}
    runs-on: ${{ matrix.os }}
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, macos-latest, windows-latest]
        node: [20, 22]   # CONTEXT.md D1-19; consider adding 24

    steps:
      - uses: actions/checkout@v6

      - name: Install pnpm
        uses: pnpm/action-setup@v6
        with:
          version: 10.33.4

      - name: Set up Node.js ${{ matrix.node }}
        uses: actions/setup-node@v6
        with:
          node-version: ${{ matrix.node }}
          cache: 'pnpm'

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Lint
        run: pnpm -r lint

      - name: Typecheck
        run: pnpm -r typecheck

      - name: Build
        run: pnpm -r build

      - name: Test
        run: pnpm -r test
```

[CITED: pnpm.io/continuous-integration] Official pnpm 2026 recommendation: `pnpm/action-setup@v6` followed by `actions/setup-node@v6` with `cache: 'pnpm'`. Note CONTEXT.md D1-19 says "enable Corepack" — see "Contradictions" below.

**`concurrency:` block:** Standard pattern to cancel duplicate workflow runs on the same ref. Saves CI minutes; recommended for any project with active PR review.

### Pattern 14: `.github/workflows/release.yml`

```yaml
name: Release

on:
  push:
    branches: [main]

concurrency:
  group: release-${{ github.ref }}

jobs:
  release:
    name: Release
    runs-on: ubuntu-latest
    permissions:
      contents: write
      pull-requests: write
      id-token: write
    steps:
      - uses: actions/checkout@v6
        with:
          fetch-depth: 0   # required for changesets

      - name: Install pnpm
        uses: pnpm/action-setup@v6
        with:
          version: 10.33.4

      - name: Set up Node.js
        uses: actions/setup-node@v6
        with:
          node-version: 22
          cache: 'pnpm'

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Build
        run: pnpm -r build

      - name: Create Release Pull Request or Publish
        uses: changesets/action@v1
        with:
          publish: pnpm release
          version: pnpm version-packages
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          NPM_TOKEN: ${{ secrets.NPM_TOKEN }}
```

**`NPM_TOKEN` gating (D1-15):** When `NPM_TOKEN` secret is missing, `secrets.NPM_TOKEN` is empty string. `changesets/action`'s `publish` step calls `pnpm publish` (via `pnpm release`), which fails with an authentication error. The action does not "skip silently" — it fails loudly. To gate Phase 1 release-loudly-but-not-actually-publish:

**Recommended Phase 1 pattern:** add a step that explicitly skips publish when secret is missing. The CONTEXT.md goal ("wired but inert") is achievable two ways:
1. Skip the entire `changesets/action` step when secret missing (`if: ${{ secrets.NPM_TOKEN != '' }}`). **Caveat:** GitHub Actions does not allow `secrets` in `if:` expressions at the step level prior to 2024. Workaround: dump the secret to an env var in an earlier step and gate on the env var.
2. Use `changesets/action` to only OPEN the version PR (skip publish argument); explicit publish gated separately. This is cleaner and verifies the version-PR machinery without ever attempting publish.

**Recommend approach 2 for Phase 1:** drop the `publish:` input. The action will only open version PRs. When Phase 7 flips `NPM_TOKEN` on, add the `publish:` input back. Less moving parts.

```yaml
      - name: Create Release Pull Request
        uses: changesets/action@v1
        with:
          version: pnpm version-packages
          # publish: pnpm release    # ← uncomment in Phase 7 once NPM_TOKEN is set
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

### Anti-Patterns to Avoid

- **Top-level `types` field with no fallback `.d.ts`** — confusing for downstream tools. Either drop it or emit a real fallback.
- **`composite: true` in tsconfig** — Phase 1 explicitly defers project references (D1-06). Don't add `composite: true` "for safety."
- **`workspace:^` or `workspace:~` for internal deps** — D1-04 says `workspace:*`. Synchronized fixed-versioning makes the difference moot, and `*` is unambiguous.
- **Putting eslint config inside `package.json#eslintConfig`** — flat config requires a real `eslint.config.mjs` file. The legacy `eslintConfig` field is `.eslintrc`-era only.
- **Coverage thresholds in `vitest.config.ts`** — D1-09 explicitly defers them. Don't sneak them in.
- **Husky/simple-git-hooks** — D1-21 explicitly chose lefthook. Don't swap.
- **`.eslintignore` file** — flat config doesn't support it. Use the `ignores` option.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Dual ESM/CJS bundling | Custom rollup config | tsup with `outExtension` | tsup's only job; battle-tested; one config file. |
| Type declaration emission | tsc + manual file copy | tsup's `dts: true` + `outExtension` | tsc emits flat `.d.ts`; tsup handles dual `.d.mts`/`.d.cts`. |
| Workspace-wide commands | shell scripts iterating dirs | `pnpm -r <command>` | pnpm filters, parallelizes, and respects topological order. |
| Synchronized version bumps | Custom scripts | Changesets `fixed` mode | Battle-tested; integrates with GitHub via `changesets/action`. |
| Pre-commit linting | Husky + custom shell hooks | lefthook + lint-staged | Single binary, parallel, no Node-version weirdness. |
| pnpm install in CI | Custom curl | `pnpm/action-setup@v6` | Maintained by pnpm team; current recommendation. |
| Node.js install | Manual download | `actions/setup-node@v6` with `cache: 'pnpm'` | One step; integrates pnpm cache. |
| ESLint configuration | Hand-written rule list | `@antfu/eslint-config` | 80%-of-projects defaults; locked by PROJECT.md CON-build-release. |
| MIT license text | Paraphrased | Verbatim from opensource.org/license/mit/ | Legal document; only verbatim is correct. |
| Code of Conduct | Custom text | Contributor Covenant 2.1 verbatim | D1-28 mandates; legally and culturally established. |

**Key insight:** Every Phase 1 problem has a single-config-call standard solution. Don't write Bash glue.

## Runtime State Inventory

**Not applicable.** This is a greenfield phase — there is no existing runtime state to migrate. The only "state" Phase 1 produces is the lockfile (`pnpm-lock.yaml`) and the build artifacts (`dist/`), both generated from source. No data, services, OS registrations, secrets, or stale build artifacts exist.

## Common Pitfalls

### Pitfall 1: tsup emits `.d.ts` only by default

**What goes wrong:** CONTEXT.md D1-12 references `./dist/index.d.mts` and `./dist/index.d.cts` paths in the `exports` map. Without an `outExtension` callback in `tsup.config.ts`, tsup emits **only `index.d.ts`** for both formats. The `exports` map points at non-existent files; consumers fail with TS2307 "Cannot find module" errors when they import the package.

**Why it happens:** tsup's default behavior is to use `.d.ts` for declarations regardless of format. The dual `.d.mts`/`.d.cts` outputs require explicit configuration.

**How to avoid:** Always include the `outExtension` callback shown in Pattern 5. Add a smoke test in Phase 1 (`pnpm -r build && ls packages/*/dist/index.d.mts packages/*/dist/index.d.cts`) to verify the files exist.

**Warning signs:** TS2307 errors from downstream consumers. `attw` (`@arethetypeswrong/cli`) flags FalseESM/CJS. CI passes (typecheck only checks source) but published package is broken.

[CITED: github.com/egoist/tsup/issues/939]

### Pitfall 2: Corepack signature verification failures on CI

**What goes wrong:** Older Corepack versions (< 0.31.0) cannot verify newly-rotated npm registry signing keys, causing `EINTEGRITY: Cannot find matching keyid` errors when activating pnpm.

**Why it happens:** npm rotates signing keys; Corepack ships with a hardcoded keyset that goes stale.

**How to avoid:** Either (a) use `pnpm/action-setup@v6` instead of corepack (recommended; pnpm.io/continuous-integration says this is the 2026 official path), or (b) update Corepack first: `npm install --global corepack@latest`.

**Warning signs:** CI fails on the `corepack enable` or `pnpm install` step with EINTEGRITY error. Local dev works fine because user's Corepack is fresh.

[CITED: vercel.com/kb/guide/corepack-errors-github-actions, github.com/orgs/pnpm/discussions/9044]

### Pitfall 3: `pnpm install --frozen-lockfile` fails on first commit

**What goes wrong:** `--frozen-lockfile` requires `pnpm-lock.yaml` to exist and be in sync. On the very first push (before lockfile is committed), CI fails with "Cannot install with 'frozen-lockfile' because pnpm-lock.yaml is absent."

**Why it happens:** No lockfile yet; CI defaults can't generate one safely.

**How to avoid:** Run `pnpm install` locally during repo setup, commit the resulting `pnpm-lock.yaml`. Phase 1 PLAN.md must include this as an explicit task BEFORE the CI workflow can pass. The first PR's CI must run against an already-committed lockfile.

**Warning signs:** CI fails on the first PR with frozen-lockfile error. The fix is to commit the lockfile, not to remove `--frozen-lockfile`.

[CITED: bstefanski.com/blog/how-to-fix-cannot-install-with-frozen-lockfile, pnpm.io/cli/install]

### Pitfall 4: Vitest `--project` is include-only, not exclude-via-bang

**What goes wrong:** CONTEXT.md D1-10 implies `vitest --project '!figma-live'` excludes the project from CI runs. The `--project` CLI flag only INCLUDES projects; the negation pattern works inside the `projects` array in config but NOT on the CLI.

**Why it happens:** Vitest CLI: `--project foo` matches projects named `foo`. Multiple `--project` flags are unioned. There is no documented way to express "all projects except X" on the CLI.

**How to avoid:** Use the two-config-file approach (Pattern 10): `packages/figma/vitest.live.config.ts` is loaded only by `pnpm test:live`. The root `vitest.config.ts` doesn't reference the live config, so `pnpm test` (which uses root config) automatically skips it.

**Warning signs:** Live tests run in CI when they shouldn't (network calls, FIGMA_TOKEN missing, flaky failures).

[CITED: vitest.dev/guide/projects.html]

### Pitfall 5: Windows EOL/path issues with eslint --fix in pre-commit

**What goes wrong:** On Windows, lefthook spawns the hook via `cmd.exe` or `powershell.exe`. `eslint --fix` may rewrite line endings (CRLF → LF) on staged files, causing every file to "change" on every commit on Windows machines.

**Why it happens:** Default `eslint` rules under antfu's `type: 'lib'` enforce LF endings. Windows git config (`core.autocrlf=true`) can fight ESLint.

**How to avoid:** Add `.gitattributes` with `* text=auto eol=lf` and `*.bat text eol=crlf`. This forces consistent LF endings in the repo regardless of contributor OS. CONTEXT.md doesn't mandate `.gitattributes` — recommend planner add it as a Phase 1 task.

**Warning signs:** Windows contributors see massive diffs on innocuous edits. Pre-commit hook keeps "changing" files.

### Pitfall 6: `tsc --noEmit` succeeds while build fails

**What goes wrong:** `pnpm -r typecheck` (which runs `tsc --noEmit`) passes locally but `pnpm -r build` fails because tsup uses a different resolution strategy.

**Why it happens:** tsc with `moduleResolution: NodeNext` and tsup's bundler can disagree on edge cases (e.g., type-only imports, condition resolution).

**How to avoid:** Always run BOTH commands in CI (which D1-19 does). Locally, `pnpm -r build` is the truth; `tsc --noEmit` is the fast feedback loop.

**Warning signs:** Local `pnpm typecheck` passes; CI `pnpm build` fails on type-related errors.

### Pitfall 7: lint-staged + lefthook double-staging

**What goes wrong:** Both lint-staged and lefthook can `git add` the fixed files. If both try, the second `git add` is a no-op but the first one's behavior matters.

**Why it happens:** lint-staged has `--no-stash` and re-staging behavior; lefthook has `stage_fixed: true`.

**How to avoid:** Choose one. With CONTEXT.md's lint-staged + lefthook combo, let lint-staged handle staging (its default) and don't add `stage_fixed: true` to the lefthook job (Pattern 11 follows this).

**Warning signs:** Files in commit don't match what user expected. Files modified by ESLint show as "modified" after the commit.

## Code Examples

### Example 1: First-time repo bootstrap (manual sequence)

```bash
# 1. Clone empty repo, cd in
git init
echo "node_modules\ndist\n.DS_Store\n*.log\ncoverage\n.changeset/*.md\n!.changeset/README.md\n!.changeset/config.json" > .gitignore

# 2. Initialize root package.json (use Pattern 2 above)
# 3. Create pnpm-workspace.yaml (Pattern 1)
# 4. Create tsconfig.base.json (Pattern 3)
# 5. Create eslint.config.mjs (Pattern 8)
# 6. Create vitest.config.ts (Pattern 9)
# 7. Create lefthook.yml (Pattern 11) and lint-staged.config.mjs

# 8. Scaffold each package
for p in core figma mdx style-dictionary cli; do
  mkdir -p "packages/$p/src"
  echo "export {}" > "packages/$p/src/index.ts"
done

# 9. Per-package: create package.json, tsconfig.json, tsup.config.ts, vitest.config.ts

# 10. Initialize changesets
pnpm dlx @changesets/cli init    # creates .changeset/config.json — replace with Pattern 12

# 11. First install (generates pnpm-lock.yaml)
pnpm install

# 12. Verify build works
pnpm -r build

# 13. Verify dist outputs are correct
ls packages/core/dist/
# Expected: index.cjs, index.d.cts, index.d.mts, index.mjs (+ sourcemaps)

# 14. Lefthook installs hooks (via prepare script — but verify)
pnpm exec lefthook install

# 15. First commit
git add .
git commit -m "chore: initialize designspec monorepo"
```

[VERIFIED: this sequence aligns with the per-tool docs cited above]

### Example 2: Smoke test per package (Phase 1 minimal validation)

```typescript
// packages/core/src/index.ts (placeholder)
export const __designspec_core_placeholder = 'phase-1-scaffold' as const

// packages/core/tests/smoke.test.ts
import { describe, expect, it } from 'vitest'
import { __designspec_core_placeholder } from '../src/index.js'

describe('@designspec/core scaffolding', () => {
  it('exports a placeholder constant so the package builds and tests run', () => {
    expect(__designspec_core_placeholder).toBe('phase-1-scaffold')
  })
})
```

This is intentionally trivial — Phase 1's job is to verify the test infrastructure RUNS, not to test real behavior. Phase 2+ replaces this.

### Example 3: GitHub Actions matrix concurrency snippet

```yaml
concurrency:
  group: ci-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true
```

Cancels duplicate runs on the same branch when a new push arrives. Saves minutes on `windows-latest × node 22` jobs (which are the slowest).

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `vitest.workspace.ts` file | `test.projects` field in `vitest.config.ts` | Vitest 3.2 (2025-06-02) | Single config file; Vitest 4 still supports both, workspace file is deprecated. |
| `husky` + git hooks scripts | `lefthook` (single binary) | gradually 2023→2026 | Faster, parallel, no Node version coupling. CONTEXT.md locked. |
| Corepack to install pnpm in CI | `pnpm/action-setup@v6` | pnpm 10 era (2025+) | Corepack being removed from Node 25+; pnpm team explicitly recommends action-setup. |
| Single `.d.ts` for ESM+CJS | Dual `.d.mts` / `.d.cts` | TypeScript 4.7 (2022) | NodeNext requires distinct types per condition. tsup needs `outExtension` callback. |
| `.eslintrc.*` legacy | flat config (`eslint.config.mjs`) | ESLint 9 (2024-04) | `.eslintignore` removed. `ignores` option in config. |
| `prepublishOnly: tsup` per package | `pnpm -r build && changeset publish` | Mature changesets pattern | Build once, publish consistent dist. |
| Separate Prettier config | antfu's stylistic rules (built into ESLint) | 2023+ trend | One tool, one config. CONTEXT.md locked. |

**Deprecated/outdated:**
- Node 20 — EOL 2026-04-30. Project still supports it per CONTEXT.md but planner should flag.
- Vitest's `vitest.workspace.ts` — deprecated since 3.2. Don't use.
- `eslint --fix` via husky — slower, more fragile than lefthook+lint-staged.

## Contradictions with CONTEXT.md (planner must surface during plan review)

These are NOT directives to override locked decisions — they are notes the planner attaches so the user can confirm or revise during plan review.

| # | CONTEXT.md says | Current docs / reality say | Recommended planner action |
|---|------------------|----------------------------|----------------------------|
| C1 | D1-12: "tsup auto-emits `.d.mts` / `.d.cts` when both formats are configured and `type: 'module'` is set." | tsup emits `.d.ts` for both formats by default. `.d.mts`/`.d.cts` requires explicit `outExtension` callback. [CITED: tsup issue #939, multiple 2025 blog posts] | **Add `outExtension` callback to every package's `tsup.config.ts`** (Pattern 5). The exports map in D1-12 stays as-is; only the auto-emit assumption is wrong. |
| C2 | D1-01: pnpm "9.x.x" | pnpm 10.33.4 is current stable (2026-05). pnpm 9.x last release was 9.9.0 (2024-08). | **Pin pnpm 10.33.4** in `packageManager` field. Note in plan review that user can revert to 9.x if there's a reason; current recommendation is 10. |
| C3 | D1-19: "enable Corepack" | pnpm team's official 2026 recommendation is `pnpm/action-setup@v6`, NOT corepack. Corepack being removed from Node 25+. | **Use `pnpm/action-setup@v6`** in CI workflow (Pattern 13). Locally, `corepack enable` still works but isn't the only path. Note in CONTRIBUTING.md that local dev can use any of: `corepack enable`, `npm install -g pnpm`, or pnpm's standalone installer. |
| C4 | D1-03 + D1-11: `engines.node: ">=20"` | Node 20 EOL 2026-04-30 (passed). | **Keep `">=20"` per locked decision** but recommend bumping to `">=22"` during plan review. The user explicitly accepted Node 20 in CONTEXT.md; this is the user's call. |
| C5 | D1-19: matrix `node-version: [20, 22]` | Node 20 EOL passed; Node 24 LTS available. | **Consider adding Node 24** to the matrix (`[20, 22, 24]`) so the project tests against the current LTS line. Triples CI runtime — may be acceptable for a tool of this scope. Flag to user. |
| C6 | D1-10: "CI excludes it (`vitest --project '!figma-live'` or equivalent project filter)" | `--project` CLI flag is include-only. Negation works in config arrays, not CLI. | **Use the two-config-file approach** (Pattern 10) — separate `vitest.live.config.ts` for live tests. CONTEXT.md's "or equivalent project filter" allows this. |
| C7 | D1-12: top-level `"types": "./dist/index.d.ts"` | tsup with `outExtension` won't emit a flat `.d.ts`; only `.d.mts`+`.d.cts`. | **Drop the top-level `"types"` field** (modern tooling reads `exports.types`). Or keep it and accept that the path doesn't exist (legacy resolvers fall back to `index.d.mts` via heuristic, but it's fragile). Flag to user. |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The user is fine with pnpm 10 instead of "9.x" per CONTEXT.md D1-01. | Standard Stack, Contradictions C2 | If user wants pnpm 9, planner pins 9.x and CI works the same. Low risk. |
| A2 | The user is fine with `pnpm/action-setup@v6` instead of corepack per D1-19. | CI workflow, Contradictions C3 | Both work; corepack is more fragile in 2026 (key rotations, Node 25 removal). Low risk to choose action-setup. |
| A3 | Drop top-level `types` field in package.json (Pattern 6). | Per-package package.json | Some legacy tooling may fail to resolve types. Most modern tooling uses `exports.types`. Medium risk — flag to user. |
| A4 | The directory name `packages/cli/` (not `packages/designspec/`). | Project Structure | Directory name is independent of published name. Backlog A2 says "cli". Low risk — either works. |
| A5 | Use ESLint 9.39.4 over 10.3.0 for stability. | Standard Stack | antfu config supports both. Low risk; user can switch. |
| A6 | Use TypeScript 5.9.x for stability over 6.0.3. | Standard Stack | Both work. 6.x is fresh (2026-04). Low risk; user can switch. |
| A7 | Use Vitest 4.1.5 over 3.2.4. | Standard Stack | Both work; both support `projects` field identically. Vitest 4 requires Node ≥20 (passes), Vite ≥6. Low risk. |
| A8 | The Phase 1 release workflow drops the `publish:` input and only opens version PRs. | Pattern 14 | Alternative: include `publish:` and rely on the CI failing loudly when `NPM_TOKEN` missing — but D1-15 says "wired but inert", not "wired and failing." Recommend approach 2 (drop publish input). Low-medium risk; either matches CONTEXT.md spirit. |
| A9 | Add `.gitattributes` for cross-platform EOL safety. | Pitfall 5 | Without it, Windows contributors hit churn-on-every-commit problems. Low risk to add — it's a standard file. CONTEXT.md doesn't mention it. |

**Action for planner:** During plan review (or via `/gsd-discuss-phase` follow-up), ask user to confirm A1–A9 explicitly before locking PLAN.md.

## Open Questions

1. **Should Phase 1 add Node 24 to the CI matrix?**
   - What we know: Node 24 LTS released 2025-10-28; Node 20 EOL passed.
   - What's unclear: Whether the user wants to commit to a 3-version matrix (cost ≈ +50% CI minutes per PR).
   - Recommendation: Surface as plan review question; default to CONTEXT.md `[20, 22]` if no user input.

2. **Should the placeholder CLI bin print "not yet implemented" or behave like a stub?**
   - What we know: D1-13 says "placeholder script that prints 'designspec v0.0.0 — not yet implemented'."
   - What's unclear: Should `--version` work? Should `--help` work?
   - Recommendation: Pure placeholder for Phase 1 (just print the message and exit 0). Phase 7 builds the real CLI.

3. **Does CONTRIBUTING.md need a worked example of `pnpm changeset` + `pnpm changeset version` + `pnpm changeset publish` cycle?**
   - What we know: D1-27 says "covers the changesets workflow."
   - What's unclear: How detailed.
   - Recommendation: Brief recipe (3–5 lines), point to Changesets official docs for depth.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | All builds + tests | ✓ (assumed; not probed) | — | — |
| pnpm | Workspace install | ✓ (will be installed via `corepack` or `npm i -g`) | 10.33.4 target | npm fallback (rejected by CONTEXT.md) |
| git | Repo init, lefthook | ✓ (assumed; this IS a git repo per env) | — | — |
| GitHub Actions runners | CI matrix | ✓ (provided by GitHub) | ubuntu-latest, macos-latest, windows-latest images current | None |

**Missing dependencies with no fallback:** None — this is a greenfield Node monorepo; all dependencies are npm-installable.

**Note:** This phase is purely code/config; the only "external" dependency at execution time is the pnpm tool itself, which the planner can include as an explicit "install pnpm" task in PLAN.md.

## Validation Architecture

**Test Framework**

| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.5 |
| Config file | `vitest.config.ts` (root) + per-package `vitest.config.ts` |
| Quick run command | `pnpm test` (root, uses `--project '!figma-live'` exclusion via two-config-file pattern) |
| Full suite command | `pnpm -r test` (recursive) |

**Phase Requirements → Test Map**

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| REQ-non-functional/CI | `pnpm install` succeeds from clean checkout on Linux/macOS/Windows × Node 20+22 | smoke (CI matrix) | `pnpm install --frozen-lockfile` (in CI matrix step) | ❌ Wave 0 — CI workflow doesn't exist yet |
| REQ-non-functional/CI | `pnpm -r lint` passes on empty packages | smoke (CI step) | `pnpm -r lint` | ❌ Wave 0 — eslint.config.mjs and root scripts don't exist yet |
| REQ-non-functional/CI | `pnpm -r typecheck` passes | smoke (CI step) | `pnpm -r typecheck` | ❌ Wave 0 — tsconfigs don't exist yet |
| REQ-non-functional/CI | `pnpm -r build` produces dist/index.{mjs,cjs,d.mts,d.cts} for each package | contract | `pnpm -r build && node scripts/check-dist.mjs` (a tiny script that lists expected files) | ❌ Wave 0 — build script and verification script don't exist |
| REQ-non-functional/CI | `pnpm -r test` runs and exits 0 | smoke (1 trivial test per package) | `pnpm -r test` | ❌ Wave 0 — no test files exist; need 1 smoke test per package |
| REQ-non-functional/CI gate (acceptance #9) | CI workflow runs lint+typecheck+test on every PR | smoke (workflow file syntax check) | `actionlint .github/workflows/*.yml` | ❌ Wave 0 — workflow doesn't exist; actionlint is optional but recommended |
| Phase success criterion #2 | The five package directories exist with valid `package.json` and dependency direction matches ADR-0007 | contract | manual review + grep: `pnpm ls --json --depth=-1 \| jq '.[] \| .name'` lists all 5 | ❌ Wave 0 — packages don't exist yet |
| Phase success criterion #3 | LICENSE, README, CONTRIBUTING, CODE_OF_CONDUCT exist; changesets initialized in fixed mode | contract | `test -f LICENSE && test -f README.md && test -f CONTRIBUTING.md && test -f CODE_OF_CONDUCT.md && jq '.fixed' .changeset/config.json` | ❌ Wave 0 — files don't exist yet |
| Phase success criterion #4 | `@antfu/eslint-config` flat config is the lint+format authority | smoke | `pnpm lint` succeeds; `eslint --print-config eslint.config.mjs \| jq '.parser'` shows TS parser | ❌ Wave 0 — eslint config doesn't exist yet |

**Sampling Rate**

- **Per task commit:** `pnpm install --frozen-lockfile && pnpm -r build && pnpm -r test` (≈ 60-90s on local; the build step is the slowest).
- **Per wave merge:** Same as per-task plus `pnpm -r lint && pnpm -r typecheck`.
- **Phase gate:** Full CI matrix green (lint, typecheck, build, test on Linux/macOS/Windows × Node 20+22) before `/gsd-verify-work`.

**Wave 0 Gaps**

- [ ] `packages/core/tests/smoke.test.ts` — trivial test that `expect(true).toBe(true)` (or imports the placeholder constant).
- [ ] `packages/figma/tests/smoke.test.ts` — same.
- [ ] `packages/mdx/tests/smoke.test.ts` — same.
- [ ] `packages/style-dictionary/tests/smoke.test.ts` — same.
- [ ] `packages/cli/tests/smoke.test.ts` — same.
- [ ] `scripts/check-dist.mjs` — script that asserts every package emitted `dist/index.mjs`, `dist/index.cjs`, `dist/index.d.mts`, `dist/index.d.cts`. Used as the contract test for tsup output. (Optional but recommended given Pitfall 1.)
- [ ] `vitest.config.ts` (root) — with `projects` field per Pattern 9.
- [ ] Per-package `vitest.config.ts` — with `defineProject` per Pattern 10.
- [ ] `eslint.config.mjs` — per Pattern 8.
- [ ] Framework install (root): `pnpm add -D -w vitest @vitest/coverage-v8 eslint @antfu/eslint-config tsup typescript lefthook lint-staged @changesets/cli @types/node`.
- [ ] `lefthook.yml` per Pattern 11.
- [ ] `lint-staged.config.mjs` per Pattern 11.
- [ ] `.gitattributes` for cross-platform EOL (Pitfall 5; not in CONTEXT.md but recommended).

**Validation pyramid (Phase 1 specific):**

```
        ┌──────────────────────┐
        │  CI matrix workflow  │  ← 1 GitHub Actions workflow file (the contract test)
        └──────────────────────┘
                  │
        ┌──────────────────────┐
        │  Build dist contract │  ← scripts/check-dist.mjs verifies file shape per package
        └──────────────────────┘
                  │
   ┌─────────────────────────────────────┐
   │  5 smoke tests (1 per package)      │  ← `expect(true).toBe(true)` or similar
   └─────────────────────────────────────┘
```

The pyramid is intentionally tiny — Phase 1's job is to verify the wiring works, not to test logic. Phase 2+ adds real unit tests.

## Project Constraints (from CLAUDE.md)

No project-level CLAUDE.md exists at `/home/maurice/Projects/gherrink-designspec/CLAUDE.md`. Verified by `ls`:

```
/usr/bin/ls: cannot access '/home/maurice/Projects/gherrink-designspec/CLAUDE.md': No such file or directory
```

User-level CLAUDE.md (`~/.claude/CLAUDE.md`) imports two private references (RTK and SEMBLE) — these are tooling preferences for the AI agent (token-killer proxy, semantic code search), not directives that affect the designspec project's code or planning. They influence HOW research was conducted (e.g., prefer semble over grep) but do not constrain WHAT Phase 1 should ship.

**No project-level constraints to surface.**

## Sources

### Primary (HIGH confidence)

- npm registry direct queries for current versions: pnpm 10.33.4, tsup 8.5.1, vitest 4.1.5, @antfu/eslint-config 8.2.0, eslint 9.39.4 / 10.3.0, typescript 5.9.x / 6.0.3, @changesets/cli 2.31.0, lefthook 2.1.6, lint-staged 17.0.2 (verified via `npm view <pkg> version` 2026-05-07).
- GitHub Actions release tags via `gh api repos/<org>/<repo>/releases`: actions/checkout v6.0.2, actions/setup-node v6.4.0, pnpm/action-setup v6.0.5, changesets/action v1.7.0 (all verified 2026-05-07).
- [TypeScript Modules Reference](https://www.typescriptlang.org/docs/handbook/modules/reference.html) — exports map ordering rules.
- [Vitest projects guide](https://vitest.dev/guide/projects.html) — `test.projects` field syntax (3.2+).
- [Vitest 4 migration guide](https://vitest.dev/guide/migration.html) — projects unchanged from 3.2.
- [pnpm Continuous Integration](https://pnpm.io/continuous-integration) — pnpm/action-setup@v6 official pattern.
- [Changesets Config Options](https://github.com/changesets/changesets/blob/main/docs/config-file-options.md) — `fixed` array-of-arrays, `bumpVersionsWithWorkspaceProtocolOnly`.
- [Node.js Releases](https://nodejs.org/en/about/previous-releases) — Node 20 EOL 2026-04-30, Node 22/24 active.
- [@antfu/eslint-config README](https://github.com/antfu/eslint-config) — `type: 'lib'`, `typescript: true`, `ignores`.

### Secondary (MEDIUM confidence)

- [Dual Publishing ESM and CJS Modules with tsup — johnnyreilly](https://johnnyreilly.com/dual-publishing-esm-cjs-modules-with-tsup-and-are-the-types-wrong) — concrete `outExtension` example.
- [TypeScript in 2025 with ESM and CJS — Liran Tal](https://lirantal.com/blog/typescript-in-2025-with-esm-and-cjs-npm-publishing) — the ecosystem state of dual publishing.
- [Recommended approach to install pnpm 10 — pnpm Discussion #9044](https://github.com/orgs/pnpm/discussions/9044) — official pnpm team guidance on 2026 install paths.
- [Vercel KB: Corepack errors on GitHub Actions](https://vercel.com/kb/guide/corepack-errors-github-actions) — keyid rotation issues.
- [Lefthook GitHub README](https://github.com/evilmartians/lefthook) — jobs syntax, parallel execution, `{staged_files}` variable.
- [evilmartians.com chronicles: 5 cool ways to configure Lefthook](https://evilmartians.com/chronicles/5-cool-and-surprising-ways-to-configure-lefthook-for-automation-joy) — lint-staged-replacement pattern.

### Tertiary (LOW confidence — flagged for validation if used)

- [tsup issue #939 — outExtension for dts](https://github.com/egoist/tsup/issues/939) — issue thread, not official docs.
- [tsup issue #760 — separate dts files for esm](https://github.com/egoist/tsup/issues/760) — feature request thread.
- [DEV community articles on lefthook setup](https://dev.to/recca0120/ditch-husky-speed-up-git-hooks-with-lefthook-hkm) — community examples.

## Metadata

**Confidence breakdown:**

- Standard stack versions: HIGH — direct `npm view` queries verified each version on 2026-05-07.
- GitHub Actions version tags: HIGH — direct `gh api` queries verified.
- Architecture patterns: HIGH for tsup/vitest/eslint/changesets (multiple primary sources cross-verified). MEDIUM for the lefthook pattern (one primary + several secondary sources).
- Pitfalls: HIGH for tsup dual-dts (Pitfall 1, multiple sources). HIGH for frozen-lockfile (Pitfall 3, official pnpm docs). MEDIUM for Vitest CLI exclusion (Pitfall 4, derived from project docs).
- Contradictions with CONTEXT.md: HIGH — every contradiction backed by primary docs.

**Research date:** 2026-05-07
**Valid until:** 2026-08-07 (estimate — 90 days, the JS tooling ecosystem moves fast but pnpm 10, vitest 4, and antfu 8 are mature stable lines).
