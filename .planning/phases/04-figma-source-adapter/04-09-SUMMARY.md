---
phase: 04-figma-source-adapter
plan: 09
subsystem: figma
tags: [normalizer, source-adapter, composition, figma, live-test]
type: execute
wave: 4
depends_on: [03, 04, 08]
requires:
  - "@designspec/figma normalizer/{tokens,components,props,slots,tokenRefs,names}.ts (Wave 2/3)"
  - "@designspec/figma extractor/components.ts (Wave 2 — extractComponentNodes + buildComponentKeyToName)"
  - "@designspec/figma client/index.ts (Wave 2 — FigmaClient)"
  - "@designspec/core (groupVariantsHelper, validateIr, warn, SourceAdapter, SourceContext, IR types)"
provides:
  - "defaultNormalizer({ file, meta, variables, fileId }, log) → Ir — 7-step imperative orchestrator (D4-09)"
  - "figmaSource({ fileId, token?, baseUrl? }) → SourceAdapter — user-facing factory (D4-21)"
  - "Gated live integration test at tests/live/figma-source.live.test.ts (D4-24)"
affects:
  - "packages/figma/src/normalizer/index.ts (new)"
  - "packages/figma/src/source.ts (new)"
  - "packages/figma/tests/source.test.ts (new)"
  - "packages/figma/tests/live/figma-source.live.test.ts (new)"
  - "packages/figma/vitest.live.config.ts (modified — pinned root to fix latent Phase 1 bug)"
  - "Plan 04-10 (public surface barrel + drift test + changeset + ROADMAP) — UNBLOCKED"
tech_stack:
  added: []
  patterns:
    - "Imperative composition orchestrator (D4-08) — `groupVariantsHelper` called directly per COMPONENT_SET; NOT routed through `runPipeline`. The runner stamps `source: 'transform'` but D8 mandates `source: 'source'` for adapter-side issues."
    - "Issue-routing channel (D4-29) — `routeIssue(omit, log)` translates `Omit<Issue, 'source'>` (returned by helpers) into `log.warn`/`info`/`error` calls; the figma adapter is the boundary that stamps."
    - "Multi-axis variant set fallback (Open Question 2 RESOLVED) — picks first VARIANT axis by Figma's iteration order; secondary axes flattened into the merged Component's `notes` with a single warn issue."
    - "Polymorphic JSON test body — one body satisfies GetFile + GetFileMeta + GetLocalVariables responses simultaneously; each typed cast in FigmaClient reads only its fields."
    - "`mockImplementation` for fetch — required because `Response.json()` is single-read; `mockResolvedValue` would throw 'Body has already been read' on the second of three sequential calls."
    - "Cwd-independent vitest config — `root: dirname(fileURLToPath(import.meta.url))` ensures `vitest --config <path>` resolves relative include globs against the package, not the shell cwd."
key_files:
  created:
    - "packages/figma/src/normalizer/index.ts (290 LOC including JSDoc — defaultNormalizer + 5 helpers)"
    - "packages/figma/src/source.ts (65 LOC — figmaSource factory + FigmaSourceOptions)"
    - "packages/figma/tests/source.test.ts (~95 LOC — 5 fetch-mocked unit tests)"
    - "packages/figma/tests/live/figma-source.live.test.ts (~30 LOC — gated integration test)"
  modified:
    - "packages/figma/vitest.live.config.ts (pinned root to fix latent Phase 1 bug)"
