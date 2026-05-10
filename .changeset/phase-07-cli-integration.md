---
"@designspec/core": minor
"@designspec/figma": minor
"@designspec/mdx": minor
"@designspec/style-dictionary": minor
"designspec": minor
---

Phase 7: CLI integration. Ship the `designspec` binary that orchestrates source + pipeline + emitters end-to-end.

- `designspec init [--force]` — scaffold `designspec.config.ts`, `style-dictionary.config.cjs` (re-uses `defaultSdConfig` via a custom `serializeCjs`), and `AGENT.md`. Each file is overwrite-refused independently; `init` writes the others and reports `N files written, M skipped` on stderr (exit `0` when all written or `--force` used; exit `1` when any skipped without `--force`).
- `designspec pull [--dry-run]` — fetch Figma, run the user pipeline, emit MDX (one file per top-level component) plus Style Dictionary source JSON (one file per `(collection, mode)`). Both emitters run under partial-failure semantics — failure of one does NOT skip the other. The change manifest is written after every successful (non-dry-run) pull.
- `designspec pull tokens` / `designspec pull components` — filter the emitters list by `Emitter.name === 'style-dictionary'` / `'mdx'` respectively. The pipeline still runs once.
- `designspec validate [--json]` — same source + pipeline path as `pull`, but invokes no emitters and writes nothing. Reports `Issue[]` from source-adapter warnings, transform issues, and validate-side hygiene checks (PascalCase / dot-path naming, slots without `preferredComponents`, unresolved token references). Each issue carries a `figmaUrl` deep link pre-built from `Slot.nodeId` / `Component.source.nodeId`.
- **Change manifest** — `.designspec/last-pull.json` written after every successful `pull`. Schema (semver-committed from v1, schemaVersion 1) tracks `added`/`removed`/`renamed`/`modified` for components and tokens, identity-matched by stable Figma `Component.id` / `TokenVariable.id`. Renames detected as `{ from, to }`, NOT remove + add. Renamed-AND-modified appears in `renamed` only. The `ChangeManifest` TS type is exported from `designspec`.
- **Exit codes** — categorized per `CON-error-handling`: `0` success, `1` generic / init refusal, `2` auth (Figma 401/403), `3` figma-api (other Figma errors), `4` rate-limit (429 retries exhausted), `5` config (not found / load fail / schema invalid), `6` ir/transform (transform threw OR `validate` found error-severity issues), `7` emitter (e.g. `SdConfigMissingError`). Multi-error runs return the max-priority (lowest non-1) code: `2 > 3 > 4 > 5 > 6 > 7 > 1`.
- **Public surface** — `designspec` re-exports `defineConfig` + `transforms` from `@designspec/core` (runtime) and the `Config`, `ResolvedConfig`, `ChangeManifest`, `ChangeManifestComponentBuckets`, `ChangeManifestTokenBuckets` types. Subpath barrels `designspec/figma`, `designspec/mdx`, `designspec/style-dictionary` re-export per-package surfaces (single-install UX per ADR-0007). The bin shim is now a 7-line trampoline that imports `main` from `dist/cli.mjs` and calls `process.exit(await main(process.argv))` — `main(argv)` itself never terminates the process.

Synchronized fixed-versioning per ADR-0007: all five packages bump to 0.6.0 even though only `designspec` (the CLI) added new code surface this phase.
