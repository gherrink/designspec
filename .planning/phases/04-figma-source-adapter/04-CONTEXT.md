# Phase 4: Figma source adapter - Context

**Gathered:** 2026-05-08 (assumptions mode)
**Status:** Ready for planning

<domain>
## Phase Boundary

`@designspec/figma` produces a complete IR — Token side from the Variables API, Component side from the document tree — for a real Figma file. Implements `SourceAdapter` from `@designspec/core`.

In scope (Epic D — backlog stories D1-D11):
- **REST client + auth** (`src/client/`) — `X-Figma-Token` header, configurable base URL for testing, typed responses, structured errors with retry classification.
- **Three fetch endpoints** — `getFile(fileId)`, `getFileMeta(fileId)`, `getLocalVariables(fileId)`.
- **Retry/backoff** — 429 → honor `Retry-After` (delta-seconds, capped 60s) else exponential backoff with full jitter (base 500ms, cap 8s, max 3 retries); 5xx → one retry; persistent failure → structured error.
- **Token IR mapper** (`src/normalizer/tokens.ts`) — Variables → `TokenCollection[]` with `/` → `.` name normalization; alias resolution via two-pass `numericId → key` lookup; multi-mode round-trip; skip unsupported types with `warn` Issue.
- **Component traversal** (`src/extractor/components.ts`) — walk document tree for `COMPONENT` and `COMPONENT_SET` nodes.
- **Component IR mapper** (`src/normalizer/components.ts`) — `VARIANT` → `VariantMatrix` only; `BOOLEAN`/`TEXT`/`INSTANCE_SWAP` → `Prop`; `SLOT` → `Slot` (graceful degradation if SLOT absent from response — see D4-22); description verbatim; default normalizer composes `groupVariantsHelper` from `@designspec/core`.
- **Slot extraction** — sanitize `#0:N` suffixes; `description`; `preferredComponents` resolved against in-scope component map (out-of-scope → `warn` + drop); `hasDefaultContent` from SlotNode children; `nodeId`.
- **Token reference detection** — `boundVariables` only on fills/strokes/effects/typography; typography path `node.style.boundVariables.<field>` plus `styleOverrideTable[*].boundVariables`; emit `TokenReference` with `property` per the convention in D4-19.
- **Opt-in `inferTokens` transform** (`src/transforms/inferTokens.ts`) — value-based token-reference backfill for pre-Variables Figma files; lives in `@designspec/figma`, not core.
- **`figmaSource(opts)` factory** — exports `SourceAdapter`; composes client + traversal + normalizer; `pull(ctx)` returns `Promise<Ir>`.
- **Test fixtures** under `tests/fixtures/{variables,components}/` (~12 captured JSON scenarios) plus ONE live test under `tests/live/figma-source.live.test.ts` gated on env presence.

Out of scope for this phase:
- The CLI (`designspec init`, `pull`, `validate`) — Phase 7.
- The MDX emitter — Phase 5.
- Style Dictionary integration — Phase 6.
- The change manifest writer (`.designspec/last-pull.json`) — Phase 7.
- `validate`-side hygiene reporting (likely-slot candidates, naming-convention checks) — Phase 7's `validate` command consumes the IR + Issues Phase 4 produces but adds its own checks.
- A persistent disk cache (`SourceContext.cacheDir` is honored in the interface; v1 figmaSource() does not implement caching) — V2-cache-layer.
- Multi-file projects — single fileId only in v1.
- Watch mode / polling — V2-watch-mode.
</domain>

<decisions>
## Implementation Decisions

### HTTP client & retry/backoff (D1, D3)

- **D4-01:** Use Node 22's built-in `fetch`. Zero new runtime dependencies on `@designspec/figma` beyond `@designspec/core`. Honors `engines.node: ">=22"` already declared in `packages/figma/package.json`.
- **D4-02:** Implement a small in-package retry helper at `src/client/retry.ts`. Algorithm:
  - On 429: read `Retry-After` header. If present, parse as integer seconds (Figma returns delta-seconds per docs). Cap to 60s sanity ceiling — community reports note multi-day Retry-After values for low-tier plans, which would block CI runs. Above ceiling → fail fast with structured error.
  - On 429 without `Retry-After`: exponential backoff with full jitter — `min(cap, base * 2^attempt) * random()` where `base = 500ms`, `cap = 8000ms`. Max 3 retries.
  - On 5xx (500/502/503/504): one retry after backoff.
  - On 4xx other than 429: no retry; throw structured error.
