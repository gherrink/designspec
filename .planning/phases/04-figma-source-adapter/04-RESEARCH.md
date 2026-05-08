# Phase 4: Figma source adapter — Research

**Researched:** 2026-05-08
**Domain:** Figma REST API → IR adapter (`@designspec/figma`)
**Confidence:** HIGH — all 31 implementation decisions are locked in CONTEXT.md (D4-01..D4-31). Research focuses on **validating** those decisions against the live Figma OpenAPI spec, surfacing pitfalls/landmines, and clarifying the spec-shape details the planner needs (e.g. response payload shapes, type strings, required-field reality).

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

All 31 implementation decisions D4-01 through D4-31 are locked. Summary by topic:

- **D4-01..D4-05** — HTTP client: native Node 22 `fetch` (zero new deps); in-package retry helper at `src/client/retry.ts` (cap `Retry-After` at 60s; exp backoff with full jitter, base 500ms, cap 8s, max 3 retries; one retry on 5xx); `FigmaClient` class with `{ token, baseUrl, logger }`; three typed methods `getFile`/`getFileMeta`/`getLocalVariables`; hand-declared response types in `src/client/types.ts`; `FigmaApiError` class with `{ status, figmaCode?, figmaMessage?, retryable }`.
- **D4-06..D4-07** — Directory layout under `packages/figma/src/` with `client/`, `extractor/`, `normalizer/`, `transforms/`, `source.ts`, `index.ts`; flat top-level exports (`figmaSource`, `inferTokens` + `FigmaSourceOptions`, `InferTokensOpts` types).
- **D4-08..D4-09** — Default normalizer runs **imperatively inside `pull()`**, NOT through `runPipeline` (would mis-attribute issues to `source: 'transform'` per runner.ts:28-30). Order: build raw IR → numericId→key lookup → resolve aliases → componentKey→name lookup → per-component normalization → per-COMPONENT_SET grouping via `groupVariantsHelper` → set `Ir.source.pulledAt`.
- **D4-10..D4-11** — `inferTokens` lives in `@designspec/figma` (not core); operates on raw Figma RGB; strict equality only in v1; `opts.exact: true` is the only mode (reserves `false` for future tolerance).
- **D4-12..D4-13** — Token IR: `TokenCollection.id`/`TokenVariable.id` use Figma's `key` (cross-file-stable string); two-pass `numericId → key` lookup for alias resolution; cross-collection aliases via shared lookup; defensive fallback to numeric `id` if `key` empty (`warn`); skip unsupported variable types (`warn`).
- **D4-14..D4-16** — SLOT extraction reads live REST shape (`componentPropertyDefinitions[name].type === 'SLOT'`) despite OpenAPI public spec listing only `[BOOLEAN, INSTANCE_SWAP, TEXT, VARIANT]`; graceful degradation (zero SLOTs → `slots: []` + `debug` log, NOT `warn`); two-pass walk (extractor builds `Map<componentKey, name>`; normalizer resolves preferredValues against it); strip `#0:N` suffixes; `hasDefaultContent` from SlotNode children count; out-of-scope preferred values `warn`+drop; missing SlotNode child → `info` + omit `nodeId`.
- **D4-17..D4-20** — Token-ref detection: `boundVariables` only on fills/strokes/effects/typography; typography path is **`node.style.boundVariables`** (nested under `style`, NOT flat); also walk `node.styleOverrideTable[*].boundVariables` for mixed-style runs; `property` strings sketched (`background`, `fills[i].color`, `border`, `effects[i].color`, `typography.${field}`, `typography.overrides[${i}].${field}`); v1 NEVER infers from raw values (`inferTokens` is the opt-in escape hatch).
- **D4-21..D4-22** — `figmaSource(opts: FigmaSourceOptions): SourceAdapter` factory; reads `process.env.FIGMA_TOKEN` only when `opts.token` unset; never written to disk; `name: 'figma'` documented stable. Public-surface drift test mirrors Phase 2/3 pattern at `packages/figma/tests/public-surface.test.ts`.
- **D4-23..D4-25** — Test fixtures: ~12 trimmed JSON captures under `tests/fixtures/{variables,components}/`; ONE live test gated on `FIGMA_TOKEN` AND `FIGMA_TEST_FILE_ID`; NO HTTP-mocking library (msw, nock); fixtures loaded via direct `fs.readFile` + `JSON.parse`.
- **D4-26..D4-28** — Zero new runtime deps; `packages/figma/package.json` adds `scripts.test = "vitest run"`; type imports from `@designspec/core` use bare package barrel (no deep paths); `verbatimModuleSyntax: true` + `.js` runtime / `.ts` type specifiers.
- **D4-29..D4-30** — All issues constructed via `warn`/`error`/`info` from core; figma adapter wraps with `source: 'source'` before surfacing through `ctx.log`; NO `console.*`; tests use `silentLogger` helper.
- **D4-31** — One bundled changeset at end of phase, **minor** bump (additive surface), `0.2.0 → 0.3.0` across all five packages under fixed-versioning.

### Claude's Discretion

- HTTP-client micro-decisions (function vs class for retry helper, exact `FigmaApiError` field set, `Retry-After` parser strictness — recommend strict integer parse).
- Exact Issue message strings (D4-12 alias resolution, D4-14 unsupported types, D4-15 graceful-degradation debug, D4-16 slot resolution).
- Exact `TokenReference.property` string format for multi-fill / multi-stroke / multi-effect (D4-17 — recommend bracket notation for index > 0).
- Whether `inferTokens` emits `info` for ambiguous matches (D4-11 default NO).
- Exact name normalization rules (D4-09 step 5; PascalCase from Figma `name`; user transforms handle `Btn/Primary` → `Button`).
- SlotNode child-detection mechanism (research below confirms `type === 'SLOT'` from Plugin API; planner probes live REST response).

### Deferred Ideas (OUT OF SCOPE)

HTTP-client library (ky/got/ofetch); persistent disk cache (`SourceContext.cacheDir`); MSW/nock; codegen from OpenAPI spec; multi-axis `groupVariants` in default normalizer; `inferTokens` with tolerance / nearest-neighbor / non-color types; async transforms; live tests for retry/backoff; watch mode; multi-file Figma projects; Figma plugin companion; per-atomic-plan changesets; `SourceAdapter.pull` returning `{ ir, issues }`; `zod` in figma's `peerDependencies`.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| **REQ-figma-fetch** | Fetch Figma file by ID using personal access token via REST API; auth via `FIGMA_TOKEN` env var; authenticated REST call against configured `fileId` returns typed file response. | D4-01..D4-05 (HTTP client + retry); D4-21 (env-var-only token); Section "Standard Stack" below confirms native fetch is production-stable on Node ≥22; Section "Common Pitfalls" #1 documents undici timeout edge cases. |
| **REQ-token-extract** | Extract Figma Variables (collections, modes, variables, aliases); Style Dictionary–compatible Token IR; aliases resolve to internal IR IDs; multi-mode tokens round-trip. | D4-12 (key as id + two-pass numericId→key alias resolution); D4-13 (skip unsupported types); validated against OpenAPI spec — `LocalVariable.key` confirmed `required` (line 8098-8112), `meta.variables` confirmed as Record (line 9806-9808), `VariableAlias` shape `{ type: 'VARIABLE_ALIAS', id }` (line 5872-5887). |
| **REQ-component-extract** | Extract components / component sets including properties (variant, boolean, instance swap, text, slot); produce normalized Component IR; native slots only; verbatim description. | D4-14..D4-16 (SLOT graceful degradation); D4-09 (default normalizer order); confirmed: `componentPropertyDefinitions` is on BOTH ComponentNode and ComponentSetNode (via `ComponentPropertiesTrait`, lines 4004, 4018); top-level `components` map carries metadata only (description, key) — node tree carries definitions/fills/effects. |
| **REQ-token-reference-detection** | Detect token references on fills/strokes/effects/typography only when Figma reports `boundVariables`; strict matching, no value inference; opt-in `inferTokens()` for backfill. | D4-17..D4-20; OpenAPI confirms `TypeStyle.boundVariables` (line 5592-5612) is nested under `style` with 8 fields; SOLID Paint has `boundVariables.color` (line 4718); shadow effects expose `radius/spread/color/offsetX/offsetY` bindings (line 5031-5045); blurs only `radius` (line 5104-5110); `styleOverrideTable` is `Record<string, TypeStyle>` (line 3567-3570) — NOT array. |
</phase_requirements>

---

## Summary

Phase 4 has **no open technology questions**. The 31 decisions in CONTEXT.md are tightly coupled to the Figma OpenAPI spec and to the architectural commitments locked in Phases 1–3. Research validates the spec-level claims that drive the design, surfaces a small set of pitfalls/landmines that affect implementation, and gives the planner concrete shape-of-response information so it can write file-by-file plans without re-reading the OpenAPI YAML.

Key validated claims (all HIGH confidence, cited to canonical sources):

