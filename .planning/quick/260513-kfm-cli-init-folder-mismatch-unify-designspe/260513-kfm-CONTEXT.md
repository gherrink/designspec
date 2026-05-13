---
name: quick-260513-kfm-context
description: Decisions locked for the CLI init folder unification quick task — unify designspec input/output under `.designspec/`
metadata:
  type: quick-context
---

# Quick Task 260513-kfm: Unify designspec output/input under one root - Context

**Gathered:** 2026-05-13
**Status:** Ready for planning

<domain>
## Task Boundary

`designspec init` creates `designspec/figma/` (no dot, via `DEFAULT_ARTIFACTS_DIR` in
`packages/figma/src/artifactIO.ts:81`) for Figma plugin INPUT artifacts, but the
scaffolded `designspec.config.ts` template writes pipeline OUTPUT to `.designspec/`
(with dot, via `outDir: './.designspec'` in
`packages/cli/src/templates/designspec.config.template.ts:69`).

The two coexist as sibling top-level directories in any freshly-initialized
project. The user wants ONE root holding both, so the layout is predictable
and the AGENT.md template's claim ("All designspec output lives under the
unified `./.designspec/` root") becomes literally true (today it is not —
plugin artifacts live outside it).

**In scope:**
- Renaming the plugin-artifact default location to live inside `.designspec/`
- Updating `init` to create `.designspec/figma/` (with `.gitkeep` or
  `.gitignore` entry) instead of `designspec/figma/`
- Sweeping doc examples (`docs/examples/...`), README references, test
  fixtures, source-comment paths, and the smoketest sandbox so everything
  refers to the new unified shape

**Out of scope:**
- Renaming the figma subpath (kept as `figma/` — multi-adapter future-proofing)
- Changing `outDir` (already `.designspec/` — keep as is)
- Changing `--commit-artifacts` semantics (still controls .gitkeep vs
  .gitignore for the figma/ subpath only)
- Migration tooling for users with the old `designspec/figma/` layout —
  pre-1.0 project, no released users yet
</domain>

<decisions>
## Implementation Decisions

### Unified root: `.designspec/` (with dot)
- The single root for both INPUT (plugin artifacts) and OUTPUT (specs, tokens,
  manifest) is `.designspec/` — keeps the dot prefix, matches today's `outDir`
  and the AGENT.md template wording.
- `outDir` in the scaffolded config stays `'./.designspec'`. No change there.

### Figma subpath: `<root>/figma/`
- Plugin artifacts live at `.designspec/figma/{file.json, variables.json, source.meta.json}`.
- Keep the `figma/` segment — preserves room for future source adapters
  (`.designspec/sketch/`, `.designspec/penpot/`, ...) and matches today's
  shape minus the root prefix.
- `DEFAULT_ARTIFACTS_DIR` in `packages/figma/src/artifactIO.ts:81` changes
  from `'designspec/figma'` to `'.designspec/figma'`. All consumers
  (`source.ts:170`, init's gitignore/gitkeep paths) inherit the change via
  the constant.

### Commit policy: ignore figma/ subpath only
- `--commit-artifacts no` continues to mean "don't track the input artifacts",
  but the .gitignore line becomes `.designspec/figma/` (not `designspec/figma/`).
- `--commit-artifacts yes` continues to write `.designspec/figma/.gitkeep`.
- `.designspec/specs/`, `.designspec/tokens/`, `.designspec/last-pull.json`
  remain TRACKED — they are the intended committed output described in
  AGENT.md.
- The `--commit-artifacts` CLI flag and its interactive prompt stay; only
  the on-disk paths shift by the `.designspec/` prefix.

### Scope: codebase-wide sweep
- Update the template + `DEFAULT_ARTIFACTS_DIR` + init's path joins (the
  minimum change to make new projects work), AND
- Sweep doc examples (`docs/examples/`), READMEs, test fixtures that
  hardcode `designspec/figma`, source-comment doc paths, the smoketest
  sandbox (`sandbox/smoketest/`), and any changeset notes that need
  updating. The point is internal consistency; we'd rather catch all
  references in one pass than leave stale paths in tests/docs.