- **D4-03:** `FigmaClient` class at `src/client/index.ts` with constructor `{ token: string; baseUrl?: string; logger: Logger }`. `baseUrl` defaults to `https://api.figma.com` and is configurable for fixture-based tests (point at an in-process MSW handler or local file:// server). `token` accepted as constructor arg for testability — the env-var read happens in `figmaSource()` factory (D4-15), not the client itself, per separation of concerns.
- **D4-04:** Three typed methods: `getFile(fileId): Promise<GetFileResponse>`, `getFileMeta(fileId): Promise<GetFileMetaResponse>`, `getLocalVariables(fileId): Promise<GetLocalVariablesResponse>`. Response types hand-declared in `src/client/types.ts` (subset of Figma's OpenAPI spec — only the fields Phase 4 reads). NOT pulling `figma/rest-api-spec` as a codegen dep; the surface is small and stable enough that hand-declaration is faster to evolve.
- **D4-05:** Error class `FigmaApiError extends Error` at `src/client/errors.ts` with `{ status, figmaCode?, figmaMessage?, retryable: boolean }`. Constructed by the client; consumed by `figmaSource().pull()` to translate to a top-level Issue or `throw` per `docs/technical-spec.md:412-421` exit-code mapping (auth=2, Figma API=3, rate-limit-after-retries=4). Phase 4 doesn't translate to exit codes — that's Phase 7's CLI responsibility — but the error shape carries enough info for Phase 7 to do so.

### Internal directory layout (D11 + technical-spec line 442)

- **D4-06:** Adopt the layout sketched in `docs/technical-spec.md:438-446`:
  ```
  packages/figma/src/
  ├── client/
  │   ├── index.ts        # FigmaClient class
  │   ├── retry.ts        # retry helper (D4-02)
  │   ├── errors.ts       # FigmaApiError (D4-05)
  │   └── types.ts        # GetFileResponse, GetLocalVariablesResponse, etc.
  ├── extractor/
  │   ├── components.ts   # walk document tree for COMPONENT/COMPONENT_SET
  │   └── slots.ts        # find SlotNode children (pass 2 — D4-13)
  ├── normalizer/
  │   ├── tokens.ts       # Variables response → TokenCollection[]
  │   ├── components.ts   # FigmaComponent → Component
  │   ├── props.ts        # componentPropertyDefinitions → Prop[]
  │   ├── slots.ts        # SLOT properties → Slot[] (D4-13, D4-14)
  │   ├── tokenRefs.ts    # boundVariables → TokenReference[] (D4-19, D4-20)
  │   ├── names.ts        # PascalCase normalization, slot name sanitization
  │   └── index.ts        # default normalizer composition (D4-08)
  ├── transforms/
  │   └── inferTokens.ts  # opt-in value-based token-ref backfill (D4-09)
  ├── source.ts           # figmaSource() factory (D4-15)
  └── index.ts            # public surface barrel
  ```
- **D4-07:** `src/index.ts` exports flat (per D2-21 / D2-06 convention from Phase 2):
  ```ts
  // Source — runtime
  export { figmaSource } from './source.js'
  // Source — types
  export type { FigmaSourceOptions } from './source.ts'

  // Transforms — runtime (Figma-source-specific transforms)
  export { inferTokens } from './transforms/inferTokens.js'
  // Transforms — types
  export type { InferTokensOpts } from './transforms/inferTokens.ts'
  ```
  No `transforms` namespace re-export from `@designspec/figma` — `transforms.X` belongs to `@designspec/core`. The Figma-side opt-in lives as a flat `inferTokens` symbol; users either `import { transforms } from 'designspec'` (core built-ins) or `import { inferTokens } from 'designspec/figma'` (this package).

### Default normalizer: imperative inside `pull()`, NOT a `Transform[]`

- **D4-08:** The default normalizer (variant grouping, name normalization, slot post-processing) runs imperatively inside `figmaSource().pull(ctx)` BEFORE returning the IR. It is NOT exposed as a `Transform[]` and does NOT compose through `runPipeline`.
  - Rationale 1: `groupVariantsHelper` was deliberately split from the Transform factory precisely so non-Transform callers (this normalizer) can use it without a `TransformContext` (`packages/core/src/transforms/groupVariants.ts:25-32` comment is explicit).
  - Rationale 2: `runPipeline` stamps `source: 'transform'` on issues (`packages/core/src/pipeline/runner.ts:28-30`), but D8 mandates `source: 'source'` for slot-drop warnings (per `docs/backlog.md:244`). Pushing the default normalizer through `runPipeline` would mis-attribute these issues.
  - Rationale 3: `SourceAdapter.pull` returns `Promise<Ir>` only (`packages/core/src/interfaces/adapter.ts:25`) — there is no `{ ir, issues }` shape. Issues from the default normalizer route through `ctx.log` (the `Logger` from `SourceContext`) AND are accumulated in a private `issues: Issue[]` array attached to the Ir is NOT done — instead, normalizer issues stamped `source: 'source'` are surfaced via `ctx.log.warn(message, meta)` for human visibility. Phase 7's CLI may aggregate them separately when wiring `validate`.
- **D4-09:** Inside `pull()`, the normalizer runs in this order:
  1. Build raw component/token IR from the Figma response (no grouping yet).
  2. Build `numericId → key` lookup over all variables (D4-12).
  3. Resolve token aliases against the lookup (D4-12).
  4. Build `componentKey → Component.name` lookup over all components (pass 1 for slot resolution — D4-13).
  5. Per-component normalization: extract props, slots, token-refs (D4-13, D4-14, D4-19, D4-20).
  6. Variant-set grouping: for each `COMPONENT_SET`, collect children and call `groupVariantsHelper(rawIr, opts)` from `@designspec/core` to fold them into one parametric `Component` with a populated `VariantMatrix`. The `match` predicate selects children of the same set; `valueFromName` extracts the variant value from the Figma `name` (e.g. `"Tone=Primary"` → `"Primary"`). Grouping issues returned by the helper are surfaced via `ctx.log.warn` with `source: 'source'` semantics.
  7. Set `Ir.source.pulledAt` to `new Date().toISOString()`. (Per D2-24 inline contract: emitters MUST strip this — Phase 5/6 enforce.)

### `inferTokens` transform — lives in @designspec/figma

- **D4-10:** `transforms.inferTokens()` (value-based token-reference backfill for pre-Variables Figma files) lives in `@designspec/figma`, NOT `@designspec/core`. Exported flat from `packages/figma/src/transforms/inferTokens.ts` and re-exported from `src/index.ts` as `inferTokens`.
  - Rationale: it operates on raw Figma RGB values (e.g. `{ r: 0.2, g: 0.4, b: 0.8 }`) to find matching `TokenVariable` literals and emit `TokenReference` entries. That logic is intrinsically Figma-source-specific. Putting it in core would either require core to know about Figma color shapes (architectural smell) OR force a bland generic API that loses the use case.
  - User import shape: `import { inferTokens } from 'designspec/figma'; pipeline: [inferTokens({ exact: true })]`. Returns a `Transform` (the type from `@designspec/core`) so it composes cleanly with `runPipeline`.
- **D4-11:** `inferTokens` semantics (v1):
  - Walks all components and their `props`/styles in the IR.
  - For each fill/stroke/effect property without an existing `TokenReference`, look up the raw value (color, dimension) against the IR's `tokens[].variables[]` literal values.
  - Strict equality: hex colors must match exactly (no floating-point tolerance — per REQ-token-reference-detection / Resolved Q#2). Floats must match exactly. No nearest-neighbor search.
  - On match: append `TokenReference` to `Component.tokensUsed[]` with `property` and `tokenName`.
  - On no match or ambiguous (multiple tokens share the same value): skip silently. Future enhancement could emit `info` Issues for ambiguity but defer for v1.
  - `opts.exact: true` is the only mode in v1; option exists to reserve future `opts.exact: false` (with a configurable tolerance) without breaking the API.

### Token IR — ID strategy & alias resolution (D4)

- **D4-12:** `TokenCollection.id` and `TokenVariable.id` use Figma's `key` field (cross-file-stable string), NOT the file-local `id` (numeric `VariableID:NNN:NNN`). Confirmed: `LocalVariable.key` is `required` on every variable returned by `/v1/files/:file_key/variables/local` per Figma OpenAPI spec — present regardless of publish state.
  - Defensive fallback: if `variable.key` is empty-string at runtime (the spec promises presence but not non-emptiness), fall back to `variable.id` and emit a `warn` Issue (`source: 'source'`, message: `"variable '<name>' has empty key; using file-local id (id-stability not guaranteed across pulls)"`).
  - Two-pass alias resolution: pass 1 builds `Map<numericId, key>` from `meta.variables` in the response. Pass 2 walks each `TokenVariable.values[modeId]` — when `value.kind === 'alias'`, the source is `{ type: 'VARIABLE_ALIAS', id: '<numericId>' }` from Figma; resolve to `key` via the lookup and store as `TokenValue.alias.ref` in the IR.
  - Cross-collection aliases work via the shared lookup. If an alias's numeric id is not found in the lookup (remote variable not enumerated in the same response), emit a `warn` Issue and store `{ kind: 'alias', ref: '<numericId-as-fallback>' }` — Phase 7's `validate` will flag it.
- **D4-13:** Skip unsupported variable types with a `warn` Issue. Supported v1 types per `packages/core/src/ir/types.ts:54`: `'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN'`. Figma may return others (e.g. typography aliases, future types) — the normalizer drops them and emits `warn(\`variable '<name>' has unsupported type '<type>'\`)`.

### Slot extraction — two-pass with REST API graceful degradation (D8 + research finding)

- **D4-14:** **Slot extraction implemented against the live REST response shape** — user has confirmed SLOT support is working in REST despite the public OpenAPI spec listing only `[BOOLEAN, INSTANCE_SWAP, TEXT, VARIANT]` for `ComponentPropertyType`. Implementation reads `componentPropertyDefinitions[name]` entries where `type === 'SLOT'`.
- **D4-15:** **Graceful degradation fallback**: if a component's `componentPropertyDefinitions` contains zero SLOT-typed entries (or the `type` field is missing/unrecognized for SLOT-shaped responses), produce `slots: []` for that component without error. Log a `debug` message via `ctx.log` for traceability: `"component '<name>' has no SLOT-typed properties; emitting empty slots[]"`. No `warn` — empty slots is a legitimate state for non-slot-using components.
- **D4-16:** Two-pass walk (per analyzer evidence):
  - **Pass 1** (in `src/extractor/components.ts`): walk the document tree once to collect all `COMPONENT` and `COMPONENT_SET` nodes. Build `Map<componentKey, { name: string; node: FigmaComponentNode }>`.
  - **Pass 2** (in `src/normalizer/slots.ts`): for each component, read `componentPropertyDefinitions` for SLOT entries. For each slot property:
    - Sanitize the slot name: strip trailing `#0:N` suffix (Figma's internal disambiguator).
    - Read `description` from the property definition (per `docs/technical-spec.md:235`).
    - Resolve `preferredValues` (array of `{ type: 'COMPONENT' | 'COMPONENT_SET', key: string }`) against the pass-1 lookup. In-scope refs → `Component.name` value. Out-of-scope refs → drop AND emit `warn` Issue (`source: 'source'`, `IssueLocation = { componentName, slotName }`, message: `"slot '<slotName>' on '<componentName>' references out-of-scope component (key=<key>)"`).
    - Locate the corresponding `SlotNode` child inside the main component (Figma's plugin-API SlotNodes appear as children with a specific node type — implementation probes the actual response). `hasDefaultContent` = `slotNode.children.length > 0`. `nodeId` = `slotNode.id`.
    - If the SlotNode child cannot be located in the main component's tree, set `hasDefaultContent: false` and omit `nodeId` (it's optional per `packages/core/src/ir/types.ts:107`). Emit `info` Issue: `"slot '<slotName>' on '<componentName>': SlotNode child not found in main component tree; nodeId omitted"`.

### Token reference detection — typography path nested under `style` (D9 + research finding)

- **D4-17:** Walk fills/strokes/effects on each `Component`'s nodes. For each property where `node.boundVariables.<property>` is present, emit `TokenReference`:
  - Single fill: `property: "background"` (for `fills[0]`) — matches `docs/technical-spec.md:173` precedent.
  - Multi-fill: `property: \`fills[\${i}].color\`` (for `fills[i]`).
  - Strokes: `property: "border"` (for `strokes[0]`) or `property: \`strokes[\${i}].color\``.
  - Effects: `property: \`effects[\${i}].color\`` for shadow/blur effect bound colors.
- **D4-18:** Typography (TextNode) — `boundVariables` lives **nested under `style`** (NOT flat on the node). Walk `node.style.boundVariables.<field>` for these documented fields per Figma OpenAPI `TypeStyle.boundVariables`: `fontFamily`, `fontSize`, `fontStyle`, `fontWeight`, `letterSpacing`, `lineHeight`, `paragraphSpacing`, `paragraphIndent`. Emit one `TokenReference` per binding with `property: \`typography.\${field}\`` (camelCase preserved from Figma's field names).
- **D4-19:** Mixed-style runs: also descend `node.styleOverrideTable[*].boundVariables` for per-character overrides. For each override entry, emit `TokenReference` with `property: \`typography.overrides[\${i}].\${field}\``. Phase 5's MDX emitter may choose to aggregate or skip; Phase 4's job is to surface the binding.
- **D4-20:** v1 does NOT infer references from raw values (per REQ-token-reference-detection / Resolved Q#2). Hardcoded colors, stroke weights, etc., produce no `TokenReference`. The opt-in `inferTokens` transform (D4-10) is the user-controlled escape hatch.

### `figmaSource()` factory + public API (D11)

- **D4-21:** `figmaSource(opts: FigmaSourceOptions): SourceAdapter` factory at `packages/figma/src/source.ts`:
  ```ts
  export interface FigmaSourceOptions {
    fileId: string                 // required; the Figma file to pull
    token?: string                 // optional override; defaults to process.env.FIGMA_TOKEN
    baseUrl?: string               // optional override; for testing
  }

  export function figmaSource(opts: FigmaSourceOptions): SourceAdapter {
    return {
      name: 'figma',
      async pull(ctx) {
        const token = opts.token ?? process.env.FIGMA_TOKEN
        if (!token) throw new Error('FIGMA_TOKEN not set (or pass `token` to figmaSource)')
        const client = new FigmaClient({ token, baseUrl: opts.baseUrl, logger: ctx.log })
        // ... fetch, normalize, return Ir
      },
    }
  }
  ```
  - Token read from `process.env.FIGMA_TOKEN` only when `opts.token` is unset. **Never written to disk** (REQ-constraints, REQ-figma-fetch). The optional `opts.token` argument is for testability only — `docs/examples/designspec.config.ts:7-8` shows users always pass `process.env.FIGMA_TOKEN!` themselves; this aligns by reading the env if they don't pass it.
  - `name: 'figma'` is documented stable string — used by `validate` and the change manifest's `source.name` field.

### Public-surface drift test (Phase 4 ships its own)

- **D4-22:** Add `packages/figma/tests/public-surface.test.ts` mirroring the Phase 2 / Phase 3 pattern (`packages/core/tests/public-surface.test.ts`). Asserts the runtime exports are exactly `['figmaSource', 'inferTokens']` and the type-only exports cover `FigmaSourceOptions` and `InferTokensOpts`. Bumps as Phase 4 grows; the Phase 5/6/7 packages get their own drift tests separately.

### Test fixture strategy + CI safety (CON-testing-strategy)

- **D4-23:** Capture ~12 trimmed JSON fixtures under `packages/figma/tests/fixtures/`, organized by feature:
  ```
  tests/fixtures/
  ├── variables/
  │   ├── single-mode-collection.json
  │   ├── multi-mode-collection.json   # light/dark for round-trip verification
  │   ├── aliased-variable.json        # cross-collection alias for D4-12
  │   └── each-type.json               # COLOR/FLOAT/STRING/BOOLEAN in one response
  ├── components/
  │   ├── traversal.json               # nested COMPONENT inside FRAME for D5
  │   ├── variant-set.json             # COMPONENT_SET with two axes for D6
  │   ├── boolean-prop.json
  │   ├── text-prop.json
  │   ├── instance-swap-prop.json
  │   ├── slot-with-defaults.json      # SlotNode has children
  │   ├── slot-without-defaults.json
  │   ├── slot-out-of-scope-pref.json  # preferredValues references missing component
  │   ├── bound-color.json             # boundVariables present on fill
  │   └── unbound-color.json           # raw hex, no binding (verifies D4-20)
  ```
  Captures are real Figma API responses, manually obtained from a controlled test file, then trimmed to the minimal payload reproducing the scenario (so test diffs stay reviewable). Fixtures are JSON (not TS) because they represent external-system responses; trade-off accepted — internal IR fixtures stay TS per Phase 2 D2-26.
- **D4-24:** ONE live test at `packages/figma/tests/live/figma-source.live.test.ts`:
  - Calls `figmaSource({ fileId: process.env.FIGMA_TEST_FILE_ID! }).pull(ctx)` against a small known Figma file.
  - Asserts `validateIr(result)` passes (smoke verification of the full pull flow).
  - Asserts the IR contains at least one component AND one token (sanity check the test file is non-trivial).
  - Gated on BOTH `FIGMA_TOKEN` and `FIGMA_TEST_FILE_ID` env vars via `it.skipIf(!process.env.FIGMA_TOKEN || !process.env.FIGMA_TEST_FILE_ID)` — absent env yields a passing skip, not a failure.
  - Phase 1 already wired `vitest.live.config.ts` separately from the root `vitest.config.ts` projects list, so `pnpm test` skips this file and `pnpm test:live` runs it. No further config changes needed.
- **D4-25:** Unit tests use captured fixtures via direct `fs.readFile` + `JSON.parse` (or a small `tests/helpers/loadFixture.ts` helper). NO HTTP-mocking library (msw, nock) — the client is mocked at a higher level by injecting a fake `FigmaClient` into the normalizer tests, OR by passing `baseUrl: \`file://\${fixtureDir}\`` to the real client when testing client-level behavior. Saves an MSW dep; keeps test setup trivial.

### Dependencies + package.json updates

- **D4-26:** No new runtime dependencies. `packages/figma/package.json` already declares `@designspec/core: workspace:*`. Phase 4 does NOT add `zod` to figma's `peerDependencies` — the figma adapter does not expose Zod schemas at its public API surface (it produces typed IR objects that conform to `@designspec/core`'s schemas, but consumers don't construct schemas). The optional sanity check `validateIr(result)` in the live test (D4-24) imports from `@designspec/core` which already brings Zod transitively in dev.
- **D4-27:** `packages/figma/package.json` `scripts` section gains:
  - `"test": "vitest run"` (if not already; verify against current package.json — currently only `build` and `typecheck` are present).
  - The root `pnpm test:live` script (set up by Phase 1 D1-10) already targets `--config packages/figma/vitest.live.config.ts` — no change needed.
- **D4-28:** Bump source files use the established type-import + `.js` runtime convention (Phase 1 D1-05 / Phase 2 D2-08 — `verbatimModuleSyntax: true`). Type imports from `@designspec/core` use the package's barrel: `import type { Ir, Component, SourceAdapter, SourceContext } from '@designspec/core'`. Runtime imports: `import { groupVariantsHelper, validateIr, warn, error, info } from '@designspec/core'`. **No deep-path imports** into `@designspec/core`'s internals.

### Issue / Logger conventions (cross-cutting — confirms Phase 2/3 patterns)

- **D4-29:** All Issues constructed via `warn`/`error`/`info` helpers from `@designspec/core` (which return `Omit<Issue, 'source'>`). The figma adapter wraps each with `source: 'source'` before surfacing. Concretely: `ctx.log.warn(message, { ...issueLocation })` for runtime visibility AND (optionally — Phase 7 will plumb this) accumulate Issues in a private array attached to the response for Phase 7's `validate` to consume. Phase 4 ships the `ctx.log` route only; the accumulation channel is added in Phase 7.
- **D4-30:** NO `console.*` anywhere in `@designspec/figma` (per Phase 2 D2-13). All logging routes through `ctx.log` (the `Logger` from `SourceContext`). The CLI in Phase 7 substitutes a chalk-formatted Logger; Phase 4's test setup uses a `silentLogger` test helper that captures messages for assertion without printing.

### Changeset + version bump

- **D4-31:** ONE bundled changeset at end of phase. Bump type: **`minor`** (additive surface — first real `figmaSource` shipped). Under fixed-versioning (Phase 1 D1-14) all five packages bump to `0.3.0` even though only `@designspec/figma` actually changed (`@designspec/core` is at `0.2.0` after Phase 3). Per ADR-0007 synchronized releases. Narrative: one paragraph summarizing "Phase 4: Figma source adapter — REST client, retry/backoff, Variables → Token IR, component traversal + variant grouping, slot extraction, token-reference detection, opt-in `inferTokens`."

### Folded Todos

None — `gsd-sdk query todo.match-phase 4` returned `todo_count: 0`.

### Claude's Discretion

- **HTTP-client micro-decisions** (D4-01, D4-02): exact retry-helper shape (function vs class), exact field set for `FigmaApiError`, exact `Retry-After` parser strictness (e.g. accept `"3"` and `"3s"` or only `"3"`). Planner picks; default to function-shaped helper, strict integer parse.
- **Exact Issue message strings** for D4-12 alias-resolution warns, D4-14 unsupported-variable-type warns, D4-15 graceful-degradation debug, D4-16 slot resolution warns/infos. Planner picks; default to the strings sketched inline above.
- **Exact `TokenReference.property` string format** for multi-fill / multi-stroke / multi-effect (D4-17). Default to the bracket-notation forms shown above; planner may flatten to `"background"` for `fills[0]` and `"border"` for `strokes[0]` and bracketed for the rest.
- **Whether `inferTokens` emits `info` Issues for ambiguous matches** (D4-11). Default NO for v1; planner may add if it adds value cheaply.
- **Exact name normalization rules** (D4-09 step 5 / `src/normalizer/names.ts`): PascalCase from Figma's `name`; the `Btn/Primary` → `Button` example in `docs/examples/designspec.config.ts:34` is a USER transform, not a normalizer step. The default normalizer leaves `name` alone except for stripping known internal markers (e.g. trailing `=…` variant-value annotations). Planner picks the exact rule set.
- **SlotNode child-detection mechanism** (D4-16, D4-13): the actual Figma node-type field name for SlotNodes in REST responses is not in the OpenAPI spec — planner probes the live response and adds the type-string check. Fallback handled by D4-15 / D4-16's `info` Issue.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `docs/technical-spec.md` — **Architecture diagram (lines ~50-95)**, **IR shape (lines 92-182)**, **Slot extraction (lines 230-238)**, **`Component.notes` vs `ctx.report` (lines 186-193)**, **Token pipeline split (lines 200-217)**, **Component pipeline split (lines 219-247)**, **Project Structure / `packages/figma/src/` layout (lines 438-451)**, **Inter-package dependencies (lines 478-485)**, **Testing Strategy / no-live-CI rule (lines 487-493)**, **Error Handling exit codes (lines 412-421)**, **Resolved Technical Questions #1, #2, #3, #5 (lines 549-557)**.
- `docs/backlog.md` — **Epic D (lines ~170-300)**: D1 (REST client + auth), D2 (fetch endpoints), D3 (rate limit + retry), D4 (Variables → Token IR), D5 (component traversal), D6 (variant grouping), D7 (property extraction), D8 (native slot extraction), D9 (token reference detection), D10 (description extraction), D11 (`figmaSource()` factory).
- `docs/adr/0003-one-way-sync.md` — Confirms one-way Figma → spec sync; Phase 4's adapter never writes back to Figma.
- `docs/adr/0004-functional-pipeline.md` — Confirms transforms are pure synchronous `(ir, ctx) => ir`; the opt-in `inferTokens` (D4-10) must be sync.
- `docs/adr/0007-multi-package-architecture.md` — `SourceAdapter` semver-committed from v1; `@designspec/core` is regular `dependencies`; synchronized fixed-versioning means Phase 4's bundled changeset bumps all five packages to `0.3.0`.
- `docs/examples/designspec.config.ts` — User-facing `figmaSource({ fileId, token })` import shape that Phase 4 must satisfy verbatim.
- `.planning/PROJECT.md` — Constraints (lines 70-84) for tech-stack lockings (Node ≥22, no live Figma in CI, env-var-only token); `<decisions>` block for the seven LOCKED ADR decisions (D-01 through D-07).
- `.planning/REQUIREMENTS.md` — REQ-figma-fetch, REQ-token-extract, REQ-component-extract, REQ-token-reference-detection (the four requirements Phase 4 delivers).
- `.planning/ROADMAP.md` — Phase 4 entry (lines 73-83) for the goal statement and five success criteria.
- `.planning/phases/01-repo-scaffolding/01-CONTEXT.md` — D1-04 (`workspace:*`), D1-05 (`verbatimModuleSyntax: true`, `noUncheckedIndexedAccess`), D1-08 (root vitest `projects`), D1-10 (two-config `pnpm test:live` pattern), D1-11/D1-12 (package.json shape + types-first exports).
- `.planning/phases/02-core-ir-interfaces/02-CONTEXT.md` — D2-08 (split-form barrels under `verbatimModuleSyntax`), D2-13 (no console in non-CLI packages), D2-21 (flat top-level exports), D2-23/D2-24 (`Slot.nodeId` + `source.pulledAt` invariants — Phase 4 produces these; Phase 5 enforces stripping), D2-25/D2-26 (test layout + fixture conventions).
- `.planning/phases/03-pipeline-built-in-transforms/03-CONTEXT.md` — D3-21 (`groupVariantsHelper` is publicly re-exported from `@designspec/core` for Phase 4's normalizer), D3-27 (Issue construction via `warn`/`error`/`info` helpers), D3-28 (no console in transforms — same applies to figma normalizer).
- **External references** (verified via Figma OpenAPI spec + rate-limits doc 2026-05-08):
  - `https://github.com/figma/rest-api-spec/blob/main/openapi/openapi.yaml` — `LocalVariable` (lines 8039-8101), `LocalVariableCollection` (lines 7952-8038), `TypeStyle.boundVariables` (lines 5515-5612), `VariableAlias` (lines 5872-5887), `ComponentPropertyType` enum (lines 5639-5689 — note: SLOT not present in public spec; D4-14 implementation reads against verified-working live response).
  - `https://developers.figma.com/docs/rest-api/rate-limits/` — `Retry-After` is delta-seconds; `X-Figma-Plan-Tier`, `X-Figma-Rate-Limit-Type` headers also returned.
  - `https://www.figma.com/plugin-docs/api/SlotNode/` — Plugin API SlotNode reference (background only; Phase 4 reads via REST).
- `.planning/intel/SYNTHESIS.md`, `.planning/intel/decisions.md`, `.planning/intel/constraints.md` — Pre-roadmap synthesis cross-references.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

Phase 1 + 2 + 3 shipped most of what Phase 4 consumes:

- **`SourceAdapter` + `SourceContext` interfaces** (`packages/core/src/interfaces/adapter.ts`): committed under semver from v1. `SourceAdapter = { name: string; pull: (ctx: SourceContext) => Promise<Ir> }`. `SourceContext = { log: Logger; cacheDir?: string }` — Phase 4 honors `cacheDir` in the interface but does not implement caching in v1 (V2-cache-layer).
- **`Issue` + `IssueLocation` + `warn`/`error`/`info` helpers** (`packages/core/src/interfaces/issue.ts`): Phase 4 wraps every adapter-side issue with `source: 'source'` (per `docs/backlog.md:244` D8 mandate).
- **`Logger` interface + `consoleLogger` reference impl** (`packages/core/src/interfaces/logger.ts`): synchronous; methods `debug | info | warn | error`. Phase 4 routes ALL logging through `ctx.log` (per Phase 2 D2-13). Test helper `silentLogger` to be added in `packages/figma/tests/helpers/`.
- **IR types** (`packages/core/src/ir/types.ts`): `Ir`, `Component`, `Prop` (discriminated union over boolean/text/instanceSwap), `Slot` with optional `nodeId`, `TokenReference`, `VariantMatrix`, `TokenCollection`, `TokenMode`, `TokenVariable`, `TokenValue` (literal | alias). Inline comments: line 65 (`alias.ref` is `TokenVariable.id`, not name — but per D4-12 we use `key` as the `id`), line 102 (`source.pulledAt` doc comment), line 107-108 (`Slot.nodeId` doc comment "Emitters MUST NOT serialize this field").
- **`groupVariantsHelper`** (`packages/core/src/transforms/groupVariants.ts:46` and re-exported from `packages/core/src/index.ts:90`): pure function `groupVariantsHelper(ir, opts) => { ir, issues }`. Phase 4's default normalizer calls this directly with a per-variant-set `match` predicate (D4-09 step 6). Helper returns `Omit<Issue, 'source'>[]` so the figma normalizer can stamp `source: 'source'` before surfacing via `ctx.log.warn`.
- **`validateIr`** (`packages/core/src/index.ts:78`): Phase 4's live test (D4-24) uses this for smoke verification.
- **IR helpers** (`packages/core/src/ir/helpers.ts`): `findComponent`, `findToken`, `mapComponents`, `mapTokens`. Phase 4 may use these inside the default normalizer for the immutable rebuild after grouping; planner picks.
- **`packages/figma/` scaffolding** (Phase 1):
  - `package.json` — declares `@designspec/core: workspace:*`, `engines.node: ">=22"`, `sideEffects: false`, `type: "module"`, types-first exports. Phase 4 adds a `scripts.test` line; no new dependencies.
  - `tsup.config.ts` — already wired with `outExtension` callback + post-build `index.d.ts → index.d.mts` rename script. Phase 4 inherits unchanged.
  - `vitest.config.ts` — defines the `figma` test project, excludes `tests/live/**`. Phase 4 inherits unchanged.
  - `vitest.live.config.ts` — defines the `figma-live` test project, includes `tests/live/**/*.test.ts`. NOT in the root `vitest.config.ts` projects list. Phase 4 populates `tests/live/`.
  - `src/index.ts` — single placeholder export `__designspec_figma_placeholder = 'phase-1-scaffold'`. Phase 4 deletes the placeholder and ships the real public-surface barrel.
  - `tests/smoke.test.ts` — placeholder asserting the constant. Phase 4 may keep or replace it (recommend replace with a real test that asserts `figmaSource()` returns a `SourceAdapter`-shaped object).

### Established Patterns

These Phase 1+2+3 patterns constrain Phase 4:

- **`verbatimModuleSyntax: true`** (D1-05): every type-only import uses `import type` with `.ts` specifier (when crossing internal package files); runtime uses `.js`. Cross-package imports use the bare package name (`'@designspec/core'`) — the package.json `exports` field handles resolution.
- **Split-form barrels** (D2-08): when a barrel exports both types and runtime values, two separate `export type { ... }` + `export { ... }` lines.
- **Flat top-level exports, no namespacing** (D2-21 / D2-06): Phase 4's `src/index.ts` exports `figmaSource`, `inferTokens` (and types) flat. No `figmaSource.options` or similar nesting.
- **No `console.*` in non-CLI packages** (D2-13): `ctx.log` is the only logging channel.
- **Tests live under `packages/<pkg>/tests/<concept>/`** (D1-08, D2-25): Phase 4 adds `tests/{client,extractor,normalizer,transforms,helpers,fixtures,live}/`.
- **TS fixtures for IR; JSON fixtures for external API responses**: Phase 2 D2-26 said TS fixtures (typecheck-time validation) for IR objects. Phase 4 deviates: fixtures under `tests/fixtures/` are JSON because they represent raw Figma API responses; the IR-side assertions in tests use TS-typed expected outputs inline.
- **One bundled changeset per phase, minor bump** (D2-28, D3-33 precedent): Phase 4 follows; `0.2.0` → `0.3.0` across all five packages.
- **Public-surface drift test per package** (Phase 2 D2-21 pattern): each package gets its own `tests/public-surface.test.ts`.

### Integration Points

- **Phase 5 (`@designspec/mdx`)** consumes `Ir` produced by `figmaSource().pull()` (after the user pipeline runs). Phase 5 enforces D2-23 / D2-24: `Slot.nodeId` MUST NOT be serialized, `source.pulledAt` MUST be stripped before writing.
- **Phase 6 (`@designspec/style-dictionary`)** consumes `tokens[]` from the same `Ir`; relies on Phase 4's alias resolution (D4-12) producing `TokenValue.alias.ref` values that match `TokenVariable.id`.
- **Phase 7 (`designspec` CLI)** wires `figmaSource()` per `designspec.config.ts`, calls `pull(ctx)`, runs `runPipeline(ir, config.pipeline, runCtx)`, then iterates emitters. Phase 7's `validate` command reuses `figmaSource().pull()` AND adds hygiene checks (likely-slot candidates, naming-convention warnings) — Phase 4 produces the IR + Issues; Phase 7 adds validate-side reporting.
- **`packages/core/tests/public-surface.test.ts`** — Phase 4 does NOT modify this file; the `groupVariantsHelper` re-export was added in Phase 3. Phase 4's own drift test lives at `packages/figma/tests/public-surface.test.ts` (D4-22).
- **Live-test env contract** (D4-24): the live test reads `FIGMA_TOKEN` AND `FIGMA_TEST_FILE_ID`. Phase 7's CLI does NOT introduce a `FIGMA_TEST_FILE_ID` concept — that's Phase 4's testing-only contract; user-facing config provides `fileId` directly via `figmaSource({ fileId })`.
</code_context>

<specifics>
## Specific Ideas

- **Use Figma's `key` (cross-file-stable string) as `TokenVariable.id` and `TokenCollection.id`** (D4-12). Confirmed via Figma OpenAPI spec: `key` is `required` on every `LocalVariable` regardless of publish state. Defensive fallback to numeric `id` if `key` is empty-string, with a `warn` Issue. This is the foundation for Phase 7's change-manifest stability (id-based identity matching across pulls).
- **Two-pass alias resolution** (D4-12). `VARIABLE_ALIAS.id` references the **numeric** `VariableID:NNN:NNN`, NOT the cross-file `key`. Pass 1 builds `Map<numericId, key>`; pass 2 walks values and translates. Cross-collection aliases work via the shared lookup; remote-variable misses get a `warn`.
- **Typography `boundVariables` lives nested under `style`** (D4-18). Confirmed via Figma OpenAPI `TypeStyle.boundVariables` schema — NOT flat on the node. Walk `node.style.boundVariables.<field>` AND descend `styleOverrideTable[*].boundVariables` for mixed-style runs.
- **SLOT extraction uses verified-working REST response shape with graceful-degradation fallback** (D4-14, D4-15). User confirmed SLOT support is working in the live REST API despite the public OpenAPI spec listing only `[BOOLEAN, INSTANCE_SWAP, TEXT, VARIANT]`. Implementation reads `componentPropertyDefinitions[name].type === 'SLOT'`. Fallback: components with zero SLOT entries produce `slots: []` + `debug` log (no `warn` — empty slots is legitimate).
- **Default normalizer runs imperatively inside `pull()`, NOT through `runPipeline`** (D4-08). `groupVariantsHelper` was deliberately split from the Transform factory exactly so non-Transform callers (the Figma normalizer) can use it. Pushing the default normalizer through the runner would mis-attribute issues to `source: 'transform'` when D8 mandates `source: 'source'`.
- **`inferTokens` lives in `@designspec/figma`, NOT `@designspec/core`** (D4-10). It operates on raw Figma RGB values — intrinsically Figma-source-specific. Putting it in core would either bake Figma-color knowledge into a source-agnostic package OR make it generic-and-useless. User import: `import { inferTokens } from 'designspec/figma'`.
- **Honor Figma's `Retry-After` header (delta-seconds, capped 60s) before falling back to exponential backoff** (D4-02). Per Figma rate-limits doc; community reports note multi-day Retry-After values for low-tier plans → cap before failing fast.
- **Token from env-var-only with optional `opts.token` override for testability** (D4-21). REQ-constraints + REQ-figma-fetch: `FIGMA_TOKEN` env-var only, NEVER written to disk. The `opts.token` arg is the test-only override; `docs/examples/designspec.config.ts:7-8` shows users always pass `process.env.FIGMA_TOKEN!`.
- **Two-config-file pattern for live tests preserved from Phase 1** (D4-24). `vitest.config.ts` excludes `tests/live/**`; `vitest.live.config.ts` is NOT in the root projects list. `pnpm test:live` runs `--config packages/figma/vitest.live.config.ts`. No CI runs live tests.
- **Zero new runtime dependencies** (D4-26). Native `fetch`, no HTTP-client library, no MSW, no codegen. Maintains the per-package zero-non-core-dep precedent set by `packages/mdx`, `packages/style-dictionary`, `packages/figma` package.json files.
</specifics>

<deferred>
## Deferred Ideas

- **HTTP-client library** (`ky`/`got`/`ofetch`) — rejected for v1 in favor of native `fetch` + small in-package retry helper. Reconsider only if real-world rate-limit edge cases (Retry-After-date format, gzip handling, etc.) bite during live testing.
- **Persistent disk cache** (`SourceContext.cacheDir`) — interface honored but unimplemented in v1. V2-cache-layer in REQUIREMENTS.md.
- **MSW or nock for HTTP mocking** — rejected; fixture-based testing via injected `FigmaClient` mock OR `baseUrl: file://` is sufficient for v1.
- **Codegen from Figma's OpenAPI spec** — rejected; surface is small enough that hand-declared response types are faster to evolve. Reconsider if Figma releases a stable OpenAPI npm package.
- **Multi-axis `groupVariants` in the default normalizer** — single-axis ships in v1 per Phase 3 D3-19. Multi-axis is an additive v1.x extension if real-world need emerges.
- **`inferTokens` with floating-point tolerance** (`opts.tolerance`) — rejected for v1 per Resolved Q#2 (strict equality only). Reserve `opts.exact: false` API shape for future tolerance-mode without breaking changes.
- **`inferTokens` with nearest-neighbor / fuzzy-match** — rejected; outside the strict-matching contract.
- **`inferTokens` operating on dimensions / typography / borders** — v1 ships colors only (the most common backfill case). Other types are additive.
- **Async transforms** — explicitly forbidden by ADR-0004; `inferTokens` is sync per the `Transform` contract.
- **Live tests for retry/backoff behavior** — rejected; retry semantics are unit-tested via injected `FigmaClient` mock that returns synthetic 429 responses. Live testing rate limits would be flaky and slow.
- **Watch mode / polling Figma for changes** — V2-watch-mode in REQUIREMENTS.md.
- **Multi-file Figma project support** (Figma teams, libraries spanning multiple files) — V2-multi-file-projects in REQUIREMENTS.md. Cross-library variable aliases that miss the in-file lookup get a `warn` Issue per D4-12.
- **Figma plugin companion for in-Figma annotation** — V2-figma-companion-plugin in REQUIREMENTS.md.
- **Per-atomic-plan changesets** — rejected per Phase 2 D2-28 / Phase 3 D3-33 precedent; one bundled changeset at end of phase.
- **`SourceAdapter.pull` returning `{ ir, issues }` instead of `Promise<Ir>`** — rejected; would be a public-API change to a semver-committed interface (ADR-0007). Issues route through `ctx.log` for v1; Phase 7 may add an accumulation channel via a `SourceContext` extension.
- **Adding `zod` to `packages/figma/peerDependencies`** — rejected for v1 (D4-26). The figma adapter does not expose Zod schemas at its public surface. Add later if a future feature surfaces schemas.

### Reviewed Todos (not folded)

None — `gsd-sdk query todo.match-phase 4` returned `todo_count: 0`.
</deferred>
</content>
