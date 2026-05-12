# Backlog

Epics group related work toward a v1 release. Each story is prefixed with the package it belongs to, has a short description, acceptance criteria, and references the section of the technical spec it implements. Stories are scoped to be executable as a single coherent piece of work — small enough that an AI coding agent can complete one without losing context, large enough to be meaningful.

Estimates are deliberately omitted. Within an epic, stories are ordered as a suggested sequence. Across epics, dependencies are documented at the epic level.

## Package legend

- **core** = `@designspec/core`
- **figma** = `@designspec/figma`
- **mdx** = `@designspec/mdx`
- **sd** = `@designspec/style-dictionary`
- **cli** = `designspec` (the binary package)
- **repo** = repository-level (root)

## Dependency graph between epics

```
A (scaffolding) ──> B (interfaces & IR) ──> C (transforms)
                              │
                    ┌─────────┼──────────┐
                    ↓         ↓          ↓
                 D (figma)  E (mdx)    F (sd)
                    │         │          │
                    └─────────┼──────────┘
                              ↓
                          G (cli)
                              ↓
                      H (docs & examples)
```

Epics A and B block everything. Epic C depends on B. Epics D, E, F can run in parallel after B and C. Epic G needs at least one source and one emitter to integrate. Epic H tracks alongside G.

---

## Epic A: Repository scaffolding (repo)

Set up the monorepo so all subsequent work has a working foundation.

### A1: Initialize monorepo (repo)

- pnpm workspace at the root listing `packages/*`.
- Root `tsconfig.base.json` shared by all packages.
- Root ESLint config using `@antfu/eslint-config` (flat config) inherited by packages. Formatting is handled by `@antfu/eslint-config`'s stylistic rules; no separate Prettier config in v1 (Prettier would duplicate the same rules). Biome is a future revisit candidate (single Rust-based tool replacing ESLint + Prettier, much faster); deferred for v1 because it has weaker TypeScript-aware rule coverage and a smaller plugin ecosystem than typescript-eslint.
- Root `package.json` with `scripts` for orchestrated builds and tests.

**Acceptance:** `pnpm install` succeeds at the root; `pnpm -r build` is wired even with no packages yet.

### A2: Create empty packages (repo)

- Create `packages/core`, `packages/figma`, `packages/mdx`, `packages/style-dictionary`, `packages/cli`.
- Each has its own `package.json` with the right name, version (start at `0.0.0`), `main`, `module`, `types`, `exports`, `files` fields.
- Each has its own `tsconfig.json` extending the base.
- Each has a `src/index.ts` that exports a placeholder.
- `tsup` configured per package; `pnpm -r build` produces dist output for each.

**Acceptance:** `pnpm -r build` produces `dist/` in every package; types are emitted.

### A3: Add CI (repo)

- GitHub Actions workflow on PR and push to `main`.
- Steps: install → lint → typecheck (`tsc --noEmit`) → build → test, all `-r` (recursive).
- Node 20 + Node 22 matrix.
- Cache pnpm store.

**Acceptance:** PR shows green checks; failing tests in any package fail the build.

### A4: Set up release tooling (repo)

- Changesets installed and initialized at the root.
- Configure synchronized versioning across all packages (`fixed`, see ADR-0007).
- Release workflow on push to `main`.
- npm publish step gated on a secret.

**Acceptance:** `pnpm changeset` creates a changeset; release workflow exists and is documented in CONTRIBUTING.

### A5: Add foundational docs (repo)

- `LICENSE` (MIT, see ADR-0006).
- `README.md` with placeholder content and a link to `/docs`.
- `CONTRIBUTING.md` covering monorepo conventions, how to run, test, and propose changes.
- `CODE_OF_CONDUCT.md` (Contributor Covenant).

**Acceptance:** All four files exist and are consistent with the rest of the project.

---

## Epic B: Core IR and interfaces (core)

The contracts every other package depends on.

### B1: IR types (core)