1. **Native `fetch` is production-stable on Node 22** — undici-backed, GA'd in Node 21. No external HTTP-client library needed. (Caveat in Pitfall #1: undici's connection-timeout has subtle behavior; mitigated by the simple retry-only design.)
2. **`LocalVariable.key` IS `required`** in the OpenAPI spec — D4-12's foundation is sound. The defensive empty-string fallback is belt-and-suspenders, not strictly necessary, but cheap.
3. **`meta.variables` and `meta.variableCollections` are Records** (object-keyed-by-id), not arrays — D4-09 step 1 must iterate via `Object.values()` / `Object.entries()`. This is a subtle but important shape detail not spelled out in CONTEXT.md.
4. **Public OpenAPI lists `[BOOLEAN, INSTANCE_SWAP, TEXT, VARIANT]` for `ComponentPropertyType` — SLOT is NOT in the public spec.** D4-14's claim that the live REST API returns SLOT-typed entries is consistent with the Plugin API documentation (which uses `type === 'SLOT'`); the graceful-degradation fallback (D4-15) is the right discipline.
5. **`TypeStyle.boundVariables` exposes 8 fields** (`fontFamily`, `fontSize`, `fontStyle`, `fontWeight`, `letterSpacing`, `lineHeight`, `paragraphSpacing`, `paragraphIndent`) — D4-18's list is exactly right.
6. **`styleOverrideTable` is a Record, not an array** — the bracket notation `[*]` in D4-19 is iteration syntax (`Object.entries`), not array indexing. The `property` string format `typography.overrides[${i}]` is the planner's choice; recommend keying by stable index from `Object.keys().sort()` for determinism.
7. **The component-tree walk reads `componentPropertyDefinitions` from the node tree (`document.children…`)**, NOT from the top-level `components` Record on the file response — that map carries only metadata (description, key, name). The planner must walk the document tree.
8. **Shadow/blur effects expose more `boundVariables` than CONTEXT.md captures** — shadows can bind `radius`, `spread`, `color`, `offsetX`, `offsetY`; blurs only `radius`. D4-17 should specify `effects[i].color` for color (the case CONTEXT.md mentions) and reserve a strategy for non-color bindings (recommend skip-and-warn for v1; non-color effect bindings are rare in practice).

**Primary recommendation:** Plan ~7 atomic units following Phase 3's wave structure — Wave 0 (test scaffolding + fixtures), Wave 1 (TDD: retry helper, FigmaClient, token normalizer, component traversal, slot extractor, token-ref extractor, inferTokens), Wave 2 (factory composition + drift test + changeset). The TDD-eligible units are everything in Wave 1 (pure data-in/data-out from JSON fixtures). The standard-execute units are: package.json scripts patch, drift test setup, live test scaffold, changeset.

---

## Architectural Responsibility Map

Phase 4 is single-tier (`@designspec/figma` package, Node-runtime adapter library). The capabilities map to internal directories per D4-06:

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| HTTP transport (auth, request/response, headers) | `client/` | — | Sole owner; isolated for testability. |
| Retry / backoff / Retry-After parsing | `client/retry.ts` | — | Pure function with `setTimeout` injection point; testable without network. |
| Typed REST response shapes | `client/types.ts` | — | Hand-declared subset of Figma OpenAPI; small enough that codegen is rejected (D4-04). |
| Document-tree walk (find COMPONENT/COMPONENT_SET nodes) | `extractor/components.ts` | — | Pass 1 of two-pass design (D4-16); produces `Map<componentKey, …>` for the normalizer. |
| Variables → Token IR | `normalizer/tokens.ts` | core's `TokenCollection`/`TokenVariable` types | Two-pass alias resolution (D4-12); calls helpers from core for shape conformance. |
| Components → Component IR | `normalizer/components.ts` + `props.ts` + `slots.ts` | core's `Component`/`Prop`/`Slot` types + `groupVariantsHelper` | Composes the component side; calls `groupVariantsHelper` (D4-09 step 6) for COMPONENT_SET grouping. |
| Token-reference detection | `normalizer/tokenRefs.ts` | — | Walks `boundVariables` on fills/strokes/effects/typography (D4-17–D4-20). |
| Name normalization | `normalizer/names.ts` | — | PascalCase + slot `#0:N` strip; isolated for unit-testability. |
| Opt-in value-based token-ref backfill | `transforms/inferTokens.ts` | core's `Transform` type | Returns a `Transform` so it composes with `runPipeline`; lives here (not core) because it operates on Figma-source-specific raw values. |
| Public factory + composition | `source.ts` | core's `SourceAdapter` interface | Reads `FIGMA_TOKEN`, instantiates `FigmaClient`, drives normalizer; returns `SourceAdapter`. |
| Public surface barrel | `index.ts` | — | Flat exports per D4-07; mirrors core's `D2-21` pattern. |

**Cross-tier consistency:** all logging routes through `ctx.log` (no `console.*`); all Issues constructed via core helpers (`warn`, `error`, `info`) with `source: 'source'` stamping at the figma boundary.

---

## Standard Stack

### Core (already declared by Phase 1 scaffolding)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@designspec/core` | `workspace:*` (currently 0.2.0) | IR types, helpers, `groupVariantsHelper`, `validateIr`, `warn`/`error`/`info`, Logger | The architectural contract (ADR-0007); no other internal package allowed. [VERIFIED: packages/figma/package.json line 32-33] |
| Node.js native `fetch` | ≥22 (built-in) | HTTP client | Zero-dep transport; undici-backed, GA in Node 21. [CITED: nodejs.org/learn/getting-started/fetch] |
| Vitest | ^4.1.5 | Test runner | Already declared at root. [VERIFIED: package.json devDependencies line 16] |
| TypeScript | ^5.9.0 | Compiler | `verbatimModuleSyntax: true` + `noUncheckedIndexedAccess` per D1-05. [VERIFIED: package.json devDependencies] |
| tsup | ^8.5.1 | Bundler | Phase 1 wired with post-build `.d.mts` rename. [VERIFIED: packages/figma/tsup.config.ts] |

**No new dependencies are added by Phase 4.** D4-26 is unconditional.

### Version verification (npm registry, 2026-05-08)

| Package | Latest published | Locked in repo | Status |
|---------|-----------------|----------------|--------|
| vitest | 4.1.5 | 4.1.5 | current [VERIFIED: `npm view vitest version`] |
| tsup | 8.5.1 | 8.5.1 | current [VERIFIED: `npm view tsup version`] |
| zod | 4.4.3 | 4.4.x (peerDep on core) | one patch ahead — figma does NOT depend on zod (D4-26) [VERIFIED: `npm view zod version`] |

Node version: `v24.13.0` available locally; `engines.node: ">=22"` ([VERIFIED: package.json line 24-26]).

### Alternatives Considered

| Instead of | Could Use | Tradeoff (deferred per CONTEXT) |
|------------|-----------|---------------------------------|
| Native `fetch` | `ky` / `got` / `ofetch` / `axios` | All would add ~60-300KB and a maintenance dep; native fetch covers the case. Reconsider if real-world Retry-After-date format or gzip handling bites in live testing. |
| Hand-declared response types | Codegen from `figma/rest-api-spec` | The phase reads ~5 fields per response shape; codegen tooling overhead + churn cost > hand-declared maintenance. Reconsider if Figma ships a stable npm package. |
| MSW / nock for HTTP mocking | Inject fake `FigmaClient` + `baseUrl: file://` | MSW adds a dev-dep + a test-server lifecycle. The injected-mock-and-fixtures approach is simpler and matches Phase 2/3 fixture conventions. |
| `zod` in figma's peerDependencies | Pull through dev dep only | The figma adapter does not expose Zod schemas at its public API surface. The optional `validateIr(result)` in the live test imports from `@designspec/core` which already brings zod transitively in dev. |

---

## Architecture Patterns

### System Architecture Diagram

```
                    ┌──────────────────────────────────────────────────────────┐
                    │  figmaSource({ fileId, token?, baseUrl? })  -> source.ts │
                    └──────────────────────────────────────────────────────────┘
                                              │
                                              ▼  pull(ctx: SourceContext)
                    ┌──────────────────────────────────────────────────────────┐
                    │  1. Resolve token: opts.token ?? process.env.FIGMA_TOKEN │
                    │  2. new FigmaClient({ token, baseUrl, logger: ctx.log }) │
                    └──────────────────────────────────────────────────────────┘
                                              │
                            ┌─────────────────┼─────────────────┐
                            ▼                 ▼                 ▼
                ┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
                │ getFile(fileId) │ │ getFileMeta(id) │ │ getLocalVariab. │
                │  client/index.ts│ │ client/index.ts │ │ client/index.ts │
                └─────────────────┘ └─────────────────┘ └─────────────────┘
                            │                 │                 │
                            │  retry.ts on    │                 │
                            │  429 / 5xx      │                 │
                            ▼                 ▼                 ▼
                ┌──────────────────────────────────────────────────────────────┐
                │           Raw responses (typed via client/types.ts)          │
                └──────────────────────────────────────────────────────────────┘
                                              │
                                              ▼
        ┌─────────────────────────────────────────────────────────────────────────┐
        │  Default normalizer — IMPERATIVE inside pull(), NOT runPipeline (D4-08) │
        │                                                                         │
        │  Step 1: Build raw IR skeleton                                          │
        │  Step 2: numericId → key lookup over meta.variables (D4-12)             │
        │  Step 3: Resolve TokenValue.alias.ref via lookup (cross-collection ok)  │
        │  Step 4: componentKey → name lookup over all components (Pass 1)        │
        │  Step 5: Per-component normalization (Pass 2)                           │
        │     ├─ extractor/components.ts walks document tree                      │
        │     ├─ normalizer/props.ts: BOOLEAN/TEXT/INSTANCE_SWAP from cpd         │
        │     ├─ normalizer/slots.ts: SLOT entries (graceful degradation D4-15)   │
        │     ├─ normalizer/tokenRefs.ts: boundVariables on fills/strokes/effects │
        │     │                            + style.boundVariables on TextNodes    │
        │     │                            + styleOverrideTable iteration          │
        │     └─ normalizer/names.ts: PascalCase + slot name #0:N strip            │
        │  Step 6: For each COMPONENT_SET → groupVariantsHelper(rawIr, opts)       │
        │     └─ Issues stamped source: 'source' before ctx.log.warn (D4-29)      │
        │  Step 7: Set Ir.source.pulledAt = new Date().toISOString()              │
        └─────────────────────────────────────────────────────────────────────────┘
                                              │
                                              ▼
                                   Promise<Ir>  (validates against IrSchema)
                                              │
                                              ▼
                          (caller, e.g. Phase 7 CLI runs runPipeline)
```

