# Phase 1: Repo scaffolding - Context

**Gathered:** 2026-05-07 (assumptions mode)
**Status:** Ready for planning

<domain>
## Phase Boundary

Stand up a working pnpm workspace with the five package directories, root-level lint/typecheck/test/build wired through to per-package execution, GitHub Actions CI on Node 20 + 22 across macOS/Linux/Windows, changesets configured for **fixed-versioning** (synchronized releases), pre-commit hook layer, and the foundational legal/contributor docs. Every package ships an empty `src/index.ts` placeholder; **no real code, no Figma logic, no IR, no transforms** — that is Phase 2+ work.

Out of scope for this phase:
- Any IR types, schemas, helpers, or `defineConfig` (Phase 2)
- Any transform interface or runner (Phase 3)
- Any Figma adapter, MDX emitter, or SD emitter logic (Phases 4–6)
- Any CLI commands beyond a placeholder bin (Phase 7)
- Issue/PR templates, dependabot/renovate config (deferred — minimal `.github/` only)
- Coverage thresholds as a CI gate (acceptance criterion #7 is qualitative)
</domain>

<decisions>
## Implementation Decisions

### Workspace & Node version pinning (A1)

- **D1-01:** Pin pnpm via the `packageManager` field in root `package.json` to **pnpm 10.33.4** (current stable, 2026-05; pnpm 9.x is past last release). CI uses **`pnpm/action-setup@v6`** (NOT corepack — corepack is being removed from Node 25+ and pnpm team's official 2026 recommendation is action-setup). Local dev can use `corepack enable`, `npm i -g pnpm`, or pnpm's standalone installer; documented in CONTRIBUTING.md.
- **D1-02:** Add a `.nvmrc` file at the repo root pinning Node `22` for local dev convenience. CI matrix (22 + 24) is the authority — `.nvmrc` is for fast-onboarding contributors.
- **D1-03:** Root `.npmrc` sets `engine-strict=true`. Every package declares `engines.node: ">=22"` (active LTS — Node 20 reached EOL 2026-04-30).

### Inter-package wiring + tsconfig + tsup (A2)

- **D1-04:** Inter-package dependencies use `workspace:*` protocol (e.g. `"@designspec/core": "workspace:*"`). With synchronized fixed-versioning (D1-13) the protocol always rewrites to the same exact version on publish, so adapter standalone installs cannot drift.
- **D1-05:** One root `tsconfig.base.json` with `strict: true`, `target: "ES2022"`, `module: "NodeNext"`, **`moduleResolution: "NodeNext"`**, `esModuleInterop: true`, `skipLibCheck: true`, `noUncheckedIndexedAccess: true`. Per-package `tsconfig.json` extends the base and sets `include`/`outDir`/`rootDir`.
  - **Rationale:** TypeScript handbook requires `"NodeNext"` (not `"Bundler"`) for libraries published to npm and consumed by both bundlers and Node ESM/CJS. `"Bundler"` would silently produce a package broken under native Node ESM consumers.
- **D1-06:** No TypeScript project references (`composite: true`) in Phase 1. tsup handles emit; `pnpm -r typecheck` runs `tsc --noEmit` per package. Project references are deferrable until cross-package incremental compile speed becomes a measurable problem.
- **D1-07:** Per-package `tsup.config.ts` (each package owns its entrypoints). All packages use the same shape: `entry: ['src/index.ts']`, `format: ['esm', 'cjs']`, `dts: true`, `clean: true`, `sourcemap: true`, `target: 'node22'`. **MANDATORY `outExtension` callback** — tsup emits `.d.ts` for both formats by default; emitting `.d.mts` + `.d.cts` requires an explicit `outExtension: ({ format }) => ({ js: format === 'cjs' ? '.cjs' : '.mjs', dts: format === 'cjs' ? '.d.cts' : '.d.mts' })`. CLI extends with its bin entrypoint and the four subpath entrypoints.

### Vitest layout + coverage (A3)

- **D1-08:** Single root `vitest.config.ts` with `test: { projects: ['packages/*'] }` using the **modern `projects` field** (Vitest deprecated `vitest.workspace.ts` in v3.2). Per-package `vitest.config.ts` files use `defineProject({ extends: true, ... })` to inherit root settings.
- **D1-09:** Add `@vitest/coverage-v8` as a root devDependency. Coverage is **opt-in** via `pnpm test:coverage`; **no CI coverage gate in Phase 1**. Acceptance criterion #7 (`v1-scope.md`) is qualitative — "every public function has at least one fixture-based test" — so coverage percentage is the wrong metric to enforce.
- **D1-10:** Separate `pnpm test:live` script filtered to `@designspec/figma` only. **CI excludes via two-config-file pattern**, NOT a CLI project filter (Vitest's `--project` flag is include-only — negation works only inside config arrays): `packages/figma/vitest.config.ts` covers unit tests; `packages/figma/vitest.live.config.ts` is opted into only by `pnpm test:live`. Phase 1 ships the script wiring; the actual live tests land in Phase 4.

### Package metadata & publish state (A4)

- **D1-11:** Every package starts at `version: "0.0.0"`, `private: false`, `type: "module"`, `publishConfig.access: "public"`, `sideEffects: false`, `files: ["dist", "README.md", "LICENSE"]`, `engines.node: ">=22"`.
- **D1-12:** `exports` map uses **types-first ordering** per condition block (TypeScript handbook requirement under `moduleResolution: NodeNext`):
  ```json
  "exports": {
    ".": {
      "import": { "types": "./dist/index.d.mts", "default": "./dist/index.mjs" },
      "require": { "types": "./dist/index.d.cts", "default": "./dist/index.cjs" }
    }
  }
  ```
  `main` → `./dist/index.cjs`, `module` → `./dist/index.mjs`. **No top-level `types` field** — modern resolvers read `exports.*.types`, and with the `outExtension` callback (D1-07) tsup never emits a flat `dist/index.d.ts` for a top-level `types` to point at. The dual `.d.mts` / `.d.cts` outputs require the explicit `outExtension` callback in `tsup.config.ts` (NOT auto-emitted as previously assumed).
- **D1-13:** `designspec` (CLI) package additionally declares `bin: { designspec: "./bin/designspec.mjs" }` (placeholder script that prints "designspec v0.0.0 — not yet implemented") and four subpath exports: `.`, `./figma`, `./mdx`, `./style-dictionary`. Each subpath re-exports the corresponding `@designspec/*` package per ADR-0007.

### Changesets (A4)

- **D1-14:** `.changeset/config.json`:
  ```json
  {
    "$schema": "https://unpkg.com/@changesets/config@3.0.0/schema.json",
    "changelog": "@changesets/cli/changelog",
    "commit": false,
    "fixed": [["@designspec/core", "@designspec/figma", "@designspec/mdx", "@designspec/style-dictionary", "designspec"]],
    "linked": [],
    "access": "public",
    "baseBranch": "main",
    "updateInternalDependencies": "patch",
    "ignore": [],
    "bumpVersionsWithWorkspaceProtocolOnly": true
  }
  ```
  `fixed` (not `linked`) because every release must bump all five together even when only one has a changeset (ADR-0007 synchronized releases).
- **D1-15:** Commit a release workflow at `.github/workflows/release.yml` using `changesets/action` — gated on a missing `NPM_TOKEN` secret in Phase 1 so it cannot accidentally publish, but the wiring is verified end-to-end. Phase 7 flips the secret on.

### Lint & format (A4 / locked from PROJECT.md)

- **D1-16:** Single root `eslint.config.mjs` using `@antfu/eslint-config` with default options. Per the antfu README, one root flat config is the documented monorepo recipe (no per-package configs needed unless a package needs divergent rules — none do in Phase 1). Requires ESLint v9.5+.
- **D1-17:** No separate Prettier config in v1. Antfu's stylistic rules handle formatting (locked in PROJECT.md / CON-build-release).
- **D1-18:** The "Biome is a future revisit candidate" note lives in `CONTRIBUTING.md` under a "Tooling notes" subsection, **not** inside `eslint.config.mjs`. Editorial content belongs where contributors look for it.

### CI (A4)

- **D1-19:** GitHub Actions workflow at `.github/workflows/ci.yml`:
  - Triggers: PR to `main`, push to `main`. Includes a `concurrency:` block keyed on `${{ github.workflow }}-${{ github.ref }}` with `cancel-in-progress: true`.
  - Matrix: `os: [ubuntu-latest, macos-latest, windows-latest]`, `node-version: [22, 24]` (Node 20 dropped — past EOL).
  - Steps: `actions/checkout@v6` → `pnpm/action-setup@v6` (NOT corepack) → `actions/setup-node@v6` with `cache: 'pnpm'` → `pnpm install --frozen-lockfile` → `pnpm -r lint` → `pnpm -r typecheck` → `pnpm -r build` → `pnpm -r test` (the non-`:live` Vitest run).
  - No coverage upload in Phase 1 (D1-09).
- **D1-20:** Cache pnpm store via `actions/setup-node@v6`'s `cache: 'pnpm'` (works alongside `pnpm/action-setup@v6` — order: action-setup first, then setup-node with cache).

### Pre-commit hooks (A6 — corrected from "CI-only")

- **D1-21:** Use **lefthook** + **lint-staged** as the hook layer (single Go binary, parallel execution, no Node-version weirdness, declarative YAML config).
- **D1-22:** `lefthook.yml` defines a `pre-commit` hook with TWO parallel commands:
  1. `lint-staged` — runs `eslint --fix` on staged `*.{js,ts,mjs,cjs,tsx,jsx}` files.
  2. `pnpm -r typecheck` — full workspace `tsc --noEmit` (catches cross-package type breakage; expected to stay sub-3s in Phase 1, monitored as the codebase grows).
- **D1-23:** No `vitest related` hook (too slow per-commit). No `commitlint` hook (changesets handle changelog content; conventional commits are not required by this project).
- **D1-24:** lefthook installs the git hooks via a `prepare` script in root `package.json` (`"prepare": "lefthook install"`). Documented in CONTRIBUTING.md.

### Foundational documents (A4 / backlog A5)

- **D1-25:** `LICENSE` — MIT, year 2026, copyright holder "gherrink" (per ADR-0006).
- **D1-26:** `README.md` — placeholder + brief intro + link to `/docs` for vision/PRD/spec/ADRs (per backlog A5). **No quickstart in Phase 1** — the CLI doesn't work yet (Phase 7).
- **D1-27:** `CONTRIBUTING.md` — covers (a) local dev setup (Corepack, pnpm install, lefthook), (b) workspace conventions, (c) the changesets workflow (`pnpm changeset`, `pnpm changeset version`, `pnpm changeset publish`), (d) tooling notes including the Biome-future-revisit note, (e) CI expectations.
- **D1-28:** `CODE_OF_CONDUCT.md` — Contributor Covenant 2.1 verbatim with maintainer contact email substituted in.

### `.github/` content scope (A5 — minimal)

- **D1-29:** Phase 1 ships **only** the two workflow files (`ci.yml`, `release.yml`) plus a minimal `CODEOWNERS` pointing every path at the maintainer. **Defer** issue templates, PR template, Renovate/Dependabot configuration to a follow-up — keeps Phase 1 focused on the working CI pipeline.

### Folded Todos

None — no pending todos matched Phase 1 scope.

### Locked tool version pins (resolved 2026-05-07 from research C1–C7)

| Tool | Pinned version | Notes |
|------|---------------|-------|
| pnpm | 10.33.4 | `packageManager` field; install via `pnpm/action-setup@v6` (NOT corepack) |
| Node | engines `>=22`, `.nvmrc` 22, CI matrix `[22, 24]` | Node 20 EOL 2026-04-30 |
| TypeScript | 5.9.x | TS 6.0 too fresh; antfu config supports both |
| ESLint | 9.39.x | antfu config supports 9 + 10; 9.39 is the most-tested stack |
| @antfu/eslint-config | 8.2.x | requires ESLint ≥ 9.5 |
| tsup | 8.5.x | requires explicit `outExtension` callback per D1-07 (auto-emit assumption was wrong) |
| Vitest | 4.1.x | requires the `projects` field (not the deprecated `vitest.workspace.ts`) |
| @vitest/coverage-v8 | 4.1.x | Aligned with vitest |
| @changesets/cli | 2.31.x | `fixed` mode per D1-14 |
| lefthook | 2.1.x | hook layer per D1-21 |
| lint-staged | 17.0.x | runs eslint --fix on staged files |
| actions/checkout | v6 | |
| actions/setup-node | v6 | with `cache: 'pnpm'` |
| pnpm/action-setup | v6 | replaces corepack in CI |
| changesets/action | v1 | release workflow |

### Claude's Discretion

- Exact patch versions of the above pins: planner picks current latest patch within the locked major.minor at planning time.
- Whether to use `eslint.config.mjs` or `eslint.config.ts`: default to `.mjs` (no `jiti` dependency); switch to `.ts` only if the planner finds a strong reason.
- `.gitattributes` for cross-platform EOL safety: include (research A9 — low risk, standard file).
- Top-level `types` field in package.json: **dropped** (research C7) — modern resolvers read `exports.*.types`.
- Placeholder CLI bin (`packages/cli/bin/designspec.mjs`): prints `"designspec v0.0.0 — not yet implemented"` and exits 0; no `--version` / `--help` handling in Phase 1 (Phase 7 builds the real CLI).
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `docs/backlog.md` — **Epic A (lines 36–86): A1 (init monorepo), A2 (create empty packages), A3 (CI), A4 (changesets), A5 (foundational docs)**. The story-level acceptance criteria are the source of truth for "done" at task granularity.
- `docs/technical-spec.md` — **Build & Release section (lines 495–500)** for tsup/changesets/Node baseline; **Inter-package dependencies (lines 478–485)** for dependency direction; **Testing Strategy (lines 487–493)** for Vitest + no-live-CI rule.
- `docs/adr/0006-license-mit.md` — MIT license decision.
- `docs/adr/0007-multi-package-architecture.md` — Five packages, synchronized releases, CLI subpath re-exports, `SourceAdapter`/`Emitter` semver commitment from v1.
- `docs/v1-scope.md` — **Acceptance criterion #9** ("CI pipeline runs lint, typecheck, and tests on every PR") gates Phase 1; **#7** ("every public function has at least one fixture-based test") informs why Phase 1 wires Vitest but does NOT enforce coverage thresholds.
- `.planning/PROJECT.md` — Constraints section (lines 70–84) for tech-stack lockings; `<decisions>` block for the seven LOCKED ADR decisions.
- `.planning/REQUIREMENTS.md` — REQ-non-functional (the requirement Phase 1 anchors).
- `.planning/ROADMAP.md` — Phase 1 entry (lines 26–35) for the goal statement and four success criteria.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

None — greenfield repository. The repo currently contains only:
- `docs/` (vision, prd, v1-scope, technical-spec, backlog, adr/, README) — planning intent, not code.
- `.planning/` (PROJECT.md, REQUIREMENTS.md, ROADMAP.md, STATE.md, intel/, config.json) — workflow state.

There is no `package.json`, no `pnpm-workspace.yaml`, no `tsconfig`, no `.github/`, no source code, no tests, no `node_modules`. Every artifact in this phase is created from zero.

### Established Patterns

None — this phase ESTABLISHES the patterns every later phase will inherit:
- The five-package `packages/*` layout
- The `tsconfig.base.json` extension pattern
- The per-package `tsup.config.ts` shape
- The per-package `vitest.config.ts` `defineProject({ extends: true })` pattern
- The `Issue` type, IR types, etc. all land in Phase 2 inside `packages/core/src/` — Phase 1 just creates the empty placeholder.

### Integration Points

- **Phase 2 (`@designspec/core`)** will populate `packages/core/src/` with IR types, Zod schemas, IR helpers, adapter/emitter/issue/logger types, `defineConfig`. Phase 1 leaves an `src/index.ts` placeholder that exports nothing meaningful.
- **Phases 4/5/6 adapter packages** will declare `"@designspec/core": "workspace:*"` in their `package.json` — the workspace protocol established here is the contract.
- **Phase 7 (CLI)** flips the `release.yml` `NPM_TOKEN` secret on; until then `.github/workflows/release.yml` is wired but inert.
- **Live Figma tests (Phase 4)** plug into the `pnpm test:live` script wired here in Phase 1.
</code_context>

<specifics>
## Specific Ideas

- **lefthook over husky/simple-git-hooks** — the user explicitly chose lefthook for "get it right from the beginning." Single-binary, parallel hooks, declarative YAML.
- **Pre-commit checks: ESLint --fix on staged + `pnpm -r typecheck` on full workspace** — user-selected pair. Skipped: vitest related-only (too slow); commitlint (changesets manage changelogs).
- **Minimal `.github/` Phase 1** — user confirmed: ship only what backlog A3 mandates (CI workflow) plus the release workflow stub and a CODEOWNERS file. Defer issue/PR templates and dependency-bot configuration.
</specifics>

<deferred>
## Deferred Ideas

- **Issue templates / PR templates** — defer to a follow-up housekeeping pass, not Phase 1.
- **Renovate or Dependabot configuration** — defer; manual updates are fine through v1.
- **Coverage thresholds enforced in CI** — `@vitest/coverage-v8` is wired (D1-09) but no percentage gate. Revisit if real coverage drops become a problem.
- **TypeScript project references (`composite: true`)** — defer until incremental `tsc` speed becomes measurable pain.
- **Independent versioning of the five packages** — explicitly v2 candidate (REQUIREMENTS.md V2-independent-versioning).
- **Biome migration** — explicitly future-revisit per CON-build-release; documented in CONTRIBUTING.md.
- **commitlint / conventional commits enforcement** — not in Phase 1; reconsider only if changelog quality drops.
- **vitest related-only pre-commit hook** — rejected as too slow per commit; CI catches it.

### Reviewed Todos (not folded)

None — no pending todos matched Phase 1 scope.
</deferred>
</content>
</invoke>