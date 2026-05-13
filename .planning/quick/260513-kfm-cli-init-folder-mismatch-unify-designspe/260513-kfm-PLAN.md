---
phase: quick-260513-kfm
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  # Wave 1 (Task 1 — tests RED)
  - packages/cli/tests/commands/init.test.ts
  - packages/cli/src/commands/init.test.ts
  - packages/cli/tests/e2e.test.ts
  - packages/figma/tests/source.test.ts
  - packages/figma/tests/source-meta-no-token.test.ts
  - packages/figma/tests/artifact-fileid-mismatch.test.ts
  - packages/figma/tests/artifactIO.test.ts
  - packages/figma/tests/smoke.test.ts
  # Wave 1 (Task 2 — source GREEN)
  - packages/figma/src/artifactIO.ts
  - packages/figma/src/source.ts
  - packages/figma/src/index.ts
  - packages/figma/src/transforms/inferTokens.ts
  - packages/cli/src/commands/init.ts
  - packages/cli/src/commands/pull.ts
  - packages/cli/src/commands/validate.ts
  - packages/cli/src/util/sourceMeta.ts
  # Wave 1 (Task 3 — docs + changeset)
  - README.md
  - packages/cli/README.md
  - packages/figma-plugin/README.md
  - docs/v1-scope.md
  - docs/technical-spec.md
  - docs/backlog.md
  - docs/adr/0009-figma-plugin-and-source-artifacts.md
  - sandbox/smoketest/designspec.config.ts
  - .changeset/quick-260513-kfm-unify-designspec-root.md
autonomous: true
requirements: [QUICK-260513-KFM-01]
must_haves:
  truths:
    - "Running `designspec init` in a fresh project produces a single top-level `.designspec/` directory (NOT a sibling `designspec/` without the dot)."
    - "With `--commit-artifacts yes`, the sentinel lives at `.designspec/figma/.gitkeep`."
    - "With `--commit-artifacts no`, `.gitignore` contains the line `.designspec/figma/` (with the dot prefix)."
    - "The `DEFAULT_ARTIFACTS_DIR` constant in `packages/figma/src/artifactIO.ts` is the single source of truth — its value is `'.designspec/figma'` and all artifact-path resolution in `source.ts`, `init.ts`, and `sourceMeta.ts` agrees with it."
    - "The stdout plugin-guidance block emitted by `init` displays `./.designspec/figma/` as the default artifacts path."
    - "`pnpm test` (full workspace) passes and `pnpm -F cli build && pnpm -F cli typecheck` produce no errors after the sweep."
    - "Documentation, READMEs, the smoketest sandbox, and ADR-0009 reference the unified `.designspec/figma/` path (path-form references only — `import from 'designspec/figma'` package-name imports are untouched)."
    - "A single changeset `.changeset/quick-260513-kfm-unify-designspec-root.md` records the breaking layout change (`designspec/figma/` → `.designspec/figma/`)."
  artifacts:
    - path: ".changeset/quick-260513-kfm-unify-designspec-root.md"
      provides: "Breaking-change changeset for the layout move"
      contains: ".designspec/figma"
    - path: "packages/figma/src/artifactIO.ts"
      provides: "DEFAULT_ARTIFACTS_DIR = '.designspec/figma'"
      contains: "'.designspec/figma'"
  key_links:
    - from: "packages/figma/src/artifactIO.ts (DEFAULT_ARTIFACTS_DIR)"
      to: "packages/figma/src/source.ts (resolveArtifactsDir)"
      via: "import of the constant"
      pattern: "DEFAULT_ARTIFACTS_DIR"
    - from: "packages/cli/src/commands/init.ts:424 (gitkeep path)"
      to: "DEFAULT_ARTIFACTS_DIR"
      via: "either inlined constant or path.join with the new value"
      pattern: "\\.designspec(/|', ')figma"
    - from: "packages/cli/src/commands/init.ts:433 (gitignore append)"
      to: "DEFAULT_ARTIFACTS_DIR + '/'"
      via: "idempotentGitignoreAppend literal"
      pattern: "'\\.designspec/figma/'"
    - from: "packages/cli/src/util/sourceMeta.ts:81 (resolveArtifactsDir fallback)"
      to: "DEFAULT_ARTIFACTS_DIR"
      via: "fallback literal in path.resolve(configDir, override ?? ...)"
      pattern: "'\\.designspec/figma'"
