# v1 Scope

## Goal of v1

Ship a working CLI that one real project can adopt and use end-to-end: pull tokens, pull components, hand the output to an AI coding agent, get sensible code changes back. Treat v1 as a proof of concept whose primary purpose is to validate the abstract component spec format against real designer/developer workflows.

The architecture is source- and emitter-agnostic from day one (see ADR-0007). v1 ships exactly one source (`@designspec/figma`) and two emitters (`@designspec/mdx` for components, `@designspec/style-dictionary` for tokens), plus a companion Figma plugin (`@designspec/figma-plugin`) that exports the same on-disk artifacts the source adapter consumes. Other adapters are explicitly out of scope for v1 but the interfaces in `@designspec/core` are designed to accept them later without breaking changes.

## In Scope

### Figma source acquisition

- Two raw artifacts on disk under a configurable directory (default `./.designspec/figma/`): `file.json` (mirror of the Figma file response), `variables.json` (mirror of the Variables response), plus `source.meta.json` carrying per-artifact provenance (source, fetch time, plugin version where applicable).
- Each artifact's source is configured explicitly per artifact in `designspec.config.ts`: `rest` (the source adapter fetches and writes) or `plugin` (the user runs the Figma plugin and drops the export into the artifacts directory).
- A Figma plugin (`@designspec/figma-plugin`, sixth top-level package) that exports `file.json`, `variables.json`, or both — required for any user whose plan tier blocks the corresponding REST endpoint (Variables = Enterprise scope; file = 6/month Tier 1 budget for View/Collab seats and out-of-team files).
- v1 distribution of the plugin: built artifact in the repo, imported into Figma via "Plugins → Development → Import plugin from manifest." Figma Community submission is a v1.x candidate.
- No fail-soft for missing artifacts — when a configured `rest` source fails, the CLI errors out with a clear message pointing at the alternative (switch the artifact to `plugin` and run it).
- Format and rationale: see [ADR-0009](./adr/0009-figma-plugin-and-source-artifacts.md).

### Token pipeline

- Fetch Figma Variables (collections, variables with all modes, aliases) via the Figma Variables API.
- Map to a Style Dictionary–compatible source format (JSON).
- Wrap Style Dictionary execution behind the CLI.
- Ship a default SD config that the user extends or replaces.
- Support multi-mode tokens (e.g. light/dark) via SD's standard mode handling.

### Component pipeline

- Fetch components and component sets.
- Extract component properties: variant properties, boolean properties, text properties, instance swap properties, and **slot properties** (native Figma Slots, exposed via the REST API as `componentPropertyDefinitions[*].type === 'SLOT'`).
- Group Figma variant components into a single parametric Component IR entry.
- Detect token references on fills, strokes, effects, and typography.
- Read each native slot's name, description, and preferred values into the Slot IR; record whether the slot has default content. No heuristic inference of slots from auto-layout structure.
- Read the Figma component description as the spec's prose body, verbatim and unmodified (English-default; language-aware processing is a v2 concern).

### Pipeline / transforms

- Define a `Transform` interface: pure function, IR in, IR out.
- Ship built-in transforms: `filter`, `rename`, `groupVariants`, `annotate`.
- Pipeline composition is a plain array of transforms in the config.

### MDX output

- One MDX file per component at a configurable path.
- Frontmatter contains a minimal machine contract: identity, source, and a structured `component` block (variants, props, slots, tokens used, sub-components composed). Empty arrays are omitted.
- Body opens with a *schematic* — an XML-shaped diagram that conveys the component's surface in a single block — followed by ordered reference sections (Variants, Props, Slots, Tokens, Notes, Source).
- A spec describes the surface of *this* component only — never any descendant. Sub-components appear as leaves in the schematic; their own surface lives in their own MDX file.
- Output is deterministic and diff-friendly (stable key ordering, stable formatting, no timestamps).
- Components removed in Figma have their MDX files deleted on next `pull`. The change manifest records the removal.
- Format spec: see [`technical-spec.md` § MDX Output Format](./technical-spec.md) and the design rationale in [ADR-0008](./adr/0008-component-spec-format.md).

