# Context (synthesized from DOC sources)

Four documents classified as DOC. Notes are appended verbatim by topic, attributed by source.

DOC sources:
- `/home/maurice/Projects/gherrink-designspec/docs/vision.md`
- `/home/maurice/Projects/gherrink-designspec/docs/README.md`
- `/home/maurice/Projects/gherrink-designspec/docs/adr/README.md`
- `/home/maurice/Projects/gherrink-designspec/docs/backlog.md`

---

## Topic: Project vision and identity

- source: `docs/vision.md`
- `designspec` exists because design intent is lost in translation. Designers express component structure, variants, and tokens in Figma; developers re-express them in code; AI coding agents often repeat that re-expression poorly because they receive screenshots or raw API dumps rather than structured intent.
- The unique value is **not** code generation. Other tools already generate code from Figma, often badly. `designspec` deliberately stops one step earlier: it produces a spec that captures *what* a component is, leaving *how* it is implemented to the agent or developer who knows the project.
- Working name: **designspec** (verify npm/GitHub availability before committing). Per `prd.md` Resolved Decision #8, the name is confirmed and the npm organization `@designspec` is reserved.

## Topic: North Star Scenario

- source: `docs/vision.md`
- A frontend developer pulls the latest Figma changes with one command. They hand the updated specs to their coding agent with a clear instruction. They get a pull request that respects the project's existing patterns, accessibility requirements, and component library — not generic generated code that needs to be rewritten.

## Topic: Design Principles

- source: `docs/vision.md`
- **Design is the source of truth, code is not.** Sync flows in one direction: Figma → spec → code.
- **Specs describe intent, not implementation.** A spec describes "a card with a title slot, an optional image slot, and three elevation variants." It does not describe "a `<div>` wrapped in a `<section>` with these Tailwind classes."
- **Configurable, not opinionated about output.** Every project's conventions differ. The pipeline and output paths are user-defined.
- **Garbage in, garbage out — and we say so.** A messy Figma file produces messy specs. The tool documents the design conventions that make output useful and refuses to paper over structural problems.
- **Composable functions over plugins.** Transforms are pure functions over an intermediate representation. No plugin loader, no dependency injection container, no lifecycle hooks. The mental model fits in one page.
- **Source- and emitter-agnostic core.** The intermediate representation knows nothing about Figma or MDX. Sources and emitters are interchangeable adapters. v1 ships one of each (Figma source; MDX + Style Dictionary emitters), but adding more is an additive change, not a redesign.

## Topic: Non-Goals (vision-level)

- source: `docs/vision.md`
- Generating final, project-ready code from Figma.
- Two-way synchronization (code → Figma).
- Reproducing page or screen layouts.
- Replacing design system documentation tools (Storybook, Zeroheight, Supernova).
- Real-time sync, webhooks, or hosted services. `designspec` is a CLI invoked by a developer or CI job.

## Topic: Success and failure narratives

- source: `docs/vision.md`
- **Success (six months after v1):** Frontend developers using AI coding agents report measurably less rework on Figma-derived components. At least one external project has adopted `designspec` and published their config as a reference. The component spec format has stabilized enough to commit to backwards compatibility. The token pipeline is essentially "Style Dictionary with a Figma source"; we have not been pulled into reinventing token transformation.
- **Failure:** The tool produces output only for "perfect" Figma files and breaks on real ones. The MDX spec format is so abstract that agents fill in the wrong details, or so concrete that it is just code. Maintenance burden grows because we said yes to bidirectional sync, page layouts, or framework-specific output. The project is indistinguishable from Locofy, Anima, or Figma Code Connect.

## Topic: Reading order for the planning artifacts

- source: `docs/README.md`
- Recommended reading sequence for humans and AI agents:
  1. `vision.md` — what this is and why it exists.
  2. `prd.md` — product requirements: users, scenarios, functional and non-functional requirements.
  3. `v1-scope.md` — what is in and out of v1, with acceptance criteria.
  4. `technical-spec.md` — architecture, data flow, IR schema, MDX output format, CLI surface.
  5. `adr/` — ADRs explain each significant choice. ADR-0007 covers the multi-package split and is worth reading alongside the technical spec.
  6. `backlog.md` — epics and stories ready for execution.
- Status: Draft, planning complete. All open questions raised during planning are resolved (PRD's *Resolved Decisions* section and the technical spec's *Resolved Technical Questions* section). Net-new questions arising during implementation should be raised as ADRs or as issues against the relevant document, not appended inline.

## Topic: Architecture in one diagram

- source: `docs/README.md`
- ```
  [ design source ]  ──>  [ core IR + pipeline ]  ──>  [ emitters ]
     e.g. @designspec/figma     @designspec/core      e.g. @designspec/mdx
                                                           @designspec/style-dictionary

                            orchestrated by `designspec` (the CLI)
  ```

## Topic: ADR conventions

