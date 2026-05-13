---
quick_id: 260513-jh0
status: ready-for-planning
gathered: 2026-05-13
---

# Quick Task 260513-jh0: CLI init with Figma plugin option should give information where to place files — Context

**Gathered:** 2026-05-13
**Status:** Ready for planning

<domain>
## Task Boundary

When `designspec init` resolves a `'plugin'` source preference (for `file.json`,
`variables.json`, or both), the user currently sees only `init complete (3 files
written)` — no hint about where to drop the plugin's exports, what filenames
are expected, the `FIGMA_FILE_ID` env var, or how to install the plugin in
Figma desktop.

Scope: make `designspec init`'s end-of-run output surface that guidance **only**
when at least one source is `'plugin'`. Out of scope: changing what files init
writes, changing the per-artifact source prompt, fleshing out
`packages/figma-plugin/README.md`.

</domain>

<decisions>
## Implementation Decisions

### Surface location
- **stdout block, printed after the existing `init complete (N files
  written...)` line**.
- No new files written. Guidance is ephemeral, in-the-moment.
- Reason: matches how `pull`/`validate` surface info today; avoids adding a 4th
  scaffolded artifact and the maintenance drift that comes with one.

### Content depth
- One paragraph (~4 lines), covering, in order:
  1. The artifact directory path (resolved relative to cwd — default
     `./designspec/figma/`).
  2. The three expected filenames: `file.json`, `variables.json`,
     `source.meta.json`.
  3. The `FIGMA_FILE_ID` env var reminder (since the scaffolded
     `designspec.config.ts` reads `process.env.FIGMA_FILE_ID!`).
  4. A one-liner pointing at `packages/figma-plugin/README.md` for install
     instructions.
- No full walkthrough — stdout noise.
- No inline install steps — keep the README as the single source of truth (see
  Claude's Discretion below for the empty-README caveat).

### Conditional gating
- Emit the plugin block **only when `sourceForFile === 'plugin'` OR
  `sourceForVariables === 'plugin'`**.
- When BOTH are `'rest'`, no plugin block is printed (the existing
  `init complete (...)` line stands alone).
- Per-artifact varying of the block is **explicitly out of scope** — even if
  only one of the two is plugin-sourced, the block should still mention the
  full set of three filenames (`file.json`, `variables.json`,
  `source.meta.json`), because `source.meta.json` is needed for BOTH and the
  cross-checks in `packages/figma/src/source.ts` enforce that. A single
  unified block is simpler and less error-prone than per-artifact branching.

### Install how-to
- Pointer to `packages/figma-plugin/README.md`, one line: e.g.
  `Install the Figma plugin — see packages/figma-plugin/README.md`.
- No inline install steps. No links to `dist/manifest.json` from the init
  output.

### Claude's Discretion
- **Empty README acknowledged.** `packages/figma-plugin/README.md` is currently
  only 3 lines (a stub deferred to Plans 08.1-05/06). The user explicitly chose
  to keep the README pointer as-is; the init output will point there even
  though the README is presently a stub. Fleshing out the README is a separate
  concern, NOT part of this quick task.
- **Wording.** Exact stdout phrasing is left to the implementer, with the
  constraint that the four content elements above appear in order and the
  whole block stays at ~4 lines.
- **Order of the existing line vs. the new block.** Emit the existing
  `init complete (...)` line first, then a blank line, then the plugin block.
  This keeps the existing summary line greppable in CI logs (it's the
  "primary" status signal) and the plugin block is the "next steps" follow-up.
- **Non-TTY behavior.** The block prints in both TTY and non-TTY runs — the
  decision was driven by the user's source choice (`'plugin'`), not by
  whether stdin is a TTY. CI runs that pass `--source-for-file plugin` should
  still see the guidance in their captured stdout.
- **Test coverage.** Add unit-level coverage in
  `packages/cli/src/commands/init.test.ts` for: (a) block is emitted when at
  least one source is `'plugin'`, (b) block is NOT emitted when both are
  `'rest'`, (c) block contains the artifact path, the three filenames, the
  `FIGMA_FILE_ID` mention, and the README pointer. Don't snapshot the entire
  paragraph — assert presence of the four content elements so wording can
  evolve without churn.
- **Source of the artifact path.** Hardcode the default `./designspec/figma/`
  (matching `DEFAULT_ARTIFACTS_DIR` in `packages/figma/src/artifactIO.ts`).
  `init` doesn't load a config and can't honour an `artifactsDir` override —
  that's an explicit limitation of init (`--config has no effect on init` per
  the existing WR-07 warning). Mention in the stdout block that the path is
  the default; if the user overrides `artifactsDir` in `designspec.config.ts`,
  they'll know to adapt.

</decisions>

<specifics>
## Specific Ideas

Example stdout shape (illustrative, not prescribed):

```
init complete (3 files written)

Plugin source selected. Next steps:
- Drop plugin exports under ./designspec/figma/ — expects file.json,
  variables.json, and source.meta.json.
- Set FIGMA_FILE_ID before running `designspec pull`.
- Install the Figma plugin — see packages/figma-plugin/README.md.
```

When the existing-files skip-path triggers (`init complete (N files written,
M skipped — use --force to overwrite)` + the `throw new Error(...)` for
exit 1), the plugin block should STILL be emitted (before the throw), so a
re-run with `--force` doesn't strip context the user might still need. The
plugin block prints to stdout; the existing `⚠ ... already exists` warnings
remain on stderr.

</specifics>

<canonical_refs>
## Canonical References

- `packages/cli/src/commands/init.ts` — current init command. The new block
  goes at the end of the `.action()` callback in `registerInitCommand`, just
  before the existing `process.stdout.write('init complete ...')`-and-throw
  branch. `runInit`'s `InitResult` already returns `written`/`skipped`; the
  action callback also has access to `options.sourceForFile` /
  `options.sourceForVariables` and (via the `runInit` call) to the resolved
  answers. Decide in planning whether to lift the printer to `runInit`'s
  return (e.g., add `sourcedFromPlugin: boolean` or expose the resolved
  answers) or to recompute the gate in the action handler from
  `options.sourceForFile`/`options.sourceForVariables` — the latter is
  simpler but misses the interactive path (where those options come from
  prompts, not flags).
- `packages/figma/src/artifactIO.ts:81` — `DEFAULT_ARTIFACTS_DIR =
  'designspec/figma'`. Use this constant (don't re-typo the path).
- `packages/cli/src/commands/init.test.ts` — existing test surface to extend.
- `packages/figma/src/artifactErrors.ts:107-112` — `RestEntitlementGapError`
  message already references the migration path; keep the new init wording
  consistent in tone.

</canonical_refs>