---

<objective>
Unify designspec's INPUT (Figma plugin artifacts) and OUTPUT (specs, tokens, manifest)
under a single top-level `.designspec/` root. Today the scaffolded `outDir` writes to
`.designspec/` (with dot) while plugin artifacts default to `designspec/figma/` (no
dot) — two sibling top-level directories in any fresh project. After this plan they
collapse into one: `.designspec/figma/` for inputs, `.designspec/{specs,tokens,last-pull.json}`
for outputs.

Purpose: makes the AGENT.md template's claim ("All designspec output lives under the
unified `./.designspec/` root") literally true; eliminates the dotless sibling
directory that surprises every new user.

Output: One changed source constant (`DEFAULT_ARTIFACTS_DIR`), three rewired call
sites, a codebase-wide path-string sweep across tests/docs/sandbox, and one
changeset entry describing the breaking layout change.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@.planning/quick/260513-kfm-cli-init-folder-mismatch-unify-designspe/260513-kfm-CONTEXT.md
@packages/figma/src/artifactIO.ts
@packages/cli/src/commands/init.ts
@packages/cli/src/util/sourceMeta.ts
@packages/cli/src/templates/AGENT.md.template.ts

<interfaces>
<!-- Single source of truth (current value, to be flipped): -->

From packages/figma/src/artifactIO.ts:74-81:
```
/**
 * The conventional sub-directory under `ctx.configDir` (or `cwd` when no
 * config root is known) where the three artifacts live. ...
 */
export const DEFAULT_ARTIFACTS_DIR: string = 'designspec/figma'
```
TARGET VALUE: `'.designspec/figma'`

From packages/cli/src/commands/init.ts:421-434 (call sites to flip):
```
if (answers.commitArtifacts === 'yes') {
  const figmaDir = path.join(opts.cwd, 'designspec', 'figma')   // → ('.designspec', 'figma')
  await fs.mkdir(figmaDir, { recursive: true })
  await fs.writeFile(path.join(figmaDir, '.gitkeep'), '', 'utf8')
}
else {
  await idempotentGitignoreAppend(opts.cwd, 'designspec/figma/') // → '.designspec/figma/'
}
```
Preferred refactor: replace literals with `DEFAULT_ARTIFACTS_DIR` import from
`@designspec/figma` so future moves require no CLI edit. If the import direction
is constrained (CLI must not import from `figma/src` directly — only via the
package barrel), the literals are acceptable AS LONG AS they match the constant.

From packages/cli/src/util/sourceMeta.ts:78-82 (fallback literal — also flip):
```
export function resolveArtifactsDir(configDir: string, override?: string): string {
  return path.resolve(configDir, override ?? 'designspec/figma')  // → '.designspec/figma'
}
```
</interfaces>

<reference_grep>
<!-- Path-form references collected via grep (excluded: @designspec/figma package -->
<!-- imports, the literal 'designspec/figma' inside `import { ... } from`           -->
<!-- statements which is a subpath EXPORT name, not a filesystem path).             -->

Source files (path-form mentions in code or comments — UPDATE):
- packages/figma/src/artifactIO.ts:31, 78, 81 (constant + block comment)
- packages/figma/src/source.ts:71, 94                          (comments)
- packages/figma/src/index.ts:39                               (comment)
- packages/figma/src/transforms/inferTokens.ts (only if path-form, NOT
  the `import { inferTokens } from 'designspec/figma'` examples which
  are package-subpath imports — leave those alone)