- TypeScript types for `Ir`, `TokenCollection`, `TokenVariable`, `TokenValue`, `Component`, `Prop`, `Slot`, `TokenReference`, `VariantMatrix` as defined in the technical spec.
- Exported from `@designspec/core`.

**Acceptance:** Types compile; types are re-exported from `index.ts`; `tsd` or equivalent test asserts the exported shape.

### B2: IR Zod schemas (core)

- Zod schemas matching every IR type.
- A `validateIr(input): Ir` function that throws on violations with a path-and-message error.

**Acceptance:** Round-trip test: a valid fixture passes; a deliberately broken fixture fails with a useful error message.

### B3: IR helpers (core)

- `findComponent(ir, predicate)`, `findToken(ir, predicate)`.
- `mapComponents(ir, fn)`, `mapTokens(ir, fn)`.

These are used by built-in transforms; exporting them helps custom transform authors.

**Acceptance:** Tests verify each helper against a fixture IR.

### B4: SourceAdapter and Emitter interfaces (core)

- TypeScript types for `SourceAdapter`, `SourceContext`, `Emitter`, `EmitContext`, `EmitResult`, `Logger`, `Issue`, `IssueLocation` per the technical spec.
- `Issue` is the single shared shape used by `EmitResult.issues`, `TransformContext.report`, the change manifest's `issues` array, and `validate` output.
- A minimal `Logger` reference implementation (console-backed).
- Convenience helpers exported alongside `Issue` for transform/emitter authors: `warn(message, location?)`, `error(message, location?)`, `info(message, location?)` — each returning a partial `Issue` ready for `report`.

**Acceptance:** Types compile and are re-exported. A test confirms `Issue` is identical regardless of which subsystem produces it (one `Issue` value satisfies the type checks for `EmitResult.issues[number]`, `TransformContext.report`'s argument, and the change manifest's `issues[number]`). Documented in the package README.

### B5: Config types and `defineConfig` (core)

- `Config` type referencing `SourceAdapter`, `Emitter[]`, and `Transform[]`.
- `defineConfig(c: Config) => Config` identity helper for type inference.
- Zod schema (`configSchema`) and `validateConfig(input): Config` runtime validator matching the type, exported from `@designspec/core` for the CLI's config loader (G2) to consume. Errors include a path-and-message format consistent with `validateIr`.

**Acceptance:** A config object using placeholder source/emitter implementations type-checks; missing required fields fail at compile time. A round-trip test passes a valid config object through `validateConfig` and rejects a deliberately malformed one with a useful error message.

---

## Epic C: Pipeline and transforms (core)

The user-extensible middle of the pipeline.

### C1: Transform interface and pipeline runner (core)

- Define `Transform`, `TransformContext`, and the `report(issue)` method on `TransformContext` (stamping `source: 'transform'` on the resulting `Issue`). Depends on `Issue`/`IssueLocation` from B4.
- `runPipeline(ir, transforms, ctx)` returns transformed IR plus an `Issue[]` aggregating every reported issue across the pipeline run.

**Acceptance:** Unit test composes two no-op transforms and verifies the result equals the input; an `Issue` reported in one transform is present in the final aggregated `Issue[]` with `source: 'transform'`.

### C2: Built-in: filter (core)

- `transforms.filter({ components?, tokens? })` returns a transform.
- Predicates determine inclusion.

**Acceptance:** Test filters out components with names starting with `_`; verifies they are removed and the rest are unchanged.

### C3: Built-in: rename (core)

- `transforms.rename({ components?, tokens? })` returns a transform.
- Mappers apply to names; downstream IR references update accordingly (e.g. `instanceSwap.allowedComponents`).

**Acceptance:** Test renames `Btn/Primary` → `Button`; verifies references update.

### C4: Built-in: groupVariants (core)

- A transform exposing the same grouping logic that the Figma normalizer uses; allows users to regroup loose components into a parametric one.

**Acceptance:** Test groups three loose components into one with a variant axis.

### C5: Built-in: annotate (core)

