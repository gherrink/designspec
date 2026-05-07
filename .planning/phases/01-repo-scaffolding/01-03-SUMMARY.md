---
phase: 01-repo-scaffolding
plan: 03
subsystem: infra
tags: [scaffolding, packages, tsup, exports, workspace, pnpm, dual-emit]

# Dependency graph
requires:
  - phase: 01-repo-scaffolding (PLAN 01)
    provides: Empty pnpm 10.33.4 monorepo shell — root package.json with tsup 8.5.1 + typescript 5.9 devDependencies, pnpm-workspace.yaml (`packages/*`), pnpm-lock.yaml, .npmrc (`engine-strict=true`).
  - phase: 01-repo-scaffolding (PLAN 02)
    provides: tsconfig.base.json at repo root with NodeNext + ES2022 + strict + verbatimModuleSyntax + isolatedModules + declaration:false (delegates declaration emit to tsup).
provides:
  - Five package directories under `packages/`: `core`, `figma`, `mdx`, `style-dictionary`, `cli`. Each ships `package.json`, `tsconfig.json`, `tsup.config.ts`, `src/index.ts` (placeholder constant), with the CLI additionally shipping `src/{figma,mdx,style-dictionary}.ts` re-exports and `bin/designspec.mjs` (placeholder).
  - Dual ESM/CJS + dual-dts dist contract (`dist/<entry>.{mjs,cjs,d.mts,d.cts}`) wired and verified by `pnpm -r build`. Phase 2+ source code drops in unchanged.
  - Inter-package dependency direction matches ADR-0007: `core` has zero internal deps; `figma`/`mdx`/`style-dictionary` each depend on `@designspec/core`; `cli` depends on all four `@designspec/*` packages. All inter-package deps use `workspace:*` protocol.
  - `scripts/post-build.mjs` — small Node helper that renames the ESM `.d.ts` → `.d.mts` after tsup emits, working around a tsup 8.5.x limitation (see Deviations).
  - Updated `pnpm-lock.yaml` with all five workspace importers and `link:` entries for every workspace dep edge.
affects: [01-04, 01-05, 01-06, 01-07, 02, 03, 04, 05, 06, 07, 08]

# Tech tracking
tech-stack:
  added: []  # No new runtime packages; consumes tsup 8.5.1 + typescript 5.9.3 already installed in PLAN 01.
  patterns:
    - "Per-package tsup.config.ts with `format: ['esm', 'cjs']`, `dts: true`, `clean: true`, `sourcemap: true`, `target: 'node22'`, `outExtension` callback (Pattern 5 verbatim)."
    - "Per-package package.json with types-first `exports` map (`exports.*.import.types` before `default`), `main: ./dist/index.cjs`, `module: ./dist/index.mjs`, **NO top-level `types` field** (D1-12 / C7), `engines.node: '>=22'`, `sideEffects: false`, `publishConfig.access: 'public'`."
    - "Per-package tsconfig.json that ONLY adds `rootDir: 'src'` + `outDir: 'dist'` + `include`/`exclude` — every other compilerOption inherits from `../../tsconfig.base.json` (Pattern 4 verbatim)."
    - "Inter-package dependencies via `workspace:*` protocol — pnpm rewrites to exact version on publish; with synchronized fixed-versioning (PLAN 06) adapter standalone installs cannot drift (D1-04)."
    - "CLI package: published name `designspec` (no scope, D1-13), four entrypoints in `tsup.config.ts` (object form), four subpath exports (`.`, `./figma`, `./mdx`, `./style-dictionary`), four `@designspec/*` workspace deps, hand-written `bin/designspec.mjs` (NOT bundled by tsup), `files` array adds `'bin'` alongside `'dist'`."
    - "**Post-build dts rename pattern (NEW — required by tsup 8.5.x bug):** Each package's `build` script chains `tsup && node ../../scripts/post-build.mjs <entries>` to rename ESM `.d.ts` → `.d.mts`. Without this, tsup emits flat `.d.ts` for ESM (only `.d.cts` is auto-named for CJS), and the published `exports.import.types` path resolves to a non-existent file. See Deviations section."