decisions:
  - "Hoisted DESIGNSPEC_VERSION to a single module-level const (one definition, two reads). Avoids the duplicated `'0.3.0'` literal that the plan spec sketched in two places — keeps the version pinning unambiguously single-sourced."
  - "Multi-axis variant detection lives in defaultNormalizer (not in groupVariantsHelper). The helper's GroupVariantsOpts is single-axis by D3-19 contract; v1.x will extend it. For now, the adapter inspects each COMPONENT_SET's componentPropertyDefinitions, picks the first VARIANT prop, and emits a warn issue + flattens secondary axes into the merged Component.notes — preserving determinism without breaking the helper contract."
  - "Variant-axis value extraction parses Figma's child-name format (`Tone=Primary, Size=md`) by axis key, not by simple split on `=`. Single-axis sets reduce to the same shape; multi-axis sets correctly extract per-axis values when v1.x grouping ships."
  - "[Rule 3] Pinned vitest.live.config.ts root via `import.meta.url`. Phase 1 wired the live test infrastructure with `include: ['tests/live/**/*.test.ts']` but no `root`, so when `pnpm test:live` runs `vitest --config <path>` from the monorepo root, the include glob silently matched zero files (the config doesn't yet know where the package is). Phase 1 left this latent because `tests/live/` was empty. Plan 04-09 surfaced and fixed it."
  - "[Rule 3] source.test.ts uses `mockImplementation(() => Promise.resolve(makeOkResponse()))` so each call gets a fresh Response. The original plan sketch used `mockResolvedValue(new Response(...))`, which fails because Response.json() is single-read — pull() makes 3 fetch calls and the second one would throw 'Body has already been read'."
  - "Variant axis extracted from setNode.componentPropertyDefinitions (the COMPONENT_SET node's own VARIANT entries), NOT hardcoded as 'variant'. The axis name is lowercased for IR consistency (e.g. 'Tone' → 'tone'), the original key is preserved for parsing the Figma child-name format."
requirements_completed:
  - REQ-figma-fetch
  - REQ-token-extract
  - REQ-component-extract
  - REQ-token-reference-detection
metrics:
  duration: "~8 minutes"
  completed: "2026-05-08"
  tasks_completed: "2/2"
---

# Phase 04 Plan 09: defaultNormalizer + figmaSource Factory Summary

**`defaultNormalizer` composes the figma adapter's 7-step pipeline imperatively (D4-08) and `figmaSource()` is the user-facing factory that wires `FigmaClient` + `defaultNormalizer` behind a `SourceAdapter` interface — completing every Wave 1-3 module into the public-surface entry point.**

## Performance

- **Duration:** ~8 minutes
- **Started:** 2026-05-08T05:55:59Z
- **Completed:** 2026-05-08T06:04:24Z
- **Tasks:** 2 (both completed)
- **Files created:** 4
- **Files modified:** 1

## Accomplishments

- `defaultNormalizer({ file, meta, variables, fileId }, log) → Ir` runs the D4-09 7-step sequence imperatively:
  1. `normalizeTokens(varsResponse)` → token IR + issues
  2. Build `numericId → tokenName` lookup over `meta.variables` (Pitfall 3 — Object.values)
  3. `extractComponentNodes(file.document)` → list of `{ node, parentSetKey? }`
  4. `buildComponentKeyToName(file)` overlaid with normalized names (Pass 1)
  5. Per-component normalization via `normalizeComponent` (composes props + slots + tokenRefs)
  6. For each COMPONENT_SET: `groupVariantsHelper` with `parentSetKey`-based match predicate
  7. Stamp `Ir.source.pulledAt = new Date().toISOString()`
