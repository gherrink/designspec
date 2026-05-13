---
name: 260513-l2q-CONTEXT
description: Discussion decisions for quick task 260513-l2q — make `designspec init` prompt for the Figma file id (or URL to extract) and bake the resolved id into designspec.config.ts.
metadata:
  type: quick-task-context
  quick_id: 260513-l2q
  status: ready-for-planning
---

# Quick Task 260513-l2q: cli init should ask for the figma file id — Context

**Gathered:** 2026-05-13
**Status:** Ready for planning

<domain>
## Task Boundary

`designspec init` today scaffolds `designspec.config.ts` with `fileId: process.env.FIGMA_FILE_ID!` (literal placeholder; see `packages/cli/src/templates/designspec.config.template.ts:51`). The init flow never asks the user for a Figma file id — the user only discovers they need one at pull time, when `process.env.FIGMA_FILE_ID` is unset and the figma source adapter fails. Plugin-source users get the same placeholder even though their workflow drops `file.json` / `variables.json` on disk and the id is still required for the deep-links in the manifest and for any REST-side fallback.

**Scope of this quick task:**
- Add a prompt during `designspec init` that asks for the Figma file id, accepting either a bare id string or a Figma URL (auto-extract id from `/file/<id>/...` and `/design/<id>/...` forms).
- Bake the resolved literal id into the scaffolded `designspec.config.ts` (replace `process.env.FIGMA_FILE_ID!` with `'<resolvedId>'`).
- Add a `--file-id <id|url>` non-TTY flag that joins the existing required triple (`--source-for-file`, `--source-for-variables`, `--commit-artifacts`).
- Apply light validation (non-empty + URL-shape parse).

**Out of scope:**
- Changing how the figma source adapter consumes `fileId` at runtime (still a plain string in the config).
- Anything to do with `FIGMA_TOKEN` (token stays env-only — secrets are NEVER written to disk per Phase 4 D4-21).
- Migration of existing user configs that already have `process.env.FIGMA_FILE_ID!`.

</domain>

<decisions>
## Implementation Decisions

### Input format — Both id and URL
Single prompt accepts either a raw fileId OR a Figma URL. URLs are parsed and the id is extracted from the path segment after `/file/` or `/design/`. Examples covered:
- `https://www.figma.com/file/aBcD1234EfGh/My-File`
- `https://www.figma.com/design/aBcD1234EfGh/My-File?node-id=1-2`
- `aBcD1234EfGh` (bare id)

### Where the value lands — Write literal into config
The `buildDesignspecConfigTemplate` function gains a new `fileId: string` arg. The template interpolates it as a single-quoted literal:

```ts
source: figmaSource({
  fileId: 'aBcD1234EfGh',
  ...
})
```

The `process.env.FIGMA_FILE_ID!` placeholder is removed entirely. `FIGMA_TOKEN` stays env-only — it's a secret; the id is not. The plugin-guidance stdout block's "Set FIGMA_FILE_ID before running `designspec pull`" line is updated to reflect the new reality (the id is already in the config; the env var is no longer the source of truth).

### Non-TTY path — Add `--file-id <id|url>`, required
A new commander option `--file-id <id|url>` joins the existing non-TTY triple. Validation rules:
- When ANY of `--source-for-file`, `--source-for-variables`, `--commit-artifacts`, OR `--file-id` is passed, ALL FOUR must be provided together. Partial sets surface a `ConfigValidationError` (exit 5).
- The new flag accepts either a bare id or a Figma URL, just like the prompt.
- On non-TTY without flags, the error message in `gatherAnswers()` (currently enumerates the three flags) is updated to enumerate all four.

### Validation — Light: non-empty + URL-shape parse
- Trim the input. Reject empty.
- If input contains `://` or starts with `figma.com` / `www.figma.com` (i.e., looks like a URL), parse it. Extract the path segment after `/file/` or `/design/`. If no id can be extracted, throw a `ConfigValidationError` with a precise message ("Could not extract a Figma file id from URL: …").
- Otherwise treat the input as a bare id. No regex shape check on the id itself — wrong ids will surface as a Figma API 404 at pull time, which is acceptable for a quick win (matches the existing posture for `FIGMA_TOKEN`).

### Claude's Discretion
- **URL parser location.** No extractor exists today — `packages/cli/src/validate/figmaUrl.ts` only *builds* deep links. Planner can either extend that file with a `parseFigmaUrl(input): string` helper or add a new sibling file. The `figmaUrl.ts` file already has tests; extending it keeps URL-shape logic colocated.
- **Test coverage.** Mirror the existing patterns in `packages/cli/src/commands/init.test.ts` (test seam via `__testAnswers`) — the new arg gets a `fileId: string` field on `__testAnswers` and a matching prompt-path test. URL-extraction unit tests live next to the parser (per `figmaUrl.test.ts` precedent).
- **Order of prompts.** The id prompt should run BEFORE the existing source-preference / commit-artifacts prompts — getting the id first is the natural mental model (the user is identifying the file before deciding how to fetch it). Skip if `--file-id` is supplied non-interactively.
- **Backward-compat for existing scaffolded configs.** Out of scope. Users who already have `process.env.FIGMA_FILE_ID!` keep working — that line is still valid TypeScript. The change only affects newly-scaffolded configs.

</decisions>

<specifics>
## Specific Ideas

- Resolved-id storage: the runInit return type (`InitResult`) gains nothing new — the id is consumed at template-build time and not surfaced post-init. The user reads it back from `designspec.config.ts` like any other config value.
- Prompt wording (suggested, tunable by planner): `'Figma file id or URL'` with a help line in the description: `'Paste a Figma file URL or the bare file id (the 22-char hash from figma.com/file/<id>/...)'`.
- Error message wording for missing/invalid: keep the established posture from `gatherAnswers` (precise, includes the offending input, references the flag name).
- The `__testAnswers` seam (test-only, D-28) needs a new `fileId: string` field. Existing tests stay green only if the seam fills it — planner should grep all `__testAnswers` usages in `packages/cli/src/commands/init.test.ts` and update them. Search-and-replace risk is low; the seam has a small surface.

</specifics>

<canonical_refs>
## Canonical References

- `packages/cli/src/commands/init.ts:201-283` — `gatherAnswers()` flow (the resolution-order ladder this task extends).
- `packages/cli/src/commands/init.ts:510-588` — `registerInitCommand()` commander wiring (new flag + option string added here).
- `packages/cli/src/templates/designspec.config.template.ts:42-71` — `buildDesignspecConfigTemplate()` (new `fileId` arg + template interpolation).
- `packages/cli/src/validate/figmaUrl.ts` — existing URL *builder*; planner decides whether to extend with a `parseFigmaUrl` extractor or add a sibling.
- Phase 4 D4-21 — "secrets are NEVER written to disk". `FIGMA_FILE_ID` is NOT a secret; this decision is the precedent that keeps `FIGMA_TOKEN` env-only and explains why baking the id is fine.

</canonical_refs>
