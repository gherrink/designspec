---
quick_id: 260511-lr3
description: Restructure default dir layout under .designspec/ and fix style-dictionary outDir clobber
gathered: 2026-05-11
status: ready-for-planning
---

# Quick Task 260511-lr3: Restructure default dir layout + fix SD clobber — Context

**Gathered:** 2026-05-11
**Status:** Ready for planning

<domain>

## Task Boundary

Rework the default directory layout produced by `designspec init` so that **every generated file lives under a single `.designspec/` root**, and as a natural consequence fix the `styleDictionaryEmitter` outDir-clobber bug described in `.planning/PROPOSAL-style-dictionary-outdir-clobber.md`.

In scope:
- `packages/cli/src/templates/designspec.config.template.ts` — init template (default `outDir`, emitter options)
- `packages/cli/src/templates/AGENT.md.template.ts` — paths in the AI-consumer brief
- `packages/cli/src/serialize/serializeCjs.ts` + `packages/style-dictionary/src/defaultSdConfig.ts` — the SD config template's `source` globs and `buildPath`
- `packages/style-dictionary/src/emitter.ts` — `sourceDir` default + collision guard
- `packages/cli/src/manifest/buildManifest.ts` — manifest path anchored to `outDir`
- Test coverage for the new defaults and the collision guard
- `docs/examples/designspec.config.ts` + relevant README snippets

Out of scope:
- Per-emitter `outDir` override field (still v1.x backlog)
- Migration tooling for existing projects (we ship a warning, no rewrite tool)
- Changes to mdxEmitter's frontmatter / write API beyond the output subdir
- Watch mode / cache layer (v2 deferred)

Repo state: v0.6.0 (pre-1.0). Breaking change is acceptable; no deprecation cycle required.

</domain>

<decisions>

## Implementation Decisions

### Internal directory layout (locked: by purpose)

The single root `.designspec/` contains four named children, mirroring today's `./specs` + `./tokens/source` + `./tokens/dist` + `./.designspec/last-pull.json` but rooted under one directory:

```
.designspec/
├── specs/                       # mdxEmitter output (per-component .mdx)
├── tokens/
│   ├── source/**/*.json         # Style Dictionary source JSON tree (emitter-owned, fully rewritten each pull)
│   └── dist/                    # Style Dictionary build output (CSS custom properties)
│       ├── tokens.light.css
│       └── tokens.dark.css
├── last-pull.json               # Change manifest (was already here)
└── last-pull.ir.json            # IR snapshot for next pull (was already here)
```

Reason chosen: familiar shape, easy to migrate mentally from the current paths, `tokens/source` vs `tokens/dist` keeps the natural grouping.

### `outDir` semantics (locked: outDir = the `.designspec` root)

One config knob. `outDir` defaults to `'./.designspec'`. Each emitter writes into a subdir it owns:

| Emitter | Owned subtree (relative to `outDir`) |
|---------|---------------------------------------|
| `mdxEmitter` | `<outDir>/specs/` |
| `styleDictionaryEmitter` (sourceDir) | `<outDir>/tokens/source/` |
| `styleDictionaryEmitter` (SD build output) | `<outDir>/tokens/dist/` (via SD config's `buildPath`) |
| Manifest writer | `<outDir>/last-pull.json`, `<outDir>/last-pull.ir.json` |

Implications:
1. `mdxEmitter` must now write to `<ctx.outDir>/specs/*.mdx` instead of `<ctx.outDir>/*.mdx`. This is a change to `packages/mdx/src/writer/write.ts` (and `cleanup.ts`, which scans the same directory).
2. The init template's `outDir` default changes from `'./specs'` to `'./.designspec'`.
3. The manifest writer in `packages/cli/src/manifest/buildManifest.ts` currently hardcodes `<configDir>/.designspec/last-pull.json`. It must now write to `<outDir>/last-pull.json` and `<outDir>/last-pull.ir.json` (where `outDir` defaults to `<configDir>/.designspec` — same physical path in the default case, but follows the user's `outDir` override).
4. The SD config template's hardcoded `source: ['tokens/source/**/...']` globs and `buildPath: 'tokens/dist/'` must become `source: ['.designspec/tokens/source/**/...']` and `buildPath: '.designspec/tokens/dist/'`. SD interprets these relative to CWD (the project root), so the explicit prefix is required.

### Clobber-bug fix approach (locked: new default + collision guard)

Two layers of defense in `packages/style-dictionary/src/emitter.ts`:

**Layer 1 — change the default** (proposal Option 1):
```ts
const sourceDir = opts.sourceDir !== undefined
  ? opts.sourceDir   // already absolute — Phase 7 resolveConfig enforces D2-15 invariant
  : path.join(ctx.outDir, 'tokens/source')
```

**Layer 2 — collision guard at emit time** (proposal Option 2):
Before the `fs.rm`, fail loud if `sourceDir` is the same as `ctx.outDir` OR `ctx.outDir` is a subdir of `sourceDir` (the rm would delete sibling emitters' output):
```ts
const sourceAbs = path.resolve(sourceDir)
const outAbs = path.resolve(ctx.outDir)
if (sourceAbs === outAbs || outAbs === path.dirname(sourceAbs) ? false : (outAbs + path.sep).startsWith(sourceAbs + path.sep)) {
  throw new Error(
    `style-dictionary sourceDir (${sourceDir}) overlaps with outDir (${ctx.outDir}); refusing the destructive cleanup. Set sourceDir to a dedicated subdirectory (e.g. <outDir>/tokens/source).`,
  )
}
```
(Note: the planner should encode the overlap predicate carefully — the case to forbid is "`outDir` is INSIDE `sourceDir`" or equal, NOT "`sourceDir` is INSIDE `outDir`", which is the safe new default. Verify with unit tests.)

Reason chosen: the new default removes the foot-gun for new projects; the runtime guard catches users who copied an old config or explicitly set `sourceDir = outDir`. Together they make the bug structurally impossible to recreate silently.

### Test coverage gap (must add)

Per the proposal's "Test coverage gap" subsection:
1. `packages/style-dictionary/tests/` — integration test that pairs the SD emitter with a pre-existing file in `outDir` (simulating mdxEmitter output) and asserts the file SURVIVES after SD's emit. Pre-fix: fails. Post-fix: passes.
2. Unit test for the collision guard: sets `sourceDir === outDir` explicitly, asserts the emitter throws with a recognisable message.
3. `packages/cli/tests/e2e.test.ts` — confirm `init` + `pull` produces the new layout (`./.designspec/specs/*.mdx` + `./.designspec/tokens/dist/*.css` + `./.designspec/last-pull.json` coexist, none clobbers the other).

### Claude's Discretion

The following are NOT user-decisions; they are derivations from the locked choices above. Planner should follow them unless a concrete blocker surfaces during execution:

1. **mdxEmitter write target** — change `packages/mdx/src/writer/write.ts` so the per-component path becomes `path.join(ctx.outDir, 'specs', `${kebab}.mdx`)`. Mirror the change in `packages/mdx/src/writer/cleanup.ts` (it reads/scans the same directory).
2. **mdxEmitter `MdxEmitterOptions`** — keep empty (no per-emitter `subdir` override) for v0.7. Future v1.x can add an override field if needed.
3. **AGENT.md template** — update the three paths it references:
   - `./specs/<component>.mdx` → `./.designspec/specs/<component>.mdx`
   - `./tokens/dist/*.css` → `./.designspec/tokens/dist/*.css`
   - `./.designspec/last-pull.json` → unchanged in physical location, but reword the surrounding prose to reflect the unified `.designspec/` root.
4. **docs/examples/designspec.config.ts** — update to the new shape (outDir at `.designspec`, no per-emitter outDir/sourceDir overrides) so it matches `init` output.
5. **`packages/cli/README.md`** — update any path snippets that reference `./specs/` or `./tokens/`.
6. **No migration warning logic** — pre-1.0, breaking change ships clean. The CHANGELOG/changeset entry calls out the layout change and tells users to either `rm -rf ./specs ./tokens && designspec init --force` or move their files manually. If the migration friction proves painful in practice, a v0.7.x patch can add a one-shot warn that detects `./specs/` + missing `./.designspec/specs/`.
7. **Manifest path migration** — the manifest writer currently writes to `<configDir>/.designspec/`. After the change, it writes to `<outDir>/`. In the DEFAULT case (`outDir = './.designspec'`), the physical path is identical, so existing users' `last-pull.json` is found on the next run. Users who set a custom `outDir` will get a fresh manifest at the new location (acceptable per "no migration tooling").
8. **`.gitignore` advice in README** — recommend gitignoring `.designspec/tokens/dist/` (build artifact) but committing `.designspec/specs/` and `.designspec/last-pull.json` (review-worthy diff). Add a line to README; do not auto-write a `.gitignore`.

</decisions>

<specifics>

## Specific Ideas

- The init template comment that explains transforms should be retained verbatim; only the `outDir` line + `emitters` block changes.
- The collision-guard error message MUST name both `sourceDir` and `outDir` so users can see the conflict and fix it without grepping the source.
- The `defaultSdConfig.ts` change is the file that flows into the `style-dictionary.config.cjs` template (via `emitSdConfigCjs`); changing it once updates the generated config for new users. Existing users have an already-serialized `style-dictionary.config.cjs` on disk — they need to either re-init with `--force` or manually update the source globs + buildPath. CHANGELOG/changeset must call this out.
- The proposal's Option 1 suggested `outDir/tokens-source` (kebab); we chose `outDir/tokens/source` (nested) to match the existing layout convention and avoid renaming the SD source globs from `tokens/source/**` to `tokens-source/**`.

</specifics>

<canonical_refs>

## Canonical References

- `.planning/PROPOSAL-style-dictionary-outdir-clobber.md` — bug + proposed fix options (this task implements Option 1 + Option 2 combined).
- `packages/style-dictionary/src/emitter.ts:121` — the line where `sourceDir` defaults to `ctx.outDir` (the bug locus).
- `packages/style-dictionary/src/emitter.ts:136-145` — the destructive `fs.rm` block.
- `packages/cli/src/templates/designspec.config.template.ts` — init template; sole user-facing default.
- `packages/cli/src/manifest/buildManifest.ts` — manifest writer currently anchored to `<configDir>/.designspec/`; change to `<outDir>/`.
- `packages/style-dictionary/src/defaultSdConfig.ts` — hardcoded `source` globs + `buildPath` that the init template serializes.
- `packages/mdx/src/writer/write.ts` + `packages/mdx/src/writer/cleanup.ts` — must learn the `outDir/specs/` subdir convention.
- `docs/examples/designspec.config.ts` — keep in sync with init template.

</canonical_refs>