- `transforms.annotate({ components: { [name]: { description?, slotHints? } } })` returns a transform.
- Adds or overrides description and slot hints.

**Acceptance:** Test annotates a component and verifies the resulting IR carries the override.

---

## Epic D: Figma source adapter (figma)

Implements `SourceAdapter` from `@designspec/core`.

### D1: REST client and auth (figma)

- Reads `FIGMA_TOKEN` from environment (or accepts as constructor arg for testability).
- Sets the `X-Figma-Token` header on every request.
- Base URL configurable for testing.
- Returns typed responses or throws structured errors.

**Acceptance:** Calling `client.getMe()` against a real token in a manual test returns the user info; calling with an invalid token throws an error containing the HTTP status and Figma's error body.

### D2: Fetch endpoints (figma)

- `client.getFile(fileId)` — full file response.
- `client.getFileMeta(fileId)` — metadata only.
- `client.getLocalVariables(fileId)` — Variables API.

**Acceptance:** Fixture-based tests cover each method; all are typed against the Figma REST API response shapes.

### D3: Rate limit and retry handling (figma)

- 429 responses trigger exponential backoff with jitter, max 3 retries.
- Other 5xx responses retry once.
- Persistent failure throws a structured error with retry guidance.

**Acceptance:** Mock test simulates 429-then-200 and verifies retry; second test simulates persistent 429 and verifies error after 3 retries.

### D4: Variables → Token IR (figma)

- Maps Figma collections → `TokenCollection`, modes → `TokenMode`, variables → `TokenVariable`.
- Normalizes names with `/` → `.`.
- Resolves aliases to internal IR IDs.
- Skips unsupported variable types with a warning.

**Acceptance:** Fixture-based tests cover single-mode collection, multi-mode collection, aliased variable, color/float/string/boolean types.

### D5: Component traversal (figma)

- Walk a Figma file response to find all `COMPONENT` and `COMPONENT_SET` nodes.
- Return a flat list with parent context.

**Acceptance:** Fixture test confirms all expected components are found, including nested ones.

### D6: Variant grouping (figma)

- Component sets become a single `Component` with a `VariantMatrix`.
- Variant property names and values are extracted from the set's component property definitions.
- Components without variants get `variants: null`.
- When variants disagree on slot or prop membership (e.g. one variant has an extra slot), emit the **union** at the parametric component level and append a human-readable entry to `Component.notes` for each non-universal member, e.g. `"Slot 'icon' is only present on variant tone=primary"`. See technical spec, resolved question #3.

**Acceptance:** Fixture-based tests cover a Button with two variant axes, a Card with one boolean prop, a Tag with no variants, and a component set whose variants disagree on slot membership (verifies the union plus a `notes` entry per non-universal slot).

### D7: Property extraction (figma)

