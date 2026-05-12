---
"@designspec/core": major
"@designspec/figma": major
"@designspec/figma-plugin": major
"@designspec/mdx": major
"@designspec/style-dictionary": major
"designspec": major
---

Phase 8.1 — Figma plugin & on-disk source artifacts (ADR-0009).

**Breaking changes:**

- `figmaSource()` requires the new `source: { file: 'rest' | 'plugin', variables: 'rest' | 'plugin' }` option; the legacy `variablesFile?` option is removed.
- The default artifact location is `<configDir>/designspec/figma/` (holding `file.json`, `variables.json`, `source.meta.json`); previously the variables fallback lived at `<configDir>/designspec/variables.json`.
- REST `402`/`403` on the Variables endpoint now throws `RestEntitlementGapError` instead of the legacy warn-soft empty-Variables-IR fallback.
- Migration: see ADR-0009 §"Migration from v0.6" or run `designspec init` to scaffold the new config shape.

**New:**

- `@designspec/figma-plugin` package (sixth package, browser-runtime IIFE) exports `file.json` + `variables.json` from inside Figma — supports non-Enterprise plans (no `file_variables:read` REST scope required).
- `@designspec/figma/artifact-schemas` sub-export with three Zod schemas (`fileArtifactSchema`, `variablesArtifactSchema`, `sourceMetaSchema`) validated at the REST-write and disk-read boundaries.
- Five new typed error classes re-exported from `@designspec/figma`: `ArtifactFileIdMismatchError`, `ArtifactInvalidError`, `ArtifactNotFoundError`, `RestEntitlementGapError`, `SchemaVersionError`. Each carries a stable `readonly code` literal and structured fields under semver. The CLI's `mapErrorToExitCode` discriminates them via `instanceof` plus cross-realm structural fallback.
- `designspec init` adds 2 interactive questions (source preference for `file` + `variables`, and a commit-artifacts opt-in) plus 3 non-TTY flags (`--source-for-file`, `--source-for-variables`, `--commit-artifacts`).
- `designspec pull` summary shows per-artifact source + relative age (e.g. `file: rest (fetched 2 hours ago)`).
- `designspec validate` warns when an artifact is older than `validate.freshnessDays` (default 30 days).

**Removed:**

- `FigmaSourceOptions.variablesFile` — replaced by `source.variables: 'plugin'` plus the on-disk artifact at `designspec/figma/variables.json`.
- The 402/403 warn-soft compromise — retired in favour of the typed `RestEntitlementGapError` migration prompt.

Synchronized fixed-versioning per ADR-0007 — all six packages (including the new `@designspec/figma-plugin`) bump together at this major.
