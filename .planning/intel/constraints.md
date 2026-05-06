# Constraints (synthesized from SPEC)

Single SPEC source: `/home/maurice/Projects/gherrink-designspec/docs/technical-spec.md` — the canonical Technical Specification.

Each entry below is one technical constraint. Type buckets used:
- `api-contract` — interface or function signature commitments
- `schema` — IR shape, file format schema, manifest schema
- `nfr` — non-functional / behavioral requirement
- `protocol` — sequencing or interaction protocol

---

## CON-package-architecture

- type: api-contract
- source: `docs/technical-spec.md` (Architecture Overview, Project Structure, Inter-package dependencies)
- content:
  - Five packages in v1: `@designspec/core`, `@designspec/figma`, `@designspec/mdx`, `@designspec/style-dictionary`, `designspec` (CLI).
  - `@designspec/core` has zero internal dependencies. **Cycles are forbidden.** Core never imports from any other internal package.
  - Each adapter package depends on `@designspec/core` as a regular `dependencies` entry (not peer). `@designspec/style-dictionary` additionally depends on `style-dictionary`.
  - The `designspec` CLI lists all four `@designspec/*` packages under `dependencies` and re-exports their public APIs under subpath exports (`designspec/figma`, `designspec/mdx`, `designspec/style-dictionary`).
  - Synchronized releases — all packages version-bump together in v1.
  - User-facing install: a single package, `designspec`. Internal packages use the `@designspec/*` scope.

## CON-source-emitter-interfaces

- type: api-contract
- source: `docs/technical-spec.md` (Source and emitter interfaces)
- content:
  ```ts
  type SourceAdapter = {
    name: string;
    pull: (ctx: SourceContext) => Promise<Ir>;
  };
  type SourceContext = {
    log: Logger;
    cacheDir?: string;
  };
  type Emitter = {
    name: string;
    emit: (ir: Ir, ctx: EmitContext) => Promise<EmitResult>;
  };
  type EmitContext = {
    log: Logger;
    outDir: string;
    dryRun: boolean;
  };
  type EmitResult = {
    written: string[];
    removed: string[];
    issues: Issue[];
  };
  ```
  Adapter packages export factories: `figmaSource(opts) => SourceAdapter`, `mdxEmitter(opts) => Emitter`, `styleDictionaryEmitter(opts) => Emitter`. These interfaces are committed under semver from v1 (per ADR-0007).

## CON-ir-shape

- type: schema
- source: `docs/technical-spec.md` (Intermediate Representation)
- content:
  Top-level IR is `{ source, tokens, components }`. Defined in TypeScript and validated at runtime with Zod (or equivalent). Schema exported from `@designspec/core` public API.

  Token side: `TokenCollection` (id, name, modes[], variables[]); `TokenMode` (id, name); `TokenVariable` (id, name as dot-path "color.brand.primary", type ∈ COLOR|FLOAT|STRING|BOOLEAN, values keyed by modeId, optional description); `TokenValue` is either `{ kind: 'literal', value }` or `{ kind: 'alias', ref }`.

  Component side: `Component` (id from Figma component key, name PascalCase-normalized, optional description verbatim from Figma, source metadata, props[], slots[], tokensUsed[], variants: VariantMatrix | null, notes[]). `Prop` is a discriminated union over `boolean | text | instanceSwap`. **Variant properties never appear in `Prop[]`** — they always feed `VariantMatrix`. `Slot` (name, optional description, preferredComponents resolved to Component.name values, hasDefaultContent, optional nodeId — emitters MUST NOT serialize nodeId). `TokenReference` (property, tokenName as dot-path). `VariantMatrix` (axes[], sparse `entries` keyed by combo-string).

  Source metadata: `source.pulledAt` is consumed by the change manifest only — emitters MUST strip it before writing.

## CON-notes-vs-report