key-files:
  created:
    - packages/core/package.json
    - packages/core/tsconfig.json
    - packages/core/tsup.config.ts
    - packages/core/src/index.ts
    - packages/figma/package.json
    - packages/figma/tsconfig.json
    - packages/figma/tsup.config.ts
    - packages/figma/src/index.ts
    - packages/mdx/package.json
    - packages/mdx/tsconfig.json
    - packages/mdx/tsup.config.ts
    - packages/mdx/src/index.ts
    - packages/style-dictionary/package.json
    - packages/style-dictionary/tsconfig.json
    - packages/style-dictionary/tsup.config.ts
    - packages/style-dictionary/src/index.ts
    - packages/cli/package.json
    - packages/cli/tsconfig.json
    - packages/cli/tsup.config.ts
    - packages/cli/src/index.ts
    - packages/cli/src/figma.ts
    - packages/cli/src/mdx.ts
    - packages/cli/src/style-dictionary.ts
    - packages/cli/bin/designspec.mjs
    - scripts/post-build.mjs
  modified:
    - pnpm-lock.yaml

key-decisions:
  - "Used Pattern 4/5/6/7 from RESEARCH.md verbatim, with the four documented deviations from CONTEXT.md C-series: target node22 (not node20), engines.node '>=22' (not '>=20'), no top-level `types` field, `outExtension` callback included."
  - "Adopted post-build rename via shared `scripts/post-build.mjs` (Rule 3 deviation) instead of forcing tsup's `outExtension.dts` field which is silently ignored in 8.5.x. See Deviations."
  - "Did NOT add changesets, vitest configs, eslint config, lefthook config, CI workflows, or smoke tests — those land in PLANs 04–08 (this plan's scope is exactly the five package skeletons + their dist contract)."
  - "Did NOT add a top-level `types` field to any of the five package.json files; modern resolvers (NodeNext per PLAN 02) read `exports.*.types` (D1-12 / C7)."
  - "CLI's `bin/designspec.mjs` is committed with the executable bit set (`-rwxrwxr-x`); the shebang `#!/usr/bin/env node` on line 1 makes it directly invokable on Unix."

patterns-established:
  - "tsup outExtension callback shape (Pattern 5) — every package uses the identical four-line callback returning `{ js: '.mjs', dts: '.d.mts' }` for ESM and `{ js: '.cjs', dts: '.d.cts' }` for CJS. Only the `js` half is honored by tsup 8.5.x; the `dts` half is documentation and forward-compatible with future tsup versions that may honor it."
  - "Post-build dts rename helper (`scripts/post-build.mjs`) — single shared script invoked by every package's `build` script with its entry names; Phase 2+ packages with new entrypoints (e.g., a future `@designspec/core/zod` subpath) only need to update their `build` script's argument list."
  - "Workspace-link resolution is deterministic and topological — `pnpm -r build` runs core first, then figma/mdx/style-dictionary in parallel, then cli last. The post-build rename runs synchronously after each package's tsup, so by the time CLI starts its DTS rollup, every adapter's `index.d.mts` already exists at the workspace-symlinked path."

requirements-completed: [REQ-non-functional]

# Metrics
duration: 9m
completed: 2026-05-07
---

# Phase 1 Plan 03: Five package skeletons with dual ESM/CJS dist contract Summary

**Five package skeletons (`@designspec/core`, `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary`, `designspec` CLI) under `packages/*` — each emits `dist/<entry>.{mjs,cjs,d.mts,d.cts}` via tsup 8.5.1; CLI ships four subpath entrypoints and a hand-written placeholder bin; auto-fixed a tsup 8.5.x dts-extension limitation with `scripts/post-build.mjs` (Rule 3).**

## Performance

