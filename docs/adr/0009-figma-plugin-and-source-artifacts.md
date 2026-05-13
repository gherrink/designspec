# ADR-0009: Figma plugin as a first-class data source; on-disk artifact model

**Status:** Accepted
**Date:** 2026-05-12

## Context

The Figma source adapter pulls two distinct REST endpoints: `GET /v1/files/:id` for the file content (components, styles, document tree) and `GET /v1/files/:id/variables/local` for design tokens. Both have plan-tier limitations that affect a large share of the user base:

- **`/files/:id`** is a Tier 1 endpoint, capped at **6 requests per month** when the requesting user is on a View or Collab seat, or when the file lives outside a paid team (Drafts, accidentally-imported `.fig` files, Free workspaces). After the budget is exhausted, the endpoint returns a hard error.
- **`/variables/local`** is gated by the `file_variables:read` scope, which is **Enterprise-plan-only**. Personal-access tokens issued by Pro / Free / Education accounts cannot call it at all.

Either constraint, hit independently, makes `designspec` unusable. A non-Enterprise user with REST-only access can:

- Pull tokens **never** (no scope) — and after ~6 file pulls, can't pull components either.
- Pull components **at most ~6 times a month** while their seat tier is below Dev/Full.

The Plugin API runs **inside** Figma (`figma.*` globals). It is **not** subject to REST rate limits and does **not** require any plan tier or scope — it executes with the user's existing session and surfaces the same data the user can already see in the editor. Anything the file shows the designer, the plugin can read.

This ADR commits to building a Figma plugin that exports the file and variables data as JSON, and it changes the source-acquisition architecture so the plugin is not a one-off side path: it is a peer to REST, and both flow through the same on-disk artifacts.