- `groupVariantsHelper` is called directly (NOT through `runPipeline`) — D4-08 rationale honored: the runner would stamp `source: 'transform'` but D8 mandates `source: 'source'`.
- Multi-axis variant sets handled (Open Question 2 RESOLVED) — single-axis happy path; multi-axis emits a warn issue + flattens secondary axes into the merged Component's notes until v1.x ships true multi-axis grouping.
- `figmaSource(opts: FigmaSourceOptions): SourceAdapter` factory — `name: 'figma'` (D4-21 stable name), `pull(ctx)` reads `opts.token ?? process.env.FIGMA_TOKEN`, throws clear Error if neither set, fetches `getFile + getLocalVariables` in parallel + `getFileMeta` sequentially, then delegates to `defaultNormalizer`.
- Token security: NEVER written to disk (T-04-09-01); NEVER reaches `log.X(message, meta)` (T-04-09-02 — verified by source.test.ts Test 4 sentinel-token assertion); SSRF surface (T-04-09-03) gated by JSDoc contract on `baseUrl` (test-only).
- Single `DESIGNSPEC_VERSION = '0.3.0'` constant (one definition, two reads) — the plan sketch's duplicated literal collapsed to a single source of truth.
- Live integration test at `tests/live/figma-source.live.test.ts` gated on BOTH `FIGMA_TOKEN` AND `FIGMA_TEST_FILE_ID` via `it.skipIf` — passing skip when env absent (D4-24 contract).
- Latent Phase 1 vitest config bug fixed: `vitest.live.config.ts` now pins `root` via `import.meta.url`, so `pnpm test:live` correctly resolves `tests/live/**` against the figma package regardless of shell cwd.

## Task Commits

Each task committed atomically:

1. **Task 1: defaultNormalizer composition orchestrator** — `2b7ee97` (feat)
2. **Task 2: figmaSource factory + source.test + live integration test** — `657b62a` (feat)

_Plan metadata commit will follow this SUMMARY._

## Files Created

- `packages/figma/src/normalizer/index.ts` — `defaultNormalizer` 7-step orchestrator + 5 helpers (`buildTokenIdLookup`, `pickVariantAxis`, `extractAxisValueFromFigmaName`, `routeIssue`, `irShell`)
- `packages/figma/src/source.ts` — `figmaSource()` factory + `FigmaSourceOptions` interface
- `packages/figma/tests/source.test.ts` — 5 unit tests covering adapter shape, env-var fallback, env-var override, no-token throw, and a security assertion that the sentinel token never lands in any captured log entry
- `packages/figma/tests/live/figma-source.live.test.ts` — gated live integration test (`it.skipIf` on both env vars)

## Files Modified

- `packages/figma/vitest.live.config.ts` — added `root: dirname(fileURLToPath(import.meta.url))` to fix the latent Phase 1 bug surfaced when populating `tests/live/`

## defaultNormalizer 7-Step Order

```text
GetFileResponse + GetFileMetaResponse + GetLocalVariablesResponse
   │
   ├─[1]─ normalizeTokens(variables) → { collections, issues }
   │       └─ issues routed via routeIssue() → log.warn/info/error
   │
   ├─[2]─ buildTokenIdLookup(variables) → Map<numericId, dotPathName>
   │
   ├─[3]─ extractComponentNodes(file.document) → ExtractedComponent[]
   │
   ├─[4]─ buildComponentKeyToName(file) overlaid with normalizeComponentName
   │
   ├─[5]─ for each COMPONENT entry:
   │        normalizeComponent(node, parentSetKey, keyToName, idLookup, meta, log)
   │        → { component, issues } → push + route
   │
   ├─[6]─ for each COMPONENT_SET node:
   │        pickVariantAxis(setNode) → { axisName, axisKey, secondaryAxisNames }
   │        groupVariantsHelper(irShell, { match: parentSetKey lookup, into })
   │        → { ir, issues } → replace components + route
   │        secondaryAxisNames > 0 → append note to merged Component
   │
   └─[7]─ assemble Ir { source: { fileId, fileName, fileVersion,
                                    pulledAt: new Date().toISOString(),
                                    designspecVersion: DESIGNSPEC_VERSION },
                        tokens: collections, components }
```

## figmaSource Factory Shape

