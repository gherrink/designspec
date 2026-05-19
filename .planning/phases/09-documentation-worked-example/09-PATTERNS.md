# Phase 9: Documentation & worked example — Pattern Map

**Mapped:** 2026-05-19
**Files analyzed:** 8 (4 new docs, 4 modifies, 2 deletes — deletes need no analog)
**Analogs found:** 8 / 8

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `docs/mdx-format.md` (NEW) | canonical user-doc / reference | request-response (reader looks up format → finds answer) | `docs/technical-spec.md` § MDX Output Format (L334–662) | exact (same role: format reference with code blocks + tables) |
| `docs/configuration.md` (NEW) | canonical user-doc / reference | request-response | `docs/technical-spec.md` § Configuration File (L685–729) + `packages/cli/README.md` § Programmatic API | role-match (closest = technical-spec config section; CLI README is the surface this doc links into) |
| `docs/designer-guidelines.md` (NEW) | canonical user-doc / guideline prose | narrative | `docs/v1-scope.md` + `docs/vision.md` (Principle #4 "garbage in, garbage out") | role-match (no existing guideline doc; v1-scope is the closest "what designers need to know" prose) |
| `docs/transforms.md` (NEW) | canonical user-doc / reference | request-response | `docs/technical-spec.md` § Transforms (L663–725) + `packages/cli/src/templates/designspec.config.template.ts:78–84` | exact (technical-spec defines the contract; template carries the user-facing idiom block) |
| `README.md` (MODIFY — full rewrite) | project README | request-response (landing/onboarding) | `packages/cli/README.md` (177 lines, ship-ready quickstart structure) | exact (same role: install + quickstart + commands + see-also) |
| `docs/README.md` (MODIFY — extend) | docs index / reading-order | navigation | `docs/README.md` itself (current shape stays; new section appended) | self-analog (extend in place) |
| `packages/figma-plugin/README.md` (MODIFY — expand 4→~80 lines) | package README | request-response (install + workflow walkthrough) | `packages/cli/README.md` (canonical comprehensive package README) | exact (same role, same audience layer) |
| `packages/cli/README.md` (MODIFY — line ~165 forwarding pointer only) | package README (forwarding pointer fix) | n/a — single-line edit | self (existing structure stays) | n/a (surgical edit, not pattern-copy) |
| `docs/examples/component-spec.mdx` (DELETE) | n/a | n/a | n/a | DELETE — no analog needed |
| `docs/examples/designspec.config.ts` (DELETE) | n/a | n/a | n/a | DELETE — no analog needed |

## Pattern Assignments

### `docs/mdx-format.md` (NEW — canonical reference)

**Analog:** `docs/technical-spec.md` § MDX Output Format (lines 334–662)

**Front-matter / heading pattern** (analog L334–339):
```md
## MDX Output Format

Each component is emitted to `<componentsOutDir>/<kebab-name>.mdx`. The file has two parts: frontmatter (YAML) and body (Markdown). The body opens with a *schematic* — an XML-shaped diagram that conveys the component's surface in a single block — and is followed by ordered reference sections.

> **Format decision recorded in [ADR-0008](./adr/0008-component-spec-format.md).** This section is the canonical implementer reference; the ADR carries the rationale, alternatives, and consequences.
```
*Pattern:* one-paragraph lede stating what the file is, what shape it has; followed by a blockquote pointing at the ADR(s) that carry the rationale. The doc-as-canonical-implementer-reference / ADR-as-rationale split is the project's house pattern — copy it verbatim.

**Fenced-block convention for MDX examples** — pulled from real fixtures, NEVER fabricated (CONTEXT D-07):
````md
```xml
<Section-Dark-CTA-Card flow="column" gap="lg" padding="xl" background="background.section.dark">
  <Text characters={title}></Text>
  <Text characters={subtitle}></Text>
  <Button icon-leading="false" icon-trailing="true" icon-trailing-instance="icon/chevron-right" label="..." size="s" state="default" variant="primary" />
</Section-Dark-CTA-Card>
```
````
*Source:* `packages/mdx/tests/fixtures/mdx/section-dark-cta-card.mdx` lines 19–25. Use the fixture verbatim; do not paraphrase.

**Table style for grammar/contract sections** (analog L485–493 — escape table):
```md
| Source | Escape |
|---|---|
| `&` | `&amp;` (FIRST) |
| `<` | `&lt;` |
| `>` | `&gt;` |
```
*Pattern:* 2-column or 3-column tables for any "X → Y" contract (escapes, attribute order, NodeStyle keys). Always backticks around code-y values. Headers stay lowercase except acronyms.

**ADR cross-reference inline marker** (analog L450–453):
```md
> **Format change recorded in [ADR-0010](./adr/0010-tree-shaped-component-ir.md) (Accepted 2026-05-15).**
> The grammar below supersedes the v1 flat-XML grammar from [ADR-0008](./adr/0008-component-spec-format.md) (D8-20..D8-26 + WR-03 / CR-02 grammar notes).
> This subsection is the canonical implementer reference; the ADR carries the rationale, alternatives, and consequences.
```
*Pattern:* blockquote with **bold lede**, ADR link, supersession marker (when relevant), then the canonical-reference / rationale split sentence. Use this every place the doc anchors to an ADR. ADR-0008 sections superseded by 0010/0012 are referenced via THIS marker pattern, not duplicated (CONTEXT D-06).

**Voice/style cues:**
- Imperative, present tense ("Each component is emitted to…", "The walker renders them as attributes…").
- "MUST / MAY / SHOULD" used sparingly and only for normative contract statements.
- Code-fence language tags: `xml` for schematic, `yaml` for frontmatter, `md` or ```` ```mdx ```` for full-file examples, `ts` for TS, `jsonc` for JSON-with-comments.
- Body section order documented in fixed list form: `Schematic → Variants → Props → Slots → Geometry → Tokens → Notes` (CONTEXT D-09 — note: current contract drops the legacy `## Source` block per ADR-0012 D12-02, and inserts `## Geometry` between Slots and Tokens per Phase 8.6).

---

### `docs/configuration.md` (NEW — canonical reference)

**Analog:** `docs/technical-spec.md` § Configuration File (L685–729) for shape + `packages/cli/README.md` § Programmatic API (L135–168) for the user-facing voice. The doc LINKS to `packages/cli/README.md` for command/flag/exit-code detail — it does not duplicate (CONTEXT D-04).

**Canonical config example** — pulled verbatim from `packages/cli/src/templates/designspec.config.template.ts` (the file `designspec init` scaffolds — CONTEXT D-12). Do NOT use the smoketest config and do NOT use the legacy `docs/examples/designspec.config.ts` (deleted in this phase).

The template output (the literal scaffolded file) — copy verbatim and annotate with prose:
```ts
import { defineConfig, transforms } from 'designspec'
import { figmaSource } from 'designspec/figma'
import { mdxEmitter } from 'designspec/mdx'
import { styleDictionaryEmitter } from 'designspec/style-dictionary'

export default defineConfig({
  source: figmaSource({
    fileId: '<resolved-file-id>',
    source: {
      file: 'rest',          // or 'plugin'
      variables: 'rest',     // or 'plugin'
    },
  }),
  pipeline: [
    // Add transforms here. Built-ins available via the imported `transforms`:
    //   transforms.filter({ components: c => c.name !== 'Internal/Wip' }),
    //   transforms.rename({ tokens: t => t.replace(/^color\./, 'colors.') }),
    //   transforms.groupVariants({}),
    //   transforms.annotate({ components: { Button: { description: 'Primary action.' } } }),
  ],
  emitters: [
    mdxEmitter({}),
    styleDictionaryEmitter({
      sdConfig: './style-dictionary.config.cjs',
    }),
  ],
  outDir: './.designspec',
})
```

**Field documentation pattern** — borrowed from `packages/cli/README.md` § `designspec pull` (L46–55):
```md
- **Source.** `defineConfig({ source })` — typically `figmaSource({ fileId })` reading `FIGMA_TOKEN` from the env var. The token is never written to disk and never reaches log metadata (REQ-constraints).
- **Pipeline.** Each `Transform` is `(ir, ctx) => ir`, applied in the order declared in `defineConfig({ pipeline })`. Built-ins available via `transforms.{filter, rename, groupVariants, annotate}`.
- **Emitters.** Run sequentially under partial-failure semantics …
```
*Pattern:* **Bold field name.** followed by one-sentence definition, then a `—` (em dash) lead-in to detail. Cross-reference the requirement tag (`REQ-…`) or ADR (`ADR-0009`) in parentheses where the contract is binding.

**Output-layout block** — borrowed from `packages/cli/src/templates/designspec.config.template.ts:43–47` (the comment block in the template):
```ts
// v0.7 unified layout — every emitter writes a subtree under .designspec/.
// mdxEmitter   → .designspec/specs/<component>.mdx
// SD emitter   → .designspec/tokens/source/**/*.json (+ dist/*.css via SD config)
// Manifest     → .designspec/last-pull.json (+ .ir.json)
```
*Pattern:* render this as a markdown bullet-list in the doc body. Layout is canonical (CONTEXT D-11 / code_context bullet 4).

**Init-flow documentation pattern** (CONTEXT D-11 — init questions):
- Use a numbered list mirroring the order `init` actually prompts (file id, source-for-file, source-for-variables, commit-artifacts).
- Cross-reference `packages/cli/README.md#designspec-init` for the canonical command/flag/exit-code list. Do not restate flags.

**Voice/style cues:**
- Reference doc voice, not tutorial voice ("`figmaSource` reads `FIGMA_TOKEN`…", not "Now, let's set up your token").
- `FIGMA_TOKEN` is env-only — never on disk, never in config (REQ-constraints). Restate this constraint where `figmaSource` is documented.
- Forward-link to `docs/transforms.md` for the pipeline detail; this doc only documents the **shape** of `pipeline: Transform[]`.

---

### `docs/designer-guidelines.md` (NEW — guideline prose)

**Analog:** `docs/v1-scope.md` § Component pipeline (L29–35) + `docs/vision.md` Principle #4 (L18). No prior dedicated guideline doc exists; v1-scope carries the closest "what Figma needs to look like" framing.

**Framing/lede pattern** — pull from `docs/vision.md:18`:
```md
4. **Garbage in, garbage out — and we say so.** A messy Figma file produces messy specs. The tool documents the design conventions that make output useful and refuses to paper over structural problems.
```
*Pattern:* open the doc with this principle quoted (or paraphrased to match designer-readable voice). The principle is the doc's reason-to-exist — surface it in the first 200 words (CONTEXT D-13).

**Scope-doc pattern for "what Figma needs"** (analog `docs/v1-scope.md:29–35`):
```md
### Component pipeline

- Fetch components and component sets.
- Extract component properties: variant properties, boolean properties, text properties, instance swap properties, and **slot properties** (native Figma Slots, exposed via the REST API as `componentPropertyDefinitions[*].type === 'SLOT'`).
- Group Figma variant components into a single parametric Component IR entry.
- Detect token references on fills, strokes, effects, and typography.
- Read each native slot's name, description, and preferred values into the Slot IR; record whether the slot has default content. No heuristic inference of slots from auto-layout structure.
- Read the Figma component description as the spec's prose body, verbatim and unmodified (English-default; language-aware processing is a v2 concern).
```
*Pattern:* terse bullet list per topic area. Backticks around Figma API field names. Bold the **load-bearing words** (e.g. **slot properties**). End each bullet with a period.

**Good-input / good-output pairing** (CONTEXT D-14) — borrow the side-by-side pattern from `docs/technical-spec.md` § Worked examples (L606–650):
- Brief one-line description of the Figma input ("Atomic component with two variant axes and two text props").
- Code-fenced MDX output from the public fixture.

Example mapping per CONTEXT D-14:
- Atomic example → `packages/mdx/tests/fixtures/mdx/avatar.mdx` (atomic, no children, two variants).
- Atomic with props/tokens/geometry → `packages/mdx/tests/fixtures/mdx/single-button.mdx` or `single-button-without-notes.mdx`.
- Composed → `packages/mdx/tests/fixtures/mdx/section-dark-cta-card.mdx` (`<Button>` instance + `characters={title}` text-prop binding).
- Multi-component nesting → `packages/mdx/tests/fixtures/mdx/distribution-card.mdx` (HeroBlock + ItemList with sibling-collision suffixing).

**Topic areas to cover** (CONTEXT D-13):
1. PascalCase component-set / component naming.
2. Native Figma Slots only — no auto-layout inference. (`docs/v1-scope.md:31–35` is the canonical statement; quote-and-cite, do not paraphrase.)
3. `boundVariables` required for token detection; opt-in `transforms.inferTokens()` for backfill (forward-link to `docs/transforms.md`).
4. Variant property naming + COMPONENT_SET parent-set resolution (Phase 8.3 contract: instance tags carry the COMPONENT_SET name, not the variant cell name).
5. Component property kinds (VARIANT / BOOLEAN / TEXT / INSTANCE_SWAP / SLOT) and how each surfaces in MDX.
6. Component `description` field → MDX body verbatim, preserved across regenerations (ADR-0002 / ADR-0003).

**Voice/style cues:**
- Designer-readable: short sentences, second person ("Name your component sets in PascalCase…"), no Zod / TypeScript / regex jargon in the prose (the prose is for designers; code blocks may still show the contract).
- "Refuses to paper over" tone — the doc states what designspec WILL and WILL NOT infer. Use the format `> designspec will not <thing>. <Consequence>. <How to fix>.` for each anti-pattern.

---

### `docs/transforms.md` (NEW — canonical reference)

**Analog:** `docs/technical-spec.md` § Transforms (L663–683) for the contract; `packages/cli/src/templates/designspec.config.template.ts:78–84` for the user-facing idiom block; `packages/cli/README.md` § Programmatic API (L150–154) for the call-site shape.

**Contract block** (analog L666–674):
```ts
type Transform = (ir: Ir, ctx: TransformContext) => Ir;

type TransformContext = {
  config: ResolvedConfig;
  report: (issue: Omit<Issue, 'source'>) => void;   // adds an Issue with source: 'transform'; convenience helpers `warn(msg, loc?)` / `error(msg, loc?)` / `info(msg, loc?)` are exported alongside.
};
```
*Pattern:* lead the doc with the type contract verbatim. Follow with a one-paragraph plain-English restatement ("A transform is a pure function over the IR. It returns a new IR; the runner threads each transform's output into the next.") then call out v1 constraints: pure, synchronous, no FS/network/log side-effects (CONTEXT D-16).

**Built-ins documentation pattern** (analog L676–681):
```md
- `filter({ components?: (c: Component) => boolean; tokens?: (t: TokenVariable) => boolean })`
- `rename({ components?: (name: string) => string; tokens?: (path: string) => string })`
- `groupVariants(opts)` — collapses Figma variant components into a single parametric Component (this is also part of the default normalizer; the transform is for custom regrouping).
- `annotate({ components: Record<string, { description?: string; slotHints?: Record<string, string> }> })`
```
*Pattern:* one bullet per built-in with signature in backticks. Per CONTEXT D-15, expand each into:
1. Signature (1 line, code-fenced TS).
2. Annotated example using test-fixture data (mirror the four-bullet idiom block in `packages/cli/src/templates/designspec.config.template.ts:78–84`).
3. "When to use" — one short question/answer pair.

**User-authored inline-transform worked example** (CONTEXT D-17) — borrow the idiom from `packages/cli/src/templates/designspec.config.template.ts:22–25`:
```ts
// Skip components prefixed with "_" or "."— treat them as Figma-internal scaffolding.
transforms.filter({
  components: (c) => !/^[._]/.test(c.source.figmaName),
}),
```
*Pattern:* a single working snippet a user can paste into `designspec.config.ts`. Inline comment explains intent; the regex/predicate explains the mechanic. Follow the template's `c.source.figmaName` access (not `c.name`) — this is the canonical access pattern for pre-rename matching.

**Async-transform deferral note** (CONTEXT D-16):
```md
Async transforms (`(ir, ctx) => Promise<Ir>`) are V2-async-transforms; v1 transforms are synchronous. If your transform needs async work, do it outside the pipeline (e.g. resolve the data in the config file's module scope before `defineConfig(...)` runs).
```
*Pattern:* short, definitive deferral statement. Forward-link to the V2 candidate by name (not by URL — V2 backlog is in `docs/backlog.md`).

**Voice/style cues:**
- Reference voice with worked examples. Each built-in section: "When to use → Signature → Example → Pitfalls."
- "Pure function" stated 3× across the doc minimum; this is a load-bearing constraint (ADR-0004).
- Cross-link to `docs/configuration.md` § `pipeline` for the array-shape; this doc owns the contract, configuration.md owns the call-site.

---

### `README.md` (root — full rewrite)

**Analog:** `packages/cli/README.md` (177 lines) — the only existing comprehensive ship-ready README in the repo. Use its structure as the template for the rewritten root README. The current root README (Status: "v1 is in progress. The CLI is not yet shippable.") is the stance being replaced (CONTEXT D-02).

**Lede pattern** (analog L1–5):
```md
# designspec

> Keep your design system code, your design tokens, and your component documentation in lockstep with Figma — without leaving your IDE.

`designspec` is a CLI + library set that pulls component metadata and design tokens out of Figma, normalizes them into a stable Intermediate Representation, and emits MDX component documentation and Style-Dictionary-compatible token sources. Designed to fit naturally into AI-coding-assistant workflows so a Figma change becomes a code change with a single CLI run.
```
*Pattern:* H1 → blockquote one-liner → one-paragraph elevator pitch. The blockquote is load-bearing for npm and GitHub repo previews. Surface "AI-agent-readable specs" prominently — CONTEXT D-19 / specifics bullet 4 mark this as the project's stated core value.

**Install block** (analog L7–13):
```md
## Install

\`\`\`sh
pnpm add -D designspec
\`\`\`

Requires Node.js >= 22.
```
*Pattern:* one fenced shell block, one-line Node version requirement. Mirror the CLI README verbatim.

**Quickstart block** (analog L17–34) — the four-line happy-path per CONTEXT D-02:
```md
## Quickstart

\`\`\`sh
export FIGMA_TOKEN=fig_pat_…
pnpm designspec init
pnpm designspec pull
\`\`\`

`designspec init` writes three files into the current directory: `designspec.config.ts`, `style-dictionary.config.cjs`, and `AGENT.md`. `designspec pull` then fetches Figma, runs your pipeline, and emits MDX (one file per top-level component) plus Style Dictionary source JSON.
```
*Pattern:* fenced shell block → one paragraph explaining what just happened → forward-pointer to docs. NOTE: per quick-260513-l2q in the template comment header, `FIGMA_FILE_ID` no longer needs to be exported (the `init` prompt or `--file-id` flag resolves it up front and writes a single-quoted literal into the config). The shell block above reflects the NEW two-env-var-min path (only `FIGMA_TOKEN`).

**Packages table pattern** — the existing root README L23–30 stays canonical (it already matches `packages/cli/README.md` § Programmatic API's tone):
```md
| Package | Purpose |
|---------|---------|
| [`@designspec/core`](packages/core) | Intermediate Representation, adapter / emitter contracts, config surface. |
| [`@designspec/figma`](packages/figma) | Figma source adapter — produces the IR from a Figma file. |
| [`@designspec/mdx`](packages/mdx) | MDX emitter — writes one MDX file per top-level component. |
| [`@designspec/style-dictionary`](packages/style-dictionary) | Style-Dictionary emitter — writes SD source JSON and runs SD against the user's config. |
| [`designspec`](packages/cli) | CLI — orchestrates source + pipeline + emitters end-to-end. |
```
*Pattern:* keep the table verbatim. Add `[`@designspec/figma-plugin`](packages/figma-plugin)` row for the sixth package (per `docs/v1-scope.md:15` — the plugin is a v1 package).

**"What next" pointer block** (CONTEXT D-02 — to four user docs + per-package READMEs) — borrow the `## See also` pattern from `packages/cli/README.md` L169–173:
```md
## Documentation

- [`docs/mdx-format.md`](docs/mdx-format.md) — MDX output format reference.
- [`docs/configuration.md`](docs/configuration.md) — Configuration reference (`designspec.config.ts`).
- [`docs/designer-guidelines.md`](docs/designer-guidelines.md) — Designer guidelines for producing useful specs.
- [`docs/transforms.md`](docs/transforms.md) — Writing pipeline transforms.
- [`packages/cli/README.md`](packages/cli/README.md) — CLI command / flag / exit-code reference.
- [`packages/figma-plugin/README.md`](packages/figma-plugin/README.md) — Figma plugin install + export workflow.
- [`docs/`](docs/) — Planning canon (vision, PRD, v1-scope, technical spec, ADRs).
```
*Pattern:* user-facing docs first (the four CONTEXT D-01 docs), then per-package READMEs, then planning canon. The current Documentation section in root README L11–18 inverts this order (planning canon first) — invert it for ship-ready.

**AI-agent lede surface** (CONTEXT D-19): after `designspec init`, point at the scaffolded `AGENT.md` as the agent's brief. One-paragraph mention near the Quickstart block:
```md
After `init`, hand `AGENT.md` to your AI coding agent alongside the generated specs under `.designspec/specs/`. The agent brief is committed to your repo and travels with the project.
```

**Voice/style cues:**
- "v1 is in progress" stance (root README L7–9) — REMOVED. Replace with ship-ready Status (or drop Status entirely; the CLI README has no Status block and reads fine).
- Mirror the CLI README's section ordering: lede → Install → Quickstart → key commands callout → Programmatic API teaser → Documentation → License.
- Preserve the existing License / Contributing blocks (root README L32–40) at the bottom unchanged.

---

### `docs/README.md` (MODIFY — extend with user-facing section)

**Analog:** itself (`docs/README.md` current shape L1–34). The planning-canon reading-order (vision → prd → v1-scope → technical-spec → adr/ → backlog) stays intact per CONTEXT D-03. Append a user-facing section.

**Insertion pattern** — drop the new section between the existing `## Reading order` block (current L19–26) and `## Status` (current L28–30). New section:
```md
## User-facing documentation

For users adopting designspec in a project:

1. [`mdx-format.md`](./mdx-format.md) — MDX output format reference (frontmatter, body, delimiters).
2. [`configuration.md`](./configuration.md) — `designspec.config.ts` shape and field reference.
3. [`designer-guidelines.md`](./designer-guidelines.md) — what Figma files need to look like to produce useful specs.
4. [`transforms.md`](./transforms.md) — writing pipeline transforms.

The planning-canon reading-order above stays canonical for contributors; the four docs here are the user-facing surface.
```
*Pattern:* mirror the existing numbered-list shape from L21–26. Numbered (not bulleted) to preserve the "follow this order" cue.

**Voice/style cues:**
- Match the existing index voice — short, navigational, no marketing prose.
- Keep "Status: Draft, planning complete" but consider updating to reflect v1-ship (writer's discretion per CONTEXT § Claude's Discretion).

---

### `packages/figma-plugin/README.md` (MODIFY — expand 4 → ~80 lines)

**Analog:** `packages/cli/README.md` (177 lines) — the canonical comprehensive package README in the repo. Use its skeleton as the template for the expanded plugin README.

**Skeleton to copy** (analog § structure):
1. H1 + one-paragraph lede (analog L1–5).
2. `## Install` — for the plugin, this is "Plugins → Development → Import plugin from manifest" + path to the built manifest in the repo (per `docs/v1-scope.md:16` — v1 distribution is manifest-import, Figma Community is v1.x).
3. `## Usage` (substitute for CLI's `## Quickstart`) — the three export modes (Everything / File only / Variables only) per CONTEXT D-05.
4. `## What it writes to disk` — `file.json`, `variables.json`, `source.meta.json` paths (mirror `docs/technical-spec.md:96–104`).
5. `## Consuming the artifacts in `designspec.config.ts`` — the `source: { file: 'plugin', variables: 'plugin' }` block, lifted from `packages/cli/src/templates/designspec.config.template.ts:72–77`.
6. `## See also` — link back to root README + `docs/configuration.md`.

**Three-export-modes pattern** (CONTEXT D-05) — borrow the "named command + one-paragraph behavior + bullet list of mechanics" pattern from `packages/cli/README.md` § `designspec pull tokens` (L57–63):
```md
### Everything

Exports both `file.json` and `variables.json` in one run. Use this when both artifacts are configured `'plugin'` in `designspec.config.ts`.

### File only

Exports `file.json` (the component / node tree). Use when `source.file: 'plugin'` and `source.variables: 'rest'` (e.g. variables fit under the REST budget but file does not).

### Variables only

Exports `variables.json` (collections, modes, variables). Use when `source.variables: 'plugin'` and `source.file: 'rest'` (the typical case — Variables API is Enterprise-only).
```
*Pattern:* H3 per mode, one-paragraph "what it does" → one-paragraph "when to use." The "when to use" sentence references the config shape from `designspec.config.template.ts:72–77`.

**On-disk artifact location pattern** (analog `docs/technical-spec.md:96–104`):
```md
Three JSON files live under `<artifactsDir>` (default `./.designspec/figma/`, resolved against `ctx.configDir`):

| File | Contents |
|------|----------|
| `file.json` | Body of `GET /v1/files/:id` (or the plugin-side equivalent). |
| `variables.json` | Body of `GET /v1/files/:id/variables/local` (or the plugin-side equivalent). |
| `source.meta.json` | Provenance manifest: `designspecArtifactSchemaVersion`, `fileId`, per-artifact `{ source: 'rest' \| 'plugin', fetchedAt, pluginVersion? }`. Never holds auth tokens or REST request bodies. |
```
*Pattern:* copy this table directly into the plugin README (with a "the plugin writes the same artifacts the REST adapter writes" lede). The plugin and REST adapter share the canonical on-disk shape (ADR-0009) — surface that contract here.

**Voice/style cues:**
- Match `packages/cli/README.md` voice: technical, terse, second-person rare.
- Reference ADR-0009 once at top for rationale.
- Cross-link `designspec/configuration.md` for the `source: { … }` block detail rather than restating.

---

### `packages/cli/README.md` (MODIFY — line ~165 forwarding pointer ONLY)

This is a one-line surgical edit, no pattern-copy required.

**Current text** (L165):
```md
`defineConfig` is an identity helper for type-inference at the call site — no runtime behavior. Refer to `docs/examples/designspec.config.ts` for the canonical worked example (Phase 8 deliverable).
```

**Per CONTEXT D-10**, replace the `docs/examples/designspec.config.ts` pointer (file being deleted) with the live canonical surface:
- For config: `docs/configuration.md` + `packages/cli/src/templates/designspec.config.template.ts`.
- For MDX examples: `packages/mdx/tests/fixtures/mdx/` (per the deferred-worked-example notes in CONTEXT § Deferred Ideas).

Also update L171 (`## See also` block) which references `examples/basic/` (deferred per CONTEXT § Deferred Ideas) — point at the public fixtures instead.

No pattern excerpt needed; this is a copy-edit.

---

### `docs/examples/component-spec.mdx` (DELETE)

Per CONTEXT D-10: legacy pre-Phase-8 frontmatter shape (`composition:`, `props:`, `tokensUsed:` blocks under `component:` — see file lines 8–22), removed by ADR-0012 D12-01. Body still carries the legacy `## Source` block (line 50–54) which ADR-0012 D12-02 deleted. No analog needed — the file is removed and forwarding pointers updated.

### `docs/examples/designspec.config.ts` (DELETE)

Per CONTEXT D-10: missing the Phase 8.1 `source: { file, variables }` block (file uses pre-8.1 `token: process.env.FIGMA_TOKEN!` direct-pass shape, see L9). Superseded by `packages/cli/src/templates/designspec.config.template.ts`. No analog needed.

---

## Shared Patterns

### Pattern A — Doc-as-canonical-reference / ADR-as-rationale split
**Source:** `docs/technical-spec.md` L334–339 + L450–453.
**Apply to:** `docs/mdx-format.md`, `docs/configuration.md`, `docs/transforms.md` (every doc that anchors to an ADR).
**Excerpt:**
```md
> **Format change recorded in [ADR-0010](./adr/0010-tree-shaped-component-ir.md) (Accepted 2026-05-15).**
> The grammar below supersedes the v1 flat-XML grammar from [ADR-0008](./adr/0008-component-spec-format.md) (…supersession notes…).
> This subsection is the canonical implementer reference; the ADR carries the rationale, alternatives, and consequences.
```
*Rule:* the doc is the IMPLEMENTER REFERENCE; the ADR is the RATIONALE. Mark every ADR-anchored section with the supersession-aware blockquote pattern. ADR-0008 sections superseded by 0010/0012 are referenced via existing inline supersession markers, not duplicated (CONTEXT D-06).

### Pattern B — Fenced-block conventions
**Source:** `packages/mdx/tests/fixtures/mdx/*.mdx` + `docs/technical-spec.md` § MDX Output Format.
**Apply to:** all four new docs.
**Rules:**
- `xml` for schematic blocks (matches what the emitter writes).
- `yaml` for frontmatter examples.
- `ts` for TypeScript examples (config snippets, type contracts).
- ```` ```mdx ```` or ```` ```md ```` for full-file MDX examples (use ```` ```mdx ```` to opt out of GitHub markdown-rendering the frontmatter).
- `sh` for shell commands.
- `jsonc` for JSON-with-comments (manifest examples).
- Always double quotes inside XML attributes (per ADR-0010 D-22..D-30, see `docs/technical-spec.md:570–576`).

### Pattern C — Tables for any X→Y contract
**Source:** `docs/technical-spec.md` throughout (e.g. L485–493 escape table, L595–602 token-group table).
**Apply to:** `docs/mdx-format.md`, `docs/configuration.md`, `docs/designer-guidelines.md`, plugin README.
**Excerpt:**
```md
| Source | Escape |
|---|---|
| `&` | `&amp;` (FIRST) |
| `<` | `&lt;` |
```
*Rule:* 2-column or 3-column tables. Backticks around code-y values. Headers lowercase except acronyms.

### Pattern D — Public-fixtures-only for MDX examples
**Source:** CONTEXT D-07, specifics bullet 1–2.
**Apply to:** `docs/mdx-format.md`, `docs/designer-guidelines.md`, plugin README, root README.
**Rule:** every concrete example MDX in any new doc comes from `packages/mdx/tests/fixtures/mdx/*.mdx` (7 files). Do NOT fabricate, do NOT paraphrase, do NOT copy from `sandbox/smoketest/` (real undisclosed client project). The fixtures auto-regenerate with emitter changes; the docs stay in sync automatically.

**Available fixtures and best-use mapping:**
| Fixture | Best use |
|---------|----------|
| `avatar.mdx` | Atomic component, no children, variants only. (mdx-format § atomic) |
| `single-button.mdx` | Full surface (variants + props + slots + tokens + notes). (mdx-format § all sections) |
| `single-button-without-notes.mdx` | Atomic + variants only. (mdx-format § empty-section omission) |
| `section-dark-cta-card.mdx` | Composed: `<Button>` instance + text-prop binding + geometry. (mdx-format § composition; designer-guidelines § "how Props surface") |
| `distribution-card.mdx` | Multi-component nesting + sibling-collision suffixing (`Item`, `Item-2`, `Item-3`). (mdx-format § element-name rules) |
| `header-mobile.mdx` | Multi-axis variants + named Slots. (designer-guidelines § Slots) |
| `empty-component.mdx` | The minimum legal output (lone `<Empty />` schematic). (mdx-format § empty-section omission) |

### Pattern E — Canonical-template-as-config-source
**Source:** `packages/cli/src/templates/designspec.config.template.ts` (the file `designspec init` scaffolds).
**Apply to:** `docs/configuration.md` (config example), `docs/transforms.md` (idiom block), plugin README (`source: { file: 'plugin' }` block).
**Rule:** any "what does a real config look like" example uses the template's emitted output. The smoketest config (`sandbox/smoketest/`) is OUT (real undisclosed client). The legacy `docs/examples/designspec.config.ts` is OUT (deleted). The template at `packages/cli/src/templates/designspec.config.template.ts:65–93` is the ONLY source.

### Pattern F — `FIGMA_TOKEN` env-only restatement
**Source:** `packages/cli/README.md:50` ("The token is never written to disk and never reaches log metadata (REQ-constraints).") + `packages/cli/src/templates/designspec.config.template.ts:26–32` (header comment "secrets never on disk").
**Apply to:** every doc that mentions Figma authentication: `docs/configuration.md`, `docs/designer-guidelines.md` (no — designers don't need this), plugin README, root README.
**Rule:** restate the constraint inline at every mention. Format: "FIGMA_TOKEN is read from the environment; it is never written to disk and never appears in log metadata (REQ-constraints)."

### Pattern G — Forward-link, do not duplicate
**Source:** CONTEXT D-04 + D-18.
**Apply to:** all four new docs.
**Rule:**
- CLI command/flag/exit-code reference → forward-link to `packages/cli/README.md`.
- Agent brief → forward-link to the scaffolded `AGENT.md` (template at `packages/cli/src/templates/AGENT.md.template.ts`). NO `docs/ai-agents.md` is created (CONTEXT D-18).
- ADR rationale → forward-link to the ADR (`./adr/00XX-*.md`); the doc carries the contract restatement.
- Type definitions → forward-link to `@designspec/core` exports (`Config`, `ResolvedConfig`, `ChangeManifest`); do not duplicate type bodies.

## No Analog Found

None — every file being created or modified has a strong analog in the existing codebase. The four new user-facing docs all draw from `docs/technical-spec.md` (the closest canonical-reference analog) + `packages/cli/README.md` (the closest ship-ready package-README analog) + the public MDX fixtures + the CLI templates. No doc requires invention from RESEARCH.md patterns.

## Metadata

**Analog search scope:**
- `/home/maurice/Projects/gherrink-designspec/docs/` (READMEs, planning canon, ADRs, examples).
- `/home/maurice/Projects/gherrink-designspec/packages/*/README.md` (cli, figma-plugin only — others have none).
- `/home/maurice/Projects/gherrink-designspec/packages/cli/src/templates/` (canonical config + AGENT.md sources).
- `/home/maurice/Projects/gherrink-designspec/packages/mdx/tests/fixtures/mdx/` (7 public MDX fixtures).
- `/home/maurice/Projects/gherrink-designspec/README.md` (root README being rewritten).

**Files read for pattern extraction:**
- `docs/README.md` (full)
- `README.md` (full)
- `docs/technical-spec.md` (full — primary analog for all four new docs)
- `docs/v1-scope.md` (full — analog for designer-guidelines)
- `docs/vision.md` (full — Principle #4 lede source)
- `docs/prd.md` (L1–80 — voice/audience reference)
- `docs/adr/0012-lean-mdx-output.md` (full — current MDX contract authority)
- `docs/examples/component-spec.mdx` (full — deletion verification)
- `docs/examples/designspec.config.ts` (full — deletion verification)
- `packages/cli/README.md` (full + targeted L160–177 for forwarding pointer)
- `packages/figma-plugin/README.md` (full — 4 lines)
- `packages/cli/src/templates/designspec.config.template.ts` (full — canonical config source)
- `packages/cli/src/templates/AGENT.md.template.ts` (full — agent brief source)
- `packages/mdx/tests/fixtures/mdx/avatar.mdx` (full)
- `packages/mdx/tests/fixtures/mdx/single-button.mdx` (full)
- `packages/mdx/tests/fixtures/mdx/single-button-without-notes.mdx` (full)
- `packages/mdx/tests/fixtures/mdx/section-dark-cta-card.mdx` (full)
- `packages/mdx/tests/fixtures/mdx/distribution-card.mdx` (full)
- `packages/mdx/tests/fixtures/mdx/header-mobile.mdx` (full)
- `packages/mdx/tests/fixtures/mdx/empty-component.mdx` (full)

**Pattern extraction date:** 2026-05-19