### Change manifest

- After every `pull`, write `.designspec/last-pull.json` summarizing additions, modifications, renames (`{ from, to }`, matched by stable Figma id so renames are not reported as remove+add), and removals across components and tokens, plus an `issues` array (the shared `Issue` shape used across the system — see technical spec).
- Print a human-readable summary on stdout.
- Schema is documented in the technical spec and committed under semver from v1.

### CLI

- `designspec init` — scaffold a default `designspec.config.ts` and example agent prompt.
- `designspec pull` — full pull: tokens then components.
- `designspec pull tokens` — tokens only.
- `designspec pull components` — components only.
- `designspec validate` — report Figma hygiene issues without writing output.

### Configuration

- `designspec.config.ts` (TypeScript) is the only supported config format in v1.
- Config is type-safe via exported types.
- Auth via environment variable (`FIGMA_TOKEN`).

### Documentation

- README with quickstart and a 5-minute example.
- Component spec format reference.
- Configuration reference.
- Designer guidelines: how to structure a Figma file for good output.
- One end-to-end example repository (Figma file + project + agent prompt).

## Out of Scope (v1)

- Pages, screens, layouts.
- Code generation in any framework.
- Two-way sync.
- Plugin system, third-party transforms.
- Watch mode, webhooks, hosted services.
- Direct agent invocation (the user calls the agent themselves).
- Multi-file Figma projects (Figma teams, libraries spanning multiple files).
- Instance overrides as first-class data (we record their existence but do not flatten them in v1).
- Animation, prototyping data, interactions.
- JSON or YAML config formats.
- A Web UI of any kind.
- Additional source adapters (Sketch, Penpot, Tokens Studio JSON, etc.) — architecture supports them; v1 does not ship them.
- Additional emitters (JSON, YAML, JSX, framework-specific output) — same as above.

## Acceptance Criteria for v1

The following must all be true to ship v1:

1. Running `designspec init && designspec pull` against a prepared example Figma file produces a non-empty `tokens/` Style Dictionary source and at least three component MDX files at the configured paths, with no errors.
2. Re-running `designspec pull` against an unchanged Figma file produces zero file changes (deterministic output).
3. Modifying a single component variant in Figma and re-running `designspec pull` produces a diff localized to that one component's MDX file, and `.designspec/last-pull.json` lists exactly that component under `components.modified`.
4. Deleting a component in Figma and re-running `designspec pull` removes its MDX file and lists it under `components.removed` in the manifest.
5. The example project's documentation includes a worked example: Figma change → CLI run → agent prompt → resulting code change.
6. `designspec validate` against a deliberately broken Figma file produces a structured report listing each issue with severity and location.
7. Test coverage on the IR mappers, transforms, the MDX emitter, and the Style Dictionary emitter is meaningful (not measured by percentage, but every public function has at least one test against a fixture).
8. Documentation covers: install, configure, pull, validate, write transforms, designer guidelines.
9. The project has a CI pipeline running lint, typecheck, and tests on every PR.

## Explicit Non-Goals for the v1 Release

- We do not need a polished landing page.
- We do not need a logo or brand identity.
- We do not need integrations with existing tools beyond Style Dictionary.
- We do not need to support every Figma feature edge case. Document gaps clearly.

## v2 Candidates (do not implement in v1)

Recorded here so they are not lost, and so v1 design does not preclude them:

- Page / screen layout extraction.
- Plugin system for third-party transforms.
- Watch mode with file or polling triggers.
- Figma Community submission of `@designspec/figma-plugin` for one-click install.
- Figma plugin companion for in-Figma annotation (semantic role, ARIA hints) — distinct effort from the v1 source-export plugin.
- Multi-file project support.
- Direct agent integration (e.g. an `apply` command that drives a coding agent).
- Output formats other than MDX (JSON, YAML, JSX).
- Per-variant slot/prop presence encoded in `VariantMatrix.entries` (machine-checkable). v1 records inconsistencies as human-readable notes only; see technical spec, resolved question #3.
- Atomic write-and-swap for `pull`. v1 writes directly and relies on Git for recovery; see technical spec, resolved question #4.