- type: protocol
- source: `docs/technical-spec.md` (Component.notes vs. ctx.report)
- content: Two channels for surfacing observations, **not interchangeable**:
  - `Component.notes`: part of the IR; rendered into the emitted MDX body. Use for things that should travel with the spec (variant inconsistencies, accessibility annotations, anything an agent should see months later).
  - `ctx.report(issue)`: raises an `Issue` at runtime; lands in change manifest's `issues[]` and CLI summary, but **never** in the emitted spec. Use for things about *this run* (dropped slot reference, unsupported variable type, transform warnings).

## CON-token-pipeline

- type: protocol
- source: `docs/technical-spec.md` (Token Pipeline)
- content: Token-side responsibility split: `@designspec/figma` produces Token IR; `@designspec/style-dictionary` consumes it.
  1. Figma adapter fetches `GET /v1/files/:file_key/variables/local`, maps each collection/mode/variable to IR, resolves alias references to internal IR IDs.
  2. Pipeline (in `@designspec/core`) applies user transforms over Token IR.
  3. SD emitter maps filtered Token IR to SD source JSON (one file per collection, mode handling per SD's documented patterns), invokes Style Dictionary programmatically with the user's SD config.
  Scaffolded SD config emits CSS custom properties as starting point. Users own and edit freely after `init`. **No in-package runtime fallback** — missing SD config path → CLI errors out.

## CON-component-pipeline

- type: protocol
- source: `docs/technical-spec.md` (Component Pipeline, Slot extraction)
- content:
  Component-side responsibility split: `@designspec/figma` produces Component IR; `@designspec/mdx` consumes it.
  1. Walk Figma document tree for `COMPONENT` and `COMPONENT_SET` nodes.
  2. For each component set: read variant property definitions; for each child component: read property values.
  3. Read fills, strokes, effects, typography. Detect token references where Figma reports an explicit variable binding.
  4. Read `componentPropertyDefinitions`, mapping by `type`: `BOOLEAN`/`TEXT`/`INSTANCE_SWAP` → `Prop`; `VARIANT` feeds `VariantMatrix`; `SLOT` becomes a `Slot`.
  5. Read component description verbatim.
  6. Run transforms (in core).
  7. MDX emitter writes one file per top-level component (not per variant).

  **Slot extraction**: native Figma Slots only. Each `componentPropertyDefinitions` entry with `type: 'SLOT'` becomes one `Slot`. Property name → slot name (sanitized: trailing `#0:N` identifiers stripped). Slot description → `Slot.description`. `preferredValues` → `preferredComponents` (Component.name values; out-of-scope refs dropped with a warning issue). `hasDefaultContent` is true when the SlotNode in the main component has any children at extraction time. `Slot.nodeId` set to the SlotNode's Figma node ID — used by `validate`, omitted by emitters. **No heuristic inference of slots from auto-layout structure or naming conventions.**

## CON-mdx-output-format

- type: schema
- source: `docs/technical-spec.md` (MDX Output Format)
- content:
  - File path: `<componentsOutDir>/<kebab-name>.mdx`.
  - Frontmatter (YAML) shape includes `designspec.schemaVersion` (1), `designspec.source` (fileId, fileVersion, nodeId), `component.name`, `component.variants[]` (axes with values + default), `component.props[]` (discriminated by kind), `component.slots[]` (name, optional description, preferredComponents, hasDefaultContent — never `nodeId`), `component.tokensUsed[]` (property + tokenName).
  - Body has three logical sections:
    1. Verbatim Figma component description (designer-authored prose).
    2. Generated `## Reference` section delimited by `<!-- designspec:reference:start -->` / `<!-- designspec:reference:end -->`. Includes variants table, props table, slots table, tokens table.
    3. Generated `## Notes` (inside the delimited region) listing each `Component.notes` entry as a bullet — emitted only when notes is non-empty.
    Optional sections added by transforms (e.g. `## Accessibility notes` from an `annotate` transform).

## CON-mdx-stability-rules

- type: nfr
- source: `docs/technical-spec.md` (Stability rules)
- content:
  - Keys in YAML are sorted alphabetically except for the explicit ordering above.
  - Arrays are sorted by `name` where applicable; **variant value order preserves Figma's order**.
  - **No timestamps in emitted output.** Emitters MUST strip `source.pulledAt` before writing. Frontmatter does not include `generatedAt`. The only field that may differ between two runs against an unchanged Figma file is `source.fileVersion`, and only when Figma itself reports a new version.

## CON-transform-contract

- type: api-contract
- source: `docs/technical-spec.md` (Transforms)
- content:
  ```ts
  type Transform = (ir: Ir, ctx: TransformContext) => Ir;
  type TransformContext = {
    config: ResolvedConfig;
    report: (issue: Omit<Issue, 'source'>) => void;
  };
  ```
  Convenience helpers `warn(msg, loc?)`, `error(msg, loc?)`, `info(msg, loc?)` are exported alongside. `report` stamps `source: 'transform'` on the resulting `Issue`.

  Built-in transforms in v1:
  - `filter({ components?, tokens? })` — predicates determine inclusion.
  - `rename({ components?, tokens? })` — mappers apply to names; downstream IR references update accordingly.
  - `groupVariants(opts)` — collapses Figma variant components into a single parametric Component (also part of the default normalizer).
  - `annotate({ components: Record<string, { description?, slotHints? }> })`.

## CON-config-shape

- type: api-contract
- source: `docs/technical-spec.md` (Configuration File)
- content: `designspec.config.ts` at project root. Imports `defineConfig`, source factory, emitter factories. Sample shape: `defineConfig({ source: figmaSource({...}), emitters: [mdxEmitter({...}), styleDictionaryEmitter({...})], pipeline: [transforms.filter(...), transforms.rename(...), transforms.annotate(...)] })`. `defineConfig` is an identity function that lives in `@designspec/core` and is re-exported from `designspec`. The CLI re-exports v1-bundled adapters under subpaths `designspec/figma`, `designspec/mdx`, `designspec/style-dictionary`. Power users may install `@designspec/core` and adapter packages directly for programmatic use.

## CON-cli-surface

- type: api-contract
- source: `docs/technical-spec.md` (CLI Surface)
- content: Library `commander`; output formatting `chalk` and `ora`.
  ```
  designspec init
  designspec pull [--dry-run]
  designspec pull tokens [--dry-run]
  designspec pull components [--dry-run]
  designspec validate
  designspec --help
  designspec --version
  ```
  - `init` writes default `designspec.config.ts` and example `AGENT.md` to project root. Does not overwrite existing files; warns and exits non-zero.
  - `pull` performs both token and component pulls. Failure of one does not silently skip the other; both run, exit code reflects whether any failed.
  - `validate` performs the same Figma fetch as `pull` but writes nothing. Reports issues in structured format suitable for both human and machine consumption (text by default, `--json` flag for machine).

## CON-issue-shape

- type: schema
- source: `docs/technical-spec.md` (CLI Surface — Issue type)
- content:
  ```ts
  type Issue = {
    severity: 'error' | 'warn' | 'info';
    message: string;
    source: 'source' | 'transform' | 'emitter' | 'validate';
    location?: IssueLocation;
  };
  type IssueLocation = {
    componentName?: string;
    slotName?: string;
    tokenName?: string;
    figmaNodeId?: string;
    figmaUrl?: string;  // pre-built deep link
  };
  ```
  Single shared shape used by `EmitResult.issues`, `TransformContext.report`, the change manifest's `issues` array, and `validate` output. `--json` from `validate` emits `{ issues: Issue[] }`. Default text output renders one issue per line, prefixed by severity, ending with the deep link when available. `figmaNodeId` sourced from `Component.source.nodeId` for component-scoped issues and from optional `Slot.nodeId` for slot-scoped ones.

## CON-error-handling

- type: nfr
- source: `docs/technical-spec.md` (Error Handling)
- content:
  - Auth failures: clear message naming the env var that was missing or invalid. Exit code 2.
  - Figma API errors: surface status code and Figma's error body. Exit code 3.
  - Rate limit (429): exponential backoff with jitter, up to 3 retries. Then exit code 4 with retry guidance.
  - Config errors: schema validation messages with path to offending field. Exit code 5.
  - IR / transform errors: include transform name and IR target (component or token name). Exit code 6.
  - Emitter errors (filesystem, MDX serialization): include target path. Exit code 7.
  - Generic exit code 1 reserved for unexpected internal errors.

## CON-change-manifest-schema

- type: schema
- source: `docs/technical-spec.md` (Change Manifest)
- content:
  ```json
  {
    "designspec": {
      "schemaVersion": 1,
      "pulledAt": "...",
      "source": { "name": "figma", "fileId": "...", "fileVersion": "..." }
    },
    "components": {
      "added": [...], "modified": [...],
      "renamed": [{ "from": "...", "to": "..." }],
      "removed": [...]
    },
    "tokens": { /* same buckets */ },
    "issues": [ /* Issue[] */ ]
  }
  ```
  - Identity matching by stable Figma ID (`Component.id`, `TokenVariable.id`) — not name. Renames are detected as same-id-different-name (`{ from, to }`), not remove+add.
  - Buckets mutually exclusive: a renamed entry whose content also changed appears in `renamed` only; agents handle the rename plus inspect the diff.
  - Content hash for components: stable JSON-stringify minus `id` and minus `source.nodeId`. Field key order sorted; arrays not reordered.
  - Content hash for tokens: stable JSON-stringify minus `id`. Includes all per-mode values and any alias references.
  - `issues[]` aggregates `Issue` records from source/transforms/emitters preserving each issue's `source` field.
  - Manifest overwrites on each run; git provides historical record.
  - `.designspec/` directory should be committed; only `last-pull.json` lives in it for v1.
  - Schema is committed under semver from v1.

## CON-testing-strategy

- type: nfr
- source: `docs/technical-spec.md` (Testing Strategy)
- content:
  - Unit tests for normalizers, transforms, emitters, against captured Figma API fixtures.
  - Snapshot tests for MDX output. Fixtures stored alongside tests; reviewer scrutinizes any snapshot changes.
  - Integration tests run the full pipeline against a small fixture file.
  - **No live Figma API tests in CI.** A separate manual `pnpm test:live` target hits a known Figma file with credentials available locally.
  - Test framework: Vitest.

## CON-build-release

- type: nfr
- source: `docs/technical-spec.md` (Build & Release)
- content:
  - Build: `tsup` per package to ESM + CJS + `.d.ts`.
  - Release: `changesets` for versioning and changelog. Packages released together at the same version in v1 (synchronized). Independent versioning is a candidate for later.
  - Distribution: npm. The `designspec` package is the user-facing install; `@designspec/*` packages are published in parallel for users who want them directly.
  - Node version: support active LTS only (currently Node 20+).

## CON-resolved-questions

- type: protocol
- source: `docs/technical-spec.md` (Resolved Technical Questions)
- content: All technical questions raised during planning have been resolved:
  1. Slot inference → v1 reads native Figma Slot properties; no heuristics.
  2. Token reference detection → explicit `boundVariables` only, strict matching, no value-based inference. `transforms.inferTokens()` is opt-in for backfill in pre-variable files.
  3. Inconsistent variants → emit the **union** of slots and props at the parametric component level, append a human-readable entry to `Component.notes` per non-universal member. v2 candidate: encode presence per variant in `VariantMatrix.entries`.
  4. Atomic write-and-swap on `pull` → v1 writes directly. User is in a Git working tree; review before committing. v2 candidate.
  5. Slot deep-linking → IR carries optional `Slot.nodeId` so `validate` can deep-link at slot precision. Emitters do **not** serialize this field.