**Why imperative, not transform-based:** `runPipeline` stamps `source: 'transform'` on every Issue (`packages/core/src/pipeline/runner.ts:28-30`). D8 mandates `source: 'source'` for slot-drop warnings. Pushing the default normalizer through the runner would mis-attribute issues. `groupVariantsHelper` was deliberately split from the Transform factory exactly so non-Transform callers can use it (`packages/core/src/transforms/groupVariants.ts:25-32`).

### Recommended Project Structure (per D4-06)

```
packages/figma/src/
├── client/
│   ├── index.ts        # FigmaClient class
│   ├── retry.ts        # retry helper (pure, exp backoff + jitter)
│   ├── errors.ts       # FigmaApiError
│   └── types.ts        # GetFileResponse, GetLocalVariablesResponse, etc.
├── extractor/
│   ├── components.ts   # walk document tree → Map<componentKey, …>
│   └── slots.ts        # locate SlotNodes inside main components
├── normalizer/
│   ├── tokens.ts       # Variables response → TokenCollection[]
│   ├── components.ts   # FigmaComponent → Component
│   ├── props.ts        # componentPropertyDefinitions → Prop[]
│   ├── slots.ts        # SLOT properties → Slot[]
│   ├── tokenRefs.ts    # boundVariables → TokenReference[]
│   ├── names.ts        # PascalCase normalization, slot name sanitization
│   └── index.ts        # default normalizer composition
├── transforms/
│   └── inferTokens.ts  # opt-in value-based token-ref backfill
├── source.ts           # figmaSource() factory
└── index.ts            # public surface barrel

packages/figma/tests/
├── client/
│   ├── retry.test.ts
│   └── client.test.ts          # uses baseUrl: file:// or injected mock
├── extractor/
│   └── components.test.ts
├── normalizer/
│   ├── tokens.test.ts
│   ├── components.test.ts
│   ├── props.test.ts
│   ├── slots.test.ts
│   ├── tokenRefs.test.ts
│   └── names.test.ts
├── transforms/
│   └── inferTokens.test.ts
├── helpers/
│   ├── loadFixture.ts          # fs.readFile + JSON.parse helper
│   └── silentLogger.ts         # capturing Logger for assertions
├── fixtures/
│   ├── variables/
│   │   ├── single-mode-collection.json
│   │   ├── multi-mode-collection.json
│   │   ├── aliased-variable.json
│   │   └── each-type.json
│   └── components/
│       ├── traversal.json
│       ├── variant-set.json
│       ├── boolean-prop.json
│       ├── text-prop.json
│       ├── instance-swap-prop.json
│       ├── slot-with-defaults.json
│       ├── slot-without-defaults.json
│       ├── slot-out-of-scope-pref.json
│       ├── bound-color.json
│       └── unbound-color.json
├── live/
│   └── figma-source.live.test.ts  # gated on FIGMA_TOKEN + FIGMA_TEST_FILE_ID
├── public-surface.test.ts        # mirrors Phase 2/3 drift test
└── source.test.ts                # figmaSource() returns SourceAdapter shape
```

### Pattern 1: Two-pass alias resolution (D4-12)

**What:** Figma `VARIABLE_ALIAS.id` is the **numeric** `VariableID:NNN:NNN`, NOT the cross-file `key`. The IR uses `key` as the stable id. Resolution is therefore two-pass:

```ts
// Source: locked via D4-12, OpenAPI VariableAlias schema lines 5872-5887.
// Pass 1: build numericId -> key lookup over the entire response.
const idLookup = new Map<string, string>()
for (const variable of Object.values(response.meta.variables)) {
  idLookup.set(variable.id, variable.key || variable.id) // empty-key fallback
}

// Pass 2: walk values; translate alias.id -> key.
for (const variable of Object.values(response.meta.variables)) {
  for (const [modeId, value] of Object.entries(variable.valuesByMode)) {
    if (typeof value === 'object' && 'type' in value && value.type === 'VARIABLE_ALIAS') {
      const ref = idLookup.get(value.id)
      if (!ref) {
        // Cross-library alias not in the same response — emit warn, store numeric id as fallback.
        ctx.log.warn(`alias references variable not in response (id=${value.id})`)
        // ... still emit { kind: 'alias', ref: value.id } for downstream
      }
      // else: emit { kind: 'alias', ref }
    }
  }
}
```

**When to use:** Once per `pull()` invocation, before per-component normalization. The lookup is the foundation for cross-collection alias support.

**Pitfall:** Cross-library aliases (variables published from a different file) won't be in `meta.variables`. The OpenAPI `VariableAlias.id` description explicitly notes "This variable can be a local or remote variable" (line 5882-5884). Local pulls miss remote variables; the planner must accept this and emit `warn` + numeric-id fallback (per D4-12 final paragraph).

### Pattern 2: Imperative normalizer with `groupVariantsHelper` reuse (D4-08, D4-09 step 6)

**What:** The default normalizer calls `groupVariantsHelper` directly — NOT through `runPipeline`. The helper returns `{ ir, issues: Omit<Issue, 'source'>[] }` so the figma adapter can stamp `source: 'source'` instead of the runner's `source: 'transform'`.

```ts
// Source: packages/core/src/transforms/groupVariants.ts:46-150 (re-exported public).
import { groupVariantsHelper } from '@designspec/core'

// Inside pull(), after per-component normalization:
for (const componentSet of componentSets) {
  const { ir: nextIr, issues } = groupVariantsHelper(currentIr, {
    match: c => c.source.figmaKey.startsWith(componentSet.key),
    into: {
      name: componentSet.name,           // already PascalCase-normalized
      axis: 'tone',                      // single-axis v1; planner picks default name strategy
      valueFromName: c => parseVariantValueFromFigmaName(c.source.figmaName),
    },
  })
  currentIr = nextIr
  for (const issue of issues) {
    // Stamp source: 'source' (figma adapter), NOT 'transform' (runPipeline).
    ctx.log.warn(issue.message, issue.location)
  }
}
```

**When to use:** Once per COMPONENT_SET. Single-axis v1 — multi-axis is a v1.x extension (D3-19 / Deferred Ideas).

**Critical:** The `match` predicate in `GroupVariantsOpts` must select children of one set only. Use the parent's `key` (or the COMPONENT_SET's id from the document tree) as the discriminator; do NOT attempt to group across sets.

### Pattern 3: Slot extraction with REST API graceful degradation (D4-14, D4-15)

**What:** Read `componentPropertyDefinitions[name]` for entries where `type === 'SLOT'`. If none, produce `slots: []` with a `debug` log — no `warn`, no `error`. Empty slots is a legitimate state.

```ts
// Source: D4-14, D4-15; OpenAPI ComponentPropertyType (line 5639-5646) does NOT list SLOT.
// Live REST returns SLOT-typed entries (Plugin API confirms type === 'SLOT', verified docs).
const cpd = componentNode.componentPropertyDefinitions ?? {}
const slotEntries = Object.entries(cpd).filter(([, def]) => def.type === 'SLOT')

if (slotEntries.length === 0) {
  ctx.log.debug(`component '${component.name}' has no SLOT-typed properties; emitting empty slots[]`)
  return { ...component, slots: [] }
}

// Per-slot extraction:
const slots = slotEntries.map(([rawName, def]) => {
  const name = rawName.replace(/#\d+:\d+$/, '') // strip Figma's internal #0:N suffix
  const description = def.description           // present on SLOT properties only
  const preferredComponents = (def.preferredValues ?? [])
    .map(pv => componentKeyToName.get(pv.key)) // resolve via Pass 1 lookup
    .filter((n): n is string => {
      if (!n) {
        ctx.log.warn(`slot '${name}' on '${component.name}' references out-of-scope component`, {
          componentName: component.name, slotName: name,
        })
        return false
      }
      return true
    })

  // SlotNode child detection: walk the main component's children, find type === 'SLOT'.
  const slotNode = findSlotNodeByName(componentNode.children, name)
  return {
    name,
    ...(description ? { description } : {}),
    preferredComponents,
    hasDefaultContent: (slotNode?.children?.length ?? 0) > 0,
    ...(slotNode?.id ? { nodeId: slotNode.id } : {}),
  } satisfies Slot
})
```

**When to use:** Per component, after props extraction.

### Pattern 4: Token-reference detection over the full Paint/Effect/TypeStyle surface (D4-17, D4-18, D4-19)

**What:** Walk `boundVariables` on every binding-capable surface in a Component's node tree.

