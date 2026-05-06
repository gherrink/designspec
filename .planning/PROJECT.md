# designspec

## What This Is

`designspec` is a CLI plus a small set of supporting npm packages that pull components and design tokens from a design source (Figma in v1; the core is source-agnostic), run them through a configurable functional pipeline, and emit MDX component specs together with Style Dictionary token output. It is built for frontend developers and AI coding agents who need structured design intent — what a component is, what it varies along, what tokens it consumes — rather than generated code or screenshots.

## Core Value

**Capture design intent as structured, diff-friendly specs that AI coding agents can act on — and stop one step short of code generation.** If everything else fails, the MDX spec format and the Figma → spec sync direction must work; nothing else in the project matters more than that.

## Requirements

### Validated

<!-- Shipped and confirmed valuable. -->

(None yet — pre-v1; ship to validate.)

### Active

<!-- Current scope. Building toward these. See REQUIREMENTS.md for full list. -->

- [ ] Figma source adapter pulls files, variables, components, slots, and token bindings (REQ-figma-fetch, REQ-token-extract, REQ-component-extract, REQ-token-reference-detection)
- [ ] Core package exposes IR, interfaces, pipeline runner, and `defineConfig` (REQ-pipeline-transforms, REQ-typescript-config, REQ-non-functional, REQ-constraints)
- [ ] MDX emitter writes one spec per top-level component with stable, deterministic output and preserved user-authored regions (REQ-mdx-emit)
- [ ] Style Dictionary emitter wraps SD with a scaffolded user-owned config and no runtime fallback (REQ-style-dictionary-wrap)
- [ ] CLI provides `init`, `pull`, `pull tokens`, `pull components`, `validate` with `--dry-run` and `--json` where applicable (REQ-cli-commands, REQ-error-messages, REQ-validate-hygiene, REQ-change-manifest)

### Out of Scope

<!-- Explicit boundaries. Includes reasoning to prevent re-adding. See REQUIREMENTS.md "Out of Scope" for the full table. -->

- Code generation in any target framework — `designspec` deliberately stops at the spec; agents/developers own the code (vision principle "specs describe intent, not implementation")
- Two-way sync (code → Figma) — rejected by ADR-0003; design is the source of truth
- Plugin system / third-party transform packages — ADR-0004 keeps v1 to a functional pipeline, no plugin loader
- Page or screen layout extraction — out of scope by vision and PRD
- JSON / YAML config formats — ADR-0005 commits TypeScript-only config in v1
- Hosted UI, web dashboard, Figma plugin, webhooks, watch mode — `designspec` is a CLI invoked by a developer or CI
- Multi-file Figma projects — single file in v1
- Drift detection on locally-edited generated content — deferred to v2

## Context

**Domain:** Design-to-code handoff for projects using AI coding agents. Existing tools either generate code (Locofy, Anima, Figma Code Connect — often badly) or produce hosted documentation (Storybook, Zeroheight, Supernova). `designspec` occupies a different niche: it produces a *spec* — structured, plain-text, AI-agent-readable — and stops there.

**Architecture (single diagram):**

```
[ design source ]  ──>  [ core IR + pipeline ]  ──>  [ emitters ]
   @designspec/figma     @designspec/core         @designspec/mdx
                                                  @designspec/style-dictionary

                       orchestrated by `designspec` (CLI)
```

**Five npm packages from day one** (ADR-0007): `@designspec/core`, `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary`, plus `designspec` (CLI; bundles the four). Single-install user experience preserved (`pnpm add -D designspec`). Synchronized releases in v1.

**Key principles:**
- Design is the source of truth; sync is one-way (Figma → spec → code).
- Specs describe intent, not implementation.
- Configurable, not opinionated about output paths or pipeline composition.
- Garbage in, garbage out — refuse to paper over structural problems in the source.
- Composable functions over plugins — transforms are pure `(ir, ctx) => ir`.
- Source- and emitter-agnostic core.

