---
quick_id: 260511-lr3
plan: 01
type: execute
wave: 1
status: complete
completed: 2026-05-11
duration: 13m
tasks_total: 3
tasks_completed: 3
files_modified:
  - packages/style-dictionary/src/emitter.ts
  - packages/style-dictionary/src/defaultSdConfig.ts
  - packages/style-dictionary/tests/emitter.test.ts
  - packages/style-dictionary/tests/defaultSdConfig.test.ts
  - packages/style-dictionary/tests/round-trip.test.ts
  - packages/mdx/src/writer/write.ts
  - packages/mdx/src/writer/cleanup.ts
  - packages/mdx/tests/writer/write.test.ts
  - packages/mdx/tests/writer/cleanup.test.ts
  - packages/mdx/tests/emitter/collision.test.ts
  - packages/mdx/tests/emitter/determinism.test.ts
  - packages/mdx/tests/emitter/dryrun.test.ts
  - packages/mdx/tests/emitter/roundtrip.test.ts
  - packages/cli/src/templates/designspec.config.template.ts
  - packages/cli/src/templates/AGENT.md.template.ts
  - packages/cli/src/manifest/buildManifest.ts
  - packages/cli/src/manifest/buildManifest.test.ts
  - packages/cli/src/commands/pull.ts
  - packages/cli/src/commands/pull.test.ts
  - packages/cli/src/commands/validate.test.ts
  - packages/cli/tests/__fixtures__/designspec.config.template.ts
  - packages/cli/tests/e2e.test.ts
  - docs/examples/designspec.config.ts
  - .changeset/quick-260511-lr3-designspec-root-layout.md
commits:
  - 432ec62  # Task 1: SD emitter + collision guard + defaultSdConfig
  - 09a1e40  # Task 2: MDX writer subdir + manifest outDir anchor + init templates
  - 3ab981f  # Task 3: changeset entry
---

# Quick Task 260511-lr3: Restructure default dir layout under `.designspec/` Summary