```ts
// Source: OpenAPI lines 4718 (Paint), 5031-5045 (BaseShadowEffect), 5104-5110 (BaseBlurEffect),
// 5592-5612 (TypeStyle), 3567-3570 (styleOverrideTable).
function extractRefs(node: AnyNode, idLookup: Map<string, string>): TokenReference[] {
  const refs: TokenReference[] = []

  // Fills (Paint[] each with optional boundVariables.color)
  for (const [i, fill] of (node.fills ?? []).entries()) {
    const bound = fill.boundVariables?.color
    if (bound) refs.push({
      property: i === 0 ? 'background' : `fills[${i}].color`, // D4-17 sketch
      tokenName: lookupName(bound.id, idLookup),
    })
  }

  // Strokes (same pattern)
  for (const [i, stroke] of (node.strokes ?? []).entries()) {
    const bound = stroke.boundVariables?.color
    if (bound) refs.push({
      property: i === 0 ? 'border' : `strokes[${i}].color`,
      tokenName: lookupName(bound.id, idLookup),
    })
  }

  // Effects — shadows can bind radius/spread/color/offsetX/offsetY; blurs only radius.
  // V1 emits color bindings (most common); other fields deferred — see Open Questions.
  for (const [i, effect] of (node.effects ?? []).entries()) {
    const colorBound = effect.boundVariables?.color
    if (colorBound) refs.push({
      property: `effects[${i}].color`,
      tokenName: lookupName(colorBound.id, idLookup),
    })
  }

  // Typography — boundVariables nested under style (NOT flat on TextNode).
  if (node.type === 'TEXT') {
    const styleBV = node.style?.boundVariables ?? {}
    for (const field of TYPE_BV_FIELDS) {
      const bv = styleBV[field]
      if (bv) refs.push({
        property: `typography.${field}`,
        tokenName: lookupName(bv.id, idLookup),
      })
    }

    // Mixed-style runs: styleOverrideTable is Record<string, TypeStyle>, NOT array.
    for (const [overrideKey, overrideStyle] of Object.entries(node.styleOverrideTable ?? {})) {
      for (const field of TYPE_BV_FIELDS) {
        const bv = overrideStyle.boundVariables?.[field]
        if (bv) refs.push({
          // Key by table-id, not array-index, for stability across pulls.
          property: `typography.overrides[${overrideKey}].${field}`,
          tokenName: lookupName(bv.id, idLookup),
        })
      }
    }
  }

  return refs
}

const TYPE_BV_FIELDS = [
  'fontFamily', 'fontSize', 'fontStyle', 'fontWeight',
  'letterSpacing', 'lineHeight', 'paragraphSpacing', 'paragraphIndent',
] as const
```

**Note on `styleOverrideTable`:** D4-19 sketches `styleOverrideTable[*]` (asterisk-as-wildcard). The OpenAPI confirms it's `Record<string, TypeStyle>` keyed by `characterStyleOverrides` lookup ids (line 3567-3570). The planner should iterate via `Object.entries`. Recommend keying the `property` string by the original key (e.g. `typography.overrides[123].fontFamily`) for stability — array-index keying would shift if Figma reorders the table.

### Anti-Patterns to Avoid

- **Reading components from `GetFileResponse.components`:** That top-level Record is metadata only (key, name, description, componentSetId — see OpenAPI line 5804-5834). Properties, fills, effects, slots ALL live in the document tree's COMPONENT/COMPONENT_SET nodes (via `ComponentPropertiesTrait`, `FrameTraits`). Walk `document.children` recursively.
- **Treating `meta.variables` as an array:** It's `Record<string, LocalVariable>` (line 9806-9808). Use `Object.values()` to iterate.
- **Calling `runPipeline` for the default normalizer:** It would mis-attribute issues to `source: 'transform'` (runner.ts:28-30). The figma adapter stamps `source: 'source'` directly.
- **Reading `boundVariables` flat on TextNode:** It's nested under `style` (line 5592). The flat-on-node pattern works for fills/strokes/effects only.
- **Hand-rolling exponential backoff with `Math.random()` directly:** Use full jitter (`min(cap, base * 2^attempt) * Math.random()`) — additive jitter (e.g. `delay + random(0, 100ms)`) creates thundering-herd retries when many clients hit the same 429 simultaneously. (Standard pattern, AWS architecture blog.)
- **Calling `ctx.log.error()` and continuing:** Per Logger interface, `error` is severity-only — it does NOT throw. If the figma adapter cannot recover, it must `throw new FigmaApiError(...)` (D4-05). Don't log-and-continue after fatal failures.
- **Persisting `FIGMA_TOKEN` to disk anywhere:** REQ-constraints + REQ-figma-fetch are explicit. Even logging the token via `ctx.log.debug(meta: { token })` is forbidden (Logger.ts:14-17 security note).

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| HTTP transport | Custom `http.request` wrapper | Native `fetch` (Node 22+) | undici-backed; production-stable since Node 21 [CITED: nodejs.org/learn/getting-started/fetch]. |
| Variant grouping logic | Re-implement in figma normalizer | `groupVariantsHelper` from `@designspec/core` | Public re-export from Phase 3 D3-21 exists for exactly this purpose; logic is already tested. |
| IR shape construction | Build `Ir` literals manually | core's IR types + `validateIr` for the live test | Type-checked at compile time; runtime sanity check in live test (D4-24). |
| Issue construction | `{ severity, message, source: 'source' }` literals | `warn(msg, loc)` / `error(msg, loc)` / `info(msg, loc)` from core | D2-11 / D4-29 — guarantees consistency, future-proof if `Issue` shape evolves. |
| Logger | `console.log` calls | `ctx.log.debug/info/warn/error` | D2-13 / D4-30 — required for CLI control over output (Phase 7 swaps in chalk-formatted Logger). |
| Test HTTP mocking | MSW / nock | Inject fake `FigmaClient` OR `baseUrl: file://` to load fixtures | D4-25 — avoids dev-dep + lifecycle. |
| Retry-After parsing | Custom date parser | Strict integer parse only (delta-seconds per Figma docs) | D4-02 — Figma docs explicitly specify Integer/seconds [CITED: developers.figma.com/docs/rest-api/rate-limits]. Date format is RFC-7231 standard but Figma doesn't use it. |
| Slot type detection | Heuristics on layout / naming | `componentPropertyDefinitions[name].type === 'SLOT'` from REST | Resolved Q#1 (technical-spec line 552); native slots only, no inference (REQ-component-extract). |

**Key insight:** Phase 4's discipline is **trust the spec, fail loud on deviation**. Every component of the design (retry, alias resolution, slot extraction, token-ref detection) maps to a documented Figma surface. Where the spec is silent (SLOT in OpenAPI), graceful degradation handles the gap. Where the spec is precise (LocalVariable.key, TypeStyle.boundVariables), we lean into it.

---

## Common Pitfalls

### Pitfall 1: `node:fetch` connect-timeout cannot be overridden from fetch options