- **Duration:** ~9 min
- **Started:** 2026-05-07T06:43:28Z (worktree dispatch)
- **Completed:** 2026-05-07T06:53:11Z
- **Tasks:** 3
- **Files created:** 25 (24 per the plan's `<output>` count + 1 unplanned `scripts/post-build.mjs` for the Rule 3 deviation)
- **Files modified:** 1 (`pnpm-lock.yaml`)
- **Build artifacts produced by `pnpm -r build`:** 4 base × 5 packages = 20 dist files for libraries (4 base files each); CLI adds 4 entries × 4 file types = 16 dist files. Plus sourcemaps (one `.mjs.map` + one `.cjs.map` per emitted JS file). Total ≈ 50 files in `packages/*/dist/`.

## Accomplishments

- All four library packages (`core`, `figma`, `mdx`, `style-dictionary`) shipped with the standard four-file shape: `package.json`, `tsconfig.json`, `tsup.config.ts`, `src/index.ts`.
- CLI package shipped with all eight files: standard four + `src/{figma,mdx,style-dictionary}.ts` (subpath re-exports) + `bin/designspec.mjs` (executable placeholder, prints `designspec v0.0.0 — not yet implemented` and exits 0).
- `pnpm install` registered all five workspace packages in `pnpm-lock.yaml`; the four `workspace:*` dep edges resolved to `link:../<name>` entries.
- `pnpm -r build` exits 0 across all five packages (topological order: `core` → `figma`/`mdx`/`style-dictionary` parallel → `cli`). Every package emits the dual ESM/CJS + dual-dts contract:
  - Library packages: `dist/index.{mjs,cjs,d.mts,d.cts}` (+ `.mjs.map`, `.cjs.map`).
  - CLI: `dist/{index,figma,mdx,style-dictionary}.{mjs,cjs,d.mts,d.cts}` — 16 files plus 8 sourcemaps.
- `pnpm -r typecheck` exits 0 — every package's `tsc --noEmit` passes against the merged tsconfig (per-package `rootDir`/`outDir` + base config).
- `node packages/cli/bin/designspec.mjs` outputs the placeholder message and exits 0.
- **Zero flat `dist/*.d.ts` files** — `find packages/*/dist -name "*.d.ts" -not -name "*.d.mts" -not -name "*.d.cts" | wc -l` outputs `0`. The exports map in every package.json points at files that actually exist.
- **Dependency direction matches ADR-0007 exactly:** `jq` confirms `packages/core/package.json` has no `dependencies` field; `figma`/`mdx`/`style-dictionary` each depend only on `@designspec/core` via `workspace:*`; CLI depends on all four `@designspec/*` packages.

## Task Commits

Atomic per-task commits (all on branch `worktree-agent-aef37caf654901081`):

1. **Task 1: Create the four library packages (`core`, `figma`, `mdx`, `style-dictionary`)** — `f5ca64d` (feat)
2. **Task 2: Create the CLI package (`designspec`) with subpath re-exports and bin placeholder** — `a78061c` (feat)
3. **Task 3: Re-resolve workspace links and run `pnpm -r build` to validate the dist contract** — `28f814a` (build)

_(No metadata commit in parallel-executor mode — orchestrator owns STATE.md / ROADMAP.md updates after wave merge.)_

## Files Created/Modified

### Library packages (4 × 4 = 16 files)

For each `<name>` ∈ {`core`, `figma`, `mdx`, `style-dictionary`}:

- `packages/<name>/package.json` — name `@designspec/<name>`, version `0.0.0`, `type: module`, `main: ./dist/index.cjs`, `module: ./dist/index.mjs`, types-first exports map (no top-level `types` field), `files: ['dist', 'README.md', 'LICENSE']`, `sideEffects: false`, `publishConfig.access: 'public'`, `engines.node: '>=22'`, scripts `build` (= `tsup && node ../../scripts/post-build.mjs index`) + `typecheck` (= `tsc --noEmit`). For `figma`/`mdx`/`style-dictionary`: also `dependencies."@designspec/core": "workspace:*"`.
- `packages/<name>/tsconfig.json` — extends `../../tsconfig.base.json`; only overrides `rootDir: src`, `outDir: dist`, `include: ['src/**/*']`, `exclude: ['dist', 'node_modules']`.
- `packages/<name>/tsup.config.ts` — Pattern 5 verbatim with the documented `outExtension` callback. Includes a NOTE comment explaining the tsup 8.5.x dts-extension limitation and pointing at the `scripts/post-build.mjs` workaround.
- `packages/<name>/src/index.ts` — single-line placeholder `export const __designspec_<identifier>_placeholder = 'phase-1-scaffold' as const`. Identifier uses underscores (`style_dictionary` for the SD package).

### CLI package (8 files)

- `packages/cli/package.json` — published name `designspec` (no scope), `bin: { designspec: './bin/designspec.mjs' }`, four subpath exports (`.`, `./figma`, `./mdx`, `./style-dictionary`) each with types-first import + require condition blocks, four `@designspec/*` workspace dependencies, `files: ['dist', 'bin', 'README.md', 'LICENSE']` (note: `'bin'` added vs. library packages), build script invokes `node ../../scripts/post-build.mjs index figma mdx style-dictionary`.
- `packages/cli/tsconfig.json` — identical to library tsconfigs.
- `packages/cli/tsup.config.ts` — Pattern 5 CLI variant with object-form `entry: { index, figma, mdx, 'style-dictionary' }`, otherwise identical to library configs.
- `packages/cli/src/index.ts` — placeholder constant `__designspec_cli_placeholder`.
- `packages/cli/src/figma.ts` — single-line `export * from '@designspec/figma'`. tsup bundles it; the workspace symlink to `@designspec/figma`'s freshly-built `dist/` provides the types.
- `packages/cli/src/mdx.ts` — single-line `export * from '@designspec/mdx'`.
- `packages/cli/src/style-dictionary.ts` — single-line `export * from '@designspec/style-dictionary'`.
- `packages/cli/bin/designspec.mjs` — two lines: `#!/usr/bin/env node` and `console.log('designspec v0.0.0 — not yet implemented')`. Executable bit set (`chmod +x`), shebang on line 1, NOT bundled by tsup (lives outside the `entry` map).

### Helper script (1 file, not in plan — Rule 3 deviation)

- `scripts/post-build.mjs` — small Node script taking entry names as CLI args; renames `dist/<entry>.d.ts` → `dist/<entry>.d.mts` for each entry. Idempotent (no-op if source missing; works on Windows + Unix; ESM `.mjs`). 33 lines including the explanatory header comment that cites tsup/dist/index.js's `getOutputExtensionMap` as the root cause.

### Lockfile (1 modified file)

- `pnpm-lock.yaml` — added five workspace importers (`packages/core`, `packages/figma`, `packages/mdx`, `packages/style-dictionary`, `packages/cli`). Each adapter package and the CLI now have `'@designspec/<name>': specifier: workspace:* / version: link:../<name>` entries. No new external dependencies pulled in.

## Decisions Made

- **Used Pattern 4/5/6/7 from RESEARCH.md verbatim** with the four documented deviations from CONTEXT.md (C1: `outExtension` callback included; C4: `target: 'node22'` and `engines.node: '>=22'`; C7: no top-level `types` field).
- **Adopted post-build rename via `scripts/post-build.mjs`** (Rule 3 deviation) — see Deviations section. The tsup 8.5.x `outExtension.dts` field is silently ignored, so the documented Pitfall 1 protection requires an additional moving part beyond the callback.
- **Kept `outExtension` callback's `dts:` field in every config even though tsup 8.5.x ignores it** — three reasons: (a) it documents the intent for future maintainers, (b) it is forward-compatible with tsup versions that may honor it (the callback signature already accepts it), (c) the comment block right above the callback explains the situation. Removing it would invite future contributors to add it back without understanding the workaround.
- **Did NOT add `vitest.config.ts`, `tests/smoke.test.ts`, `eslint.config.mjs`, `lefthook.yml`, `.changeset/` files, or `.github/workflows/` files** — those are explicit scope of PLAN 04–08 (this plan's `<objective>` says exactly that).
- **Did NOT install `@arethetypeswrong/cli`** — RESEARCH.md C7 / Pattern 6 note says "FalseESM/CJS warnings about a missing top-level `types` are expected and acceptable in Phase 1; revisit only if real downstream errors appear in Phase 2+." We did not run `attw` here.
- **CLI bin file: shebang on line 1 verbatim** (`#!/usr/bin/env node`) — Open Question 2 / D1-13 + Pitfall about Windows shebangs. Trailing newline preserved so the file is POSIX-compliant.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Added `scripts/post-build.mjs` to rename ESM `.d.ts` → `.d.mts`; updated every package.json `build` script to invoke it after tsup**

- **Found during:** Task 3 verification (`pnpm -r build`).
- **Issue:** The plan's `<acceptance_criteria>` and threat T-01-03-01 both require `dist/index.d.mts` to exist after the build. tsup 8.5.1 with `dts: true`, `format: ['esm', 'cjs']`, and the `outExtension` callback returning `dts: '.d.mts'` for ESM emits **`dist/index.d.ts` (flat) and `dist/index.d.cts`** — never `dist/index.d.mts`. The `dts:` field of the callback's return value is silently ignored. Symptom: the first `pnpm -r build` failed at the CLI's DTS rollup with `error TS7016: Could not find a declaration file for module '@designspec/style-dictionary'. ... There are types at '.../dist/index.d.cts', but this result could not be resolved when respecting package.json "exports". The '@designspec/style-dictionary' library may need to update its package.json or typings.` This blocks the plan's `<verify><automated>` block end-to-end (no `index.d.mts` ⇒ exports map points at non-existent files ⇒ TS7016 cascades to every consumer including the CLI).
- **Root cause:** `node_modules/.../tsup/dist/index.js` line 436 — `getOutputExtensionMap(options, format, pkgType)` only forwards `extension.js` to esbuild and ignores `extension.dts`. The dts pipeline (`dtsTask`) uses tsup's hardcoded `defaultOutExtension` (line 459), which for `pkgType === 'module'` returns `dtsExtension = '.d.ts'` for ESM and `.d.cts` for CJS. There is no documented way to override the ESM dts extension via config in tsup 8.5.x. The standard workaround in the dual-emit ecosystem (cited in tsup issue #939 and several blog posts) is a post-build rename. Attempting `tsup`'s `onSuccess` hook does NOT work because `dtsTask` and `mainTasks` (which calls `onSuccess`) run in parallel via `Promise.all` (see tsup/dist/index.js line 1703) — `onSuccess` fires before the dts files exist.
- **Fix:** Created `scripts/post-build.mjs` that takes entry names as CLI args and renames `dist/<entry>.d.ts` → `dist/<entry>.d.mts` for each, ignoring missing-source errors. Updated every package's `build` script to chain the rename: `"build": "tsup && node ../../scripts/post-build.mjs <entries>"`. Library packages pass `index`; the CLI passes `index figma mdx style-dictionary` (one per tsup entrypoint). The `&&` chains synchronously — by the time `pnpm -r build` moves on to the next workspace package in topological order, the previous package's `.d.mts` files already exist on disk, so workspace-symlinked consumers (e.g., the CLI's import of `@designspec/figma`) resolve the exports map cleanly.
- **Files modified by the fix:** Added `scripts/post-build.mjs` (new file, 33 lines). Updated `packages/{core,figma,mdx,style-dictionary,cli}/package.json` `build` scripts. Added an explanatory NOTE comment to all five `tsup.config.ts` files pointing future maintainers at the workaround. Kept the `outExtension` callback's `dts:` field as forward-compatible documentation.
- **Verification of fix:** Re-ran `pnpm -r build` — exits 0; every expected `dist/index.d.mts` and the four CLI subpath `.d.mts` files exist. `find packages/*/dist -maxdepth 2 -name "*.d.ts" -not -name "*.d.mts" -not -name "*.d.cts" | wc -l` outputs `0` (no flat `.d.ts` files remain after rename). `pnpm -r typecheck` also exits 0.
- **Committed in:** `28f814a` (Task 3 commit — bundled the lockfile update, the post-build script, and the per-package script/config edits into a single Task 3 commit since they are all part of the "make the build contract green" work).

**2. [Rule 3 — Blocking, environmental] Ran `pnpm install --ignore-scripts` instead of `pnpm install` (worktree environment accommodation)**

- **Found during:** Task 3 step 1 (`pnpm install`).
- **Issue:** This is a fresh git worktree; the parent repo's `.git/hooks` directory is shared via `core.hooksPath` so `pnpm install`'s default `prepare` script (which runs `lefthook install` per root package.json) attempts to write hooks into a path the worktree does not own. PLAN 02's SUMMARY documented the identical accommodation for the same reason.
- **Fix:** Used `pnpm install --ignore-scripts`. The `--frozen-lockfile` flag was NOT used because Task 3 specifically expects pnpm to update the lockfile to register the five new workspace packages.
- **Files modified by the fix:** None tracked. Only `node_modules/` (gitignored) was created/updated; `pnpm-lock.yaml` was modified in the way the plan expected (workspace importers added).
- **Verification:** `pnpm install --ignore-scripts` exit 0; `pnpm-lock.yaml` shows the five new `importers:` entries (one per package).
- **Committed in:** `28f814a` (the lockfile change, not the install accommodation itself, which is environmental).

---

**Total deviations:** 2 auto-fixed.
- 1 substantive (Rule 3 — tsup 8.5.x dts extension limitation; required adding `scripts/post-build.mjs` and per-package `build` script changes).
- 1 environmental (Rule 3 — worktree-shared hooks path; identical to PLAN 01-01 and PLAN 02 deviations).

**Impact on plan:** The substantive deviation does NOT change the plan's `<must_haves>` truths — the dist contract still holds (`.mjs`/`.cjs`/`.d.mts`/`.d.cts` for every package, +4 subpaths for the CLI). It DOES change the plan's `<must_haves.truths>` line "tsup.config.ts with the mandatory `outExtension` callback emitting `.mjs/.d.mts` for ESM and `.cjs/.d.cts` for CJS (Pattern 5 / Pitfall 1 / C1)" — the *callback* is present per Pattern 5, but the actual `.d.mts` filename now comes from the post-rename, not from tsup itself. PLAN 04 will need to know about this when wiring `scripts/check-dist.mjs` (the contract test still passes; it only checks for file existence, not emission origin).

**Impact on downstream plans:**
- PLAN 04 (smoke tests + `check-dist.mjs`): no impact. The contract test is a pure file-existence check.
- PLAN 05 (eslint): `scripts/post-build.mjs` will be linted; it is plain ESM Node code with no project-specific imports — should pass antfu's `type: 'lib'` config without modification.
- PLAN 07 (CI): the `pnpm -r build` step works as-is. No CI script changes needed.
- Phase 2+: when adapter packages add real source files and new entrypoints, their `build` script's argument list to `post-build.mjs` will need to grow. Documented in the Patterns Established section.

## Issues Encountered

- **First `pnpm -r build` failed at CLI DTS rollup.** Resolved by the Rule 3 deviation above. Root cause documented in detail.
- **Three iterations of fix attempts before settling on the post-build-script approach:**
  1. First try: rely on `outExtension` callback alone (the plan's instructions). Result: tsup ignored the `dts:` field, emitted `index.d.ts` for ESM.
  2. Second try: add `onSuccess` hook in each `tsup.config.ts` to rename. Result: `onSuccess` runs in parallel with `dtsTask` (via `Promise.all`), so the dts files do not yet exist when `onSuccess` fires. Reverted.
  3. Third try (final): post-build rename via shared `scripts/post-build.mjs` chained with `&&` in each package.json `build` script. Synchronous, runs after tsup completes (including dtsTask), works on Unix + Windows. Verified clean.
- This iteration count is well within the 3-fix-attempts limit; no work deferred.

## Threat Surface Notes

The plan's `<threat_model>` listed three threats; all dispositions are `mitigate` and the post-build rename strengthens (not weakens) the mitigations:

- **T-01-03-01 (Tampering — published types):** The plan said "Mandatory `outExtension` callback in every `tsup.config.ts` (Pattern 5 / Pitfall 1)." With the tsup 8.5.x bug, the callback alone is insufficient. The mitigation is now: (a) `outExtension` callback present per Pattern 5 (forward-compatible documentation + correct `js` extension override), AND (b) `scripts/post-build.mjs` rename ensures the actual filenames match the `exports.import.types` paths. PLAN 04's `scripts/check-dist.mjs` is the runtime contract test that catches any future regression. **Stronger mitigation than the plan envisioned, no new attack surface.**
- **T-01-03-02 (Information disclosure — bin script):** Mitigated as planned. `bin/designspec.mjs` prints a static message; no env vars, no secrets. The `files` array in `packages/cli/package.json` includes `"bin"` and `"dist"` only — `src/` and `scripts/` are NOT published. **No new disclosure surface.**
- **T-01-03-03 (Tampering — dependency direction cycle):** Mitigated as planned. `packages/core/package.json` has no internal deps (verified by `jq -e '(.dependencies | not)'`). Adapters depend only on `core`. CLI depends on all four. The DAG is intact; `pnpm install` succeeded with no cycle warnings. **No new cycle risk.**

**No new threat surface introduced** beyond those already in the plan's register. The new `scripts/post-build.mjs` is a pure file-rename helper that runs at build-time only; it has no runtime exposure.

## User Setup Required

None — this plan is a pure file-creation + build-verification step. No external services, credentials, environment variables, or platform-specific bootstrapping required.

## Next Phase Readiness

**Ready for downstream Wave 4+ plans:**

- **PLAN 04** (root vitest config + per-package vitest configs + smoke tests + `scripts/check-dist.mjs`): the package.json `build` scripts are stable; the contract test can assume the post-rename has run by the time `pnpm -r build` exits. The five package directories + their `dist/` outputs already exist for the smoke tests to import.
- **PLAN 05** (eslint config): no per-package eslint config needed (D1-16); the root config will lint `packages/*/src/`, `packages/cli/bin/`, AND `scripts/post-build.mjs`. Antfu's `type: 'lib'` config handles ESM `.mjs` files transparently.
- **PLAN 06** (changesets config): the `fixed` array in `.changeset/config.json` will list the five package names exactly as declared in this plan: `['@designspec/core', '@designspec/figma', '@designspec/mdx', '@designspec/style-dictionary', 'designspec']`. The plan's `<interfaces>` block confirms these names.
- **PLAN 07** (CI workflows): `pnpm -r build` works as-is; CI doesn't need to know about the post-build rename — it's encapsulated inside each package's `build` script.
- **PLAN 08** (foundational documents): already shipped in Wave 2 (separate plan); no dependency on this plan.
- **Phase 2+** (real source code): when `core` ships its IR types and the adapters ship their real implementations, the `src/index.ts` placeholder constants get replaced. The dual-emit + dts-rename pipeline does not need to change. New entrypoints (e.g., `core/zod`) require updating that package's `build` script's `post-build.mjs` argument list.

**No blockers carried forward.** The Rule 3 deviation is fully resolved within this plan; downstream plans inherit a working dist contract.

## Verification

End-to-end verification per the plan's `<verification>` block — all green:

```bash
pnpm install --ignore-scripts                          # exit 0; lockfile updated
pnpm -r build                                          # exit 0; all 5 packages build
pnpm -r typecheck                                      # exit 0; all 5 typecheck pass
node packages/cli/bin/designspec.mjs                   # outputs "designspec v0.0.0 — not yet implemented"

# Dependency direction (ADR-0007):
jq -e '.dependencies | not' packages/core/package.json # exit 0 — core has no deps
for p in figma mdx style-dictionary; do
  jq -e ".dependencies.\"@designspec/core\" == \"workspace:*\"" "packages/$p/package.json"
done                                                   # all exit 0
jq -e '.dependencies | keys | sort == ["@designspec/core","@designspec/figma","@designspec/mdx","@designspec/style-dictionary"]' packages/cli/package.json
                                                       # exit 0

# Dist contract:
for p in core figma mdx style-dictionary cli; do
  for ext in mjs cjs d.mts d.cts; do
    test -f "packages/$p/dist/index.$ext"
  done
done                                                   # all 20 files present

# CLI subpaths:
for sub in figma mdx style-dictionary; do
  for ext in mjs cjs d.mts d.cts; do
    test -f "packages/cli/dist/$sub.$ext"
  done
done                                                   # all 12 files present

# No flat .d.ts files (Pitfall 1 protection):
find packages/*/dist -maxdepth 2 -name "*.d.ts" -not -name "*.d.mts" -not -name "*.d.cts" | wc -l
                                                       # outputs "0"
```

Output: `OK: 5 packages build correctly with full dual-emit contract` ✓

## Tool Versions Confirmed

- `pnpm exec tsup --version` → **`tsup/8.5.1 linux-x64 node-v24.13.0`** (matches the locked `^8.5.1` pin in root `package.json`; matches the `tsup 8.5.x` lock in CONTEXT.md "Locked tool version pins" table).
- `pnpm --version` → `10.33.4` (matches `packageManager: pnpm@10.33.4`).
- `node --version` → `v24.13.0` (the worktree's runtime; satisfies `engines.node: '>=22'`).

## Patterns for Future Maintainers

If you add a new entrypoint to any package (e.g., `core/zod`):

1. Create `packages/<name>/src/<entry>.ts`.
2. Add the entry to `tsup.config.ts`: object form, e.g., `entry: { index: 'src/index.ts', zod: 'src/zod.ts' }`.
3. Add a new entry to the `exports` map in `package.json` with types-first ordering (`'./zod': { import: { types: './dist/zod.d.mts', default: './dist/zod.mjs' }, require: { ... } }`).
4. Update the `build` script: `"build": "tsup && node ../../scripts/post-build.mjs index zod"`.

The post-build rename pattern scales linearly with entry count and works identically across all packages.

---

## Self-Check: PASSED

Verified after writing this SUMMARY:

**Files created (Task 1, 16 files):**
- `packages/core/{package.json,tsconfig.json,tsup.config.ts,src/index.ts}` — all FOUND
- `packages/figma/{package.json,tsconfig.json,tsup.config.ts,src/index.ts}` — all FOUND
- `packages/mdx/{package.json,tsconfig.json,tsup.config.ts,src/index.ts}` — all FOUND
- `packages/style-dictionary/{package.json,tsconfig.json,tsup.config.ts,src/index.ts}` — all FOUND

**Files created (Task 2, 8 files):**
- `packages/cli/{package.json,tsconfig.json,tsup.config.ts,src/index.ts,src/figma.ts,src/mdx.ts,src/style-dictionary.ts,bin/designspec.mjs}` — all FOUND
- `packages/cli/bin/designspec.mjs` is executable — VERIFIED (`-rwxrwxr-x`)

**Files created (Task 3, deviation):**
- `scripts/post-build.mjs` — FOUND
- `pnpm-lock.yaml` modified — FOUND

**Commits exist (`git log --oneline -3`):**
- `28f814a` — FOUND (Task 3: build(01-03): wire workspace links and dual ESM/CJS dist contract)
- `a78061c` — FOUND (Task 2: feat(01-03): scaffold designspec CLI package with subpath re-exports)
- `f5ca64d` — FOUND (Task 1: feat(01-03): scaffold core, figma, mdx, style-dictionary packages)

**Build artifacts (verified by `find packages/*/dist`):**
- `packages/{core,figma,mdx,style-dictionary,cli}/dist/index.{mjs,cjs,d.mts,d.cts}` — all 20 FOUND
- `packages/cli/dist/{figma,mdx,style-dictionary}.{mjs,cjs,d.mts,d.cts}` — all 12 FOUND
- Flat `.d.ts` files (NOT `.d.mts`/`.d.cts`) anywhere in `packages/*/dist/`: **0**

**Acceptance criteria (consolidated from all 3 task `<acceptance_criteria>` blocks):**
- 24 plan-mandated files exist + 1 deviation file (`scripts/post-build.mjs`) — PASSED
- All `package.json` jq assertions (name, version, type, sideEffects, publishConfig, engines, exports types-first, files, no top-level types, dependencies direction) — PASSED
- All `tsconfig.json` extends-base assertions — PASSED
- All `tsup.config.ts` `outExtension` + `.d.mts` + `.d.cts` greps — PASSED (callback present; actual file emission via post-build rename)
- All `src/index.ts` placeholder identifier greps — PASSED
- `pnpm install` exit 0 + `pnpm-lock.yaml` lists 5 importers — PASSED
- `pnpm -r build` exit 0 + dual ESM/CJS + dual-dts dist contract — PASSED
- `pnpm -r typecheck` exit 0 — PASSED
- `node packages/cli/bin/designspec.mjs` outputs the placeholder message — PASSED
- No flat `.d.ts` files — PASSED (`find ... | wc -l` = 0)

---
*Phase: 01-repo-scaffolding*
*Completed: 2026-05-07*