**Bug fixed:** `PROPOSAL-style-dictionary-outdir-clobber.md` — silent data loss where `styleDictionaryEmitter`'s `fs.rm(sourceDir, { recursive, force })` default swept every sibling emitter's output (mdx files, manifest) because `sourceDir` defaulted to `ctx.outDir`. Pre-fix smoketest reproduced the bug end-to-end (mdxEmitter wrote a 17,513-byte MDX file that survived for milliseconds before SD's `fs.rm` deleted it, all under exit 0 with no error in any layer).

## Layout shape shipped

A single `.designspec/` root replaces the three sibling trees (`./specs`, `./tokens`, `./.designspec`):

```
.designspec/
├── specs/                       # mdxEmitter (per-component .mdx)
├── tokens/
│   ├── source/**/*.json         # styleDictionaryEmitter (source tree)
│   └── dist/                    # Style Dictionary CSS output
│       ├── tokens.light.css
│       └── tokens.dark.css
├── last-pull.json               # change manifest
└── last-pull.ir.json            # IR snapshot for next pull's diff
```

`outDir` is the single config knob; each emitter owns a subtree underneath, structurally disjoint from every other.

## What changed (per task)

### Task 1 (commit 432ec62) — SD emitter structural fix

- `packages/style-dictionary/src/emitter.ts:121` — replaced `opts.sourceDir ?? ctx.outDir` with `opts.sourceDir !== undefined ? opts.sourceDir : path.join(ctx.outDir, 'tokens/source')`. The bug locus from the proposal is gone.
- Inserted a runtime collision guard BEFORE the `fs.rm` AND BEFORE the dryRun gate (so dry-run also fails loud). Throws when `sourceAbs === outAbs` OR `outAbs` is strictly INSIDE `sourceAbs`; does NOT throw on the safe new-default direction (`sourceAbs` INSIDE `outAbs`) or on disjoint siblings. Uses `(outAbs + path.sep).startsWith(sourceAbs + path.sep)` to avoid mis-flagging sibling paths (e.g. `/foo/barbar` vs `/foo/bar`).
- Error message names both `sourceDir` and `outDir` verbatim — no chopping, no relative paths — so misconfiguration is actionable without grepping source.
- `defaultSdConfig` source globs and `buildPath` now carry the `.designspec/` prefix (`.designspec/tokens/source/**/{Light,Dark}.json` and `.designspec/tokens/dist/`). SD interprets these relative to process CWD, so the explicit prefix matches the new init template's `outDir: './.designspec'`.
- Tests added: `overlap guard` describe (4 cases: equal, outDir-inside-source, safe nested, disjoint siblings) plus `outDir survives SD emit` integration test that pre-populates a sibling file in outDir and asserts it survives. All 110 SD tests pass.

### Task 2 (commit 09a1e40) — End-to-end wire-up

- `mdxEmitter` writes `<outDir>/specs/<kebab>.mdx` (was `<outDir>/<kebab>.mdx`). Cleanup scans the same `specs/` subdir, so user files at the outDir root are structurally untouched by the discriminator pass (the test now asserts this STRONGER property — files outside `specs/` cannot be reached by cleanup regardless of frontmatter).
- `buildManifest.ts` — renamed `configDir` parameter to `outDir` on all four functions (`writeManifest`, `readPreviousManifest`, `writeIr`, `readPreviousIr`); the manifest now lives at `<outDir>/last-pull.json` (no `.designspec` child segment). In the DEFAULT case (`outDir: './.designspec'`) the physical path is identical to before — existing default-config users keep finding `last-pull.json` after upgrade.
- `pull.ts` — call sites pass `config.outDir` rather than `configDir`. `configDir` itself still feeds `source.pull({ log, configDir })` because source adapters resolve sibling files (e.g. figmaSource's variables.json fallback) relative to the config location.
- Init templates: `designspec.config.template.ts` scaffolds `outDir: './.designspec'` with no per-emitter overrides — the new SD `sourceDir` default + the runtime collision guard make the explicit `sourceDir: './tokens/source'` workaround obsolete. `AGENT.md.template.ts` re-roots the three path references under `.designspec/`.
- `docs/examples/designspec.config.ts` mirrors the init template.
- Test fixtures: `__fixtures__/designspec.config.template.ts` matches the new init shape; `e2e.test.ts` path probes target `.designspec/specs/` and `.designspec/tokens/source/`; `pull.test.ts` + `validate.test.ts` manifest path assertions reflect the new `<outDir>/last-pull.json` location.

### Task 3 (commit 3ab981f) — Changeset

- `.changeset/quick-260511-lr3-designspec-root-layout.md` — minor bumps for all five packages (ADR-0007 fixed-versioning; pre-1.0 absorbs breaking changes at minor). Body covers the new layout, the SD clobber fix, and a migration path (re-scaffold via `designspec init --force` OR manual `mv ./specs ./tokens .designspec/`).

## Tests added / strengthened

- `packages/style-dictionary/tests/emitter.test.ts`:
  - `overlap guard (collision-bug fix)` — 4 cases (equal, outDir inside sourceDir, safe nested, disjoint siblings).
  - `outDir survives SD emit (no clobber)` — 1 integration test pre-populating a sibling file in outDir and asserting it survives + that SD source JSON files landed under `tokens/source/`.
- `packages/style-dictionary/tests/defaultSdConfig.test.ts`:
  - test 5/6 updated to assert `.designspec/`-prefixed source globs.
  - test 12 added — both platforms emit into `.designspec/tokens/dist/`.
- `packages/mdx/tests/writer/cleanup.test.ts`:
  - "user-parked file" test rewritten as "user files outside `specs/` are structurally untouched" — the cleanup pass now CANNOT reach files at the outDir root, regardless of frontmatter contents. The test is stronger, not weaker.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 — Bug] MDX tests at three additional sites used the pre-fix path**

- **Found during:** Task 2, after the writer/cleanup changes
- **Issue:** Plan §A enumerated `write.test.ts` and `cleanup.test.ts` for path-segment updates, but `roundtrip.test.ts`, `dryrun.test.ts`, `determinism.test.ts`, and `collision.test.ts` also read/write under tmpDir without going through `result.filePath`. After the writer's change to `<outDir>/specs/<kebab>.mdx`, every direct `path.join(tmpDir, '<n>.mdx')` reference broke. These weren't in the plan's `<files>` list but are required-for-completeness test fixes.
- **Fix:** Updated all four files to use `path.join(tmpDir, 'specs', '<n>.mdx')`; updated `determinism.test.ts:46` to translate `p1 → p2` via `path.relative(tmpDir1, p1)` so the test is layout-agnostic.
- **Files modified:** `packages/mdx/tests/emitter/{collision,determinism,dryrun,roundtrip}.test.ts`
- **Commit:** 09a1e40

**2. [Rule 1 — Bug] Manifest path assertions in `pull.test.ts` and `validate.test.ts`**

- **Found during:** Task 2 verify
- **Issue:** Plan §B enumerated `pull.ts` for the `writeManifest(configDir, …)` → `writeManifest(config.outDir, …)` callsite changes, but `pull.test.ts` directly reads/asserts manifest paths via `path.join(tmpDir, '.designspec', 'last-pull.json')`. With the new writeManifest signature (no `.designspec` child segment) and `outDir: tmpDir` in those tests, the manifest now lives at `<tmpDir>/last-pull.json`. `validate.test.ts:377` asserts NOTHING is written and used the same pre-fix path.
- **Fix:** Updated 7 path assertions in `pull.test.ts` (one via Edit, six via replace_all of the same literal); replaced the negative-existence assertion in `validate.test.ts` to use the new `<tmpDir>/last-pull.json` path.
- **Files modified:** `packages/cli/src/commands/{pull,validate}.test.ts`
- **Commit:** 09a1e40

**3. [Rule 1 — Bug] `buildManifest.test.ts` test 27 asserted the old `.designspec/`-child path**

- **Found during:** Task 2 verify
- **Issue:** Plan §B enumerated `buildManifest.ts` for the contract change but `buildManifest.test.ts:379` explicitly asserts `path.join(tmpDir, '.designspec', 'last-pull.json')` — the old contract.
- **Fix:** Rewrote test 27's assertion to `path.join(tmpDir, 'last-pull.json')` and updated the test description + inline comment to reflect the new contract. Tests 28-30 use the `filePath` returned from `writeManifest` so they're contract-agnostic and unchanged.
- **Files modified:** `packages/cli/src/manifest/buildManifest.test.ts`
- **Commit:** 09a1e40

All three deviations are Rule 1 (bug fixes) — the implementation changed contracts and the tests had to follow. None affect runtime behavior; they were strictly downstream test-path realignments.

## Breaking-change note

See `.changeset/quick-260511-lr3-designspec-root-layout.md` for the changelog entry and migration path. All five packages bump minor under ADR-0007 fixed-versioning (pre-1.0 absorbs breaking changes at the minor level). Migration: re-scaffold with `designspec init --force` (easiest) OR `mv ./specs ./tokens .designspec/` and re-run `init --force` to regenerate `style-dictionary.config.cjs` with the new `.designspec/`-prefixed source globs + buildPath.

## Verification

- `pnpm --filter @designspec/style-dictionary test` — 110/110 pass (Task 1 verify).
- `pnpm test` (from repo root) — 689/689 pass across all packages (Task 2 verify).
- `node -e "..."` changeset validator — exits 0 (Task 3 verify).
- `pnpm run build` — green, no type regressions in the manifest writer rename.
- `pnpm changeset status` — detects 5 packages bumping minor.

## Self-Check: PASSED

Files verified:
- packages/style-dictionary/src/emitter.ts: FOUND (Task 1)
- packages/style-dictionary/src/defaultSdConfig.ts: FOUND (Task 1)
- packages/mdx/src/writer/write.ts: FOUND (Task 2)
- packages/mdx/src/writer/cleanup.ts: FOUND (Task 2)
- packages/cli/src/manifest/buildManifest.ts: FOUND (Task 2)
- packages/cli/src/commands/pull.ts: FOUND (Task 2)
- packages/cli/src/templates/designspec.config.template.ts: FOUND (Task 2)
- packages/cli/src/templates/AGENT.md.template.ts: FOUND (Task 2)
- docs/examples/designspec.config.ts: FOUND (Task 2)
- .changeset/quick-260511-lr3-designspec-root-layout.md: FOUND (Task 3)

Commits verified:
- 432ec62: FOUND
- 09a1e40: FOUND
- 3ab981f: FOUND