- Boolean properties → `Prop` of kind `boolean`.
- Text properties → `Prop` of kind `text`.
- Instance swap properties → `Prop` of kind `instanceSwap` with `allowedComponents` populated with `Component.name` values (resolved from Figma's allowed instance references).
- Variant properties feed the `VariantMatrix`, not the props array.

**Acceptance:** Fixture test for each property kind.

### D8: Native slot extraction (figma)

Read Figma's native Slots from the REST API instead of inferring slots from structure.

- For each component property in `componentPropertyDefinitions` where `type === 'SLOT'`, create one `Slot` in the IR.
- Sanitize the slot name (strip trailing `#0:N` identifiers).
- Populate `Slot.description` from the slot property's description (only `SLOT` properties carry one).
- Resolve `preferredValues` to `Component.name` values and populate `preferredComponents`. Drop references to out-of-scope components and report an `Issue` per drop (`severity: 'warn'`, `source: 'source'`, `location: { componentName, slotName }`).
- Set `hasDefaultContent` to `true` if the corresponding `SlotNode` in the main component has any children at extraction time.
- Populate `Slot.nodeId` with the `SlotNode`'s Figma node ID (used by the `validate` command for deep-linking; never serialized by emitters).
- Do not infer slots from auto-layout structure or naming conventions in v1. The `validate` command (G6) reports likely-slot candidates as warnings to nudge migration, but does not invent slots.

**Acceptance:** Fixture tests cover: a slot with preferred values, a slot without preferred values, a slot with description, a slot with default content, a slot without default content. A component with no `SLOT` properties produces an empty `slots` array.

### D9: Token reference detection (figma)

- For fills, strokes, effects, typography: if Figma reports a variable binding, record a `TokenReference` with `property` and `tokenName` (the dot-path matching the bound `TokenVariable.name`).
- v1 does not infer references from raw values.

**Acceptance:** Fixture test with a component using a bound color and a hardcoded color verifies only the bound one is recorded.

### D10: Description extraction (figma)

- Read the Figma component description verbatim into `Component.description`.

**Acceptance:** Fixture test confirms description is preserved including line breaks and Markdown.

### D11: `figmaSource()` factory (figma)

- Public export implementing `SourceAdapter`: composes the client, traversal, normalizer.
- `pull(ctx)` returns a complete `Ir` (tokens + components).

**Acceptance:** Integration test against a fixture file produces a valid IR (passes `validateIr`).

### D12: REST writer + on-disk artifact reader (figma)

- `figmaSource.pull` writes REST responses to disk before normalization.
- Disk reader is the single normalization input path (`rest` OR `plugin` mode).
- `source.meta.json` carries provenance + `designspecArtifactSchemaVersion` + `fileId` cross-check; `ArtifactFileIdMismatchError` / `SchemaVersionError` raised at the cross-check boundary.

**Acceptance:** A CLI pull with `source.{file,variables}: 'rest'` leaves three artifact files on disk (`file.json`, `variables.json`, `source.meta.json`); subsequent dry-run pulls re-read those files without an additional REST call. Per ADR-0009.

---

## Epic D2: Figma plugin (figma-plugin)

Implements the designspec Figma plugin: a browser-runtime IIFE that exports `file.json`, `variables.json`, and `source.meta.json` from inside Figma. Per ADR-0009. Supports non-Enterprise plans (no `file_variables:read` REST scope required for the Variables export path).

### D2-1: Plugin package scaffold (figma-plugin)

- New top-level package `@designspec/figma-plugin` (private to v1; loaded from disk by Figma, not published to npm).
- `manifest.json` at package root, esbuild-based `scripts/build.mjs`, single-file IIFE `dist/code.js` plus inlined `dist/ui.html` committed.
- `dependencies` empty at runtime (Figma sandbox cannot resolve Node modules); `devDependencies` carries `@figma/plugin-typings`, `esbuild`, `preact`.

**Acceptance:** `pnpm -F @designspec/figma-plugin build` produces three dist artifacts (`code.js`, `ui.html`, `manifest.json`); the bundle is self-contained (no Node module imports).

### D2-2: Sandbox extractor (figma-plugin)

- `code.ts` runs the Figma sandbox sequence (`loadAllPagesAsync`, per-page `findAllWithCriteria`).
- Pure extractor modules over fixture data (`extract/file.ts`, `extract/variables.ts`, `extract/components.ts`) — fixture-driven unit tests in CI; no live Figma in CI.

**Acceptance:** Fixture-driven tests pass for the file, variables, and components extractors. The pure extractors produce JSON whose top-level shape matches the REST artifact schemas byte-for-byte where the schemas overlap.

### D2-3: Preact UI (figma-plugin)

- Three export buttons: **Export everything**, **Export file only**, **Export variables only**.
- Counts summary (component count, token-collection count) so the user verifies before downloading.
- Selection memory via `figma.clientStorage`.

**Acceptance:** The plugin build produces a single self-contained `ui.html` (no external script tags). The three export paths each drop a download via the browser.

### D2-4: REST-equivalent artifact shape (figma-plugin)

- Plugin output validates against the same Zod schemas the REST writer uses (`fileArtifactSchema`, `variablesArtifactSchema`, `sourceMetaSchema`).
- Field mapping per [ADR-0009 § "The artifacts"](./adr/0009-figma-plugin-and-source-artifacts.md#the-artifacts).
- Plugin stamps `source.meta.json` with `source: 'plugin'` + `pluginVersion: '<x.y.z>'` so the loader's strict-major check can run.

**Acceptance:** A live smoke test produces artifacts that the REST-equivalent IR consumer (`defaultNormalizer`) accepts without errors; the produced `source.meta.json` parses under `sourceMetaSchema`.

---

## Epic E: MDX emitter (mdx)

Implements `Emitter` from `@designspec/core`.

### E1: Frontmatter serializer (mdx)

- Serializes the IR per the schema in the technical spec.
- Stable key ordering.
- YAML output matches a snapshot.

**Acceptance:** Snapshot test for a representative component.

### E2: Body serializer (mdx)

- Verbatim description.
- Generated reference section delimited by HTML comments.
- Reference includes variant table, props table, slots table, tokens table.
- Inside the delimited region, render a `## Notes` subsection listing each entry of `Component.notes` as a bullet. Omit the section entirely when `notes` is empty.

**Acceptance:** Snapshot test for a representative component (including one fixture with `notes` populated to verify the section renders, and one without `notes` to verify the section is omitted).

### E3: File writer (mdx)

- Writes one MDX file per component to the configured directory.
- Filename: kebab-case of the component name.
- Preserves user-authored content outside delimiters.

**Acceptance:** Two consecutive runs with the same input produce identical files; user prose between body and reference section is preserved on the second run.

### E4: Cleanup of removed components (mdx)

- On regeneration, components no longer present in the IR have their MDX files deleted from disk.
- The list of removed file paths is included in the emitter's `EmitResult.removed` so the CLI can record them in the change manifest.
- No quarantine folder; users rely on Git history for recovery.

**Acceptance:** Test removes a component from the IR, runs the emitter, and verifies the file is deleted and its path appears in `EmitResult.removed`.

### E5: `mdxEmitter()` factory (mdx)

- Public export implementing `Emitter`.
- `emit(ir, ctx)` returns an `EmitResult`.

**Acceptance:** Integration test against a fixture IR produces expected files in a temp directory.

---

## Epic F: Style Dictionary emitter (sd)

Implements `Emitter` from `@designspec/core`.

### F1: Token IR → SD source format (sd)

- Emits one JSON file per collection.
- Multi-mode tokens use SD's mode handling.
- Aliases emit as SD references.
- Output is deterministic (sorted keys).

**Acceptance:** Snapshot test against a fixture Token IR; running SD against the snapshot produces a non-empty CSS variables file.

### F2: Default SD config (sd)

- Provide a starter SD config (CSS custom properties output) that the CLI `init` command writes to the project root as `style-dictionary.config.cjs`.
- The same content is exported from `@designspec/style-dictionary` as `defaultSdConfig` so users can reference it programmatically if needed.
- Documented as a starting point that the user owns and edits freely after `init`.

**Acceptance:** End-to-end test uses the scaffolded config and produces expected CSS; modifying the file after scaffolding is preserved across `pull` runs.

### F3: SD invocation wrapper (sd)

- Programmatically invokes SD with the resolved config.
- Surfaces SD errors with the source file and config path.

**Acceptance:** Integration test runs the full token flow against a fixture IR.

### F4: `styleDictionaryEmitter()` factory (sd)

- Public export implementing `Emitter`.
- Consumes only the token portion of the IR; ignores components.
- `emit(ir, ctx)` writes SD source then runs SD; returns `EmitResult`.

**Acceptance:** Integration test against a fixture IR produces SD source files plus the SD output files in a temp directory.

---

## Epic G: CLI (cli)

Brings everything together for the end user.

### G1: Package wiring and re-exports (cli)

- Depends on all four `@designspec/*` packages as runtime deps.
- `exports` field configured for subpaths: `designspec`, `designspec/figma`, `designspec/mdx`, `designspec/style-dictionary`.
- Re-exports `defineConfig`, `transforms`, public types from core; re-exports adapter factories from their respective packages.

**Acceptance:** A test config file using only `import ... from 'designspec'` and subpaths type-checks and resolves correctly.

### G2: Config loader (cli)

- Looks for `designspec.config.ts` (then `.js`, `.mjs`) at the project root.
- Loads via `jiti` or `tsx`.
- Validates against the Zod-backed Config schema and resolves (env vars interpolated, paths resolved relative to config file).

**Acceptance:** Test loads a fixture config; clearly errors when config is missing or invalid.

### G3: CLI entry and arg parsing (cli)

- `commander` configured with the commands listed in the technical spec.
- `--help` and `--version` work.
- Unknown commands and bad flags produce useful errors.

**Acceptance:** Tests using a CLI runner verify help output, version output, and unknown-command behavior.

### G4: `init` command (cli)

- Writes a default `designspec.config.ts` to the project root (using bundled adapters and referencing the scaffolded SD config by relative path).
- Writes an example `AGENT.md` with a starter prompt for a coding agent.
- Writes a starter `style-dictionary.config.cjs` (CSS custom properties output by default) referenced from the generated `designspec.config.ts`, so the user sees a connected, runnable setup out of the box. See PRD Resolved Decision #3 — there is no in-package runtime fallback; this scaffolded file is the only SD config.
- Refuses to overwrite each of the three files independently (warns, leaves the existing file alone, continues with the rest of `init`, exits non-zero if any was skipped).

**Acceptance:** Test in a temp directory creates all three files; a second invocation against the same directory refuses to overwrite each one independently and exits non-zero.

### G5: `pull` command (cli)

- Loads config, calls source `pull()`, runs pipeline, calls each emitter's `emit()` in order.
- `--dry-run` flag prints actions without writing.
- Reports a summary at the end (counts, paths, warning count).
- Subcommands `pull tokens` and `pull components` filter the IR before emission (or skip emitters that would not produce output).
- **Partial failure semantics:** when one emitter fails, the others still run. The exit code reflects whether any emitter failed (non-zero per the error-handling section of the technical spec). The summary clearly distinguishes succeeded and failed emitters.

**Acceptance:** Integration test against a fixture file produces expected files; `--dry-run` produces no files but prints the plan; a partial-failure test (one emitter forced to throw) verifies the other emitter still produces its output and the exit code reflects the failure.

### G6: `validate` command (cli)

- Loads config, runs source adapter with extra checks enabled.
- Each issue conforms to the shared `Issue` / `IssueLocation` shape defined in B4 / the technical spec's CLI surface section: `severity`, `source: 'validate'` (or the originating subsystem when relayed), `message`, and an optional `location` carrying `componentName?`, `slotName?`, `tokenName?`, `figmaNodeId?`, and a pre-built `figmaUrl?` deep link.
- `--json` outputs `{ issues: Issue[] }`; default outputs human-readable text with one issue per line, severity-prefixed, ending with the deep link when available.
- Slot-level issues populate `figmaNodeId` from `Slot.nodeId` (per Resolved Question #5); component-level issues from `Component.source.nodeId`.

**Acceptance:** Integration test against a known-broken fixture asserts (a) the JSON shape matches `Issue` exactly, (b) at least one issue is component-scoped and one is slot-scoped, (c) the slot-scoped issue's `figmaNodeId` matches the slot's IR `nodeId`, and (d) `figmaUrl` is a well-formed Figma deep link.

### G7: Output formatting and exit codes (cli)

- Use `chalk` for color, `ora` for spinners; degrade cleanly in non-TTY (CI).
- Errors go to stderr, normal output to stdout.
- Exit codes follow the technical spec's error handling section.

**Acceptance:** Manual review plus a smoke test.

### G8: Change manifest (cli)

- After every successful `pull`, write `.designspec/last-pull.json` per the schema in the technical spec.
- Identity matching across runs uses `Component.id` (Figma component key) and `TokenVariable.id` (Figma variable key) — **not** `name` — so a rename is detected as a rename rather than a remove+add.
- Compute the four buckets per category (`components` and `tokens`):
  - `added`: id present in current run, absent in previous.
  - `removed`: id present in previous run, absent in current.
  - `renamed`: same id, different `name`. Emit `{ from: <previousName>, to: <currentName> }`.
  - `modified`: same id, same name, but content hash differs (a renamed entry whose content also changed appears in `renamed` only — agents are expected to handle the rename plus inspect the diff).
- Content hash for components: stable JSON-stringify of the `Component` minus `id` (used as the matching key) and minus `source.nodeId` (which can change when a designer moves the component within the file without altering it semantically). Field key order is sorted; arrays are not reordered.
- Content hash for tokens: stable JSON-stringify of the `TokenVariable` minus `id`. Includes all per-mode values and any alias references.
- Aggregate `Issue` records from source, transforms, and emitters into the manifest's `issues` array — preserving each issue's `source` field so consumers can tell where it came from.
- Print a one-screen human-readable summary on stdout (counts plus the first few names per category, with renames rendered as `OldName → NewName`).
- The `.designspec/` directory is created if it does not exist.

**Acceptance:** Integration test runs `pull` twice against a fixture file with four deliberate changes between runs: one added, one modified (same id, same name, content differs), one renamed (same id, different name), one removed. The second manifest must place each item in exactly one bucket and recognize the rename via id (not report it as removed+added).

---

## Epic H: Documentation and examples (repo)

### H1: README (repo)

- Quickstart (install → init → pull → look at output).
- Brief explanation of what the tool is and is not.
- Architecture diagram (the small one from `/docs/README.md`).
- Link to `/docs`.

**Acceptance:** A new user following the README on a clean machine reaches working output in under 10 minutes.

### H2: Component spec format reference (repo)

- Full schema documentation for the MDX frontmatter.
- Examples for each prop kind, slot, variant matrix.
- Example of a manually annotated body (content outside delimiters).

**Acceptance:** Documentation page exists and is linked from the README.

### H3: Configuration reference (repo)

- Every config field documented with type, default, description.
- Example transforms with code.
- Subpath import examples for the bundled adapters.

**Acceptance:** As above.

### H4: Designer guidelines (repo)

- How to name components for clean output.
- How to use Figma component properties effectively.
- How to use the description field.
- Common pitfalls (deeply nested components, instance overrides, mixed naming conventions).

**Acceptance:** Document exists; reviewed by at least one designer.

### H5: End-to-end example (repo, examples/basic)

- A small Figma file (template provided or screenshot-documented).
- A repository at `examples/basic` showing the full setup with a real `designspec.config.ts`.
- An `AGENT.md` with a starter prompt for a coding agent that produces a plausible component implementation.
- A walkthrough document showing: change Figma → run `designspec pull` → see diff → prompt agent → review PR.

**Acceptance:** Walkthrough is reproducible by a new user end to end.

---

## Definition of Done (per story, where applicable)

- Code compiles and passes lint and typecheck.
- Unit tests cover the new behavior.
- Public APIs are exported from the package's `index.ts` if intended for users.
- Doc updates land in the same change when behavior or surface changes.
- Changeset added (`pnpm changeset`) when the change is user-visible.

## Non-functional checks before v1 release

- Run on Node 20 and Node 22 (CI matrix).
- Verify on macOS, Linux (CI), Windows (manual or GH Actions matrix).
- Audit dependency tree per package (`pnpm audit -r`) and remove anything unused.
- Verify each published package contains only the intended files (`pnpm pack` per package and inspect).
- Verify that `pnpm add -D designspec` in a clean project pulls the four `@designspec/*` packages transitively and that subpath imports resolve.