**Reading order for the canonical docs** (see `docs/README.md`): vision → prd → v1-scope → technical-spec → adr/ → backlog. All open questions raised during planning are resolved (PRD *Resolved Decisions* #1–#8, technical-spec *Resolved Technical Questions* #1–#5).

## Constraints

- **Tech stack — runtime**: Node.js active LTS, currently Node 20+ (CON-build-release, REQ-non-functional/portability) — keeps the dependency surface modern and aligns with the platforms users actually run.
- **Tech stack — language**: TypeScript across all packages; built with `tsup` to ESM + CJS + `.d.ts` (CON-build-release) — single language for IR/types/CLI lets us export schemas as part of the public surface.
- **Tech stack — package manager**: pnpm workspace (backlog Epic A1) — chosen for its workspace ergonomics and the synchronized-releases model.
- **Tech stack — testing**: Vitest with fixture-based tests; unit, snapshot, and integration tiers; **no live Figma API calls in CI** (CON-testing-strategy) — a manual `pnpm test:live` target hits a known Figma file with credentials available locally.
- **Tech stack — releases**: Changesets, fixed-versioning across the five packages in v1 (CON-build-release, ADR-0007) — independent versioning is a candidate for later.
- **Tech stack — linting**: `@antfu/eslint-config` (flat config); no separate Prettier config in v1; Biome deferred (backlog tooling notes) — Prettier would duplicate antfu's stylistic rules; Biome's TS-aware coverage is still weaker than typescript-eslint.
- **Compatibility — platforms**: macOS, Linux, Windows (REQ-non-functional/portability) — CI matrix on Node 20 + 22; Windows verified manually or via GH Actions matrix.
- **Compatibility — IR contract**: `SourceAdapter` and `Emitter` interfaces in `@designspec/core` are public from v1 and follow semver (CON-source-emitter-interfaces, ADR-0007) — adapters and emitters can evolve only in semver-compatible ways.
- **Compatibility — output schemas**: MDX frontmatter schema and `last-pull.json` change-manifest schema are committed under semver from v1 (CON-mdx-output-format, CON-change-manifest-schema, REQ-non-functional/stability) — both are protocols downstream tools can rely on.
- **Determinism**: Two runs against the same Figma file version must produce byte-identical output. Emitters MUST strip `source.pulledAt`; no timestamps in emitted MDX (CON-mdx-stability-rules, REQ-non-functional/determinism).
- **Performance**: A typical Figma file (≤200 components, ≤500 tokens) completes a full `pull` in under 30 seconds excluding network time (REQ-non-functional/performance).
- **Security**: Figma personal access tokens read from `FIGMA_TOKEN` env var only; **never written to disk by the tool** (REQ-constraints).
- **Network**: Figma REST API rate limits handled with exponential backoff + jitter on 429, max 3 retries (CON-error-handling, REQ-error-messages).
- **License**: MIT (ADR-0006) — maximum compatibility with downstream commercial and closed-source consumers.

## Key Decisions

<decisions>

All seven entries below were committed as Accepted ADRs during planning (`docs/adr/0001`–`0007`). They are LOCKED: supersession requires a new ADR, not a planning revision. PRD Resolved Decisions #1–#8 and technical-spec Resolved Technical Questions #1–#5 are similarly settled and should not be re-litigated.

### Architecture & Packaging
- **D-01 (LOCKED, ADR-0007)**: Five packages from v1 — `@designspec/core`, `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary`, `designspec` (CLI). Single-install UX via `designspec`; subpath re-exports for config authors. Synchronized releases. `SourceAdapter`/`Emitter` semver-committed from v1. Fallback if marginal complexity proves problematic during v1: merge `mdx` and `style-dictionary` into `core` via a superseding ADR; `figma` always remains separate.
- **D-02 (LOCKED, ADR-0006)**: License is **MIT**. Revisitable at next major version with a new ADR; existing releases retain MIT.

### Sync direction & format
- **D-03 (LOCKED, ADR-0003)**: One-way sync, Figma → spec → code. CLI overwrites generated portions unconditionally. Drift detection deferred. Two-way sync rejected. MDX body has a delimited generated reference section bounded by `<!-- designspec:reference:start -->` / `<!-- designspec:reference:end -->`; content outside the delimiters is preserved.
- **D-04 (LOCKED, ADR-0002)**: MDX is the component spec format. YAML frontmatter holds structured metadata; body holds verbatim Figma description plus the delimited generated section. v1 does not commit to actual MDX runtime features (no JSX in body); files are MDX-shaped, not MDX-required.

### Token pipeline
- **D-05 (LOCKED, ADR-0001)**: Wrap Style Dictionary in `@designspec/style-dictionary`. The CLI bundles it as a default emitter. `designspec init` scaffolds `style-dictionary.config.cjs` (CSS custom properties) which the user then owns and edits. **No in-package runtime fallback** — missing SD config path at pull time → CLI errors out.

### Pipeline & extensibility
- **D-06 (LOCKED, ADR-0004)**: Functional pipeline; **no plugin system in v1**. Transforms are `(ir, ctx) => ir` (pure, synchronous). Built-ins exported from core: `filter`, `rename`, `groupVariants`, `annotate`. Users compose them as a plain array in `designspec.config.ts`. Async transforms not supported in v1; addable in v1.x without breaking the IR contract.
- **D-07 (LOCKED, ADR-0005)**: TypeScript-only config in v1 via `designspec.config.ts` at project root. Loaded with `jiti`/`tsx`/Bun-native. `defineConfig` helper exported from `@designspec/core` and re-exported from `designspec`. JSON/YAML config formats not on the v1 roadmap.

</decisions>

### Working decisions tracked elsewhere

| Decision | Rationale | Outcome | Source |
|----------|-----------|---------|--------|
| Style Dictionary scaffold has no runtime fallback | Forces explicit user ownership of token output; matches "configurable, not opinionated about output" | — Pending v1 ship | ADR-0001 / PRD Resolved Decision #3 |
| Slot extraction uses native Figma Slots only | No heuristic inference from auto-layout structure or naming conventions; "garbage in, garbage out" | — Pending v1 ship | technical-spec Resolved Question #1 |
| Token reference detection requires explicit `boundVariables` | No value-based inference; strict matching; opt-in `transforms.inferTokens()` for backfill | — Pending v1 ship | ADR-0004 area / technical-spec Resolved Question #2 / PRD Resolved Decision #7 |
| Inconsistent variants emit union + `Component.notes` entry | Per-variant slot/prop encoding deferred to v2 | — Pending v1 ship | technical-spec Resolved Question #3 |
| `pull` writes directly (no atomic swap) | Users are in a Git working tree; Git provides recovery | — Pending v1 ship | technical-spec Resolved Question #4 |
| `Slot.nodeId` carried in IR but never serialized by emitters | Lets `validate` deep-link at slot precision without polluting MDX | — Pending v1 ship | technical-spec Resolved Question #5 |
| Change manifest uses stable Figma IDs for identity | Renames detected as `{ from, to }`, not remove+add; identity matching is by ID, not name | — Pending v1 ship | PRD Resolved Decision #6 |
| Project name `designspec` confirmed; npm `@designspec` reserved | Resolves the "verify availability" caveat from vision.md | ✓ Good (per PRD Resolved Decision #8) | PRD §Resolved Decisions |

---
*Last updated: 2026-05-06 after initial roadmap synthesis from `.planning/intel/` (14-doc ingest).*
