---
parent_quick_id: 260511-mlv
type: followup
status: open
filed: 2026-05-11
suggested_slug: test-rebuild-workspace-deps
---

# Follow-up — test script does not rebuild workspace deps

## TL;DR

Running `pnpm --filter designspec test` (or `pnpm test` at the root) does not rebuild the workspace dependency packages' `dist/` before vitest starts. The CLI's e2e tests load `@designspec/{core,figma,mdx,style-dictionary}` through symlinked `node_modules` pointing at each package's `dist/`. If any dep's `dist/` is stale relative to its `src/`, the e2e tests run against pre-change emitter behavior and silently fail in ways that look like real regressions.

## How it surfaced

During quick task 260511-mlv, the post-merge test run showed 5 failing e2e tests:

- `e2e: init && pull happy path (criterion #1) > init writes 3 files, then pull (...) produces ≥3 component MDX + non-empty SD source` → expected ≥3 MDX, got 0
- `e2e: determinism (criterion #2) > two consecutive pulls produce byte-identical files` → ENOENT on `.designspec/tokens/source`
- `e2e: localized diff (criterion #3) > changing one component → only that component appears in components.modified` → ENOENT on `.designspec/specs/button.mdx`
- `e2e: removal flow (criterion #4) > removing one component → MDX file deleted AND component listed in components.removed` → `expected [] to include 'card.mdx'`
- `e2e: partial failure > sD config missing → exit 7, MDX still produced, manifest still written with issues` → `expected [] to include 'button.mdx'`

I initially assumed these were caused by quick-260511-lr3 (the `.designspec/` unified-root layout change) because the symptoms matched the old `<outDir>/<file>.mdx` layout. Confirmed they reproduce at the pre-mlv commit (`7ecf74a`) too — so they aren't caused by this quick task, but they ARE downstream of lr3.

## Root cause

The CLI package's test entry resolves workspace deps through built `dist/` files (jiti walks up from the tmpProject's `node_modules/@designspec/{pkg}` symlink and lands on `packages/<pkg>/dist/index.mjs`). The lr3 commit changed:

- `packages/mdx/src/writer/write.ts:50` — file path is now `<outDir>/specs/<name>.mdx` (was `<outDir>/<name>.mdx`).
- `packages/style-dictionary/src/emitter.ts` — default `sourceDir` is now `<outDir>/tokens/source/`.

After merging, the `packages/mdx/dist/` and `packages/style-dictionary/dist/` files were not rebuilt automatically. The tests still produced files under the old paths (`<outDir>/<file>.mdx` and `<outDir>/<collection>/<mode>.json`), which is exactly what the failure output shows.

Reproducer:

```bash
# 1. Stale dist (mdx + sd not rebuilt since lr3 took effect)
pnpm --filter designspec test
# → 5 failing e2e tests

# 2. Recursive build, then test
pnpm -r build
pnpm --filter designspec test
# → 227/227 pass
```

A standalone repro script (`/tmp/repro-mlv.mjs` during diagnosis) confirmed the dist-staleness theory: same flow against a stale dist wrote tokens to `.designspec/color/Light.json` (old SD path) and produced NO MDX files; after `pnpm -r build`, same flow wrote tokens to `.designspec/tokens/source/color/Light.json` and 3 MDX files to `.designspec/specs/`.

## Why this is a papercut, not a regression

- The lr3 code change is correct and works under `pnpm -r build`.
- The e2e tests are testing the correct behavior.
- The seam is the build orchestration: `pnpm --filter designspec test` runs `vitest run` directly without ensuring the workspace dependency packages' `dist/` is fresh.
- Pre-commit hooks DO run `pnpm -r typecheck`, so type drift is caught, but typecheck doesn't rebuild — so this gap is invisible at commit time.
- Any structural change in `packages/{core,figma,mdx,style-dictionary}/src/**` that affects emitter behavior can produce the same false-regression pattern in CLI e2e tests until someone runs `pnpm -r build`.

## Suggested fix

Pick one (in increasing order of safety):

1. **Lightest** — Change `packages/cli/package.json`'s `test` script to chain a recursive build first:
   ```json
   "test": "pnpm -w build && vitest run"
   ```
   Cost: every `pnpm --filter designspec test` invocation now waits for tsup builds across 5 packages (~15-25s cold, <2s warm if dist is fresh). Acceptable; tsup is fast.

2. **Targeted** — Add a `pretest` hook on the CLI package that only rebuilds its workspace dependencies:
   ```json
   "pretest": "pnpm --filter '@designspec/core' --filter '@designspec/figma' --filter '@designspec/mdx' --filter '@designspec/style-dictionary' build"
   ```
   Cost: same as above, slightly more verbose. No measurable speed difference.

3. **Root-level** — Change the root `test` script to chain build:
   ```json
   "test": "pnpm -r build && vitest run"
   ```
   Catches the same gap for the root-level `pnpm test` invocation (which devs and CI both use).

4. **Both** — Apply options 2 (CLI pretest) AND 3 (root test) so both invocation paths are safe. Probably the right answer — the cost is one-time build overhead, the safety is "you can never silently test against stale dist".

5. **Maximally safe** — vitest globalSetup that asserts each workspace package's `dist/` newest mtime is ≥ its `src/` newest mtime, and refuses to start otherwise. Surfaces the staleness as a clear error instead of confusing test failures. More infra; less subtle.

Recommended: option 4 (CLI `pretest` + root `test` both chain `pnpm -r build`). The watch path (`vitest`, not `vitest run`) is dev-only and tolerates the staleness pattern; only the `run` path needs the guard.

## Verification plan

A future `/gsd-quick test-rebuild-workspace-deps` task should:

1. Apply the chosen fix (likely option 4).
2. Confirm `pnpm --filter designspec test` from a fresh clone (`pnpm install` only, no build) produces 227/227 passing tests.
3. Confirm `pnpm test` at the root from the same fresh state also produces 227/227 passing tests.
4. Time the cold and warm test invocations; document any regression > 5s in the SUMMARY.
5. Consider whether the same gap affects the other packages' test suites — the CLI is the one that crosses the workspace-dep boundary via tmpProject symlinks, but the `style-dictionary` and `mdx` test suites import their own code directly from `src/`, so they're unaffected.

## Out of scope

- Investigating whether vitest has a "rebuild deps before run" hook (vitest's transform mode handles TS-from-source but not workspace `dist/` resolution through symlinks).
- Switching the CLI tests to import workspace deps from `src/` (would invalidate the build/publish contract; the e2e tests EXIST to exercise the published surface).
- CI changes — assumed the CI pipeline already runs `pnpm -r build` before tests (worth confirming).
