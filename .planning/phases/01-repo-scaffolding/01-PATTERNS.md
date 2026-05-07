# Phase 1: Repo scaffolding - Pattern Map

**Mapped:** 2026-05-07
**Files analyzed:** 51 target files
**Analogs found:** 51 / 51 (every target maps to RESEARCH.md Pattern N or a cited external source)

## Greenfield Note

This is a greenfield repository — there is no source code yet. Therefore the "closest analog" for every file is one of:

1. **RESEARCH.md Pattern N** — a complete, copy-paste-ready snippet already present in `01-RESEARCH.md` (Patterns 1–14, plus the Code Examples and Validation Architecture sections).
2. **External reference** — when no full pattern exists in RESEARCH.md, a specific cited source (e.g., `opensource.org/license/mit/`, Contributor Covenant 2.1).
3. **Net-new authoring** — a small file with no canonical template (e.g., `.gitignore`, `.nvmrc`, `.npmrc`, `.gitattributes`); excerpt provided directly below.

Phase 1 establishes the patterns every later phase inherits. The planner should treat the RESEARCH.md patterns as authoritative for syntax and treat CONTEXT.md as authoritative for architectural decisions (with the C1–C7 deviations from RESEARCH.md surfaced during plan review).

## File Classification

### Root-level config

| Target file | Role | Data flow | Closest analog | Excerpt source | Notes |
|-------------|------|-----------|----------------|----------------|-------|
| `package.json` | config (workspace root) | request-response (script orchestration) | RESEARCH.md Pattern 2 | see Pattern 2 | Includes `packageManager: "pnpm@10.33.4"`, `engines.node: ">=22"`, `prepare: "lefthook install"`, all root scripts. Test script uses two-config-file approach (Pattern 10 + Pitfall 4) — recommend running root vitest config (which excludes live) for `pnpm test`, and `vitest run --config packages/figma/vitest.live.config.ts` for `pnpm test:live`. |
| `pnpm-workspace.yaml` | config | n/a | RESEARCH.md Pattern 1 | see Pattern 1 | Single line: `packages: ['packages/*']`. |
| `tsconfig.base.json` | config | n/a | RESEARCH.md Pattern 3 | see Pattern 3 | `strict`, `target ES2022`, `module/moduleResolution NodeNext`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`. `declaration: false` because tsup emits dts. |
| `eslint.config.mjs` | config | n/a | RESEARCH.md Pattern 8 | see Pattern 8 | `antfu({ type: 'lib', typescript: true, vue: false, react: false, ignores: [...] })`. Single root config governs all packages — no per-package ESLint configs (D1-16). |
| `.npmrc` | config | n/a | net-new authoring | `engine-strict=true` | One line per D1-03. Forces every package's `engines.node` to be enforced at install time. |
| `.nvmrc` | config | n/a | net-new authoring | `22` | Single integer per D1-02. Local-dev convenience; CI matrix is the authority. |
| `.gitattributes` | config | n/a | RESEARCH.md Pitfall 5 | `* text=auto eol=lf`<br>`*.bat text eol=crlf`<br>`*.cmd text eol=crlf` | A9 in Assumptions Log; Pitfall 5 explains the why (Windows EOL churn with eslint --fix). |
| `.gitignore` | config | n/a | RESEARCH.md Code Examples §1 | see Example 1 step 1 | `node_modules`, `dist`, `.DS_Store`, `*.log`, `coverage`, `.changeset/*.md` (with `!.changeset/README.md` and `!.changeset/config.json` exceptions). |
| `lefthook.yml` | config (git hooks) | event-driven (pre-commit) | RESEARCH.md Pattern 11 | see Pattern 11 | `pre-commit: parallel: true` with two jobs: `lint-staged` and `pnpm -r typecheck`. Modern `jobs:` syntax (not legacy `commands:`). |
| `lint-staged.config.mjs` | config | event-driven (staged-file scope) | RESEARCH.md Pattern 11 | `export default { '*.{js,ts,mjs,cjs,tsx,jsx}': ['eslint --fix'] }` | Single glob → eslint --fix, per D1-22. No `prettier --write` (D1-17 — antfu's stylistic rules handle formatting). |
| `vitest.config.ts` (root) | config | n/a | RESEARCH.md Pattern 9 | see Pattern 9 | Root-only `defineConfig({ test: { projects: [...] } })`. The projects array enumerates each package's `vitest.config.ts` BUT NOT `packages/figma/vitest.live.config.ts` — that is the exclusion mechanism (Pitfall 4 + Pattern 10 expanded notes). Recommend explicit list: `['packages/core', 'packages/figma/vitest.config.ts', 'packages/mdx', 'packages/style-dictionary', 'packages/cli']`. |

### Per-package files (× 5 packages: core, figma, mdx, style-dictionary, cli)

For each package `<name>` ∈ {`core`, `figma`, `mdx`, `style-dictionary`, `cli`}:

| Target file | Role | Data flow | Closest analog | Excerpt source | Notes |
|-------------|------|-----------|----------------|----------------|-------|
| `packages/<name>/package.json` (non-CLI: core, figma, mdx, style-dictionary) | config | n/a | RESEARCH.md Pattern 6 | see Pattern 6 | Per-package shape with types-first `exports` map, `main`/`module`, `files`, `sideEffects: false`, `publishConfig.access: "public"`, `engines.node: ">=22"`, scripts `build`/`typecheck`. **Drop top-level `"types"` field** per C7/A3. Adapter packages (`figma`, `mdx`, `style-dictionary`) add `dependencies: { "@designspec/core": "workspace:*" }` per D1-04. |
| `packages/cli/package.json` | config | n/a | RESEARCH.md Pattern 7 | see Pattern 7 | Published name is `designspec` (no scope) per D1-13. `bin: { designspec: "./bin/designspec.mjs" }`. Four subpath exports `.`, `./figma`, `./mdx`, `./style-dictionary`, each with import/require + types-first ordering. Depends on all four `@designspec/*` workspace packages. `files` array adds `"bin"` alongside `"dist"`. |
| `packages/<name>/tsconfig.json` | config | n/a | RESEARCH.md Pattern 4 | see Pattern 4 | `extends: "../../tsconfig.base.json"`, `compilerOptions: { rootDir: "src", outDir: "dist" }`, `include: ["src/**/*"]`, `exclude: ["dist", "node_modules"]`. Identical across all five packages. |
| `packages/<name>/tsup.config.ts` (non-CLI) | config (build) | transform (TS → ESM/CJS/dts) | RESEARCH.md Pattern 5 | see Pattern 5 | **MANDATORY `outExtension` callback** per C1 — emits `.mjs`/`.d.mts` for ESM and `.cjs`/`.d.cts` for CJS. `entry: ['src/index.ts']`, `format: ['esm', 'cjs']`, `dts: true`, `clean: true`, `sourcemap: true`, `target: 'node22'` (recommend `node22` over CONTEXT.md's `node20` per C4). |
| `packages/cli/tsup.config.ts` | config (build) | transform | RESEARCH.md Pattern 5 (CLI variant, lines 384–405) | see Pattern 5 CLI variant | Same options as non-CLI but `entry` is an object: `{ index: 'src/index.ts', figma: 'src/figma.ts', mdx: 'src/mdx.ts', 'style-dictionary': 'src/style-dictionary.ts' }`. The bin file `bin/designspec.mjs` is hand-written and NOT in the entry map (it's listed in `files` and pointed to by `bin` in package.json). |
| `packages/<name>/vitest.config.ts` (non-figma) | config (test) | n/a | RESEARCH.md Pattern 10 | see Pattern 10 (lines 552–562) | `defineProject({ test: { name: '<name>', include: ['src/**/*.test.ts', 'tests/**/*.test.ts'] } })`. The `name` is the project identifier used by Vitest's `--project` filter. |
| `packages/figma/vitest.config.ts` | config (test, unit) | n/a | RESEARCH.md Pattern 10 | `defineProject({ test: { name: 'figma', include: ['src/**/*.test.ts', 'tests/**/*.test.ts', '!tests/live/**'] } })` | Excludes `tests/live/**` so Phase 4 live tests don't accidentally run via the unit project. |
| `packages/figma/vitest.live.config.ts` | config (test, live) | n/a | RESEARCH.md Pattern 10 (figma-live variant, lines 565–575) + Pattern 10 expanded (lines 583–599) | see Pattern 10 lines 565–575 | `defineProject({ test: { name: 'figma-live', include: ['tests/live/**/*.test.ts'] } })`. NOT referenced from root `vitest.config.ts` — that is the exclusion mechanism (Pitfall 4). Phase 1 ships the file with no live tests inside; Phase 4 populates it. |
| `packages/<name>/src/index.ts` (non-CLI) | source (placeholder) | n/a | RESEARCH.md Code Examples §2 | `export const __designspec_<name>_placeholder = 'phase-1-scaffold' as const` | Trivial placeholder so tsup has something to bundle and the smoke test can import a real symbol. Phase 2+ replaces. |
| `packages/cli/src/index.ts` | source (placeholder) | n/a | RESEARCH.md Code Examples §2 | `export const __designspec_cli_placeholder = 'phase-1-scaffold' as const` | Same shape as other packages. |
| `packages/cli/src/figma.ts` | source (re-export entrypoint) | n/a | RESEARCH.md Pattern 7 (line 508) | `export * from '@designspec/figma'` | Subpath re-export entrypoint per ADR-0007. Phase 1 has nothing to re-export but the file must exist for tsup to emit the `dist/figma.{mjs,cjs,d.mts,d.cts}` outputs the exports map references. |
| `packages/cli/src/mdx.ts` | source (re-export entrypoint) | n/a | RESEARCH.md Pattern 7 (line 508) | `export * from '@designspec/mdx'` | Same as figma.ts. |
| `packages/cli/src/style-dictionary.ts` | source (re-export entrypoint) | n/a | RESEARCH.md Pattern 7 (line 508) | `export * from '@designspec/style-dictionary'` | Same as figma.ts. |
| `packages/cli/bin/designspec.mjs` | source (CLI placeholder) | request-response (process invocation) | RESEARCH.md Pattern 5 (lines 408–412) | `#!/usr/bin/env node`<br>`console.log('designspec v0.0.0 — not yet implemented')` | Per D1-13 + Open Question 2 (RESEARCH.md): no `--version`/`--help` handling in Phase 1; just print the message and exit 0. Hand-written, NOT bundled by tsup. Must be executable (`chmod +x`) before commit on Unix; on Windows the `#!` line is harmless. |
| `packages/<name>/tests/smoke.test.ts` | test | n/a | RESEARCH.md Code Examples §2 (lines 957–966) | see Example 2 | Imports the placeholder constant from `../src/index.js` (note `.js` extension under NodeNext) and asserts equality. Validates that vitest can run a test in this package — Phase 1's job is to verify wiring, not real behavior. Five files (one per package). |

### Foundational documents

| Target file | Role | Data flow | Closest analog | Excerpt source | Notes |
|-------------|------|-----------|----------------|----------------|-------|
| `LICENSE` | doc (legal) | n/a | external: `https://opensource.org/license/mit/` | Verbatim MIT license text from opensource.org | Year `2026`, copyright holder `gherrink` per D1-25 + ADR-0006. Do NOT paraphrase (anti-pattern called out in RESEARCH.md "Don't Hand-Roll" table). |
| `README.md` | doc | n/a | net-new authoring (placeholder) | Brief intro + link to `/docs` per D1-26 | **No quickstart in Phase 1** (CLI doesn't work yet — Phase 7 adds it). Recommended sections: project name, one-line tagline, "Status: pre-v1, planning phase", link to `/docs/vision.md`, `/docs/prd.md`, `/docs/v1-scope.md`, `/docs/technical-spec.md`, `/docs/backlog.md`, `/docs/adr/`. |
| `CONTRIBUTING.md` | doc | n/a | net-new authoring | Per D1-27, covers (a) local dev setup (pnpm install via `corepack enable` / `npm i -g pnpm` / standalone installer per C3, lefthook), (b) workspace conventions (workspace:*, fixed-versioning), (c) changesets workflow (`pnpm changeset` → `pnpm changeset version` → `pnpm changeset publish`, brief 3–5 line recipe per Open Question 3), (d) tooling notes including the Biome-future-revisit note (D1-18), (e) CI expectations (lint+typecheck+build+test on every PR). | The Biome note specifically lives here, NOT in `eslint.config.mjs`. |
| `CODE_OF_CONDUCT.md` | doc | n/a | external: `https://www.contributor-covenant.org/version/2/1/code_of_conduct/` | Contributor Covenant 2.1 verbatim | Maintainer contact email substituted into the "report misconduct" section. Do NOT paraphrase (RESEARCH.md "Don't Hand-Roll"). |
| `.github/CODEOWNERS` | config (governance) | n/a | net-new authoring | `* @gherrink` (single line — every path owned by the maintainer) | Minimal per D1-29 — Phase 1 ships only this single rule. Issue/PR templates and dependency-bot config are explicitly deferred. |

### GitHub workflows

| Target file | Role | Data flow | Closest analog | Excerpt source | Notes |
|-------------|------|-----------|----------------|----------------|-------|
| `.github/workflows/ci.yml` | config (CI) | event-driven (push/PR) | RESEARCH.md Pattern 13 | see Pattern 13 | Triggers on PR to main and push to main. `concurrency` block with `cancel-in-progress: true` (Code Examples §3). Matrix `os: [ubuntu-latest, macos-latest, windows-latest]` × `node: [22, 24]` per CONTEXT.md D1-19 (note: CONTEXT.md says `[22, 24]`; RESEARCH.md Pattern 13 still shows `[20, 22]` — use CONTEXT.md's `[22, 24]` since Node 20 is EOL per C4/C5). Steps: `actions/checkout@v6` → `pnpm/action-setup@v6` (NOT corepack, per C3) → `actions/setup-node@v6` with `cache: 'pnpm'` → install --frozen-lockfile → `pnpm -r lint` → `pnpm -r typecheck` → `pnpm -r build` → `pnpm -r test`. Pin pnpm version `10.33.4` in the action-setup step. |
| `.github/workflows/release.yml` | config (release) | event-driven (push to main) | RESEARCH.md Pattern 14 | see Pattern 14 | Per A8: **drop the `publish:` input** so Phase 1 only opens version PRs (never publishes). Phase 7 uncomments the `publish: pnpm release` line once `NPM_TOKEN` is set. `permissions: contents: write, pull-requests: write, id-token: write`. `fetch-depth: 0` on checkout (changesets needs full history). |

### Changesets

| Target file | Role | Data flow | Closest analog | Excerpt source | Notes |
|-------------|------|-----------|----------------|----------------|-------|
| `.changeset/config.json` | config | n/a | RESEARCH.md Pattern 12 | see Pattern 12 | `fixed: [["@designspec/core", "@designspec/figma", "@designspec/mdx", "@designspec/style-dictionary", "designspec"]]` (array-of-arrays grouped fixed-versioning). `bumpVersionsWithWorkspaceProtocolOnly: true`, `access: "public"`, `baseBranch: "main"`, `updateInternalDependencies: "patch"`, `commit: false`. |
| `.changeset/README.md` | doc | n/a | external: generated by `pnpm dlx @changesets/cli init` | Default README emitted by `changesets init` | Stock changesets-init output explaining how to add a changeset. Phase 1 ships unchanged. RESEARCH.md Code Examples §1 step 10 references `pnpm dlx @changesets/cli init`; the planner can either run that command or hand-write the README from the upstream template. |

### Validation scripts

| Target file | Role | Data flow | Closest analog | Excerpt source | Notes |
|-------------|------|-----------|----------------|----------------|-------|
| `scripts/check-dist.mjs` | utility (validation) | request-response (CLI) | RESEARCH.md Validation Architecture (line 1076) + Wave 0 Gaps (line 1096) | net-new authoring; described below | Asserts every package emitted `dist/index.mjs`, `dist/index.cjs`, `dist/index.d.mts`, `dist/index.d.cts`; for CLI also asserts the four subpath exports (`figma`, `mdx`, `style-dictionary`). Used as the contract test for tsup output (Pitfall 1 — without `outExtension` callback, only flat `.d.ts` emits). Excerpt below. |

## Pattern Assignments

### `package.json` (root)

**Analog:** RESEARCH.md Pattern 2 (lines 280–313).

**Excerpt** (use Pattern 2 as-is, with these adjustments per CONTEXT.md/RESEARCH.md reconciliation):
- `"packageManager": "pnpm@10.33.4"` (C2 — locked)
- `"engines": { "node": ">=22" }` (C4 — recommended over CONTEXT.md's `>=20`; planner surfaces during plan review)
- Test scripts (replace Pattern 2 lines 293–294 to use the two-config-file pattern from Pattern 10 expanded notes):
  ```json
  "test": "vitest run",
  "test:live": "vitest run --config packages/figma/vitest.live.config.ts",
  "test:coverage": "vitest run --coverage",
  ```
- All other devDependencies and scripts as in Pattern 2.

### `tsconfig.base.json`

**Analog:** RESEARCH.md Pattern 3 (lines 320–341). Use verbatim.

### `eslint.config.mjs`

**Analog:** RESEARCH.md Pattern 8 (lines 514–528). Use verbatim. Add to `ignores`:
- `'**/dist'`, `'**/node_modules'`, `'**/coverage'`, `'**/.changeset'` (already in pattern)
- Recommend also: `'pnpm-lock.yaml'`, `'**/*.md'` is auto-handled by antfu

### `vitest.config.ts` (root)

**Analog:** RESEARCH.md Pattern 9 (lines 540–548) + Pattern 10 expanded notes (lines 583–599).

**Excerpt** (use the expanded form to handle the figma-live exclusion):
```typescript
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      'packages/core',
      'packages/figma/vitest.config.ts',
      'packages/mdx',
      'packages/style-dictionary',
      'packages/cli',
    ],
  },
})
```

`packages/figma/vitest.live.config.ts` is intentionally absent — that is how `pnpm test` skips live tests.

### `lefthook.yml`

**Analog:** RESEARCH.md Pattern 11 (lines 604–612). Use verbatim. Do NOT add `stage_fixed: true` (Pitfall 7 — let lint-staged own the staging behavior).

### `lint-staged.config.mjs`

**Analog:** RESEARCH.md Pattern 11 (lines 615–620). Use verbatim:
```javascript
export default {
  '*.{js,ts,mjs,cjs,tsx,jsx}': ['eslint --fix'],
}
```

### `.changeset/config.json`

**Analog:** RESEARCH.md Pattern 12 (lines 641–661). Use verbatim.

### `.github/workflows/ci.yml`

**Analog:** RESEARCH.md Pattern 13 (lines 668–718).

**Excerpt** (use Pattern 13 with the matrix change from CONTEXT.md D1-19):
```yaml
matrix:
  os: [ubuntu-latest, macos-latest, windows-latest]
  node: [22, 24]   # CONTEXT.md D1-19 (Node 20 EOL passed)
```
Pin pnpm version: `version: 10.33.4`. All other steps as in Pattern 13.

### `.github/workflows/release.yml`

**Analog:** RESEARCH.md Pattern 14 (lines 727–774) with the A8 modification (lines 785–792).

**Excerpt** for the `Create Release Pull Request` step (Phase 1 — no `publish:` input):
```yaml
- name: Create Release Pull Request
  uses: changesets/action@v1
  with:
    version: pnpm version-packages
    # publish: pnpm release    # ← uncomment in Phase 7 once NPM_TOKEN is set
  env:
    GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

### Per-package `package.json` (non-CLI)

**Analog:** RESEARCH.md Pattern 6 (lines 416–448).

**Excerpt** (use Pattern 6 with these adjustments):
- **Drop the top-level `"types"` field** (C7/A3).
- `"engines": { "node": ">=22" }` (C4).
- For adapter packages (`figma`, `mdx`, `style-dictionary`) add:
  ```json
  "dependencies": {
    "@designspec/core": "workspace:*"
  }
  ```
- The `name` field is `@designspec/<name>` (scoped) per D1-13.

### `packages/cli/package.json`

**Analog:** RESEARCH.md Pattern 7 (lines 462–501). Use verbatim with the same `engines.node: ">=22"` adjustment. Note: `name` is `designspec` (no scope) per D1-13.

### Per-package `tsconfig.json`

**Analog:** RESEARCH.md Pattern 4 (lines 347–356). Use verbatim — identical across all five packages.

### Per-package `tsup.config.ts` (non-CLI)

**Analog:** RESEARCH.md Pattern 5 (lines 361–377).

**Excerpt** (use verbatim — the `outExtension` callback is mandatory per C1):
```typescript
import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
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

### `packages/cli/tsup.config.ts`

**Analog:** RESEARCH.md Pattern 5 CLI variant (lines 384–405). Use verbatim.

### Per-package `vitest.config.ts` (non-figma)

**Analog:** RESEARCH.md Pattern 10 (lines 552–562).

**Excerpt** (replace `<name>` with the package name):
```typescript
import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: '<name>',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
  },
})
```

### `packages/figma/vitest.config.ts`

**Analog:** RESEARCH.md Pattern 10 (lines 552–562) with live-test exclusion.

**Excerpt:**
```typescript
import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'figma',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    exclude: ['tests/live/**'],
  },
})
```

### `packages/figma/vitest.live.config.ts`

**Analog:** RESEARCH.md Pattern 10 figma-live variant (lines 565–575).

**Excerpt:**
```typescript
import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'figma-live',
    include: ['tests/live/**/*.test.ts'],
  },
})
```

### Per-package `src/index.ts` (placeholder)

**Analog:** RESEARCH.md Code Examples §2 (lines 955–956).

**Excerpt** (replace `<name>` with the package name; valid identifier — use underscores not hyphens, so `style-dictionary` becomes `style_dictionary`):
```typescript
export const __designspec_<name>_placeholder = 'phase-1-scaffold' as const
```

### `packages/cli/src/{figma,mdx,style-dictionary}.ts`

**Analog:** RESEARCH.md Pattern 7 commentary (line 508).

**Excerpt** (one file per adapter):
```typescript
// packages/cli/src/figma.ts
export * from '@designspec/figma'
```
```typescript
// packages/cli/src/mdx.ts
export * from '@designspec/mdx'
```
```typescript
// packages/cli/src/style-dictionary.ts
export * from '@designspec/style-dictionary'
```

### `packages/cli/bin/designspec.mjs`

**Analog:** RESEARCH.md Pattern 5 (lines 408–412) + Open Question 2.

**Excerpt:**
```javascript
#!/usr/bin/env node
console.log('designspec v0.0.0 — not yet implemented')
```

Set executable bit (`chmod +x`) before committing. The `bin` field in `packages/cli/package.json` points to this file.

### Per-package `tests/smoke.test.ts`

**Analog:** RESEARCH.md Code Examples §2 (lines 958–966).

**Excerpt** (replace `<name>` with the package's identifier-form name):
```typescript
import { describe, expect, it } from 'vitest'
import { __designspec_<name>_placeholder } from '../src/index.js'

describe('@designspec/<name> scaffolding', () => {
  it('exports a placeholder constant so the package builds and tests run', () => {
    expect(__designspec_<name>_placeholder).toBe('phase-1-scaffold')
  })
})
```

Note `../src/index.js` (with `.js`) under NodeNext resolution.

### `LICENSE`

**Analog:** external — `https://opensource.org/license/mit/`.

**Excerpt:** Verbatim MIT license text from opensource.org with the standard fill-ins:
```
MIT License

Copyright (c) 2026 gherrink

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### `README.md`

**Analog:** none — net-new authoring. Per D1-26 (placeholder + link to `/docs`).

**Recommended skeleton:**
```markdown
# designspec

Design-system spec pipeline: Figma → IR → MDX + Style Dictionary tokens.

> **Status:** pre-v1, planning phase. The CLI and library APIs are not yet implemented.

## Documentation

- Vision: [`docs/vision.md`](./docs/vision.md)
- Product requirements: [`docs/prd.md`](./docs/prd.md)
- v1 scope: [`docs/v1-scope.md`](./docs/v1-scope.md)
- Technical spec: [`docs/technical-spec.md`](./docs/technical-spec.md)
- Backlog: [`docs/backlog.md`](./docs/backlog.md)
- Architecture decisions: [`docs/adr/`](./docs/adr/)

## Contributing

See [`CONTRIBUTING.md`](./CONTRIBUTING.md).

## License

MIT — see [`LICENSE`](./LICENSE).
```

### `CONTRIBUTING.md`

**Analog:** none — net-new authoring per D1-27.

**Section skeleton** (planner expands each):
```markdown
# Contributing

## Local development setup
1. Install Node 22 (active LTS). `nvm use` if you have nvm; the repo's `.nvmrc` pins 22.
2. Install pnpm 10.33.4. Choose one:
   - `corepack enable && corepack prepare pnpm@10.33.4 --activate`
   - `npm install -g pnpm@10.33.4`
   - Standalone installer: <https://pnpm.io/installation>
3. `pnpm install` (this also installs lefthook git hooks via the `prepare` script).

## Workspace conventions
- Five packages under `packages/`: `core`, `figma`, `mdx`, `style-dictionary`, `cli`.
- Inter-package deps use `workspace:*` (synchronized fixed-versioning rewrites on publish).
- All packages share `tsconfig.base.json`; each has its own `tsup.config.ts`.

## Changesets workflow
1. After making a change that needs a release: `pnpm changeset` and follow the prompts.
2. Maintainer merges the `Version Packages` PR opened by `changesets/action`.
3. On merge, the release workflow (Phase 7+) runs `pnpm changeset publish`.

## Tooling notes
- ESLint config: `@antfu/eslint-config` (flat config in `eslint.config.mjs`).
- No separate Prettier — antfu's stylistic rules handle formatting.
- **Biome is a future revisit candidate** — see CON-build-release in `.planning/PROJECT.md`. We are NOT migrating in v1.

## CI expectations
- Every PR runs `pnpm -r lint`, `pnpm -r typecheck`, `pnpm -r build`, `pnpm -r test` on Linux/macOS/Windows × Node 22+24.
- Live Figma tests (`pnpm test:live`) are excluded from CI; run them locally with a `FIGMA_TOKEN` set.
```

### `CODE_OF_CONDUCT.md`

**Analog:** external — `https://www.contributor-covenant.org/version/2/1/code_of_conduct/`.

**Excerpt:** Contributor Covenant 2.1 verbatim text. Substitute the maintainer contact line:
```markdown
Instances of abusive, harassing, or otherwise unacceptable behavior may be
reported to the community leaders responsible for enforcement at
**[maintainer-email-here]**.
```

### `.github/CODEOWNERS`

**Analog:** none — net-new authoring per D1-29.

**Excerpt:**
```
* @gherrink
```

### `.changeset/README.md`

**Analog:** external — generated by `pnpm dlx @changesets/cli init`.

**Excerpt:** The stock README generated by changesets-init explains how to write a changeset (`pnpm changeset` interactive prompts → markdown file with frontmatter listing affected packages and bump type). Phase 1 ships this unchanged. The planner can either:
1. Run `pnpm dlx @changesets/cli init` after writing `package.json` and let it scaffold both `config.json` and `README.md`, then overwrite `config.json` with Pattern 12, OR
2. Hand-write the README from the upstream template at <https://github.com/changesets/changesets/blob/main/packages/cli/init/index.ts> (the `INTRO` constant).

Recommend option 1 — fewer moving parts.

### `scripts/check-dist.mjs`

**Analog:** RESEARCH.md Validation Architecture (line 1076) + Wave 0 Gaps (line 1096). Net-new authoring.

**Excerpt** (Phase 1 minimal contract test for tsup outputs — Pitfall 1 protection):
```javascript
#!/usr/bin/env node
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const packages = ['core', 'figma', 'mdx', 'style-dictionary', 'cli']
const baseFiles = ['index.mjs', 'index.cjs', 'index.d.mts', 'index.d.cts']
const cliExtraFiles = [
  'figma.mjs', 'figma.cjs', 'figma.d.mts', 'figma.d.cts',
  'mdx.mjs', 'mdx.cjs', 'mdx.d.mts', 'mdx.d.cts',
  'style-dictionary.mjs', 'style-dictionary.cjs',
  'style-dictionary.d.mts', 'style-dictionary.d.cts',
]

let failed = false
for (const pkg of packages) {
  const distDir = resolve(`packages/${pkg}/dist`)
  const required = pkg === 'cli' ? [...baseFiles, ...cliExtraFiles] : baseFiles
  for (const file of required) {
    const path = resolve(distDir, file)
    if (!existsSync(path)) {
      console.error(`MISSING: ${path}`)
      failed = true
    }
  }
}

if (failed) {
  console.error('\nDist contract failed. Did tsup emit dual .d.mts/.d.cts? Check outExtension callback.')
  process.exit(1)
}
console.log('All packages emitted expected dist files.')
```

Run after `pnpm -r build`. Optional but recommended; explicitly listed in RESEARCH.md Wave 0 Gaps as a Phase 1 enhancement.

### `.npmrc`

**Analog:** none — net-new authoring per D1-03.

**Excerpt:**
```
engine-strict=true
```

### `.nvmrc`

**Analog:** none — net-new authoring per D1-02.

**Excerpt:**
```
22
```

### `.gitattributes`

**Analog:** RESEARCH.md Pitfall 5 + Assumptions Log A9.

**Excerpt:**
```
* text=auto eol=lf
*.bat text eol=crlf
*.cmd text eol=crlf
```

### `.gitignore`

**Analog:** RESEARCH.md Code Examples §1 step 1.

**Excerpt:**
```
node_modules
dist
.DS_Store
*.log
coverage
.changeset/*.md
!.changeset/README.md
!.changeset/config.json
```

## Shared Patterns

### Pattern: types-first `exports` map ordering

**Source:** RESEARCH.md Pattern 6 + Pattern 7 (TypeScript handbook citation, line 451).
**Apply to:** All five `packages/*/package.json` files.

```json
"exports": {
  ".": {
    "import": { "types": "./dist/index.d.mts", "default": "./dist/index.mjs" },
    "require": { "types": "./dist/index.d.cts", "default": "./dist/index.cjs" }
  }
}
```

`types` MUST come before `default` inside each condition block — TypeScript handbook requirement under `moduleResolution: NodeNext`.

### Pattern: tsup `outExtension` callback (mandatory)

**Source:** RESEARCH.md Pattern 5 + Pitfall 1 + Contradiction C1.
**Apply to:** All five `packages/*/tsup.config.ts` files.

```typescript
outExtension({ format }) {
  return format === 'esm'
    ? { js: '.mjs', dts: '.d.mts' }
    : { js: '.cjs', dts: '.d.cts' }
},
```

Without this, tsup emits flat `.d.ts` for both formats and the exports map points at non-existent `.d.mts`/`.d.cts` files.

### Pattern: workspace protocol for inter-package deps

**Source:** CONTEXT.md D1-04.
**Apply to:** `packages/figma`, `packages/mdx`, `packages/style-dictionary`, `packages/cli` `package.json` `dependencies`.

```json
"dependencies": {
  "@designspec/core": "workspace:*"
}
```

The CLI additionally depends on the three adapter packages (Pattern 7 lines 487–492).

### Pattern: pnpm/action-setup before setup-node in CI

**Source:** RESEARCH.md Pattern 13 + Contradiction C3 + pnpm.io/continuous-integration.
**Apply to:** `.github/workflows/ci.yml`, `.github/workflows/release.yml`.

```yaml
- uses: pnpm/action-setup@v6
  with:
    version: 10.33.4

- uses: actions/setup-node@v6
  with:
    node-version: 22  # or matrix value
    cache: 'pnpm'
```

Order matters: action-setup first (registers pnpm), then setup-node with `cache: 'pnpm'` (which finds the registered pnpm and caches its store). Do NOT use `corepack enable` (CONTEXT.md D1-19's "enable Corepack" was reconciled in C3).

### Pattern: per-package `engines.node` declared, `.npmrc` enforces

**Source:** CONTEXT.md D1-03 + D1-11 + Contradiction C4.
**Apply to:** All five `packages/*/package.json` + root `.npmrc`.

Root `.npmrc`:
```
engine-strict=true
```

Each package.json:
```json
"engines": { "node": ">=22" }
```

Recommend `>=22` over CONTEXT.md's `>=20` per C4 (Node 20 EOL passed). Planner surfaces during plan review.

### Pattern: vitest project naming for filtering

**Source:** RESEARCH.md Pattern 10 + Pitfall 4.
**Apply to:** All five `packages/*/vitest.config.ts` + `packages/figma/vitest.live.config.ts`.

Each `defineProject({ test: { name: '<package-name>', ... } })` sets a unique project name. Vitest's `--project <name>` CLI flag is INCLUDE-ONLY (Pitfall 4) — exclusion of live tests is achieved by NOT listing `vitest.live.config.ts` in the root config's `projects` array, not by CLI negation.

### Pattern: smoke test imports from `../src/index.js`

**Source:** RESEARCH.md Code Examples §2 + tsconfig.base `module: NodeNext`.
**Apply to:** All five `packages/*/tests/smoke.test.ts`.

Under `moduleResolution: NodeNext`, TS source files import siblings with the `.js` extension (NOT `.ts`). Vitest respects the same resolver.

```typescript
import { __designspec_<name>_placeholder } from '../src/index.js'
```

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| (none) | — | — | All 51 target files map to a RESEARCH.md pattern, an external canonical source (MIT, Contributor Covenant, changesets-init), or trivial net-new authoring (single-line config files). |

## Metadata

**Analog search scope:** `01-RESEARCH.md` (1176 lines, 14 numbered patterns plus Code Examples §1–3, Validation Architecture, Pitfalls, Don't-Hand-Roll table). Greenfield repo — no source code existed to analog against.

**Files scanned:** 4 (CONTEXT.md, RESEARCH.md, repo root, phase directory).

**Pattern extraction date:** 2026-05-07.

## PATTERN MAPPING COMPLETE

**Phase:** 1 - Repo scaffolding
**Files classified:** 51
**Analogs found:** 51 / 51

### Coverage
- Files mapped to a RESEARCH.md pattern: 38 (root config, per-package config, source placeholders, tests, smoke validation, CI workflows, changesets config)
- Files mapped to an external canonical source: 3 (LICENSE, CODE_OF_CONDUCT, .changeset/README.md)
- Files mapped to net-new authoring with concrete excerpt: 10 (.npmrc, .nvmrc, .gitattributes, .gitignore, README.md, CONTRIBUTING.md, .github/CODEOWNERS, scripts/check-dist.mjs, plus README/CONTRIBUTING skeletons)
- Files with no starting point: 0

### Key Patterns Identified
- All 5 package.json files share a unified shape (Pattern 6/7) with types-first `exports`, dropped top-level `types` (C7), `engines.node: ">=22"` (C4), `sideEffects: false`, `publishConfig.access: "public"`.
- All 5 tsup.config.ts files share the same `outExtension` callback (Pattern 5 — mandatory per Pitfall 1 / C1) emitting `.mjs`/`.d.mts` for ESM and `.cjs`/`.d.cts` for CJS.
- All 5 vitest.config.ts files use `defineProject({ test: { name, include } })` (Pattern 10) — naming is the project filter key; live tests are excluded by NOT listing `vitest.live.config.ts` in the root config (two-config-file pattern, not CLI negation per Pitfall 4).
- Both GitHub workflows use `pnpm/action-setup@v6` before `actions/setup-node@v6` with `cache: 'pnpm'` (Pattern 13/14 + C3) — NOT corepack.
- Inter-package dependencies always use `workspace:*` protocol (D1-04); fixed-versioning + `bumpVersionsWithWorkspaceProtocolOnly` keeps them synchronized on publish.

### File Created
`/home/maurice/Projects/gherrink-designspec/.planning/phases/01-repo-scaffolding/01-PATTERNS.md`

### Ready for Planning
Pattern mapping complete. Every target file has either (a) a copy-paste-ready snippet in RESEARCH.md, (b) an external canonical source the planner cites verbatim, or (c) a concrete excerpt provided directly above. The planner does not have to re-research syntax for any Phase 1 file. The 7 contradictions (C1–C7) and 9 assumptions (A1–A9) flagged in RESEARCH.md are surfaced inline at every relevant pattern so the planner can attach plan-review annotations.