```typescript
export interface FigmaSourceOptions {
  fileId: string                      // required
  token?: string                      // optional; defaults to process.env.FIGMA_TOKEN
  baseUrl?: string                    // test-only; SSRF risk if surfaced to user config
}

export function figmaSource(opts: FigmaSourceOptions): SourceAdapter {
  return {
    name: 'figma',                    // D4-21 stable name
    async pull(ctx: SourceContext): Promise<Ir> {
      const token = opts.token ?? process.env.FIGMA_TOKEN
      if (!token) throw new Error('FIGMA_TOKEN is not set. ...')
      const client = new FigmaClient({ token, baseUrl?, logger: ctx.log })
      const [file, variables] = await Promise.all([
        client.getFile(opts.fileId),
        client.getLocalVariables(opts.fileId),
      ])
      const meta = await client.getFileMeta(opts.fileId)
      return defaultNormalizer({ file, meta, variables, fileId: opts.fileId }, ctx.log)
    },
  }
}
```

## Test Coverage

### Unit tests — tests/source.test.ts (5 tests)

1. **Test 1 — adapter shape**: returns `{ name: 'figma', pull }`.
2. **Test 2 — error gate**: throws Error matching `/FIGMA_TOKEN/` when neither `opts.token` nor env var set.
3. **Test 3 — env-var fallback**: reads `process.env.FIGMA_TOKEN` when `opts.token` unset; verifies `X-Figma-Token` header on the first fetch call AND that resulting IR has fileId + designspecVersion + non-empty pulledAt.
4. **Test 4 — security (T-04-09-02)**: sentinel token never appears in any captured log entry's serialization (`JSON.stringify(entry).includes(token) === false` for all entries).
5. **Test 5 — explicit override**: `opts.token` overrides `process.env.FIGMA_TOKEN`.

### Live test — tests/live/figma-source.live.test.ts (1 gated test)

- Gate: `it.skipIf(!process.env.FIGMA_TOKEN || !process.env.FIGMA_TEST_FILE_ID)`.
- When BOTH env vars present: pulls a real Figma file, asserts `validateIr(ir)` doesn't throw, asserts `ir.components.length > 0` and `ir.tokens.length > 0`.
- When either env var absent: passing skip (D4-24 contract — never fails CI).

## Token Security Posture

| Threat | Mitigation | Verified by |
|--------|------------|-------------|
| T-04-09-01 — token written to disk | No `writeFile` calls; token held only in `const token` for `pull()` lifetime | `grep -c writeFile packages/figma/src/source.ts` returns 0 |
| T-04-09-02 — token logged in meta | Token only sent as `X-Figma-Token` header by FigmaClient; never passed to `logger.X(_, meta)` | source.test.ts Test 4 asserts no captured entry contains the sentinel |
| T-04-09-03 — SSRF via baseUrl | JSDoc explicitly marks baseUrl as test-only; Phase 7's CLI MUST NOT pass baseUrl through user config | JSDoc contract; Phase 7's config-schema test is the runtime enforcer |
| T-04-09-04 — token in error message | "FIGMA_TOKEN is not set" string is hardcoded; no user/server input interpolated | Static; visible by inspection |
| T-04-09-05 — DoS via fetch fan-out | Two parallel + one sequential request; bounded | accept (already noted in plan threat model) |
| T-04-09-06 — prototype pollution | All Records iterated via `Object.entries`/`values` (own-enumerable only); inherits FigmaClient's `response.json()` parse | Inherited from Plan 03 |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Pinned vitest.live.config.ts root via `import.meta.url`**

- **Found during:** Task 2 verification (`pnpm test:live`)
- **Issue:** With Phase 1's relative include `tests/live/**/*.test.ts` and no `root`, `vitest --config packages/figma/vitest.live.config.ts` (run from the monorepo root via `pnpm test:live`) silently matched zero files instead of `packages/figma/tests/live/**`. Phase 1 didn't surface this because the directory was empty.
- **Fix:** Added `root: dirname(fileURLToPath(import.meta.url))` to the `defineProject` call. Now resolves correctly regardless of shell cwd.
- **Files modified:** packages/figma/vitest.live.config.ts
- **Commit:** 657b62a

**2. [Rule 3 — Blocking] source.test.ts uses `mockImplementation` instead of `mockResolvedValue`**