- packages/cli/src/commands/init.ts:58, 96, 345-348, 424, 433  (comments + call sites)
- packages/cli/src/commands/pull.ts:356                        (comment)
- packages/cli/src/commands/validate.ts:142                    (comment)
- packages/cli/src/util/sourceMeta.ts:74, 81                   (comment + literal)

Test files (literal hardcoded paths — UPDATE):
- packages/cli/tests/commands/init.test.ts (lines 96, 113, 135, 157, 165, 180, 181,
  185, 200, 204, 228, 236, 249, 250, 262, 271 — `designspec/figma/` literals in
  gitignore assertions + gitkeep paths + test names)
- packages/cli/src/commands/init.test.ts:422 (stdout assertion for guidance block —
  `./designspec/figma/` → `./.designspec/figma/`)
- packages/cli/tests/e2e.test.ts (any `designspec/figma` literal)
- packages/figma/tests/source.test.ts:312, 341, 759
- packages/figma/tests/source-meta-no-token.test.ts:55
- packages/figma/tests/artifact-fileid-mismatch.test.ts:69
- packages/figma/tests/artifactIO.test.ts (verify and update any literals)
- packages/figma/tests/smoke.test.ts (verify)
- packages/figma/tests/public-surface.test.ts (only if path-form, NOT package import)

Docs / sandbox / changeset prose (path-form mentions — UPDATE):
- README.md
- packages/cli/README.md (line 141 is a package-import example — leave; sweep prose)
- packages/figma-plugin/README.md
- docs/v1-scope.md:13                                          (path example)
- docs/technical-spec.md:96, 119                               (path example)
- docs/backlog.md (only if path-form, NOT the subpath-export listing at L409)
- docs/adr/0009-figma-plugin-and-source-artifacts.md:64, 76, 88, 155, 190
- sandbox/smoketest/designspec.config.ts (prose comments only — import line
  `from 'designspec/figma'` is the package subpath, leave it)

Files to LEAVE ALONE (package-subpath exports, not filesystem paths):
- All `import { figmaSource } from 'designspec/figma'` lines anywhere
- `packages/figma/package.json` (package name)
- `.changeset/phase-*.md` historical changesets (immutable history; only the
  NEW changeset for this task is written)
