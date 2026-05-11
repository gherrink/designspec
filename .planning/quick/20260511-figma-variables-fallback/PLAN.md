---
slug: figma-variables-fallback
type: quick
status: in_progress
created: 2026-05-11
proposal: .planning/PROPOSAL-figma-variables-fallback.md
---

# Figma Variables fallback for non-Enterprise plans

Implement the fallback portion of the proposal: a file-based variables source
in `figmaSource` plus warn-soft behavior when the Variables REST endpoint is
unreachable due to plan entitlement.

## Scope

In:

- §2 — file-based variables source (`variablesFile` opt + default path lookup).
- §3 — warn-soft behavior on REST `402`/`403` when no fallback file is present.

Out (separate work):

- §1 — Figma plugin (`packages/figma-plugin/`). New package; new manifest;
  browser UI. Independently shippable per the proposal.
- "Related fix" — CLI surfacing of `FigmaApiError.figmaMessage`. The error
  already carries `figmaMessage` in `error.message`; what is missing is the
  CLI's catch-and-print step in `runPull`/`runValidate`. This fallback's
  warn-soft path already routes through the manifest/validate Issue printer,
  so it does not block.

## Decisions (from proposal "Decisions deferred to implementation")

1. **Default variables-file path** → `./designspec/variables.json`, sibling to
   the config file (proposal recommendation).
2. **Plugin output filename** → fixed `variables.json` so the default-path
   heuristic works without config. (Plugin itself out of scope here.)
3. **Validation of loaded JSON** → strict Zod schema; bad JSON errors at load
   time with a clear path-prefixed message.
4. **File-wins-when-both-exist** → matches proposal; documented in the
   adapter's resolution-order docstring.
5. **`configDir` propagation** → add `configDir?: string` to `SourceContext`
   (additive per ADR-0007); CLI passes it from `LoadedConfig.configDir`. Used
   to resolve the default + relative `variablesFile` paths.

## Resolution order (inside `figmaSource.pull`)

1. `opts.variablesFile` set:
   - Resolve relative paths against `ctx.configDir ?? process.cwd()`.
   - File missing → throw (`Error('variablesFile not found: <path>')`).
   - File invalid JSON / fails schema → throw (`Error('variablesFile invalid: ...')`).
   - File valid → use as variables response, **skip REST**.
2. Default path (`<configDir>/designspec/variables.json`) exists:
   - Same load + strict-schema path; on success **skip REST**.
   - On invalid JSON / schema mismatch → throw (do not silently fall through).
3. Neither file path used → call REST `getLocalVariables(fileId)`.
4. REST throws `FigmaApiError` with status `402` or `403` AND no `variablesFile`
   opt-in:
   - Emit `ctx.log.warn(...)` with a single actionable message that includes
     the server-returned `figmaMessage` when present (so the user sees *why*).
   - Return empty `{ meta: { variables: {}, variableCollections: {} } }`.
   - Pipeline continues — Styles still pulled normally.
5. REST throws anything else (5xx, 429, network, 401, other 4xx) → propagate
   unchanged. (Hard 401 = bad token, still exits with auth code 2.)

Per the proposal: `variablesFile` set + entitlement-missing case is escalated
to a hard error via step 1 (file missing throws). Warn-soft only applies when
the user did NOT opt into a file.

## Files touched

- `packages/core/src/interfaces/adapter.ts` — add `configDir?` to
  `SourceContext`.
- `packages/figma/src/source.ts` — extend opts, wire fallback resolution.
- `packages/figma/src/variablesFile.ts` (new) — Zod-validated loader.
- `packages/figma/tests/source.test.ts` — extend coverage (or new
  `variablesFile.test.ts`).
- `packages/cli/src/commands/pull.ts` — pass `configDir` in SourceContext.
- `packages/cli/src/commands/validate.ts` — pass `configDir` in SourceContext.

## Out-of-scope follow-ups (not committed by this task)

- Build the Figma plugin (proposal §1).
- Surface `FigmaApiError.figmaMessage` from `runPull`/`runValidate` for
  hard-fail paths (proposal "Related fix"). Worth pairing in a follow-up
  quick task.