- **Found during:** Task 2 implementation
- **Issue:** The plan sketched `fetchMock.mockResolvedValue(new Response(...))`. `pull()` makes 3 fetch calls; `Response.json()` is single-read. Reusing one Response across three calls throws "Body has already been read" on the second `getLocalVariables`/`getFileMeta` call.
- **Fix:** Switched to `vi.fn().mockImplementation(() => Promise.resolve(makeOkResponse()))` so each call constructs a fresh Response from the polymorphic body.
- **Files modified:** packages/figma/tests/source.test.ts
- **Commit:** 657b62a

**3. [Rule 2 — Required convention] Added `import process from 'node:process'`**

- **Found during:** Lefthook pre-commit lint pass on Task 2
- **Issue:** antfu eslint-config rule `node/prefer-global/process` forbids the `process` global without an explicit import. The plan sketch used the global directly.
- **Fix:** Added `import process from 'node:process'` at the top of `src/source.ts`, `tests/source.test.ts`, and `tests/live/figma-source.live.test.ts`.
- **Files modified:** all three files
- **Commit:** 657b62a

### Architectural / Authentication Gates

None.

## Plan 10 Unblock Status

**UNBLOCKED.** Plan 10's responsibilities (public surface barrel + drift test + changeset + ROADMAP update) are now possible:

- `figmaSource` is exported from `src/source.ts` — Plan 10 re-exports flat from `src/index.ts` per D4-07
- `FigmaSourceOptions` is exported as a named interface — Plan 10 re-exports as a type via the split-form barrel pattern
- `inferTokens` from Plan 07 already lives at `src/transforms/inferTokens.ts` — Plan 10 re-exports
- All Wave 0-4 tests are green (29 files / 210 tests)
- Live test infrastructure is wired and proven (skips correctly in absence of env)
- `pnpm --filter @designspec/figma typecheck` exits 0
- Public surface for Plan 10's drift test: `[figmaSource, inferTokens]` (runtime) + `[FigmaSourceOptions, InferTokensOpts]` (types)

## Verification Summary

| Check | Result |
|-------|--------|
| `pnpm --filter @designspec/figma typecheck` | exit 0 |
| `pnpm --filter @designspec/figma test` | 12 files / 67 tests passed |
| `pnpm --filter @designspec/figma test source` | 1 file / 5 tests passed |
| `pnpm test` (full repo) | 29 files / 210 tests passed |
| `pnpm test:live` | 1 file / 1 test skipped (D4-24 passing skip) |
| `grep -c writeFile packages/figma/src/source.ts packages/figma/src/normalizer/index.ts` | 0 / 0 |
| `grep -cF "name: 'figma'" packages/figma/src/source.ts` | 2 (1 JSDoc + 1 literal) |
| `grep -c "process.env.FIGMA_TOKEN" packages/figma/src/source.ts` | 1 runtime (+ 2 JSDoc) |
| `grep -cE "console\\." packages/figma/src/source.ts packages/figma/src/normalizer/index.ts` | 0 / 0 |
| `grep -c "runPipeline" packages/figma/src/normalizer/index.ts` | 0 (D4-08 — direct groupVariantsHelper call) |
| `grep -c "groupVariantsHelper" packages/figma/src/normalizer/index.ts` | 6 (import + call + JSDoc references) |

## Self-Check: PASSED

All claimed files exist:
- `packages/figma/src/normalizer/index.ts` — FOUND
- `packages/figma/src/source.ts` — FOUND
- `packages/figma/tests/source.test.ts` — FOUND
- `packages/figma/tests/live/figma-source.live.test.ts` — FOUND
- `packages/figma/vitest.live.config.ts` (modified) — FOUND

All claimed commits exist in git:
- `2b7ee97` — feat(04-09): defaultNormalizer composes 7-step pipeline imperatively — FOUND
- `657b62a` — feat(04-09): figmaSource factory + source.test + live integration test — FOUND