- docs/adr/0007-multi-package-architecture.md:53 (lists subpath exports)
- docs/adr/0005-typescript-config.md:28 (import example)
- docs/technical-spec.md:587, 625 (import / subpath listing)
- docs/backlog.md:409 (subpath listing)
</reference_grep>
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: Encode the new layout in tests (RED phase)</name>
  <files>
    packages/cli/tests/commands/init.test.ts,
    packages/cli/src/commands/init.test.ts,
    packages/cli/tests/e2e.test.ts,
    packages/figma/tests/source.test.ts,
    packages/figma/tests/source-meta-no-token.test.ts,
    packages/figma/tests/artifact-fileid-mismatch.test.ts,
    packages/figma/tests/artifactIO.test.ts,
    packages/figma/tests/smoke.test.ts
  </files>
  <behavior>
    - `init.test.ts` (both files): every assertion that checks `.gitignore` for the line `designspec/figma/` now asserts `.designspec/figma/`. The `.gitkeep` path assertion `<cwd>/designspec/figma/.gitkeep` becomes `<cwd>/.designspec/figma/.gitkeep`. The stdout-guidance-block test at `packages/cli/src/commands/init.test.ts:422` asserts the path `./.designspec/figma/`. Test NAMES that include the path string are updated for readability (e.g. test 3, test 8, test 10, wR-04 variants) — string changes only, semantics unchanged.
    - figma test fixtures: every `path.join(tmpDir, 'designspec', 'figma')` becomes `path.join(tmpDir, '.designspec', 'figma')`; every literal `'designspec/figma'` becomes `'.designspec/figma'`. Comments that describe the artifact location (e.g. `source.test.ts:341, 759`) update the path string.
    - e2e.test.ts: any path-form assertion or fixture references the new `.designspec/figma/` location. `import` statements from `designspec/figma` (the package subpath) are UNTOUCHED.
    - `wR-04` idempotency tests must still cover the `/designspec/figma` (leading slash, no trailing) and the commented-out variants — but with the new dot-prefixed string. The behavioural intent is preserved; only the literal changes.
  </behavior>
  <action>
    Sweep every test file listed in `<files>` for path-form references to `designspec/figma` and replace with `.designspec/figma`. Use the grep-collected line numbers in `<reference_grep>` as a starting map, but search each file end-to-end to catch any literals the grep snapshot missed.

    EXPLICITLY DO NOT touch:
    - `import { figmaSource } from 'designspec/figma'` — that string is a package SUBPATH EXPORT (declared in `packages/cli/package.json` `exports`), not a filesystem path. It travels via npm resolution, not `fs`.
    - Test descriptions in OTHER unrelated suites that happen to contain the substring (verify each hit is path-form before editing).

    Run `pnpm test` after the sweep. Tests MUST FAIL — that is the expected RED state. The failures should be concentrated in the assertions you just updated (e.g. "expected .gitignore to contain `.designspec/figma/` but got `designspec/figma/`"). If any test passes without a source change, that is a signal the path literal was already correct OR the assertion does not actually check the literal — re-verify before proceeding.

    Commit with: `test(quick-260513-kfm): encode unified .designspec/figma layout in tests (RED)`.

    Per the project's atomic-commit policy this is one commit; the source change ships in Task 2.
  </action>
  <verify>
    <automated>
      pnpm -F cli test --run 2>&1 | tail -40 ; pnpm -F @designspec/figma test --run 2>&1 | tail -40
    </automated>
    Expected: failing assertions referencing `.designspec/figma` (the new literal) versus actual values still containing `designspec/figma`. NOT an import error, NOT a typecheck error, NOT a missing-file error — those would mean the sweep broke something it should not have.

    Manual sanity check after running tests:
    `grep -rn "designspec/figma" packages/cli/tests packages/cli/src/commands/init.test.ts packages/figma/tests | grep -v "@designspec/figma" | grep -v "from 'designspec/figma'" | grep -v "\.designspec/figma"`
    should print NOTHING. If it does, those are unconverted path-form literals — fix them.
  </verify>
  <done>
    All path-form `designspec/figma` literals in test files now read `.designspec/figma`; package-subpath imports untouched; full test suite fails with assertion mismatches (RED), not with import/typecheck errors; one `test(...)` commit recorded.
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Flip source-of-truth + wiring (GREEN phase)</name>
  <files>
    packages/figma/src/artifactIO.ts,
    packages/figma/src/source.ts,
    packages/figma/src/index.ts,
    packages/figma/src/transforms/inferTokens.ts,
    packages/cli/src/commands/init.ts,
    packages/cli/src/commands/pull.ts,
    packages/cli/src/commands/validate.ts,
    packages/cli/src/util/sourceMeta.ts
  </files>
  <behavior>
    - `DEFAULT_ARTIFACTS_DIR` exported from `packages/figma/src/artifactIO.ts` equals the string `'.designspec/figma'` (with leading dot, no trailing slash — preserves the `path.join` contract documented in the block comment).
    - `resolveArtifactsDir(configDir, undefined)` in `packages/cli/src/util/sourceMeta.ts` returns `path.resolve(configDir, '.designspec/figma')`. The fallback literal matches the constant.
    - `runInit(answers={commitArtifacts:'yes'})` writes `<cwd>/.designspec/figma/.gitkeep`. `runInit(answers={commitArtifacts:'no'})` idempotently appends the line `.designspec/figma/` (with trailing slash) to `<cwd>/.gitignore`. The idempotency / leading-slash / commented-out detection in `idempotentGitignoreAppend` continues to work — the matcher is path-string-agnostic, only the canonical append form changes.
    - `init` stdout plugin-guidance block displays `./.designspec/figma/` as the default artifacts path. `DEFAULT_ARTIFACTS_DISPLAY` is derived from `DEFAULT_ARTIFACTS_DIR` per `init.ts:472-485`, so flipping the constant updates the display automatically (per CONTEXT §Claude's Discretion).
    - All block comments in `artifactIO.ts:31, 78`, `source.ts:71, 94`, `index.ts:39`, `init.ts:58, 96, 345-348`, `pull.ts:356`, `validate.ts:142`, `sourceMeta.ts:74` that mention the path-form default are updated to the new value. Comment RATIONALE prose is preserved unless the rationale itself references the dotless form as load-bearing (CONTEXT §Claude's Discretion).
  </behavior>
  <action>
    Apply the source change in three groups, in this order:

    1. **Single source of truth** — `packages/figma/src/artifactIO.ts:81`: flip the constant literal from `'designspec/figma'` to `'.designspec/figma'`. Update the block comment at lines 30-79 wherever it references the path-form value (line 31 inside the slash-star comment, line 78 inside `.gitignore append in Plan 07 uses ...`). Keep the trailing-slash policy note intact — the constant still does NOT have a trailing slash; only the `.gitignore` canonical-display form does (handled in init.ts).

    2. **Call sites + comments inside `@designspec/figma`** — sweep `source.ts:71, 94`, `index.ts:39`, `transforms/inferTokens.ts` (path-form mentions only; package-subpath import examples in the JSDoc — `import { inferTokens } from 'designspec/figma'` — are package names, not filesystem paths, and stay).

    3. **CLI consumers** — `packages/cli/src/commands/init.ts`:
       - Line 424: prefer `path.join(opts.cwd, DEFAULT_ARTIFACTS_DIR)` (import `DEFAULT_ARTIFACTS_DIR` from `@designspec/figma` if not already imported). If the CLI package boundary forbids that import direction (verify by checking existing imports in init.ts; per CONTEXT D-26 the import already exists via DEFAULT_ARTIFACTS_DISPLAY at line 479), reuse the existing import. Inline-literal fallback acceptable AS LONG AS it reads `'.designspec/figma'`.
       - Line 433: `idempotentGitignoreAppend(opts.cwd, '.designspec/figma/')` (the trailing slash is the canonical-display form for `.gitignore`, preserved).
       - Lines 58, 96, 345-348: comment-only updates to the new path-form string.
       - `packages/cli/src/util/sourceMeta.ts:81`: `path.resolve(configDir, override ?? '.designspec/figma')`. Better: import and use `DEFAULT_ARTIFACTS_DIR` so the fallback literal cannot drift from the source of truth in the future. The block comment at line 74 also gets the new path.
       - `packages/cli/src/commands/pull.ts:356`, `packages/cli/src/commands/validate.ts:142`: comment-only updates.

    After the three groups, run `pnpm test` from the repo root. The RED tests from Task 1 must now go GREEN.

    Commit with: `feat(quick-260513-kfm)!: unify INPUT/OUTPUT under .designspec root (move plugin artifacts from designspec/figma → .designspec/figma)`.

    The `!` marks the breaking change (matches the changeset entry in Task 3). Per the project's atomic-commit policy this is one commit.
  </action>
  <verify>
    <automated>
      pnpm -F @designspec/figma build &amp;&amp; pnpm -r build &amp;&amp; pnpm test 2>&amp;1 | tail -50 &amp;&amp; pnpm -F cli typecheck
    </automated>
    Notes:
    - `pnpm -r build` is REQUIRED before `pnpm test` per the open papercut filed in STATE.md (line 99): the CLI e2e tests load workspace `dist/` via symlinks and stale `dist/` produces false regressions.
    - After tests pass, run a manual sanity sweep:
      `grep -rn "'designspec/figma'" packages/figma/src packages/cli/src | grep -v "@designspec/figma" | grep -v "from 'designspec/figma'"`
      should print NOTHING. Any hit = an unconverted path-form literal.
    - Smoke-check the init flow:
      ```
      tmpdir=$(mktemp -d) &amp;&amp; cd "$tmpdir" &amp;&amp; \
        node /home/maurice/Projects/gherrink-designspec/packages/cli/dist/cli.mjs init --force \
          --source-for-file plugin --source-for-variables plugin --commit-artifacts yes \
        &amp;&amp; ls -la .designspec/figma/.gitkeep \
        &amp;&amp; ! ls designspec 2&gt;/dev/null
      ```
      Expected: `.designspec/figma/.gitkeep` exists, dotless `designspec/` does NOT exist.
  </verify>
  <done>
    `DEFAULT_ARTIFACTS_DIR === '.designspec/figma'`; init writes `.gitkeep` or `.gitignore` line at the new path; all comment-form path mentions in `packages/figma/src` and `packages/cli/src` match; full `pnpm test` passes; `pnpm -F cli typecheck` clean; manual smoke-test of `init` produces a single `.designspec/` root with no dotless sibling; one `feat(...)!` commit recorded.
  </done>
</task>

<task type="auto">
  <name>Task 3: Docs + sandbox + README sweep + changeset entry</name>
  <files>
    README.md,
    packages/cli/README.md,
    packages/figma-plugin/README.md,
    docs/v1-scope.md,
    docs/technical-spec.md,
    docs/backlog.md,
    docs/adr/0009-figma-plugin-and-source-artifacts.md,
    sandbox/smoketest/designspec.config.ts,
    .changeset/quick-260513-kfm-unify-designspec-root.md
  </files>
  <action>
    1. **Docs prose sweep** — for each file in `<files>` (excluding the new changeset):
       - Replace path-form mentions of `designspec/figma` → `.designspec/figma` (including `./designspec/figma/` → `./.designspec/figma/`).
       - LEAVE the following kinds of references alone (they are package-subpath exports, not filesystem paths — they travel via npm resolution):
         - `import { ... } from 'designspec/figma'`
         - Lists of subpath exports (e.g. `docs/backlog.md:409`, `docs/adr/0007-multi-package-architecture.md:53` — do not touch ADR-0007; it is canonical)
         - The `designspec/figma` token inside `packages/cli/package.json` `exports` field (out of scope; this is the package-subpath name, not a directory)
       - For `docs/adr/0009-figma-plugin-and-source-artifacts.md` specifically: this is an Accepted ADR. Do NOT rewrite the historical narrative; APPEND a short "Update (2026-05-13)" note at the bottom of the file recording that the default artifact directory moved from `./designspec/figma/` to `./.designspec/figma/` under quick task 260513-kfm, with a one-line rationale ("unify INPUT + OUTPUT under one root"). The inline path examples in lines 64, 76, 88, 155, 190 may stay as historical reference of the ORIGINAL ADR shape — the appended note disambiguates. (If the developer prefers an in-line rewrite of the ADR body instead of an appended note, that is also acceptable; the constraint is: the ADR file must clearly show the new path is canonical.)
       - For `sandbox/smoketest/designspec.config.ts`: the `import { figmaSource } from 'designspec/figma'` line stays (package import). Update any path-form comments or `artifactsDir` overrides that mention the dotless form.

    2. **Changeset entry** — create `.changeset/quick-260513-kfm-unify-designspec-root.md`:
       - Frontmatter declares a `minor` bump for all five (or six, if `@designspec/figma-plugin` ships) workspace packages under fixed-versioning per ADR-0007 / D-30 / D4-31 — mirror the shape of the existing `.changeset/quick-260511-lr3-designspec-root-layout.md` exactly (use that file as the template).
       - Body: a 2-3 paragraph note describing the BREAKING layout change. Mention:
         (a) the old default was `./designspec/figma/`,
         (b) the new default is `./.designspec/figma/`,
         (c) the root prefix matches the existing `outDir: './.designspec'` (quick-260511-lr3 closed the loop on outputs; this task closes it for inputs),
         (d) no migration tooling is shipped — this is pre-1.0 and there are no released users; existing in-development checkouts should `mv designspec/figma .designspec/figma` and update their `.gitignore`.
       - Pick the bump level consistent with the rest of the changeset directory: `quick-260511-lr3` was `minor` for the analogous layout move on the output side, so `minor` here is consistent. (If `.changeset/config.json` overrides this for breaking changes, follow that policy.)

    3. **Final verification**:
       - `pnpm -r build` (refresh `dist/` to avoid the stale-build papercut).
       - `pnpm test` — full workspace, must pass with no new failures.
       - `pnpm -F cli typecheck` — no TS errors.
       - One final grep to confirm zero stragglers in path-form:
         `grep -rn "designspec/figma" --include="*.ts" --include="*.md" --include="*.json" --exclude-dir=node_modules --exclude-dir=.claude --exclude-dir=.planning | grep -v "@designspec/figma" | grep -v "from 'designspec/figma'" | grep -v "\.designspec/figma" | grep -v ".changeset/phase-" | grep -v ".changeset/quick-260511"`
         The only hits left should be: (a) ADR-0007 / ADR-0005 subpath-export listings (intentionally kept), (b) `packages/cli/package.json` `exports` field (subpath name), (c) historical changesets under `.changeset/phase-*.md` and `.changeset/quick-260511-lr3-*.md` (immutable history), (d) the ADR-0009 historical body if you chose the appended-note approach. Anything else is an unconverted path-form literal.

    Commit with: `docs(quick-260513-kfm): sweep docs/sandbox/changeset for unified .designspec/figma root`.

    The `.changeset/` add belongs to the SAME commit as the docs sweep (atomic per task), matching the project's pattern from quick-260511-lr3 and quick-260513-jh0.
  </action>
  <verify>
    <automated>
      pnpm -r build &amp;&amp; pnpm test 2>&amp;1 | tail -30 &amp;&amp; pnpm -F cli typecheck &amp;&amp; \
        test -f .changeset/quick-260513-kfm-unify-designspec-root.md &amp;&amp; \
        grep -c '\.designspec/figma' .changeset/quick-260513-kfm-unify-designspec-root.md
    </automated>
    Expected: tests pass, typecheck clean, changeset file exists and contains the new path string at least twice (old + new contrast in the body).

    Final stragglers grep (the long pipeline in the action above) should print only the intentional exceptions enumerated.
  </verify>
  <done>
    Docs and sandbox path-form references updated; ADR-0009 carries an explicit note that the default moved; changeset file exists with a `minor` bump for all workspace packages and a clear breaking-change body; full test suite + typecheck pass; one `docs(...)` commit recorded; three atomic commits total across the plan (test → feat! → docs).
  </done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| existing user repo → new layout | Pre-1.0, no released users (per CONTEXT.md §Out of scope: "no migration tooling for users with the old `designspec/figma/` layout — pre-1.0 project, no released users yet"). The "boundary" is in-development checkouts that the project authors maintain. |
| stale workspace `dist/` → CLI e2e tests | Known papercut filed in STATE.md line 99; `pnpm -r build` before `pnpm test` mitigates. |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-quick-kfm-01 | Tampering | `DEFAULT_ARTIFACTS_DIR` constant drift between `artifactIO.ts` and `sourceMeta.ts` fallback | mitigate | Refactor `sourceMeta.ts:81` to import and use `DEFAULT_ARTIFACTS_DIR` rather than re-typing the literal; if cross-package import is undesirable, add a code comment cross-referencing the source-of-truth file path so future readers see the link. |
| T-quick-kfm-02 | Tampering | `init.ts` gitignore append + gitkeep path literals drift from the constant | mitigate | Same as T-01: prefer importing the constant. Inline literals are acceptable only if a comment cross-references `DEFAULT_ARTIFACTS_DIR`. The Task 2 verify step grep-asserts no stray `'designspec/figma'` literals remain in `packages/cli/src` or `packages/figma/src`. |
| T-quick-kfm-03 | Denial of service (false test failures) | Stale `dist/` masking real regressions | mitigate | Task 2 and Task 3 `<verify>` blocks explicitly run `pnpm -r build` before `pnpm test`, matching the workaround from STATE.md line 99. |
| T-quick-kfm-04 | Information disclosure | Inadvertent edits to ADR-0007 (canonical multi-package architecture record) | mitigate | Reference grep explicitly enumerates ADR-0007 line 53 as a LEAVE-ALONE site (subpath-export listing, not a filesystem path). Task 3 instructions reinforce this. |
| T-quick-kfm-05 | Repudiation | Missing changeset → no record of the breaking layout change in release notes | mitigate | Task 3 creates `.changeset/quick-260513-kfm-unify-designspec-root.md` with explicit before/after path values; matches the pattern from `.changeset/quick-260511-lr3-designspec-root-layout.md` which is treated as the canonical template. |
| T-quick-kfm-06 | Elevation of privilege | n/a | accept | This change touches only on-disk path defaults; no privilege surface. |
| T-quick-kfm-07 | Spoofing | n/a | accept | No identity surface. |
</threat_model>

<verification>
Phase-level verification (run from repo root after Task 3):

1. **Source-of-truth grep:**
   ```
   grep -n "DEFAULT_ARTIFACTS_DIR" packages/figma/src/artifactIO.ts
   ```
   Must show the constant set to `'.designspec/figma'`.

2. **Straggler grep (the long pipeline from Task 3 verify):** must return only the four enumerated intentional-exception classes.

3. **Workspace test + typecheck:**
   ```
   pnpm -r build && pnpm test && pnpm -F cli typecheck
   ```
   All green.

4. **Live init smoketest** (from CONTEXT.md §Verification approach step 3):
   ```
   tmpdir=$(mktemp -d) && cd "$tmpdir" && \
     node $REPO/packages/cli/dist/cli.mjs init --force \
       --source-for-file plugin --source-for-variables plugin --commit-artifacts no && \
     grep -F '.designspec/figma/' .gitignore && \
     ! test -d designspec
   ```
   Expected: `.gitignore` contains the new line, dotless `designspec/` does NOT exist.

5. **Atomic commit log** — `git log --oneline -3` should show:
   ```
   docs(quick-260513-kfm): sweep docs/sandbox/changeset ...
   feat(quick-260513-kfm)!: unify INPUT/OUTPUT under .designspec root ...
   test(quick-260513-kfm): encode unified .designspec/figma layout ...
   ```
</verification>

<success_criteria>
- Fresh `designspec init` produces ONE top-level `.designspec/` directory; no dotless sibling.
- `DEFAULT_ARTIFACTS_DIR === '.designspec/figma'` and is the only place the path is defined; downstream `sourceMeta.ts`, `init.ts`, and comments either import the constant or carry a literal that exactly matches it.
- `pnpm test`, `pnpm -F cli build`, `pnpm -F cli typecheck` all pass with no new failures.
- AGENT.md template's promise ("All designspec output lives under the unified `./.designspec/` root") is literally true after this plan (the figma INPUT subpath now lives under the same root).
- A single `.changeset/quick-260513-kfm-unify-designspec-root.md` records the breaking layout change for the next release.
- Three atomic commits (test → feat! → docs) following the project's per-task-commit pattern.
</success_criteria>

<output>
After completion, create `.planning/quick/260513-kfm-cli-init-folder-mismatch-unify-designspe/260513-kfm-SUMMARY.md`
documenting:
- Files actually changed (will likely match `files_modified` ± a few discovered-during-sweep stragglers)
- Final value of `DEFAULT_ARTIFACTS_DIR` and the import path used by `sourceMeta.ts` / `init.ts` (whether they import the constant or carry a matching literal)
- The three commit SHAs in order (test → feat! → docs)
- The final straggler-grep output (should match the enumerated intentional exceptions)
- Any followups (e.g. if ADR-0009 was appended-to rather than rewritten, note that for a future ADR-revision pass)
</output>