The vision principles this serves: **"Garbage in, garbage out — and we say so"** (the previous architecture silently produced empty Variables when the scope was missing — surprising, not loud) and **"Source- and emitter-agnostic core"** (the IR doesn't care whether bytes came from REST or a plugin).

## Options Considered

### Should the Figma plugin be in v1?

1. **Defer** — ship v1 REST-only, document the Tier 1 / scope limits, accept that the tool is unusable for non-Enterprise users until a later release.
2. **In v1** — treat the rate-limit blocker as ship-critical: the v1 acceptance criterion "usable by one real project" cannot be met for any project not on Enterprise without a plugin path.

### Which path is primary?

1. **REST-first** — keep REST as the default; document the plugin as an escape hatch users can opt into when they hit the rate limit. Lowest disruption, but discovery problem (users won't know the plugin exists until they're already broken).
2. **Plan-tier dependent** — recommend plugin for non-Enterprise, REST for Enterprise. Two supported paths, two workflows to document, two code branches to test.
3. **Plugin-first for everyone** — the plugin export is the recommended path; REST is a convenience for users who happen to have full quota and prefer a single command. One supported path, one mental model.

### How does the loader decide which source to use?

1. **Filesystem heuristic** — if a conventional export file exists on disk, use it; else fall through to REST. Lower-config but file-presence-as-config is brittle (a committed export quietly overrides REST forever).
2. **Explicit config** — the user names the source per artifact (`rest` | `plugin`) in `designspec.config.ts`. Behavior is deterministic from config; no surprise switches.

### How are the raw bytes shaped on disk?

1. **One combined file** — a single `source.json` with both `fileResponse` and `variablesResponse` keys. Simpler loader, but partial updates (e.g. refreshing only variables via a plugin re-export while keeping the REST-fetched file) require merging into an existing file.
2. **Two files** — `file.json` and `variables.json`, each a 1:1 mirror of its REST response shape. Independent reads and writes; either can be sourced from REST or plugin without touching the other.
3. **Two files plus a manifest** — option 2 plus a `source.meta.json` carrying provenance per artifact (which source produced it, when, plugin version when applicable). Heaviest; every artifact is provenance-traceable.

### Where does the plugin code live?

1. **Sub-package of `@designspec/figma`** — keep all Figma code in one place; share types trivially. Mixes Node-runtime and browser-runtime code in one build target.
2. **New top-level package `@designspec/figma-plugin`** — separate package so the plugin's browser-runtime build (esbuild → single `code.js`) is cleanly isolated from the Node-runtime `@designspec/figma` source adapter. Costs: another package to release; some type definitions duplicated.

### How is the plugin distributed in v1?

1. **Built artifact in repo only** — users clone the repo, point Figma's "Plugins → Development → Import plugin from manifest" at the bundled manifest. Lowest cost to ship; highest friction for users.
2. **Built artifact in repo + Figma Community submission** — adds one-click install via Community for end users while preserving the unpacked path for contributors. Higher upfront cost (Community submission, screenshots, review).
3. **Community only** — block v1 release on Figma's review process.

## Decision

1. **In v1.** Move "Figma plugin" out of the `v1-scope.md` Out-of-Scope list. v1 ships the plugin alongside the four packages already in scope.
2. **Plugin-first for everyone.** Documentation, `init`, and the `validate` / `pull` summaries position the plugin as the recommended path. REST remains supported for users who have the quota and the scope and prefer to skip the manual export step.
3. **Explicit config — no filesystem heuristics.** `figmaSource()` accepts a `source` field naming the origin per artifact. The loader does not infer source from file presence.
4. **Two files plus a manifest** — `file.json`, `variables.json`, and `source.meta.json` under a configurable directory (default `./designspec/figma/`).
5. **New package `@designspec/figma-plugin`.** Sixth top-level package. The plugin builds to a static `dist/` (manifest + `ui.html` + `code.js`) consumable by Figma's plugin developer flow.
6. **v1 distribution: built artifact in repo only.** Figma Community submission is a v1.x candidate; documented as a known onboarding-friction trade-off.

## The Architecture

### Unified on-disk artifact model

Both sources produce the same JSON shape on disk; the loader reads from disk, never directly from the network or the plugin runtime.

```
                                                  ┌─────────────────────┐
   REST writer ──┐                                │  ./designspec/figma/│
                 │                                │    file.json        │
                 ├──── writes ──────────────────> │    variables.json   │
   Plugin export │                                │    source.meta.json │
   (user-placed) ┘                                └──────────┬──────────┘
                                                             │ reads
                                                             ↓
                                                    figmaSource pull → IR
```

- **REST writer**: `@designspec/figma`'s adapter, when `source` is `rest` (or `auto` resolves to REST), fetches via the REST client and writes the response bodies to disk before normalization.
- **Plugin export**: `@designspec/figma-plugin` runs inside Figma, produces the same JSON shape, and triggers a browser download. The user drops the file(s) into the project's source directory.
- **Loader**: always reads from disk. If a required artifact is missing for the configured `source`, the adapter raises a clear, actionable error (e.g. "`variables.json` is missing; either set `source.variables: 'rest'` and re-run, or run the Figma plugin and place the export in `./designspec/figma/`").

This makes the cache benefit explicit: every successful pull leaves a replayable, diff-able snapshot. Tests, CI, and offline reruns work against the committed bytes without network or plan-tier dependencies. The "caching layer" that earlier scoping had marked for v2 is subsumed by this design.

### The artifacts

#### `file.json` and `variables.json`

Each file is a verbatim mirror of the corresponding Figma REST response body. Same shape, same field names, same value types. Two consequences:

- **The normalizer is unchanged** — it processes the same shapes whether they came from REST or plugin.
- **Schema drift is detected at the boundary** — both artifacts are validated by Zod schemas (already used for REST response validation in `@designspec/figma`) at load time. Shape failures error out cleanly with a path-and-message, before the normalizer can produce confusing downstream errors.

The plugin SHALL produce values that match the REST shapes exactly, with these documented translations from the Plugin API:

| Field | REST source | Plugin API source |
|---|---|---|
| `name` | server | `figma.root.name` |
| `lastModified` | server | export-time ISO string |
| `version` | server | `figma.root.documentChangeNumber.toString()` (synthetic) |
| `schemaVersion` | server (currently `0`) | `0` |
| `thumbnailUrl` | server | omitted |
| `document` | server | recursive walk from `figma.root` |
| `components` / `componentSets` | server | `findAllWithCriteria({ types: ['COMPONENT' / 'COMPONENT_SET'] })` across pages |
| `styles` | server | `getLocalPaintStylesAsync` + `getLocalTextStylesAsync` + `getLocalEffectStylesAsync` + `getLocalGridStylesAsync` |
| `meta.variables` | server | `figma.variables.getLocalVariablesAsync()` |
| `meta.variableCollections` | server | `figma.variables.getLocalVariableCollectionsAsync()` |

Detailed field mappings (paint shapes, `boundVariables` keying, mode-id translation) live in `technical-spec.md` § Source acquisition.

#### `source.meta.json`

Per-artifact provenance. Required because two artifacts can be sourced from different origins on the same pull, and the user needs a way to see what came from where.

```json
{
  "designspecArtifactSchemaVersion": 1,
  "fileId": "M1PCTMbRgNB4oKSki0ZS0b",
  "artifacts": {
    "file": {
      "source": "rest",
      "fetchedAt": "2026-05-12T10:32:00.000Z"
    },
    "variables": {
      "source": "plugin",
      "fetchedAt": "2026-05-11T14:01:11.000Z",
      "pluginVersion": "0.1.0"
    }
  }
}
```

Rules:

- `fileId` is cross-checked against `figmaSource({ fileId })`. Mismatch is a hard error — prevents committing the wrong file's export by accident.
- `designspecArtifactSchemaVersion` follows strict-major / permissive-minor compatibility (carry-forward from the same policy on emitted MDX): same major = accept, different major = error with a regenerate hint.
- For plugin-sourced artifacts, `pluginVersion` is required and validated against the consumer's accepted range (also strict-major, permissive-minor).

The CLI `pull` summary surfaces the per-artifact source and age. `validate` reports a warning when an artifact is older than a configurable freshness threshold (default 30 days).

### Source resolution — config

`figmaSource()` adds a `source` option that names the origin per artifact:

```ts
figmaSource({
  fileId: 'M1PCTMbRgNB4oKSki0ZS0b',
  artifactsDir: './designspec/figma',  // default
  source: {
    file: 'rest' | 'plugin',
    variables: 'rest' | 'plugin',
  },
})
```

There is no `auto` mode. Each artifact's source is explicit. Reasoning: filesystem-presence-as-config is the brittle behavior this ADR rejects (surprising silent fallbacks, stale committed snapshots, hard to diagnose). Explicit per-artifact configuration also matches the realistic Pro-tier workflow:

- *Pro user (typical):* `source: { file: 'rest', variables: 'plugin' }`. Variables are pulled once via the plugin (they change rarely) and refreshed manually when the design system updates them. Files are pulled live via REST within the 6/month Tier 1 budget.
- *Enterprise user:* `source: { file: 'rest', variables: 'rest' }`. Both pulled live; no manual step.
- *Air-gapped or fully reproducible:* `source: { file: 'plugin', variables: 'plugin' }`. Both placed by the user; REST is never called.

When `source.X` is `rest` and the REST call fails (rate limit, scope, network), the adapter exits with an error pointing at the alternative — switch this artifact to `plugin` and run the plugin. **No silent fail-soft for missing variables.** A previous compromise that returned an empty `variables` IR on 402/403 violated "Garbage in, garbage out — and we say so"; this ADR retires it.

### Plugin export — modes

The plugin offers three export buttons:

1. **Export everything** — writes both `file.json` and `variables.json` and the corresponding `source.meta.json`.
2. **Export file only** — writes `file.json` and updates `source.meta.json`'s `artifacts.file` block, preserving any existing `artifacts.variables` block.
3. **Export variables only** — symmetric to #2 for variables.

Modes #2 and #3 enable the Pro workflow above (refresh just one artifact). The plugin does not delete artifacts it didn't write.

The plugin UI shows a one-line counts summary before download (e.g. `12 components, 84 styles, 47 variables across 3 collections`) so the user can verify scope. Selection is remembered between sessions via `figma.clientStorage`.

The plugin manifest declares **`networkAccess: { allowedDomains: [] }`** — no network calls, no telemetry, no remote logging.

### Init flow

`designspec init` adds two questions to the existing flow:

1. *"How will you fetch Figma file content?"* — `rest` (default for Enterprise) / `plugin` (default otherwise). Writes the corresponding value into the scaffolded config.
2. *"Commit raw Figma artifacts to git?"* — `yes` / `no`. On `yes`, `init` writes a `.gitkeep` under `./designspec/figma/`. On `no`, `init` appends `designspec/figma/` to the project's `.gitignore` (or creates `.gitignore` if absent).

We make no recommendation between the two. Trade-offs are documented in the configuration reference:

- **Committed:** every pull's snapshot is in git; teammates and CI can replay without network or token; reviewers see the raw source diff alongside the spec diff. Repo grows.
- **Ignored:** every developer fetches fresh; no cross-machine reproducibility; smaller repo.

### Package layout

`@designspec/figma-plugin` is a sixth top-level package. It does **not** depend on `@designspec/core` or `@designspec/figma` at runtime — Figma's plugin sandbox cannot resolve Node-flavored modules. It depends on them only at build time, and only for the artifact-shape Zod schemas (which are pure and bundleable).

Build target: a single `code.js` (esbuild → IIFE) and a single `ui.html` (inlined CSS + JS), plus the `manifest.json`. Output goes to `packages/figma-plugin/dist/`.

Consequences for ADR-0007 ("multi-package architecture from day one"): this ADR adds a sixth package without rewriting ADR-0007. The synchronized-versioning model continues to apply (plugin version-bumps in lockstep with the rest of v1). The "single-install UX" promise of `pnpm add -D designspec` is preserved for the CLI side; the plugin install (Figma → Plugins → Development → Import plugin from manifest) is a separate, documented one-time setup step.

### Distribution in v1

v1 ships the built artifact under `packages/figma-plugin/dist/`. The README (in that package and the project root) documents the import-from-manifest flow. We accept that this is high friction for end users.

The motivation: the Figma Community submission process requires polished metadata (icon, screenshots, descriptions, review) that we should not block v1 ship on. Submission is a tracked v1.x backlog item.

## Consequences

### Positive

- The tool becomes usable for the largest segment of its target users — Pro / Free / View / Collab seats and out-of-team files — instead of being silently broken for them.
- One mental model for source bytes: artifacts on disk, two sources, one loader. Removes the in-memory-only REST path and its silent failure modes.
- The cache layer earlier marked for v2 is subsumed. Snapshots are inherent to the design, not an additive feature.
- Test fixtures, CI runs, and reproducible bug reports get easier — anyone can commit the artifact set that produced a given IR.
- Per-artifact source choice matches the actual rate-limit reality: variables can be pulled rarely via plugin; files can use REST budget when available.
- The Figma source adapter's existing fail-soft for missing variables (a partial defense from before this decision) is replaced with an explicit, actionable error — closer to "garbage in, garbage out — and we say so."

### Negative

- A sixth package and a separate (browser-runtime) build target. More CI matrix surface, more release coordination. Mitigated by keeping the plugin's surface tiny — it produces JSON, nothing else.
- The plugin's install path in v1 is high-friction (manifest import). Mitigated by clear docs and a v1.x Community-submission backlog item.
- The plugin can drift from REST shape if Figma adds fields to either side and we forget to mirror. Mitigated by Zod-validating both at load — drift surfaces as a clean error, not a normalizer crash.
- Two artifacts written and one manifest mean three files where one used to be zero. Slightly larger repo when committed; documented in the configuration reference.
- v1-scope.md changes: "Figma plugin" moves from Out-of-Scope to In-Scope; the "caching layer" v2 candidate is removed (subsumed). PROJECT.md, the backlog (new Figma-plugin epic, plus an artifact-writer task in the Figma adapter epic), and the technical-spec (new "Source acquisition" section) all need follow-up updates referencing this ADR.

### Neutral

- Type definitions for the artifact shapes are duplicated in spirit between `@designspec/figma` (used at load) and `@designspec/figma-plugin` (used at write). v1 keeps them DRY by having both packages import from the same Zod schema module in `@designspec/figma`. If the cross-runtime import becomes painful, factor the schemas into a shared package — a contained change.
- The `auto` source-resolution mode, the filesystem heuristic for export presence, and the original "default-path-detection" behavior are all rejected by this ADR. We have considered them and chosen against them. Re-introducing any of them later would require a superseding ADR and a real argument for why explicit-per-artifact config wasn't enough.

## Alternatives Revisited

If end-user friction with manifest-import distribution becomes a measurable adoption blocker before v1 ship, escalate the Figma Community submission from v1.x backlog to v1 release-blocker. The plugin code itself doesn't change; only the distribution path does.

If the explicit-config decision proves too verbose in practice (e.g. users consistently set both artifacts to the same source), introduce a top-level shorthand (`source: 'rest' | 'plugin'`) that expands to the per-artifact form. Additive, non-breaking.

If two REST shapes prove to drift too quickly to keep mirrored byte-for-byte, fall back to defining the artifacts as a `designspec`-internal shape with an explicit translation layer at write time (REST writer + plugin both translate into the same shape). This adds a translation step but decouples us from REST changes. Not anticipated for v1; recorded as a fallback.

## References

- Refines [ADR-0007: Multi-package architecture from day one](./0007-multi-package-architecture.md). Adds `@designspec/figma-plugin` as a sixth package; `SourceAdapter` interface unchanged; synchronized-version policy preserved.
- Amends [v1-scope.md](../v1-scope.md): "Figma plugin" moves from Out-of-Scope to In-Scope; "Caching layer" removed from v2 candidates (subsumed by the on-disk artifact model).
- [vision.md](../vision.md) — "Garbage in, garbage out — and we say so"; "Source- and emitter-agnostic core."
- [technical-spec.md](../technical-spec.md) — to be extended with a "Source acquisition" section detailing the Zod schemas for `file.json`, `variables.json`, and `source.meta.json`, the loader's resolution algorithm, and the per-artifact freshness threshold for `validate`.

## Update (2026-05-13) — Default artifact directory moved

Under quick task `quick-260513-kfm` the default artifacts directory moved from `./designspec/figma/` to `./.designspec/figma/`. Rationale: unify INPUT (plugin artifacts) with OUTPUT (specs, tokens, manifest under `outDir: './.designspec'`) so a freshly-initialized project has one top-level designspec root, not two siblings (one dot-prefixed, one not). The earlier output-side move was recorded by `.changeset/quick-260511-lr3-designspec-root-layout.md`; this quick task closes the loop for inputs.

The historical narrative above (lines 64, 76, 88, 155, 190) preserves the *original* ADR-0009 path examples as a record of the ADR's first-accepted shape. The canonical default after 2026-05-13 is `./.designspec/figma/` — readers should treat this update as authoritative for the directory layout, and the historical examples as un-rewritten history. The behavioural semantics of the ADR (per-artifact source resolution, three-file shape, REST + plugin parity) are unchanged.
