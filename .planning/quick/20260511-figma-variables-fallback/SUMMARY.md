---
slug: figma-variables-fallback
type: quick
status: complete
created: 2026-05-11
completed: 2026-05-11
---

# Figma Variables fallback — Summary

Implemented proposal `PROPOSAL-figma-variables-fallback.md` §2 (file-based
variables source) and §3 (warn-soft 402/403 entitlement gap). Plugin (§1) and
the CLI error-formatter fix remain follow-ups, per the proposal's "Each is
independently shippable" framing.

## What ships

**Resolution order in `figmaSource.pull`:**

1. `opts.variablesFile` set → load that file (relative paths resolve against
   `ctx.configDir`). Missing or invalid file = hard error.
2. `<configDir>/designspec/variables.json` exists → load it; skip REST.
   Invalid contents at the default path also hard-error (no silent fall-
   through to REST).
3. Neither file path → REST `getLocalVariables(fileId)`.
4. REST throws `FigmaApiError(402|403)` AND no `variablesFile` opt-in → emit
   `ctx.log.warn(...)` (captured by the CLI's `LoggerWithCapture` and stamped
   `source: 'source'`), return empty Variables. Pipeline continues.
5. Anything else (401, 5xx, network, 429) propagates unchanged.

## Files touched

- `packages/core/src/interfaces/adapter.ts` — added optional `configDir?:
  string` to `SourceContext` (additive per ADR-0007).
- `packages/figma/src/source.ts` — extended `FigmaSourceOptions` with
  `variablesFile?: string`; new `resolveVariables` helper threads the four-
  step resolution.
- `packages/figma/src/variablesFile.ts` (new) — Zod-free strict outer-shape
  validator; throws `VariablesFileNotFoundError` /
  `VariablesFileInvalidError`. Exports `DEFAULT_VARIABLES_FILE` constant
  (`'designspec/variables.json'`).
- `packages/figma/tests/variablesFile.test.ts` (new) — 9 tests covering valid
  load, empty records, missing file, malformed JSON, top-level non-object,
  missing `meta`, non-Record `variables` / `variableCollections`.
- `packages/figma/tests/source.test.ts` — added 8 tests for the fallback
  resolution (absolute file, relative file via `configDir`, missing file,
  default-path autodetect, 403 warn-soft, 402 warn-soft, 401 propagation,
  500 propagation, file-wins-over-default).
- `packages/cli/src/commands/pull.ts` — passes `configDir` into
  `SourceContext`.
- `packages/cli/src/commands/validate.ts` — passes `configDir` into
  `SourceContext`; new `configDir` local with `cwd` fallback for the
  `__testConfig` seam.

## Verification

- Repo-wide typecheck: clean.
- Repo-wide tests: 539 passed across 5 packages (core, figma, mdx,
  style-dictionary, cli).
- Lint: clean.

## Out of scope (follow-ups)

- §1 Figma plugin (`packages/figma-plugin/`) — new package; needs browser UI
  + manifest + community-publish decision.
- Surfacing `FigmaApiError.figmaMessage` from `runPull` / `runValidate` for
  hard-fail paths so non-403 errors print the server-returned message
  instead of just exit code. The warn-soft path here already surfaces the
  message via the Issue printer; hard fails still don't.

## Decisions (locked by implementation)

- Default file path: `./designspec/variables.json`, sibling to config
  (proposal recommendation §1).
- Validation strategy: strict outer-shape (top-level object, `meta` object,
  `meta.variables` Record, `meta.variableCollections` Record). Deeper field
  validation remains at the normalizer boundary which already type-narrows.
  Trade-off: avoids adding Zod as a `@designspec/figma` dependency for one
  feature; errors are still clear and path-prefixed.
- File-wins-when-both-exist: implemented in the resolution order (explicit
  `variablesFile` > default path > REST). Tested with an explicit-file +
  default-file-present fixture.
- Warn-soft scope: only `402` / `403`. `401` (bad token) and `5xx` (real
  outage) remain hard fails.