**What goes wrong:** `AbortSignal.timeout(60_000)` aborts at the Promise level, but undici's underlying socket-connect timeout defaults to 10 seconds and is not configurable through `fetch()`. A slow Figma DNS or TLS handshake can fail with `UND_ERR_CONNECT_TIMEOUT` even when the caller's abort budget is much higher. [CITED: nodejs/undici#4215]

**Why it happens:** `fetch` is a thin wrapper around undici's default Agent; the Agent's `connectTimeout` is internal and not surfaced through the fetch API.

**How to avoid:** For v1, this is not actionable — the workaround requires a custom `Dispatcher`/`Agent`, which would re-introduce a dependency. Document this as a known limitation; if real users hit `UND_ERR_CONNECT_TIMEOUT`, the v1.x mitigation is to switch to `undici.Agent` directly (still a built-in module, no npm dep).

**Warning signs:** `TypeError: fetch failed` with `cause.code === 'UND_ERR_CONNECT_TIMEOUT'`. Wrap the FigmaApiError to surface this distinctly so users know to retry from a different network.

### Pitfall 2: Multi-day `Retry-After` values stall CI

**What goes wrong:** Figma rate-limits are tier-based; low-tier accounts can receive `Retry-After: 86400` (a full day). Honoring it would block CI runs indefinitely.

**Why it happens:** Figma's documented behavior; not a bug.

**How to avoid:** D4-02 specifies a 60-second sanity ceiling. Above that, fail fast with a structured error (`FigmaApiError` with `retryable: false`, message includes the actual Retry-After value so the user can wait it out manually).

**Warning signs:** Live test (D4-24) hangs for > 60 seconds.

### Pitfall 3: `meta.variables` iteration assumes array semantics

**What goes wrong:** Code like `response.meta.variables.find(...)` or `response.meta.variables.filter(...)` will throw at runtime because `meta.variables` is `Record<string, LocalVariable>`, NOT an array.

**Why it happens:** OpenAPI line 9806-9808: `additionalProperties` makes it a Record. Hand-declared types in `client/types.ts` must reflect this.

**How to avoid:** Type `meta.variables` as `Record<string, LocalVariable>`; iterate via `Object.values()` / `Object.entries()`. Same for `meta.variableCollections`.

**Warning signs:** TypeScript would catch this if the type is correct; runtime `.find is not a function` if it's wrongly typed as an array.

### Pitfall 4: Document-tree walk reads metadata Record instead of node tree

**What goes wrong:** Reading `response.components` (the metadata Record) and treating its entries as full components — they have no `componentPropertyDefinitions`, no fills, no effects, no children.

**Why it happens:** The OpenAPI `Component` schema (line 5804-5834) is the metadata projection: just `key`, `name`, `description`, `componentSetId`, `documentationLinks`, `remote`. The full COMPONENT/COMPONENT_SET nodes (with `ComponentPropertiesTrait` and `FrameTraits`) live in `response.document.children` recursively.

**How to avoid:** Walk `response.document` recursively, filtering by `type === 'COMPONENT' || type === 'COMPONENT_SET'`. Cross-reference the metadata Record by `node.id` to pull `description` (which lives on the metadata, NOT on the node).

**Warning signs:** Components have empty `props`, `slots`, `tokensUsed` even when Figma shows properties — you're reading the wrong Record.

### Pitfall 5: Variant-set children lose their parent context

**What goes wrong:** When walking the document tree, a child COMPONENT inside a COMPONENT_SET appears at depth N+1. Without preserving the parent's `key`, the normalizer can't tell which set the child belongs to — and `groupVariantsHelper` needs that information to discriminate.

**Why it happens:** Figma's tree returns children directly; parent linkage requires the walker to thread it.

**How to avoid:** The walker should emit `{ node, parentSetKey?: string }` tuples. The normalizer's `match` predicate uses `parentSetKey` to scope grouping. Alternative: stash `parentSetKey` in `Component.source.figmaName` prefix during raw-IR build, strip during grouping.

**Warning signs:** `groupVariantsHelper` matches components from unrelated sets (cross-set bleed) or matches none when it should match many.

### Pitfall 6: Slot `#0:N` suffix conflict with multiple slots of the same name

**What goes wrong:** Two slots both named "content" in the same component generate `componentPropertyDefinitions` keys like `content#0:1` and `content#0:2`. Stripping the suffix yields a duplicate `content` slot in the IR — `Slot[]` allows duplicates but emitters may collide.

**Why it happens:** Figma allows duplicate slot names; the `#N:M` is the disambiguator.

**How to avoid:** D4-16 mandates suffix strip but doesn't address dedup. Recommend: after suffix strip, detect duplicates and append a numeric suffix (`content`, `content2`) OR emit a `warn` Issue and drop the duplicate. Planner picks; default to dedup-with-warn.

**Warning signs:** Two `Slot.name === 'content'` entries in one Component; downstream MDX emitter may overwrite the row in the slots table.

### Pitfall 7: Slot `preferredValues` keys are component KEYS, not component IDs

**What goes wrong:** `preferredValues[].key` is the **cross-file-stable component key** (matching `Component.source.figmaKey` in IR). The Pass 1 lookup in D4-16 must be `Map<componentKey, Component.name>` — keyed by `figmaKey`, not by node `id`.

**Why it happens:** OpenAPI `InstanceSwapPreferredValue` (line 5647-5680) has `{ type, key }`. The same is true for INSTANCE_SWAP `preferredValues` (D7).

**How to avoid:** Build the lookup keyed on `Component.source.figmaKey`, walk every component (including those inside sets) into the lookup before resolving any preferredValues.

**Warning signs:** All preferredValues drop with "out-of-scope" warnings even though the components are clearly present.

### Pitfall 8: Empty-key fallback path produces non-stable IRs

**What goes wrong:** D4-12's defensive fallback uses the numeric `id` if `key` is empty. Numeric ids are file-local and change when Figma re-renders the variable. Re-pulling the same file produces different IDs → spurious "removed/added" entries in Phase 7's change manifest.

**Why it happens:** OpenAPI says `key` is `required`, but `required` doesn't mean "non-empty" — empty string passes JSON schema's required check.

**How to avoid:** Treat empty `key` as a hard error in production (fail-fast with FigmaApiError) OR accept the warn-and-fallback semantics with the explicit caveat that change-manifest stability is not guaranteed for those variables. The planner picks; default to warn-and-fallback (matches D4-12) but document the consequence in the Issue message.

**Warning signs:** Change manifest reports the same set of token additions/removals on every pull.

### Pitfall 9: `inferTokens` strict-equality on floats fails on RGBA precision

**What goes wrong:** Figma returns colors as `{ r, g, b, a }` floats in [0, 1]. Direct `===` between two floats can fail on values that "should" be equal due to floating-point representation (e.g. `0.4 + 0.2 !== 0.6` in IEEE 754).

**Why it happens:** Standard FP issue; Figma's serialization is not lossless.

**How to avoid:** D4-11 specifies "no floating-point tolerance — strict equality." For colors, this means hex-string comparison: convert RGBA to `#RRGGBB[AA]` and compare strings. For dimensions (FLOAT type tokens), convert to fixed-precision strings (e.g. `value.toFixed(4)`). The "strict equality" requirement means no fuzzy matching, but does not preclude canonicalizing to a string form before comparison.

**Warning signs:** A token literal `#0066FF` and a fill RGBA `{0.0, 0.4, 1.0, 1.0}` should match but don't because `0.0 * 255 = 0` and `0.4 * 255 = 102`, but `0.4` is actually `0.40000000000000002` in FP.

### Pitfall 10: `ctx.log.warn` and `ctx.log.error` do not throw

**What goes wrong:** Logger methods are advisory; severity is informational only. Code that calls `ctx.log.error(msg)` and assumes execution stops will silently continue.

**Why it happens:** Logger interface is synchronous + side-effect-only (`logger.ts:18-23`).

**How to avoid:** For fatal errors, `throw new FigmaApiError(...)`. The figma adapter never converts logged errors into thrown errors implicitly — that's a separation of concerns issue.

**Warning signs:** A failed pull continues to produce a partial IR; the live test passes despite the file being malformed.

---

## Runtime State Inventory

> **N/A** — Phase 4 is greenfield code addition (no rename/refactor). All state is in-memory IR construction. The figma adapter writes nothing to disk (D4-21 — token never persisted; SourceContext.cacheDir honored but not implemented in v1).

---

## Code Examples

### Example 1: Native fetch with abort + Retry-After parse (verified pattern)

```ts
// Source: D4-02 + Pitfall #1 mitigation; CITED: nodejs.org/learn/getting-started/fetch.
// Strict integer parse per D4-02; cap at 60s sanity ceiling.

const RETRY_AFTER_CAP_SECONDS = 60
const BACKOFF_BASE_MS = 500
const BACKOFF_CAP_MS = 8_000
const MAX_RETRIES = 3

async function fetchWithRetry(url: string, init: RequestInit, logger: Logger): Promise<Response> {
  let attempt = 0
  while (true) {
    const res = await fetch(url, init)

    // 429 — honor Retry-After if reasonable, else exp backoff with full jitter.
    if (res.status === 429) {
      if (attempt >= MAX_RETRIES) {
        throw new FigmaApiError({ status: 429, retryable: false, /* ... */ })
      }
      const retryAfter = res.headers.get('Retry-After')
      const parsed = retryAfter ? Number.parseInt(retryAfter, 10) : NaN
      let waitMs: number
      if (Number.isFinite(parsed) && parsed > 0) {
        if (parsed > RETRY_AFTER_CAP_SECONDS) {
          throw new FigmaApiError({
            status: 429, retryable: false,
            figmaMessage: `Retry-After ${parsed}s exceeds ${RETRY_AFTER_CAP_SECONDS}s ceiling`,
          })
        }
        waitMs = parsed * 1000
      }
      else {
        // Full jitter: min(cap, base * 2^attempt) * random(). Avoid additive jitter (thundering herd).
        const ceiling = Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * 2 ** attempt)
        waitMs = ceiling * Math.random()
      }
      logger.debug(`429 retry ${attempt + 1}/${MAX_RETRIES} after ${waitMs}ms`)
      await new Promise(r => setTimeout(r, waitMs))
      attempt++
      continue
    }

    // 5xx — one retry only (per D4-02), backoff identical to 429-no-Retry-After.
    if (res.status >= 500 && res.status < 600) {
      if (attempt >= 1) {
        throw new FigmaApiError({ status: res.status, retryable: false, /* ... */ })
      }
      const waitMs = Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * 2 ** attempt) * Math.random()
      logger.debug(`${res.status} retry after ${waitMs}ms`)
      await new Promise(r => setTimeout(r, waitMs))
      attempt++
      continue
    }

    // 4xx (other than 429) — never retry; throw structured error.
    if (!res.ok) {
      throw new FigmaApiError({
        status: res.status,
        retryable: false,
        // ... read body for figmaCode / figmaMessage
      })
    }

    return res
  }
}
```

### Example 2: Public-surface drift test (per D4-22, mirrors core pattern)

```ts
// Source: packages/core/tests/public-surface.test.ts (the Phase 2/3 reference).
// File: packages/figma/tests/public-surface.test.ts

import type { FigmaSourceOptions, InferTokensOpts } from '../src/index.ts'
import { describe, expect, it } from 'vitest'
import * as figma from '../src/index.js'

type _AssertTypeExports = [FigmaSourceOptions, InferTokensOpts]
type _Touch = _AssertTypeExports[number] extends never ? never : true
const _assertTypes: _Touch = true
void _assertTypes

const expectedRuntimeNames = ['figmaSource', 'inferTokens'] as const

describe('@designspec/figma — public surface (D4-22)', () => {
  for (const name of expectedRuntimeNames) {
    it(`exports ${name} as a defined runtime value`, () => {
      expect((figma as Record<string, unknown>)[name]).toBeDefined()
    })
  }

  it('exports exactly 2 runtime names', () => {
    expect(expectedRuntimeNames).toHaveLength(2)
  })

  it('figmaSource is a callable factory', () => {
    expect(typeof figma.figmaSource).toBe('function')
  })

  it('inferTokens is a callable factory', () => {
    expect(typeof figma.inferTokens).toBe('function')
  })

  it('placeholder export from Phase 1 is GONE', () => {
    expect((figma as Record<string, unknown>).__designspec_figma_placeholder).toBeUndefined()
  })
})
```

### Example 3: silentLogger test helper (per D4-30)

```ts
// File: packages/figma/tests/helpers/silentLogger.ts

import type { Logger } from '@designspec/core'

export interface CapturedLog {
  severity: 'debug' | 'info' | 'warn' | 'error'
  message: string
  meta?: Record<string, unknown>
}

export function silentLogger(): { logger: Logger, captured: CapturedLog[] } {
  const captured: CapturedLog[] = []
  const make = (severity: CapturedLog['severity']) => (message: string, meta?: Record<string, unknown>) => {
    captured.push(meta !== undefined ? { severity, message, meta } : { severity, message })
  }
  return {
    logger: { debug: make('debug'), info: make('info'), warn: make('warn'), error: make('error') },
    captured,
  }
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| node-fetch / axios for HTTP in Node | Native `fetch` (undici) | Node 18+ (experimental), 21+ (stable) | Phase 4 needs no HTTP-client dep [CITED: blog.logrocket.com/fetch-api-node-js]. |
| Heuristic slot inference (auto-layout, naming) | Native Figma Slots API | 2025 (Schema 2025, open beta) | Phase 4 reads `componentPropertyDefinitions[name].type === 'SLOT'`; no heuristics. [CITED: figma.com/blog/supercharge-your-design-system-with-slots] |
| OpenAPI `ComponentPropertyType` enum | Live REST returns SLOT (open beta) | 2025 onwards | Public OpenAPI lags; D4-14's graceful degradation pattern handles the gap. |
| Synchronous transform pipelines | Same as v1 (ADR-0004) | — | No change; transforms remain pure synchronous. |

**Deprecated/outdated:**
- `node-fetch` v2 — replaced by native fetch in Node 18+. Don't import.
- `axios` for simple JSON GETs — overkill for this surface; native fetch is faster and zero-dep.
- Heuristic slot inference (auto-layout, naming conventions) — explicitly rejected per Resolved Q#1 (technical-spec line 552-553).

---

## Assumptions Log

> Claims tagged `[ASSUMED]` in this research that need user/spec confirmation.

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The live REST API returns `componentPropertyDefinitions[name].type === 'SLOT'` for SLOT-typed entries (despite OpenAPI not listing SLOT in `ComponentPropertyType`). | D4-14 / Pattern 3 | If REST returns a different type string (e.g. unprefixed `'SLOT'` vs `'COMPONENT_SLOT'`), the slot extractor will produce zero slots silently. Mitigation: graceful degradation (D4-15) means downstream is still safe; first live-test run flags the discrepancy. **Confirmation source:** user verified working in their account; Plugin API uses `'SLOT'`. |
| A2 | SlotNode children appear in the document tree with `node.type === 'SLOT'`. | D4-16 / Pattern 3 | If REST uses a different type string (e.g. `'SLOT_NODE'` or `'FRAME'` with a flag), `findSlotNodeByName` won't find them → `hasDefaultContent: false`, `nodeId` omitted, `info` Issue per D4-16. Mitigation: D4-16 already specifies the fallback. **Confirmation source:** Plugin API documents `'SLOT'` as the SlotNode type literal; planner probes the live response. |
| A3 | Shadow effects' `boundVariables.color` is the only shadow binding that maps cleanly to a `TokenReference`. | Pattern 4 / D4-17 | If a real Figma file binds `radius`/`spread`/`offsetX`/`offsetY`, v1 silently drops those bindings. Recommend: emit `info` for non-color shadow bindings ("not yet supported") so users know the loss. **Recommend planner clarifies in implementation.** |
| A4 | `LocalVariable.key` is non-empty in practice (the empty-key fallback in D4-12 is belt-and-suspenders, not common). | D4-12 / Pitfall #8 | If empty keys are common, change-manifest stability is impacted. Defer to live-test observation. |
| A5 | `meta.variables` and `meta.variableCollections` in `GetLocalVariables` response are always non-null. OpenAPI `required` includes both. | Pattern 1 / Pattern 4 | If null/undefined slips through (e.g. for files with zero variables), `Object.values()` on undefined throws. Recommend defensive `?? {}` at the entry point. |

---

## Open Questions (RESOLVED)

1. **Non-color effect bindings — emit, skip silently, or skip-with-info?**
   - What we know: Figma exposes shadow bindings for `radius`, `spread`, `color`, `offsetX`, `offsetY` (OpenAPI line 5031-5045). CONTEXT.md D4-17 only sketches `effects[i].color`.
   - What's unclear: How common are non-color effect bindings? What `property` string format would they use (e.g. `effects[i].radius`)?
   - **RESOLVED:** V1 emits color only (the case CONTEXT.md mentions). Other shadow fields skip silently. Reserve `effects[i].radius` etc. as additive v1.x. Document in the Issue message: "non-color effect bindings not yet surfaced." This matches the v1 minimum-viable-coverage discipline. Adopted in Plan 04-07.

2. **Multi-axis variant grouping — how to discriminate within a single COMPONENT_SET?**
   - What we know: `groupVariantsHelper` is single-axis v1 (D3-19). Figma allows multi-axis variant sets (e.g. `tone × size`). The default normalizer's `axis` and `valueFromName` are scalars in `GroupVariantsOpts`.
   - What's unclear: For a 2-axis Button set, what does the v1 default produce? One axis with concatenated values (e.g. `primary,md`)? One axis only (drop the second)?
   - **RESOLVED:** For v1, parse the COMPONENT_SET's `componentPropertyDefinitions` to find all VARIANT-typed properties. If exactly one VARIANT property → use it as the single axis. If two-or-more → emit `warn` Issue ("multi-axis variant set 'X' grouped on axis 'Y' only; other axes flattened into `notes`") and proceed with first VARIANT axis. Document non-universal members per Resolved Q#3 (technical-spec line 555). Multi-axis grouping is v1.x. Adopted in Plan 04-09.

3. **Slot name dedup strategy — append numeric or warn-and-drop?**
   - What we know: Pitfall #6 — two slots can collide after `#0:N` strip.
   - What's unclear: Which approach is least surprising — `content` + `content2`, or warn + drop the second?
   - **RESOLVED:** Dedup-with-warn. Append `2`, `3`, … to subsequent collisions; emit `warn` with both Figma keys for traceability. The MDX emitter (Phase 5) will produce a clean slots table either way. Adopted in Plan 04-06.

4. **Should the figma adapter accumulate Issues in a private array for Phase 7's `validate`?**
   - What we know: D4-29 says "ship the `ctx.log` route only; the accumulation channel is added in Phase 7."
   - What's unclear: Does Phase 7 introduce a `SourceContext` extension (e.g. `ctx.report?: (issue) => void`), or does it wrap `ctx.log` to capture?
   - **RESOLVED:** Phase 4 ships `ctx.log` only. Phase 7's discuss-phase will decide the extension shape — adapter-side accumulation is a v1.0 concern, not v0.3. Confirmed in CONTEXT.md D4-29 final paragraph. Honored across all Wave 2/3 plans.

5. **Where does `PascalCase` normalization happen — name normalization, or user transform?**
   - What we know: `docs/examples/designspec.config.ts:34` shows `Btn/Primary` → `Button` as a USER `rename` transform (commented-out example). Component IR docs say `Component.name` is "normalized PascalCase" (types.ts:74).
   - What's unclear: Does the default normalizer enforce PascalCase, or accept whatever Figma provides?
   - **RESOLVED:** Default normalizer leaves `name` alone except for stripping known internal markers (e.g. trailing `=…` annotations from variant components). Figma's component naming is canonical; users rename via transforms when they need to. This matches Claude's Discretion in CONTEXT.md. Adopted in Plan 04-05 (`names.ts`).

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|-------------|-----------|---------|----------|
| Node.js ≥22 | Native `fetch` | ✓ | v24.13.0 [VERIFIED: `node --version`] | — |
| pnpm | Workspace mgmt | ✓ | 10.33.4 [VERIFIED: `pnpm --version`] | — |
| Vitest 4.x | Test runner | ✓ | 4.1.5 [VERIFIED: package.json + npm view] | — |
| tsup 8.x | Build | ✓ | 8.5.1 [VERIFIED: package.json + npm view] | — |
| `@designspec/core` workspace ref | All figma source files | ✓ | workspace:* (currently 0.2.0) [VERIFIED: package.json line 32] | — |
| Internet (Figma REST API) | Live test only | (runtime) | — | Live test gated on env vars (D4-24); skipped in CI |
| `FIGMA_TOKEN` env var | Live test only | (user-provided) | — | Test skips if absent (D4-24) |
| `FIGMA_TEST_FILE_ID` env var | Live test only | (user-provided) | — | Test skips if absent (D4-24) |

**Missing dependencies with no fallback:** None — all required tooling is in place.

**Missing dependencies with fallback:** Live test env vars are missing locally (expected; they're a developer-side opt-in per D4-24). Live test will skip cleanly via `it.skipIf(...)`.

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest ^4.1.5 |
| Config file | `packages/figma/vitest.config.ts` (project name: `figma`) — **already wired by Phase 1** |
| Live config | `packages/figma/vitest.live.config.ts` (project name: `figma-live`) — **NOT in root projects list** per D1-10 |
| Quick run command | `pnpm --filter @designspec/figma test` |
| Full suite command | `pnpm test` (runs all workspace projects; live tests excluded) |
| Live test command | `pnpm test:live` (runs `--config packages/figma/vitest.live.config.ts`) |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|--------------|
| REQ-figma-fetch | `FigmaClient` sets `X-Figma-Token` header | unit | `pnpm --filter @designspec/figma test client/client.test.ts` | ❌ Wave 1 |
| REQ-figma-fetch | Retry helper exp-backoff + jitter on 429 (no Retry-After) | unit | `pnpm --filter @designspec/figma test client/retry.test.ts` | ❌ Wave 1 |
| REQ-figma-fetch | Retry helper honors Retry-After (delta-seconds) up to cap | unit | `pnpm --filter @designspec/figma test client/retry.test.ts` | ❌ Wave 1 |
| REQ-figma-fetch | Retry helper fails fast above 60s ceiling | unit | `pnpm --filter @designspec/figma test client/retry.test.ts` | ❌ Wave 1 |
| REQ-figma-fetch | Retry helper one-shot retry on 5xx | unit | `pnpm --filter @designspec/figma test client/retry.test.ts` | ❌ Wave 1 |
| REQ-figma-fetch | `figmaSource()` reads `process.env.FIGMA_TOKEN` when `opts.token` unset | unit | `pnpm --filter @designspec/figma test source.test.ts` | ❌ Wave 2 |
| REQ-figma-fetch | `figmaSource()` throws structured error when token missing | unit | `pnpm --filter @designspec/figma test source.test.ts` | ❌ Wave 2 |
| REQ-token-extract | Single-mode collection → TokenCollection with one mode | unit | `pnpm --filter @designspec/figma test normalizer/tokens.test.ts` | ❌ Wave 1 |
| REQ-token-extract | Multi-mode collection → modes round-trip | unit | `pnpm --filter @designspec/figma test normalizer/tokens.test.ts` | ❌ Wave 1 |
| REQ-token-extract | Cross-collection alias resolves to `key` (not numeric id) | unit | `pnpm --filter @designspec/figma test normalizer/tokens.test.ts` | ❌ Wave 1 |
| REQ-token-extract | Each Figma type (COLOR/FLOAT/STRING/BOOLEAN) maps correctly | unit | `pnpm --filter @designspec/figma test normalizer/tokens.test.ts` | ❌ Wave 1 |
| REQ-token-extract | Unsupported variable type → `warn` Issue + skip | unit | `pnpm --filter @designspec/figma test normalizer/tokens.test.ts` | ❌ Wave 1 |
| REQ-token-extract | Empty `key` → `warn` Issue + numeric-id fallback | unit | `pnpm --filter @designspec/figma test normalizer/tokens.test.ts` | ❌ Wave 1 |
| REQ-component-extract | Document-tree walk finds nested COMPONENT in FRAME | unit | `pnpm --filter @designspec/figma test extractor/components.test.ts` | ❌ Wave 1 |
| REQ-component-extract | COMPONENT_SET → variant grouping via groupVariantsHelper | unit | `pnpm --filter @designspec/figma test normalizer/components.test.ts` | ❌ Wave 1 |
| REQ-component-extract | BOOLEAN property → `Prop` of kind `boolean` | unit | `pnpm --filter @designspec/figma test normalizer/props.test.ts` | ❌ Wave 1 |
| REQ-component-extract | TEXT property → `Prop` of kind `text` | unit | `pnpm --filter @designspec/figma test normalizer/props.test.ts` | ❌ Wave 1 |
| REQ-component-extract | INSTANCE_SWAP property → `Prop` of kind `instanceSwap` with `allowedComponents` resolved | unit | `pnpm --filter @designspec/figma test normalizer/props.test.ts` | ❌ Wave 1 |
| REQ-component-extract | SLOT property with default content → `Slot` with `hasDefaultContent: true` + `nodeId` set | unit | `pnpm --filter @designspec/figma test normalizer/slots.test.ts` | ❌ Wave 1 |
| REQ-component-extract | SLOT property without default content → `Slot` with `hasDefaultContent: false` | unit | `pnpm --filter @designspec/figma test normalizer/slots.test.ts` | ❌ Wave 1 |
| REQ-component-extract | SLOT with out-of-scope `preferredValues` → drop + `warn` | unit | `pnpm --filter @designspec/figma test normalizer/slots.test.ts` | ❌ Wave 1 |
| REQ-component-extract | Component with zero SLOT entries → `slots: []` + `debug` (NOT `warn`) | unit | `pnpm --filter @designspec/figma test normalizer/slots.test.ts` | ❌ Wave 1 |
| REQ-component-extract | Slot name `#0:N` suffix stripped | unit | `pnpm --filter @designspec/figma test normalizer/names.test.ts` | ❌ Wave 1 |
| REQ-component-extract | `Component.description` read verbatim from Figma metadata | unit | `pnpm --filter @designspec/figma test normalizer/components.test.ts` | ❌ Wave 1 |
| REQ-token-reference-detection | `boundVariables.color` on Paint (single fill) → `property: 'background'` | unit | `pnpm --filter @designspec/figma test normalizer/tokenRefs.test.ts` | ❌ Wave 1 |
| REQ-token-reference-detection | `boundVariables.color` on Paint (multi-fill index > 0) → `property: 'fills[i].color'` | unit | `pnpm --filter @designspec/figma test normalizer/tokenRefs.test.ts` | ❌ Wave 1 |
| REQ-token-reference-detection | Stroke binding → `property: 'border'` (single) | unit | `pnpm --filter @designspec/figma test normalizer/tokenRefs.test.ts` | ❌ Wave 1 |
| REQ-token-reference-detection | Effect color binding → `property: 'effects[i].color'` | unit | `pnpm --filter @designspec/figma test normalizer/tokenRefs.test.ts` | ❌ Wave 1 |
| REQ-token-reference-detection | TextNode `style.boundVariables.fontSize` → `property: 'typography.fontSize'` | unit | `pnpm --filter @designspec/figma test normalizer/tokenRefs.test.ts` | ❌ Wave 1 |
| REQ-token-reference-detection | TextNode `styleOverrideTable[k].boundVariables.X` → `property: 'typography.overrides[k].X'` | unit | `pnpm --filter @designspec/figma test normalizer/tokenRefs.test.ts` | ❌ Wave 1 |
| REQ-token-reference-detection | Hardcoded color (no `boundVariables`) → no `TokenReference` | unit | `pnpm --filter @designspec/figma test normalizer/tokenRefs.test.ts` | ❌ Wave 1 |
| REQ-token-reference-detection | `inferTokens({ exact: true })` matches hex literal → emits `TokenReference` | unit | `pnpm --filter @designspec/figma test transforms/inferTokens.test.ts` | ❌ Wave 1 |
| REQ-token-reference-detection | `inferTokens` skips silently on no match | unit | `pnpm --filter @designspec/figma test transforms/inferTokens.test.ts` | ❌ Wave 1 |
| REQ-token-reference-detection | `inferTokens` skips ambiguous (multiple tokens same value) | unit | `pnpm --filter @designspec/figma test transforms/inferTokens.test.ts` | ❌ Wave 1 |
| Public surface (D4-22) | Exports exactly `figmaSource`, `inferTokens` | unit | `pnpm --filter @designspec/figma test public-surface.test.ts` | ❌ Wave 2 |
| Public surface (D4-22) | Type exports `FigmaSourceOptions`, `InferTokensOpts` resolve at compile time | typecheck | `pnpm --filter @designspec/figma typecheck` | ❌ Wave 2 |
| Smoke (D4-21 / D4-24) | `figmaSource(opts)` returns `SourceAdapter`-shaped object | unit | `pnpm --filter @designspec/figma test source.test.ts` | ❌ Wave 2 |
| Live (D4-24) | Real fetch produces IR that passes `validateIr` | live | `pnpm test:live` (gated) | ❌ Wave 2 |

**Total estimated test surface:** ~38 unit `it()` blocks across ~10 test files + 1 live test + 1 drift test. TDD-eligible: all unit tests in Wave 1 (the data-in/data-out logic — retry, normalizers, extractor, inferTokens). Standard execute: drift test (D4-22), source.ts factory (composition-only), package.json patch (D4-27), changeset (D4-31).

### Sampling Rate

- **Per task commit:** `pnpm --filter @designspec/figma test` (figma project only — fast, < 5s after warmup)
- **Per wave merge:** `pnpm test` (all workspace projects, excluding live)
- **Phase gate:** Full suite green + `pnpm test:live` green (with FIGMA_TOKEN + FIGMA_TEST_FILE_ID set) before `/gsd-verify-work`

### Wave 0 Gaps

The following test infrastructure must exist before Wave 1 can begin:

- [ ] `packages/figma/tests/helpers/silentLogger.ts` — capturing Logger for unit-test assertions (mirrors core's `_helpers.ts`)
- [ ] `packages/figma/tests/helpers/loadFixture.ts` — `fs.readFile` + `JSON.parse` helper (per D4-25)
- [ ] `packages/figma/tests/fixtures/variables/*.json` — 4 token fixtures (D4-23 list)
- [ ] `packages/figma/tests/fixtures/components/*.json` — 10 component fixtures (D4-23 list)
- [ ] Delete `packages/figma/tests/smoke.test.ts` (placeholder; replaced by real tests)
- [ ] Delete `packages/figma/src/index.ts` placeholder content (replaced by real barrel in Wave 2)
- [ ] `packages/figma/package.json` — add `"test": "vitest run"` to scripts (D4-27)

Framework install: NOT NEEDED — Vitest already at root, configs already wired.

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Personal access token via `FIGMA_TOKEN` env var; never written to disk; never logged in `meta` (Logger.ts:14-17 explicit) |
| V3 Session Management | no | Stateless — every API call reads token fresh from env or opts |
| V4 Access Control | partial | Token's effective access is determined by Figma; we only forward the user's PAT. Check 401/403 errors map to user-facing message (Phase 7 exit code 2) |
| V5 Input Validation | yes | All Figma responses pass through hand-declared types (`client/types.ts`) and (in live test) `validateIr`; bad responses fail fast with structured errors |
| V6 Cryptography | no | No crypto operations — token is forwarded over TLS by `fetch`, never derived/encrypted |
| V8 Sensitive Data | yes | Token is sensitive PII-equivalent (grants Figma file access); see V2 |
| V9 Communication Security | yes | Native `fetch` enforces TLS by default; `https://api.figma.com` is the only production host |

### Known Threat Patterns for Node.js + REST adapter

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Token leakage via logs (debug, stack traces, error messages) | Information Disclosure | Logger.ts security note + D4-30 `silentLogger` test ensures no token appears in captured logs. `FigmaApiError` should NOT include the token in `figmaMessage` or stack. |
| Token persisted to cache directory | Information Disclosure | `SourceContext.cacheDir` honored as interface but NOT IMPLEMENTED in v1 (D4-21 — V2-cache-layer). When implemented, cache key MUST NOT include the token. |
| Replay of cached fixtures across users (multi-tenant test scenario) | Spoofing | N/A — fixtures are committed to repo, are test-only, are never used at runtime. |
| SSRF via attacker-controlled `baseUrl` | Tampering | `baseUrl` is a developer-supplied test override. Production callers from CLI (Phase 7) never pass it. Document this in `FigmaSourceOptions` JSDoc as "test-only override; do not expose in user-facing config." |
| Rate-limit DoS on Figma | Denial of Service (ours) | D4-02 retry caps at 3 attempts + 60s Retry-After ceiling — ensures we don't hammer Figma indefinitely. |
| `FIGMA_TOKEN` accidentally committed to git | Information Disclosure | Out of scope for Phase 4 — the project's gitignore + secret scanner (Phase 1) handle this. |

**Security checklist for the planner:**

- [ ] No `console.*` calls in figma source (D2-13 / D4-30) — drift test should fail if any added.
- [ ] No `meta: { token }` in `ctx.log.*` calls — code review item.
- [ ] `FigmaApiError.figmaMessage` and stack traces must NOT include `Authorization` or `X-Figma-Token` header values — verify with a "leaks-token-into-error" unit test.
- [ ] `FIGMA_TOKEN` is never echoed in test snapshots — `silentLogger.captured` array must contain no token strings (assertion in tests).
- [ ] Live test (D4-24) does not log the token even on failure (`it.skipIf` returns before any logging).

---

## Sources

### Primary (HIGH confidence)

- **Figma OpenAPI spec** — `https://github.com/figma/rest-api-spec/blob/main/openapi/openapi.yaml` (downloaded 2026-05-08, version 0.38.0):
  - `LocalVariable` schema lines 8039-8112 (key required, valuesByMode shape, VariableAlias usage)
  - `LocalVariableCollection` lines 7952-8038 (modes shape, defaultModeId)
  - `VariableAlias` lines 5872-5887 ({ type: 'VARIABLE_ALIAS', id })
  - `ComponentPropertyType` enum lines 5639-5646 (BOOLEAN, INSTANCE_SWAP, TEXT, VARIANT — SLOT NOT listed)
  - `ComponentPropertyDefinition` lines 5663-5689 (preferredValues, variantOptions, description)
  - `InstanceSwapPreferredValue` lines 5647-5680 ({ type, key })
  - `ComponentPropertiesTrait` lines 3532-3540 (defines `componentPropertyDefinitions` Record)
  - `TypePropertiesTrait` lines 3543-3601 (style, characterStyleOverrides, styleOverrideTable Record)
  - `TypeStyle.boundVariables` lines 5592-5612 (8 fields: fontFamily, fontSize, fontStyle, fontWeight, letterSpacing, lineHeight, paragraphSpacing, paragraphIndent)
  - `Paint.boundVariables.color` line 4718-4724
  - `BaseShadowEffect.boundVariables` lines 5031-5045 (radius, spread, color, offsetX, offsetY)
  - `BaseBlurEffect.boundVariables` lines 5104-5110 (radius only)
  - `ComponentNode` / `ComponentSetNode` lines 3990-4017 (both extend ComponentPropertiesTrait + FrameTraits)
  - `Component` (metadata) lines 5804-5834 (key, name, description, componentSetId — metadata only, no properties)
  - `GetFileResponse` lines 8899-8970 (document tree + components Record + componentSets Record + version + name)
  - `GetLocalVariablesResponse` lines 9786-9821 (meta.variables and meta.variableCollections as Records)
- **Figma Rate Limits docs** — `https://developers.figma.com/docs/rest-api/rate-limits/` — Retry-After integer (delta-seconds), X-Figma-Plan-Tier, X-Figma-Rate-Limit-Type, X-Figma-Upgrade-Link headers documented; recommends sleep(retryAfterSec * 1000) + max-retry cap.
- **Figma Plugin API SlotNode** — `https://developers.figma.com/docs/plugins/api/SlotNode/` — `type === 'SLOT'` confirmed for SlotNode children.
- **Local repo files (verified via Read tool):**
  - `packages/core/src/interfaces/adapter.ts` — `SourceAdapter`, `SourceContext` shapes
  - `packages/core/src/interfaces/issue.ts` — `Issue`, `IssueLocation`, `warn`/`error`/`info` helpers (line 42-52)
  - `packages/core/src/interfaces/logger.ts` — Logger interface + security note (line 14-17)
  - `packages/core/src/ir/types.ts` — Full IR type surface
  - `packages/core/src/transforms/groupVariants.ts` — `groupVariantsHelper` signature + behavior (lines 25-32 rationale comment)
  - `packages/core/src/pipeline/runner.ts` — `runPipeline` stamps `source: 'transform'` (line 28-30)
  - `packages/core/src/index.ts` — Public re-exports including `groupVariantsHelper` (line 88)
  - `packages/figma/package.json`, `tsup.config.ts`, `vitest.config.ts`, `vitest.live.config.ts`, `src/index.ts` — Phase 1 scaffolding state
  - `packages/core/tests/public-surface.test.ts` — Drift test pattern Phase 4 mirrors
  - `.planning/phases/03-pipeline-built-in-transforms/03-RESEARCH.md` — Pattern precedent for this document

### Secondary (MEDIUM confidence)

- **Figma Slots help articles** (`https://help.figma.com/hc/en-us/articles/38231200344599-Use-slots-to-build-flexible-components-in-Figma`, `https://help.figma.com/hc/en-us/articles/35794667554839-What-s-new-from-Schema-2025`) — confirms slots are open beta (2025); does not document REST API behavior.
- **Node.js `fetch` API stability** (`https://blog.logrocket.com/fetch-api-node-js/`, `https://nodejs.org/learn/getting-started/fetch`) — production-stable since Node 21; undici-backed.
- **undici #4215** (`https://github.com/nodejs/undici/issues/4215`) — known limitation: connect-timeout not configurable from `fetch` options. Used as evidence for Pitfall #1.

### Tertiary (LOW confidence — flagged for live-test validation)

- **SLOT type-string in REST response** — only Plugin API docs are explicit (`type === 'SLOT'`). User has empirically verified REST returns SLOT-typed `componentPropertyDefinitions`; no public REST documentation confirms. **Mitigation:** Graceful degradation (D4-15) covers the gap. The first live test will validate the assumption.
- **SlotNode children in REST document tree** — Plugin API uses `node.type === 'SLOT'`. REST API correspondence is not officially documented. **Mitigation:** D4-16 fallback omits `nodeId` when SlotNode child not found; first live test validates.

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all dependencies verified against npm registry; native fetch documented stable.
- Architecture: HIGH — every decision traces to a verified canonical reference (OpenAPI spec, ADR, prior phase CONTEXT).
- Pitfalls: MEDIUM-HIGH — 10 pitfalls catalogued; six (#1, #3, #4, #5, #7, #10) are spec-derived facts; four (#2, #6, #8, #9) are known patterns from spec context; only Pitfalls #2 and #8 depend on user-side observation.
- Open questions: MEDIUM — five questions surfaced; all have recommended defaults derived from CONTEXT.md / Resolved Questions; planner can proceed without further user input but should record the resolution for each.

**Research date:** 2026-05-08
**Valid until:** 2026-06-07 (30 days — Figma OpenAPI spec is stable; Slots beta could ship breaking changes if Figma promotes to GA in this window — re-verify if Schema 2025 status changes).