- source: `docs/adr/README.md`
- Each ADR captures one significant decision: context, options considered, decision, consequences. ADRs are immutable once accepted; if a decision is reversed, a new ADR supersedes the old one. Format follows a lightweight version of Michael Nygard's template.
- Status legend: **Proposed** (under discussion), **Accepted** (committed), **Superseded by ADR-XXXX** (replaced), **Deprecated** (no longer relevant but kept for history).

## Topic: Backlog — Epic structure

- source: `docs/backlog.md`
- Epics A–H group related work toward a v1 release. Stories are scoped as a single coherent piece of work — small enough that an AI coding agent can complete one without losing context, large enough to be meaningful. Estimates are deliberately omitted. Within an epic, stories are ordered as a suggested sequence; across epics, dependencies are documented at the epic level.

## Topic: Backlog — Dependency graph between epics

- source: `docs/backlog.md`
- ```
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
- Epics A and B block everything. Epic C depends on B. Epics D, E, F can run in parallel after B and C. Epic G needs at least one source and one emitter to integrate. Epic H tracks alongside G.

## Topic: Backlog — Epic catalog (one-line summaries)

- source: `docs/backlog.md`
- **Epic A — Repository scaffolding (repo)**: pnpm workspace, root tsconfig, `@antfu/eslint-config` (no separate Prettier; Biome deferred), CI on Node 20 + 22, changesets fixed-versioning, foundational docs (LICENSE MIT, README, CONTRIBUTING, CODE_OF_CONDUCT). Stories A1–A5.
- **Epic B — Core IR and interfaces (core)**: IR types (B1), Zod schemas + `validateIr` (B2), IR helpers `findComponent`/`findToken`/`mapComponents`/`mapTokens` (B3), `SourceAdapter`/`Emitter`/`Logger`/`Issue`/`IssueLocation` types + minimal Logger (B4), Config types + `defineConfig` + `validateConfig` Zod-backed (B5).
- **Epic C — Pipeline and transforms (core)**: Transform interface and pipeline runner (C1), built-in `filter` (C2), `rename` (C3), `groupVariants` (C4), `annotate` (C5).
- **Epic D — Figma source adapter (figma)**: REST client + auth (D1), fetch endpoints (D2), rate-limit/retry (D3), Variables → Token IR (D4), component traversal (D5), variant grouping (D6), property extraction (D7), native slot extraction (D8), token reference detection (D9), description extraction (D10), `figmaSource()` factory (D11).
- **Epic E — MDX emitter (mdx)**: Frontmatter serializer (E1), body serializer with Notes section (E2), file writer with delimiter preservation (E3), cleanup of removed components (E4), `mdxEmitter()` factory (E5).
- **Epic F — Style Dictionary emitter (sd)**: Token IR → SD source (F1), default SD config exported as `defaultSdConfig` and scaffolded by `init` (F2), SD invocation wrapper (F3), `styleDictionaryEmitter()` factory (F4).
- **Epic G — CLI (cli)**: Package wiring + subpath re-exports (G1), config loader using jiti/tsx (G2), CLI entry + commander (G3), `init` writing three files independently (G4), `pull` with partial-failure semantics (G5), `validate` with `--json` and Issue shape (G6), output formatting + exit codes (G7), change manifest with id-based identity matching (G8).
- **Epic H — Documentation and examples (repo)**: README quickstart (H1), component spec format reference (H2), configuration reference (H3), designer guidelines (H4), end-to-end example at `examples/basic` (H5).

## Topic: Definition of Done (per story)

- source: `docs/backlog.md`
- Code compiles and passes lint and typecheck.
- Unit tests cover the new behavior.
- Public APIs are exported from the package's `index.ts` if intended for users.
- Doc updates land in the same change when behavior or surface changes.
- Changeset added (`pnpm changeset`) when the change is user-visible.

## Topic: Non-functional checks before v1 release

- source: `docs/backlog.md`
- Run on Node 20 and Node 22 (CI matrix).
- Verify on macOS, Linux (CI), Windows (manual or GH Actions matrix).
- Audit dependency tree per package (`pnpm audit -r`) and remove anything unused.
- Verify each published package contains only the intended files (`pnpm pack` per package and inspect).
- Verify that `pnpm add -D designspec` in a clean project pulls the four `@designspec/*` packages transitively and that subpath imports resolve.

## Topic: Tooling notes (informational)

- source: `docs/backlog.md` (Epic A1)
- ESLint via `@antfu/eslint-config` (flat config). Formatting is handled by `@antfu/eslint-config`'s stylistic rules; **no separate Prettier config in v1** (Prettier would duplicate the same rules).
- **Biome is a future revisit candidate** (single Rust-based tool replacing ESLint + Prettier, much faster); deferred for v1 because it has weaker TypeScript-aware rule coverage and a smaller plugin ecosystem than typescript-eslint.