### Claude's Discretion
- **Source comment updates** — the source files have extensive block comments
  referencing `designspec/figma` (e.g. `artifactIO.ts:31`, `artifactIO.ts:78`,
  `source.ts:71`, `source.ts:94`). Update the path mentions; keep the
  rationale prose intact unless the rationale itself references the dotless
  form as load-bearing.
- **Test fixture paths** — tests that build artifact paths from
  `DEFAULT_ARTIFACTS_DIR` need no change (they inherit the constant). Tests
  that hardcode `'designspec/figma'` as a literal need updating; tests that
  use `path.join(tmpDir, 'designspec', 'figma')` need updating too. Verify
  the test suite passes after the sweep.
- **Changeset entry** — write a single changeset under `.changeset/` named
  `quick-260513-kfm-unify-designspec-root.md` describing the breaking
  layout change (path: `designspec/figma/` → `.designspec/figma/`).
- **README + AGENT.md template wording** — AGENT.md template already says
  "All designspec output lives under the unified `./.designspec/` root" —
  consider adding a note that this now includes `.designspec/figma/` for
  plugin inputs as well. The exact wording is Claude's call.
- **Plugin-guidance block in init** — the `writePluginGuidanceBlock()` in
  `init.ts:472-485` prints `DEFAULT_ARTIFACTS_DISPLAY` which is derived from
  `DEFAULT_ARTIFACTS_DIR`. Changing the constant updates the displayed path
  automatically. Verify the existing tests for that block (`quick-260513-jh0`
  outputs) still pass with the new path.
</decisions>

<specifics>
## Specific Ideas

**Definition site to change** (single source of truth):
- `packages/figma/src/artifactIO.ts:81` — `DEFAULT_ARTIFACTS_DIR: string = 'designspec/figma'` → `'.designspec/figma'`

**Other definition-form references** (need explicit updates):
- `packages/cli/src/commands/init.ts:424` — `path.join(opts.cwd, 'designspec', 'figma')` (for `.gitkeep` path)
- `packages/cli/src/commands/init.ts:433` — `idempotentGitignoreAppend(opts.cwd, 'designspec/figma/')`
- `packages/cli/src/templates/AGENT.md.template.ts` — wording references `.designspec/specs/`, etc.; check whether figma path is mentioned (likely not, but verify)
- `docs/examples/designspec.config.ts` — example file referenced in template comment
- `sandbox/smoketest/` — smoketest fixtures
- `README.md`, `packages/cli/README.md`, `packages/figma-plugin/README.md` — any user-facing docs

**Tests that hardcode the path** (per grep above, all under `packages/figma/tests/` and `packages/cli/tests/`):
- `packages/figma/tests/source.test.ts:312` — `artifactsDir = path.join(tmpDir, 'designspec', 'figma')`
- `packages/figma/tests/source-meta-no-token.test.ts:55` — same pattern
- `packages/figma/tests/artifact-fileid-mismatch.test.ts:69` — same pattern
- `packages/figma/tests/artifactIO.test.ts` — likely similar
- `packages/cli/tests/commands/init.test.ts` — tests gitignore content / gitkeep presence
- `packages/cli/tests/e2e.test.ts` — end-to-end test

**Verification approach:**
1. `pnpm test` — full test suite must pass after sweep
2. `pnpm -F cli build && pnpm -F cli typecheck` — no TS errors
3. Smoke-test the init flow in a tmpdir: confirm `.designspec/figma/.gitkeep`
   appears (or `.designspec/figma/` in `.gitignore`) and that `.designspec/`
   is the single root.
</specifics>

<canonical_refs>
## Canonical References

- `packages/cli/src/templates/designspec.config.template.ts` (lines 24-30, 69) — the v0.7 (quick-260511-lr3) decision that `outDir: './.designspec'` is the unified root every emitter writes under.
- `packages/cli/src/templates/AGENT.md.template.ts` (lines 22-32) — user-facing claim that "All designspec output lives under the unified `./.designspec/` root".
- `packages/figma/src/artifactIO.ts:30-81` — block comment + `DEFAULT_ARTIFACTS_DIR` constant.
- `.changeset/quick-260511-lr3-designspec-root-layout.md` — prior changeset that established `.designspec/` as the unified output root (this task closes the loop by pulling figma inputs into it).
</canonical_refs>
