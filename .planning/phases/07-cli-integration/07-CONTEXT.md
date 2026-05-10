# Phase 7: CLI integration - Context

**Gathered:** 2026-05-10 (assumptions mode)
**Status:** Ready for planning

<domain>
## Phase Boundary

`designspec` (the CLI binary) orchestrates `figmaSource()` (Phase 4) + user pipeline (Phase 3 `runPipeline`) + `mdxEmitter()` (Phase 5) + `styleDictionaryEmitter()` (Phase 6) end-to-end, providing the user-facing `init`, `pull` (with `--dry-run`, partial-failure semantics, change manifest), and `validate` (with `--json`) commands. This is where ROADMAP success criteria 1–4 and 6 (≡ v1 acceptance criteria #1–#4 and #6) become observable end-to-end.

In scope (Epic G — backlog stories G1–G8):
- **Package wiring & subpath re-exports (G1)** — already partially scaffolded by Phase 1 (`packages/cli/src/{index,figma,mdx,style-dictionary}.ts` with `export *` shells); Phase 7 finalizes the subpath re-export semantics, deletes the placeholder, and ships the real public-surface barrel including `defineConfig` + `transforms` re-exported from `@designspec/core`.
- **Config loader (G2, `src/config-loader/`)** — `jiti` v2-based loader for `designspec.config.ts` (then `.js`/`.mjs`/`.cjs`); walks up from `process.cwd()` to find config (or honors `--config <path>`); resolves env-vars and relative paths against the config-file directory; runs `validateConfig()` from `@designspec/core` for Zod validation; returns a `ResolvedConfig`.
- **`commander` v13 entry (G3, `src/cli.ts`)** — `init` / `pull` / `pull tokens` / `pull components` / `validate` exactly per `docs/technical-spec.md:375-383`; subcommands of `pull` are real commander subcommands (NOT a `--scope` flag); `--help` / `--version` work; unknown commands and bad flags produce useful errors; thin `bin/designspec.mjs` shim imports `cli.ts`.
- **`init` command (G4, `src/commands/init/`)** — writes three files independently to `process.cwd()`: `designspec.config.ts` (TS template literal); `style-dictionary.config.cjs` (custom `serializeCjs(defaultSdConfig)` walks `Array<Config>` literal-typed object → `module.exports = [...]`); `AGENT.md` (embedded TS string constant). Per-file `fs.access` check; existing → warn to stderr, skip, continue; exit 1 if any skipped (unless `--force`).
- **`pull` command (G5, `src/commands/pull/`)** — loads config, calls `figmaSource().pull(ctx)`, runs `runPipeline(ir, pipeline, ctx)`, then iterates each emitter under independent try/catch (partial-failure semantics — both run regardless of either failing); honors `--dry-run` (writes nothing, prints planned actions); `pull tokens` / `pull components` filter by `Emitter.name` (`'style-dictionary'` vs `'mdx'`) — pipeline runs once unchanged; aggregates `EmitResult.{written,removed,issues}` across emitters; calls manifest writer + summary printer.
- **`validate` command (G6, `src/commands/validate/`)** — runs `figmaSource().pull(ctx)` (same code path as `pull`) → `runPipeline()` → validate-side hygiene checks (`src/commands/validate/checks/*.ts`); aggregates 3 issue streams: (a) source-adapter issues via `LoggerWithCapture` proxy that records `ctx.log.warn/error` → `Issue[]` (Phase 4 D4-29 deferred this accumulation channel to Phase 7), (b) `runPipeline().issues` (already `source: 'transform'`), (c) validate-side checks stamped `source: 'validate'`; pre-builds `figmaUrl` deep links from `Component.source.figmaKey + nodeId`; default text output (one issue per line, severity-prefixed, ending with deep link); `--json` outputs `{ issues: Issue[] }`. Writes nothing.
- **Output formatting & exit codes (G7, `src/{formatting,errors}/`)** — `chalk` for color, `ora` for spinners, both degrading cleanly in non-TTY (CI); errors → stderr; normal output → stdout; centralized exit-code mapper at `src/errors/exitCode.ts` maps caught exceptions + `EmitResult.issues` to CON-error-handling codes (auth=2, Figma API=3, rate-limit=4, config=5, IR/transform=6, emitter=7, generic=1) using max-priority ordering when multiple categories co-occur.
- **Change manifest (G8, `src/manifest/{schema,hash,diff,write,summary}.ts`)** — after every successful `pull`, writes `.designspec/last-pull.json` per `docs/technical-spec.md:511-545` schema; identity-matched by stable Figma `Component.id` / `TokenVariable.id` (Phase 4 D4-12 = Figma `key`); four buckets per category (added/removed/renamed/modified); content hash via `node:crypto.createHash('sha256').digest('hex').slice(0,16)` over a recursive sorted-key stable-stringify (no third-party dep); aggregates `Issue` records preserving each issue's `source` field; prints one-screen human-readable summary on stdout. Schema TS type re-exported from CLI public-surface barrel under semver-from-v1 commitment (CON-change-manifest-schema).
- **Test fixtures** (`packages/cli/tests/fixtures/{configs,figma-responses,manifests}/` + `tests/integration/`) — fixture `designspec.config.ts` files; mocked `figmaSource` (factory injected via test helper) for end-to-end CLI tests; integration tests validating ROADMAP success criteria 1–4 and 6.

Out of scope for this phase:
- The MDX emitter — Phase 5 (already shipped).
- The Style Dictionary emitter — Phase 6 (already shipped).
- The Figma source adapter — Phase 4 (already shipped).
- Documentation & worked example — Phase 8 (carries v1 acceptance criteria #5 and #8).
- Async transforms — V2-async-transforms per REQUIREMENTS.md.
- Watch mode / file watchers — V2-watch-mode.
- Plugin system — ADR-0004 LOCKED no plugins in v1.
- Multi-file Figma projects — V2-multi-file-projects.
- JSON / YAML config formats — ADR-0005 LOCKED TypeScript-only in v1.
- Drift detection on locally-edited generated content — V2-drift-detection.
- Atomic write-and-swap — V2-atomic-write-swap; v1 writes directly per technical-spec Resolved Q#4.
- Direct agent integration / `apply` command — V2-agent-apply-command.
- Hosted UI / web dashboard / Figma plugin — vision-level out of scope.
- Independent versioning — V2-independent-versioning; v1 is synchronized fixed-versioning.
</domain>

<decisions>
## Implementation Decisions

### Internal directory layout & plan decomposition (G1–G8)

- **D7-01:** Adopt the layout extending `docs/technical-spec.md:462-470`:
  ```
  packages/cli/src/
  ├── cli.ts                       # commander wiring (D7-09)
  ├── config-loader/
  │   ├── load.ts                  # jiti v2 loader; walks up from cwd; --config override (D7-04)
  │   ├── resolve.ts               # env interpolation + relative-path resolution → ResolvedConfig (D7-06)
  │   └── errors.ts                # ConfigLoadError, ConfigNotFoundError (D7-08)
  ├── commands/
  │   ├── init/
  │   │   ├── index.ts             # init command body (D7-13)
  │   │   ├── serializeCjs.ts      # JS-object → module.exports = ... text serializer (D7-14)
  │   │   └── templates/
  │   │       ├── designspec.config.ts.template.ts  # exported string constant
  │   │       └── agent.md.template.ts              # exported string constant
  │   ├── pull/
  │   │   ├── index.ts             # pull command body + --dry-run (D7-15)
  │   │   ├── runEmitters.ts       # per-emitter try/catch; partial failure (D7-19)
  │   │   └── filterEmitters.ts    # by Emitter.name for tokens/components subcommands (D7-12)
  │   └── validate/
  │       ├── index.ts             # validate command body + --json (D7-17)
  │       ├── checks/              # validate-side hygiene checks (source: 'validate')
  │       ├── loggerCapture.ts     # LoggerWithCapture wrapper (D7-16)
  │       └── figmaUrl.ts          # deep-link builder (D7-18)
  ├── manifest/
  │   ├── schema.ts                # ChangeManifest TS type — re-exported from public surface (D7-22)
  │   ├── hash.ts                  # sha256 + sorted-key stable-stringify (D7-21)
  │   ├── diff.ts                  # 4-bucket diff (added/removed/renamed/modified) (D7-23)
  │   ├── write.ts                 # writes .designspec/last-pull.json (D7-22)
  │   └── summary.ts               # one-screen human-readable stdout summary (D7-24)
  ├── formatting/
  │   ├── chalk.ts                 # chalk wrapper; non-TTY degrades to plain (D7-25)
  │   └── spinner.ts               # ora wrapper; non-TTY degrades silently (D7-25)
  ├── errors/
  │   ├── exitCode.ts              # CON-error-handling exit-code mapper (D7-20)
  │   └── classify.ts              # instanceof checks for FigmaApiError/SdConfigMissingError/ZodError
  ├── index.ts                     # public surface barrel (D7-02): re-exports defineConfig + transforms from core; ChangeManifest type
  ├── figma.ts                     # subpath re-export (G1; existing one-line shell)
  ├── mdx.ts                       # subpath re-export (G1; existing one-line shell)
  └── style-dictionary.ts          # subpath re-export (G1; existing one-line shell)

  packages/cli/bin/
  └── designspec.mjs               # thin shim: imports ./dist/cli.mjs and calls main() (D7-09)
  ```
- **D7-02:** `packages/cli/src/index.ts` ships the real public-surface barrel (per Phase 2 D2-21 + Phase 4 D4-07 + Phase 5 D5-02 + Phase 6 D6-02 split-form precedent):
  ```ts
  // Re-exports from @designspec/core for config authors (G1)
  export { defineConfig, transforms } from '@designspec/core'
  export type { Config, ResolvedConfig } from '@designspec/core'

  // CLI public surface — change manifest schema committed under semver from v1
  export type { ChangeManifest, ChangeManifestComponentBuckets, ChangeManifestTokenBuckets } from './manifest/schema.js'
  ```
  Public-surface drift test at `packages/cli/tests/public-surface.test.ts` (D7-26) asserts exact runtime + type-only export sets.
- **D7-03:** Decompose Epic G into **8 atomic plans** following the Phase 6 wave-0 / wave-1-TDD / wave-2-integration / wave-3-finalization rhythm (`docs/backlog.md:357-436`):
  - **07-01-PLAN.md** (Wave 0): install deps (commander v13, jiti v2, chalk v5, ora v8); delete placeholders; scaffold test infrastructure (`tests/helpers/{silentLogger,fakeFigmaSource,tmpProject}.ts`); add `scripts.test`.
  - **07-02-PLAN.md** (Wave 1, TDD): config-loader (`load.ts` + `resolve.ts` + `errors.ts`) with fixture-based tests; `--config` flag plumbing.
  - **07-03-PLAN.md** (Wave 1, TDD): commander entry (`cli.ts`) + `validate` command body + validate hygiene checks + `figmaUrl` builder + `LoggerWithCapture`; `--json` flag.
  - **07-04-PLAN.md** (Wave 1, TDD): `init` command — `serializeCjs` + 3 templates + per-file overwrite check + `--force`.
  - **07-05-PLAN.md** (Wave 2, TDD): `pull` command happy-path — config-load → source.pull → runPipeline → per-emitter run → summary printer; `--dry-run`.
  - **07-06-PLAN.md** (Wave 2, TDD): partial-failure plumbing — per-emitter try/catch in `runEmitters.ts` + exit-code mapper in `errors/exitCode.ts` (instanceof FigmaApiError, SdConfigMissingError, ZodError, generic mapping). Includes `pull tokens` / `pull components` filtering.
  - **07-07-PLAN.md** (Wave 2, TDD): change-manifest — schema + hash + diff (4 buckets) + write + summary; ROADMAP success criteria #3 and #4 integration tests.
  - **07-08-PLAN.md** (Wave 3): public-surface barrel finalize + drift test + e2e fixture-based integration tests covering ROADMAP success criteria #1, #2, #5, #6 + bundled minor changeset (0.5.0 → 0.6.0 across all five packages).

### Dependencies + package.json updates

- **D7-04:** **Four new runtime dependencies** added to `packages/cli/package.json` `dependencies`:
  - `commander: ^13.1.0` — locked CLI framework per technical-spec.md:373 + Backlog G3:379. MIT.
  - `jiti: ^2.6.0` — locked TS config loader per ADR-0005 + Backlog G2:372. MIT. Zero-config TS+ESM+CJS in-process via `jiti.import()`. Native Node 22 ESM compatible.
  - `chalk: ^5.6.0` — locked color formatter per technical-spec.md:373 + Backlog G7:415. MIT. ESM-only since v5.
  - `ora: ^8.2.0` — locked spinner per technical-spec.md:373 + Backlog G7:415. MIT. ESM-only since v8.
- **D7-05:** No new devDependencies. Vitest, tsup, TypeScript already available via root workspace. `@types/node` already a root devDependency.
- **D7-06:** `packages/cli/package.json` `scripts` section gains:
  - `"test": "vitest run"` (verify against current package.json — currently `build` + `typecheck` only; if absent, add).
- **D7-07:** Source files use the established type-import + `.js` runtime convention (Phase 1 D1-05 / Phase 2 D2-08 — `verbatimModuleSyntax: true`). Type imports from `@designspec/core` use the package barrel: `import type { Config, ResolvedConfig, Ir, Issue, Logger, Emitter, EmitContext, EmitResult, SourceAdapter, SourceContext } from '@designspec/core'`. Runtime imports: `import { defineConfig, transforms, runPipeline, validateConfig, validateIr, warn, error, info, consoleLogger } from '@designspec/core'`. Adapter/emitter imports go through their packages: `import { figmaSource, FigmaApiError } from '@designspec/figma'` (Phase 4 D4-21); `import { mdxEmitter } from '@designspec/mdx'` (Phase 5 D5-02); `import { styleDictionaryEmitter, defaultSdConfig, SdConfigMissingError } from '@designspec/style-dictionary'` (Phase 6 D6-02). **No deep-path imports** into any package internals.

### Config loader strategy (G2)

- **D7-08:** **`jiti` v2 chosen over `tsx` and Bun-native** for TS config loading (per ADR-0005's three candidates):
  - `jiti.import()` runs in-process (no subprocess fork — saves ~50-200ms cold start vs `tsx`); supports TS + ESM + CJS in one package; pre-compiled distribution; native Node 22 ESM compatible.
  - Test ergonomics: vitest tests can load fixture `designspec.config.ts` files in-process using the same loader.
  - Reject `tsx` — subprocess hop slows cold starts and complicates test setup.
  - Reject Bun-native — limits CLI to Bun users, violates REQ-non-functional/portability ("Node.js LTS — Node 22+").
  - Reject Node 22 `--experimental-strip-types` — still warns to stderr in 22.x and may be unstable across patch versions; defer to a future ADR if/when the flag stabilizes.
- **D7-09:** Loader algorithm at `src/config-loader/load.ts`:
  1. Resolve config path: if `--config <path>` flag present, use it (relative paths resolved against `process.cwd()`); else walk up from `process.cwd()` looking for `designspec.config.ts`, then `.js`, `.mjs`, `.cjs` in that filename order at each level. Stop at the git root (presence of `.git/`) or filesystem root.
  2. If not found: throw `ConfigNotFoundError` with message `"No designspec.config.{ts,js,mjs,cjs} found in <cwd> or any parent directory up to <stop-dir>. Run \`designspec init\` to create one."` — CLI's exit-code mapper maps to exit 5 (config).
  3. Load via `await jiti(import.meta.url).import(absolutePath)`. The default export is the user's `Config`.
  4. Run `validateConfig(loaded.default)` from `@designspec/core` (Phase 2 D2-09 — Zod-backed). On failure: throw `ConfigValidationError` wrapping the `ZodError`; CLI maps to exit 5.
  5. Resolve relative paths in `Config.outDir` (and `emitter.opts.{outDir,sdConfig,sourceDir}` when set) against the config-file directory (NOT `process.cwd()`) → produces `ResolvedConfig` per Phase 2 D2-15 invariant. The `EmitContext.outDir` semantics (Phase 5 D5-15: documented absolute) is satisfied here.
  6. Return `{ config: ResolvedConfig, configPath: string, configDir: string }` for downstream commands.
- **D7-10:** `--config <path>` flag is a **top-level commander option** (available on all subcommands: `init`, `pull`, `pull tokens`, `pull components`, `validate`). Default: undefined → walk-up resolution. Absolute or cwd-relative path otherwise.

### `commander` v13 API shape and `pull` subcommand pattern (G3, G5)

- **D7-11:** **`commander` v13 with literal subcommand syntax** matching `docs/technical-spec.md:375-383` verbatim:
  - `designspec init [--force] [--config <path>]`
  - `designspec pull [--dry-run] [--config <path>]` — runs both token + component flows.
  - `designspec pull tokens [--dry-run] [--config <path>]` — subcommand, filters to SD emitter only.
  - `designspec pull components [--dry-run] [--config <path>]` — subcommand, filters to MDX emitter only.
  - `designspec validate [--json] [--config <path>]` — writes nothing.
  - `designspec --help`, `designspec --version` (commander auto).
- **D7-12:** Subcommands of `pull` are **real commander subcommands** (`program.command('pull').command('tokens')`), NOT a `--scope=tokens|components` flag. Pipeline runs once unchanged; emitter selection filters by `Emitter.name`:
  - `pull tokens` → keep emitters where `emitter.name === 'style-dictionary'` (Phase 6 D6-17 documented stable string).
  - `pull components` → keep emitters where `emitter.name === 'mdx'` (Phase 5 D5-16 documented stable string).
  - `pull` (no subcommand) → run all emitters in user-config order.
  - Filtering happens at emitter selection in `pull/filterEmitters.ts`, not at IR-level (no `ir.components = []` mutation — emitters that read both IR sides defensively still see complete IR).
  - **Reject** flag-based scope (`pull --scope=tokens`) — diverges from locked CLI surface; commander's type-safety story is weaker for flag-enums than for subcommands.
- **D7-13:** `bin/designspec.mjs` is a thin shim:
  ```js
  #!/usr/bin/env node
  import { main } from '../dist/cli.mjs'
  main(process.argv).catch((err) => {
    process.stderr.write(`${err.stack ?? err.message ?? String(err)}\n`)
    process.exit(1)
  })
  ```
  All real logic lives in `src/cli.ts:main(argv)`. Top-level `try/catch` handles unexpected throws → exit 1 (generic). Expected errors are caught inside the command handlers and routed through the exit-code mapper (D7-20).

### `init` command — serialization, refusal-to-overwrite, AGENT.md sourcing (G4)

- **D7-14:** `init` writes three files independently to `process.cwd()`:
  1. **`designspec.config.ts`** — emitted from a TS template literal embedded in `src/commands/init/templates/designspec.config.ts.template.ts` (NOT generated from `defineConfig`/AST manipulation; literal text). Template uses `figmaSource({ fileId: process.env.FIGMA_FILE_ID! })` — `token` left to default to `process.env.FIGMA_TOKEN` (matches `packages/figma/src/source.ts` and Phase 4 D4-21 env-var-only contract).
  2. **`style-dictionary.config.cjs`** — serialized via `serializeCjs(defaultSdConfig)` at `src/commands/init/serializeCjs.ts`. The serializer walks the array/object tree of `defaultSdConfig` (which is `Array<Config>` per Phase 6 D6-16) and emits `module.exports = [\n  {...},\n  {...}\n]`. Required because:
     - `JSON.stringify` loses unquoted keys, doesn't emit `module.exports = `, and (critically) cannot serialize **function values** that may appear in user-edited platforms (e.g. `filter: (token) => token.filePath.endsWith('Light.json')` per Phase 6 D6-16 default config).
     - `util.inspect` doesn't emit the `module.exports = ` wrapper and has depth defaults that truncate.
     - The serializer handles strings, numbers, booleans, arrays, plain objects with quoted-only-when-needed keys, AND function values (via `fn.toString()` since JS function literals round-trip in `.cjs` source).
     - Output is human-readable formatted (2-space indent) so users can edit the file post-`init`.
  3. **`AGENT.md`** — embedded as a TS string constant in `src/commands/init/templates/agent.md.template.ts` (~40-80 lines of starter prompt for a coding agent consuming `designspec` output). Source content authored fresh in Phase 7 — no prior asset to copy from in `docs/`. Phase 8 may iterate on the wording for the worked example (`examples/basic/`).
- **D7-15:** **Per-file independent overwrite check** (per Backlog G4:390 verbatim "refuses to overwrite each of the three files independently (warns, leaves the existing file alone, continues with the rest of `init`, exits non-zero if any was skipped)"):
  1. For each of the three files: `await fs.access(absolutePath, fs.constants.F_OK)` — if it does NOT throw (file exists), warn via `chalk.yellow` to stderr (`"⚠ <filename> already exists; skipping"`), do NOT write that file, mark as `skipped`.
  2. After all three checks: if `--force` is passed, overwrite all three regardless. If `--force` is NOT passed AND any file was skipped: exit 1 (generic — per CON-error-handling, exit 5 is for malformed config not refusal). Print final summary line: `"init complete (3 files written)"` or `"init complete (1 file written, 2 skipped — use --force to overwrite)"`.
  3. The `--force` flag is added to satisfy the "warns, leaves the existing file alone, continues" guarantee while still allowing power users to overwrite.
  - **Reject** abort-on-first-existing — would leave new users with partial scaffolding when re-running after a manual edit; Backlog G4 explicitly mandates "continue with the rest of `init`".
  - **Reject** `JSON.stringify` for the SD config — produces a `.cjs` file that doesn't parse (no `module.exports`, double-quoted keys break some SD users, no function support).

### `validate` command execution path (G6)

- **D7-16:** `validate` runs the same source + pipeline path as `pull` but invokes NO emitters and writes nothing. Flow at `src/commands/validate/index.ts`:
  1. Load + validate config via `loadConfig()` (D7-09).
  2. Construct `LoggerWithCapture` wrapper (D7-17) over `consoleLogger` (Phase 2 D2-13 reference impl); pass to `SourceContext.log`.
  3. Call `await config.source.pull(ctx)` → returns `Ir`.
  4. Call `runPipeline(ir, config.pipeline, runCtx)` → returns `{ ir, issues }` (issues stamped `source: 'transform'` per `packages/core/src/pipeline/runner.ts`).
  5. Run validate-side hygiene checks (`src/commands/validate/checks/*.ts`) over the post-pipeline IR; each check returns `Issue[]` stamped `source: 'validate'`. Initial v1 check set:
     - `slot-without-preferred-components.ts` — slot exists but `preferredComponents.length === 0` → `info` Issue with `figmaUrl` from `Slot.nodeId`.
     - `naming-convention.ts` — component or token name fails the project's naming pattern (configurable; v1 default: PascalCase for components, dot.path for tokens) → `warn` Issue.
     - More checks added in v1.x without breaking the validate command shape.
  6. Aggregate three issue streams into `Issue[]`:
     - (a) `LoggerWithCapture.captured` (source-adapter issues from `ctx.log.warn/error` calls), each wrapped with `source: 'source'` (Phase 4 D4-29 + D4-30 contract).
     - (b) `runPipeline().issues` (already `source: 'transform'`).
     - (c) Validate-side check results (already `source: 'validate'`).
  7. Pre-build `figmaUrl` deep links via `src/commands/validate/figmaUrl.ts` — for each `IssueLocation` with `figmaNodeId`, set `figmaUrl: \`https://www.figma.com/file/\${fileId}/?node-id=\${encodeURIComponent(nodeId)}\`` (per `docs/technical-spec.md:406`).
  8. If `--json`: `process.stdout.write(JSON.stringify({ issues }, null, 2) + '\n')`.
  9. Else (default text): print one issue per line via `printIssue(issue)` — severity prefix (chalk-colored), then message, then `→ <figmaUrl>` if available. Group by source (`source` ▸ `transform` ▸ `validate`) for readability; preserve issue order within group.
  10. Exit code: 0 if zero error-severity issues, exit 6 (IR/transform) if any error-severity issues — `validate`'s job is to report, but per CON-error-handling errors warrant non-zero exit.
- **D7-17:** `LoggerWithCapture` at `src/commands/validate/loggerCapture.ts` is a Logger proxy:
  ```ts
  class LoggerWithCapture implements Logger {
    captured: Array<Omit<Issue, 'source'> & { figmaNodeId?: string }> = []
    constructor(private inner: Logger) {}
    debug(msg: string, meta?: object) { this.inner.debug(msg, meta) }
    info(msg: string, meta?: object) { this.inner.info(msg, meta); this.captured.push(info(msg, meta as IssueLocation)) }
    warn(msg: string, meta?: object) { this.inner.warn(msg, meta); this.captured.push(warn(msg, meta as IssueLocation)) }
    error(msg: string, meta?: object) { this.inner.error(msg, meta); this.captured.push(error(msg, meta as IssueLocation)) }
  }
  ```
  Captures `info`/`warn`/`error` (NOT `debug` — too noisy). The `inner` Logger is `consoleLogger` for the CLI's normal mode; in `--json` mode the inner logger is `silentLogger` (no stdout/stderr from log calls — only the JSON output).
  - Phase 4 D4-29 explicitly noted: "the accumulation channel is added in Phase 7." This wrapper IS that channel — it preserves the existing `ctx.log.warn(message, meta)` call signature in `@designspec/figma` (Phase 4 D4-30) without requiring an interface change to `SourceAdapter`/`SourceContext` (which are semver-committed per ADR-0007).
- **D7-18:** `figmaUrl` builder at `src/commands/validate/figmaUrl.ts`:
  ```ts
  export function buildFigmaUrl(fileId: string, nodeId: string): string {
    return `https://www.figma.com/file/${encodeURIComponent(fileId)}/?node-id=${encodeURIComponent(nodeId)}`
  }
  ```
  Called from `src/commands/validate/index.ts` step 7 (D7-16). The `fileId` is read from `ResolvedConfig.source.opts.fileId` (cast/narrowed since `figmaSource` factory is the source adapter). For non-Figma sources (future; v1 only ships Figma), URLs are skipped — checked via `config.source.name === 'figma'`.

### Partial-failure semantics + exit-code mapping (G5, G7)

- **D7-19:** `pull` runs token + component flows under **independent try/catch** in `src/commands/pull/runEmitters.ts`. Both emitters always run regardless of either failing (per REQ-cli-commands "failure of one does not silently skip the other"). Algorithm:
  ```ts
  const errors: Array<{ emitter: string; error: unknown }> = []
  const results: Array<{ emitter: string; result: EmitResult }> = []
  for (const emitter of selectedEmitters) {
    const ctx: EmitContext = { log: consoleLogger, outDir: resolvedConfig.outDirFor(emitter), dryRun }
    try {
      const result = await emitter.emit(strippedIr, ctx)
      results.push({ emitter: emitter.name, result })
    } catch (err) {
      errors.push({ emitter: emitter.name, error: err })
    }
  }
  return { results, errors }
  ```
  Pipeline failure (`runPipeline` throws) DOES abort `pull` BEFORE either emitter runs — Backlog G5 scopes partial-failure to *emitter* failure, not pipeline failure. Source-adapter failure (`figmaSource().pull()` throws — auth, API, rate-limit) also aborts before pipeline.
- **D7-20:** Exit-code mapper at `src/errors/exitCode.ts` maps caught exceptions + `EmitResult.issues` to CON-error-handling codes per `docs/technical-spec.md:412-421`. Mapping (in priority order; max-priority wins when multiple categories co-occur in one run):
  - Priority 2: `FigmaApiError` with `status === 401 || status === 403` → exit 2 (auth).
  - Priority 3: `FigmaApiError` with other status (or `retryable: false` exhausted) → exit 3 (Figma API).
  - Priority 4: `FigmaApiError` with `retryable: false` after 3 retries (per Phase 4 D4-02) → exit 4 (rate-limit). Distinguished from priority 3 by `err.figmaCode === 'rate-limit-exhausted'` or by checking `err.message.includes('after 3 retries')` — planner picks the exact discriminator field; default to a `kind: 'rate-limit-exhausted'` field on `FigmaApiError` (additive to Phase 4's class).
  - Priority 5: `ZodError` from `validateConfig()` OR `ConfigNotFoundError` OR `ConfigLoadError` from `jiti` failure → exit 5 (config).
  - Priority 6: Pipeline throw from `runPipeline()` propagating per `packages/core/src/pipeline/runner.ts` → exit 6 (IR/transform).
  - Priority 7: `SdConfigMissingError` thrown from `styleDictionaryEmitter().emit()` (per `packages/style-dictionary/src/runner/errors.ts`) OR any `error`-severity entry in any aggregated `EmitResult.issues` (per Phase 6 D6-13 explicit contract) → exit 7 (emitter).
  - Priority 1: Anything else → exit 1 (generic).
  - Mapper signature: `mapToExitCode(errors: Array<{ emitter?: string; error: unknown }>, allIssues: Issue[]): number`. Walks errors via `instanceof` checks (works because synchronized fixed-versioning per Phase 1 D1-04 means single instance of each error class across the workspace), then walks issues for any `error`-severity → 7. Returns the maximum-priority code observed; 0 if none.
  - **Reject** "first-encountered" exit code — when both auth AND emitter fail in one run, user wants to see exit 2 (auth — the upstream blocker) not exit 7 (emitter — a downstream effect).
  - Phase 6 D6-13 explicitly noted: "the CLI's exit-code mapping (Phase 7) treats `EmitResult.issues` containing any `error`-severity entry as exit code 7". This decision honors that contract.

### Change manifest module (G8)

- **D7-21:** Change-manifest writer lives **entirely inside `packages/cli/src/manifest/`**, NOT in `@designspec/core`. The schema TS type is exported from CLI's public-surface barrel (`designspec`) under semver-from-v1 commitment (CON-change-manifest-schema). Rationale:
  - Manifest writing is intrinsically a CLI concern: it aggregates `EmitResult`s from multiple emitters AND reads/writes the previous `last-pull.json` from disk — neither responsibility belongs in `@designspec/core` (which has zero internal deps per ADR-0007 line `docs/technical-spec.md:485`).
  - No v1 use case demands programmatic non-CLI manifest writing. The schema commitment guarantees DOWNSTREAM consumers (AI agents) can rely on the JSON shape; the WRITER code path is a CLI implementation detail.
- **D7-22:** Manifest schema at `src/manifest/schema.ts` matches `docs/technical-spec.md:511-545` verbatim. Re-exported as `ChangeManifest`, `ChangeManifestComponentBuckets`, `ChangeManifestTokenBuckets` from `packages/cli/src/index.ts` (D7-02). Schema ships with a Zod validator at `src/manifest/validate.ts` for round-trip safety (mirrors Phase 2 D2-09 pattern for IR/Config).
- **D7-23:** **Hash strategy**: stable-stringify + SHA-256 + 16-hex-char prefix.
  - **Stable JSON stringifier** at `src/manifest/hash.ts` — recursive ~50-LOC in-package function that walks the input, sorts object keys lexicographically (ASCII), serializes arrays in given order, escapes strings via `JSON.stringify(stringValue)`. Numbers/booleans/null serialized via `JSON.stringify`. Reject `safe-stable-stringify` dep — Phase 4-6 minimal-dep precedent (D4-26, D5-24, D6-26); ~50 LOC is trivial to write and unit-test.
  - **Hash algorithm**: `node:crypto.createHash('sha256').update(stableJsonString).digest('hex').slice(0, 16)` — 16-hex-char (8-byte) prefix is sufficient for collision detection across a single project's components (≤200 components per REQ-non-functional). Reject xxhash — saves ~10ms per run but adds runtime dep.
  - **Hash inputs** (per `docs/backlog.md:430-431` verbatim):
    - **Component hash**: stable-stringify of the `Component` minus `id` (the matching key) and minus `source.nodeId` (which can change when a designer moves the component within the file without altering it semantically). Field key order sorted; arrays NOT reordered (variant value order preserved per Phase 5 D5-10).
    - **Token hash**: stable-stringify of the `TokenVariable` minus `id`. Includes all per-mode values and any alias references.
- **D7-24:** **4-bucket diff** at `src/manifest/diff.ts` (per `docs/backlog.md:425-429` + Backlog G8 acceptance criterion):
  - Identity matched by `Component.id` / `TokenVariable.id` (Phase 4 D4-12 = Figma `key`).
  - **`added`**: id present in current, absent in previous. Value: `name` (string).
  - **`removed`**: id present in previous, absent in current. Value: `name` (string).
  - **`renamed`**: same id, different `name`. Value: `{ from: <previousName>, to: <currentName> }` (object).
  - **`modified`**: same id, same name, content hash differs. Value: `name` (string).
  - **Renamed-AND-modified**: an item with same id but both name and hash differ appears in **`renamed` only** (per Backlog G8 acceptance: "agents are expected to handle the rename plus inspect the diff"). NOT in both buckets.
- **D7-25:** **Stdout summary printer** at `src/manifest/summary.ts` prints a one-screen human-readable summary on stdout per Backlog G8 acceptance (`docs/backlog.md:433`):
  - One section per category (`Components`, `Tokens`).
  - Per category: counts (`+3 added · ~2 modified · ↻ 1 renamed · −1 removed`) followed by the first 5 names per bucket (truncated with `… and N more` if more).
  - Renames rendered as `OldName → NewName`.
  - Issues counted by severity (`12 warnings · 0 errors`) — full Issues list lives in `last-pull.json`.
  - Final line: `Manifest: .designspec/last-pull.json`.
  - Color via `chalk` per D7-26.

### Output formatting + non-TTY degradation (G7)

- **D7-26:** **chalk** + **ora** wiring at `src/formatting/{chalk,spinner}.ts`:
  - `chalk.ts` exports a wrapped `chalk` instance that respects `process.stdout.isTTY` — when non-TTY (CI, piped output), color is auto-disabled (chalk v5's default behavior; explicit `chalk.level = 0` if `!process.stdout.isTTY` to be defensive across environments).
  - `spinner.ts` exports `createSpinner(text)` that wraps `ora` — when `!process.stdout.isTTY`, returns a no-op spinner that prints `text` once on `start()` and emits a one-line completion on `stop()` (no animation). When TTY, returns a real `ora` spinner.
  - Both wrappers are called from command bodies (`pull`, `validate`); never from emitters or normalizers (per Phase 2 D2-13 / D4-30 — `ctx.log` only inside packages other than CLI).
- **D7-27:** **stdout vs stderr discipline**:
  - **stdout**: command output the user wants to consume programmatically — `validate --json` JSON, `pull` summary, manifest summary, `--help` / `--version`.
  - **stderr**: warnings, errors, spinner output, `chalk.yellow`/`chalk.red` messages, `init` skip-warnings.
  - Test assertion: `pull --dry-run > /dev/null` should print only the planned-actions plan (a separate concern from `pull` final summary; in `--dry-run` the summary IS the plan and goes to stdout).
- **D7-28:** Build configuration (`packages/cli/tsup.config.ts`) — keep dual ESM+CJS output for `index.{mjs,cjs}` and the three subpath re-exports (`figma`, `mdx`, `style-dictionary`); ESM-only would break user consumption from CJS contexts (`require('designspec')`). For `cli.ts` (the commander entry), ship dual as well — the bin shim is `.mjs` and imports from `dist/cli.mjs`. The chalk/ora ESM-only consumption inside `cli.ts` is handled by the dual build emitting both forms; in the CJS bundle, tsup will inline chalk/ora as ESM via dynamic `import()` (verify in Wave 0). If CJS bundling proves problematic for ESM-only deps, ship `cli.ts` as ESM-only (acceptable since the bin always uses `.mjs` and the public API barrel handles dual format separately).

### Test fixture strategy + integration tests

- **D7-29:** **Test layout** under `packages/cli/tests/`:
  - `tests/fixtures/configs/` — TS `designspec.config.ts` files for loader tests (valid, invalid, missing-source, missing-emitter, etc.).
  - `tests/fixtures/figma-responses/` — minimal Figma API response JSONs (for fakeFigmaSource — copy a small subset from `packages/figma/tests/fixtures/`).
  - `tests/fixtures/expected-manifests/` — committed `.designspec/last-pull.json` text files for snapshot diffing across runs (mirrors Phase 5 D5-20 "expected text fixtures" pattern).
  - `tests/helpers/`:
    - `silentLogger.ts` — copy from `packages/figma/tests/helpers/silentLogger.ts:14-30` per Phase 4/5/6 per-package-copy precedent.
    - `fakeFigmaSource.ts` — factory returning `SourceAdapter` that returns a hand-built `Ir` from a fixture; lets CLI integration tests run end-to-end without HTTP. Signature: `createFakeFigmaSource(fixtureName: string): SourceAdapter`.
    - `tmpProject.ts` — creates an `os.tmpdir()` directory, writes a fixture `designspec.config.ts` referencing the fake source + real `mdxEmitter`/`styleDictionaryEmitter`, returns the temp directory path; cleanup helper for `afterEach`.
    - `runCli.ts` — invokes the CLI's `main(argv)` directly (NOT via `child_process.spawn` — keeps tests fast and gives clean stack traces). Captures stdout/stderr.
  - `tests/config-loader/` — `load.test.ts`, `resolve.test.ts`, `errors.test.ts`.
  - `tests/commands/init/` — `init.test.ts`, `serializeCjs.test.ts`, `templates.test.ts`.
  - `tests/commands/pull/` — `pull.test.ts`, `dryrun.test.ts`, `subcommands.test.ts` (`pull tokens` / `pull components`), `partial-failure.test.ts`.
  - `tests/commands/validate/` — `validate.test.ts`, `loggerCapture.test.ts`, `figmaUrl.test.ts`, `checks.test.ts`.
  - `tests/manifest/` — `hash.test.ts` (deterministic, sorted-key stringify), `diff.test.ts` (4-bucket logic, renamed-and-modified bucket assignment), `write.test.ts` (atomic write, cross-platform paths).
  - `tests/errors/exitCode.test.ts` — covers all 7 priorities + 0 + max-priority-wins-when-multiple.
  - `tests/integration/` — ROADMAP success criteria as named test files:
    - `e2e-happy-path.test.ts` (criterion #1) — `init` then `pull` produces ≥3 MDX files + non-empty SD source.
    - `e2e-determinism.test.ts` (criterion #2) — `pull` twice with no Figma changes → byte-identical outputs.
    - `e2e-localized-diff.test.ts` (criterion #3) — modify one component → `last-pull.json.components.modified` lists exactly that one (matched by id).
    - `e2e-removal-flow.test.ts` (criterion #4) — delete one component → MDX file removed + listed under `components.removed`.
    - `e2e-validate.test.ts` (criterion #5) — broken Figma fixture → structured report with `figmaUrl` deep links; `--json` matches `Issue[]` exactly.
    - `e2e-partial-failure.test.ts` (criterion #6) — one emitter throws → other still produces output + exit code reflects the failure.
  - `tests/public-surface.test.ts` — D7-30.
- **D7-30:** Add `packages/cli/tests/public-surface.test.ts` mirroring Phase 2/3/4/5/6 pattern. Asserts:
  - Runtime exports: exactly `['defineConfig', 'transforms']` (re-exported from `@designspec/core`).
  - Type-only exports cover `Config`, `ResolvedConfig`, `ChangeManifest`, `ChangeManifestComponentBuckets`, `ChangeManifestTokenBuckets`.
  - Subpath imports work: `import { figmaSource } from 'designspec/figma'` resolves; same for `/mdx` and `/style-dictionary`.
  - Placeholder constant `__designspec_cli_placeholder` is gone.

### Changeset + version bump

- **D7-31:** ONE bundled changeset at end of phase. Bump type: **`minor`** (additive surface — first real CLI commands shipped). Under fixed-versioning (Phase 1 D1-14 + ADR-0007), all five packages bump to `0.6.0` even though only `designspec` (CLI) actually changed. Synchronized release. Narrative: one paragraph summarizing "Phase 7: CLI integration — `init` (scaffolds 3 files with per-file overwrite refusal), `pull` (orchestrates source + pipeline + emitters with partial-failure semantics + `--dry-run`), `validate` (structured report with `figmaUrl` deep links + `--json`), change manifest (4-bucket id-based diff + sha256 hash) at `.designspec/last-pull.json`, output formatting via chalk + ora with non-TTY degradation, exit codes per CON-error-handling."

### Folded Todos

None — `gsd-sdk query todo.match-phase 7` returned `todo_count: 0`.

### Claude's Discretion

- **Exact `commander` v13 API patterns** (D7-11): the planner verifies `program.command('pull').command('tokens')` works as expected for nested subcommand `--help` output and option inheritance. Default: nested-subcommand pattern; planner may switch to a flat command list if commander v13 nested subcommands have ergonomic issues.
- **Exact `jiti` v2 invocation shape** (D7-09): default `await jiti(import.meta.url).import(absolutePath)` — planner verifies behavior against the user's `designspec.config.ts` importing from `'designspec'` (the CLI's own published package). May need `jiti({ alias: { designspec: '@designspec/core' } })` or similar plumbing if the user's config can't resolve the CLI package; default trust standard node_modules resolution.
- **Whether `pull` aborts on pipeline failure or continues to emitters with the partially-transformed IR** (D7-19): default abort on pipeline failure (Backlog G5 scopes partial-failure to emitters). Planner may revisit if an integration test surfaces a need for more nuanced behavior.
- **Exact wording of error messages for ConfigNotFoundError, ConfigLoadError, ConfigValidationError** (D7-09): planner picks. Default sketches:
  - `"No designspec.config.{ts,js,mjs,cjs} found in <cwd> or any parent directory. Run \`designspec init\` to create one."`
  - `"Failed to load <configPath>: <jitiError.message>"`
  - `"Invalid config at <configPath>: <zodError.format()>"`.
- **Exact format of the `pull` summary line** (D7-25): planner picks. Default: one section per emitter (`MDX: 5 written, 1 removed, 0 issues`), then one section per change-manifest category, then total wall-clock duration.
- **Whether `--dry-run` for `init`** is supported (D7-15): default NO — `init` is intentionally simple and "would-write" preview is satisfied by the default refusal-to-overwrite behavior. Planner may add if discoverability suffers.
- **Exact `serializeCjs` indent style** (D7-14): default 2-space indent, trailing comma, double-quote strings (matches the project's antfu ESLint preferences for `.cjs` files). Planner verifies.
- **Whether `LoggerWithCapture` captures `info`-severity messages or only `warn`/`error`** (D7-17): default capture all three (`info`/`warn`/`error`); planner may filter to `warn`/`error` only if `info` proves too noisy in validate output.
- **Whether `validate` returns exit 0 when there are zero error-severity issues OR exit 0 only when there are zero issues at all** (D7-16 step 10): default exit 0 if zero error-severity (warns are non-blocking). Planner picks the exact discriminator.
- **Whether `figmaUrl` is built for tokens** (D7-18): tokens don't have `nodeId` in current IR; default skip URLs for token-scoped issues. Planner may add `tokenId → nodeId` lookup if Phase 4 surfaces such a mapping.
- **Hash-prefix length** (D7-23): default 16 hex chars; planner may extend to 32 (full sha256) if collision concerns surface during testing.
- **Whether `init` writes `.designspec/.gitignore` to ignore everything except `last-pull.json`** (D7-21 — `.designspec/` directory commit policy): docs say users commit it. Default NO — leave the user to manage `.gitignore`. Planner may add if it materially improves UX.
- **Exact CSS for the chalk color palette** (D7-26): default chalk's standard semantic colors (`chalk.red` for errors, `chalk.yellow` for warnings, `chalk.cyan` for info, `chalk.dim` for paths). Planner picks.
- **Whether `ora` is loaded lazily** (D7-26): default eager import (cleaner stack traces); planner may switch to dynamic `import()` if cold-start regression on non-TTY runs is measurable.
- **Whether the bin shim catches synchronous throws** (D7-13): default catch all (sync + async via `.catch()`); planner may simplify if commander handles all sync errors internally.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `docs/technical-spec.md` — **Architecture diagram (lines ~50-95)**, **IR shape (lines 92-182)**, **Issue / IssueLocation contract (lines 391-410)**, **CLI Surface (lines 371-389)**, **Error Handling exit codes (lines 412-421)**, **Project Structure / `packages/cli/src/` layout (lines 462-470)**, **Inter-package dependencies (lines 478-485)**, **Configuration File / `defineConfig` example (lines 326-369)**, **Change Manifest schema (lines 502-547)**, **Resolved Technical Question #4 — direct write, no atomic swap (line 556)**, **Resolved Technical Question #5 — `Slot.nodeId` for `validate` deep-links (line 557)**.
- `docs/backlog.md` — **Epic G (lines 357-436)**: G1 (package wiring + re-exports), G2 (config loader), G3 (CLI entry + arg parsing), G4 (`init`), G5 (`pull`), G6 (`validate`), G7 (output formatting + exit codes), G8 (change manifest).
- `docs/adr/0001-style-dictionary-for-tokens.md` — Confirms `init` scaffolds `style-dictionary.config.cjs`; no in-package runtime fallback (Phase 6 D6-13/D6-14 throws on missing config; CLI maps to exit 7).
- `docs/adr/0003-one-way-sync.md` — One-way sync; `pull` overwrites generated portions unconditionally.
- `docs/adr/0004-functional-pipeline.md` — Pipeline is `Transform[]`; transforms pure synchronous; `runPipeline` orchestrates.
- `docs/adr/0005-typescript-config.md` — TypeScript-only config in v1; loaded with `jiti`/`tsx`/Bun-native; **D7-08 picks `jiti` v2**.
- `docs/adr/0006-license-mit.md` — Project is MIT; commander/jiti/chalk/ora all MIT (compatible).
- `docs/adr/0007-multi-package-architecture.md` — `designspec` (CLI) lists all four `@designspec/*` packages under `dependencies` and re-exports their public APIs under subpath exports; synchronized fixed-versioning means Phase 7's bundled changeset bumps all five packages to `0.6.0`.
- `docs/examples/designspec.config.ts` — User-facing config import shape that the CLI's `init` template literal AND subpath re-exports must satisfy verbatim. Imports: `defineConfig, transforms` from `'designspec'`; `figmaSource` from `'designspec/figma'`; `mdxEmitter` from `'designspec/mdx'`; `styleDictionaryEmitter` from `'designspec/style-dictionary'`.
- `docs/prd.md` — **Resolved Decision #6** (PRD §Resolved Decisions): "Identity matching across runs uses stable Figma keys (`Component.id`, `TokenVariable.id`) — not `name`. Renames detected as `{ from, to }`, not remove+add" — D7-24 4-bucket diff implements this.
- `.planning/PROJECT.md` — Constraints (lines 70-84) for tech-stack lockings (Node ≥22, MIT license); `<decisions>` block for the seven LOCKED ADR decisions; **D-07 (line 104)** locks TypeScript-only config + `defineConfig` re-exported from `designspec`.
- `.planning/REQUIREMENTS.md` — REQ-cli-commands (full requirement, line 31), REQ-error-messages (line 32), REQ-validate-hygiene (line 33), REQ-change-manifest (line 34), REQ-non-functional (cross-cutting), REQ-constraints (cross-cutting).
- `.planning/ROADMAP.md` — Phase 7 entry (lines 131-142) for the goal statement and six success criteria; depends on Phases 4 + 5 + 6.
- `.planning/phases/01-repo-scaffolding/01-CONTEXT.md` — D1-04 (`workspace:*`), D1-05 (`verbatimModuleSyntax: true`, `noUncheckedIndexedAccess`), D1-08 (root vitest `projects`), D1-11/D1-12 (package.json shape + types-first exports), D1-13 (CLI bin + subpath re-exports already wired by Phase 1), D1-14 (fixed-versioning Changesets).
- `.planning/phases/02-core-ir-interfaces/02-CONTEXT.md` — D2-08 (split-form barrels under `verbatimModuleSyntax`), D2-09 (Zod-backed `validateConfig`), D2-13 (no `console.*` in non-CLI packages — CLI is the EXCEPTION; CLI MAY use chalk/console output), D2-15 (Config vs ResolvedConfig invariant — Phase 7 owns the resolution), D2-21 (flat top-level exports), D2-25/D2-26 (test layout + TS-IR-fixture conventions).
- `.planning/phases/03-pipeline-built-in-transforms/03-CONTEXT.md` — D3-27 (Issue construction via `warn`/`error`/`info` helpers), D3-28 (no console in transforms — same applies to validate hygiene checks; only CLI orchestration may use chalk), D3-33 (one-bundled-changeset-per-phase precedent), D3-21 (`groupVariantsHelper` re-exported from core for Figma normalizer; CLI doesn't touch it).
- `.planning/phases/04-figma-source-adapter/04-CONTEXT.md` — D4-12 (`Component.id`/`TokenVariable.id` are Figma `key` — Phase 7 D7-24 identity matching), D4-21 (`figmaSource(opts)` factory contract; `opts.token ?? process.env.FIGMA_TOKEN`; never written to disk), **D4-29** (Issue source-tag wrapping; `ctx.log.warn(message, meta)` for source-adapter issues — Phase 7 D7-17's `LoggerWithCapture` is the accumulation channel deferred from Phase 4), D4-30 (no `console.*` in `@designspec/figma`; CLI substitutes a chalk-formatted Logger), D4-22 (per-package public-surface drift test pattern — D7-30 mirrors), D4-31 (one bundled minor changeset bumping all five packages).
- `.planning/phases/05-mdx-emitter/05-CONTEXT.md` — **D5-15** (`EmitContext.outDir` documented absolute — Phase 7's loader resolves), D5-13 (cleanup discriminator — `designspec.schemaVersion` frontmatter marker; user-parked `.mdx` left untouched; CLI's `pull` honors), D5-16 (`mdxEmitter` reads `outDir` from `EmitContext.outDir`, not factory options — Phase 7 CLI passes via `EmitContext`), D5-17/D5-18 (Issue conventions; no `console.*` in mdx package), D5-23 (public-surface drift test mandatory), D5-28 (one bundled minor changeset).
- `.planning/phases/06-style-dictionary-emitter/06-CONTEXT.md` — **D6-13** (CLI exit-code mapping treats `EmitResult.issues` containing any `error`-severity entry as exit code 7 — Phase 7 D7-20 honors), **D6-14** (`SdConfigMissingError` THROWS out of `emit()`; CLI catches and maps to exit 7), D6-16 (`defaultSdConfig` is `Array<Config>`; Phase 7's `serializeCjs(defaultSdConfig)` → `module.exports = [...]`), D6-17 (`styleDictionaryEmitter(opts)` factory; `opts.sdConfig` REQUIRED; `opts.sourceDir?` falls back to `EmitContext.outDir`), D6-25 (public-surface drift test — D7-30 mirrors), D6-30 (one bundled minor changeset 0.4.0 → 0.5.0; Phase 7 follows 0.5.0 → 0.6.0).
- **Source files Phase 7 imports from**:
  - `packages/core/src/index.ts` — public surface; `defineConfig`, `transforms`, `runPipeline`, `validateConfig`, `validateIr`, `consoleLogger`, `warn`/`error`/`info`.
  - `packages/core/src/config/types.ts` — `Config`, `ResolvedConfig`.
  - `packages/core/src/interfaces/{adapter,emitter,issue,logger}.ts` — `SourceAdapter`, `SourceContext`, `Emitter`, `EmitContext`, `EmitResult`, `Issue`, `IssueLocation`, `Logger`.
  - `packages/core/src/pipeline/runner.ts` — `runPipeline` signature.
  - `packages/figma/src/index.ts` — `figmaSource`, `inferTokens`, `FigmaSourceOptions`.
  - `packages/figma/src/client/errors.ts:24-39` — `FigmaApiError` class (CLI's exit-code mapper does `instanceof` check).
  - `packages/mdx/src/index.ts` — `mdxEmitter`, `MdxEmitterOptions`.
  - `packages/style-dictionary/src/index.ts` — `styleDictionaryEmitter`, `defaultSdConfig`, `SdEmitterOptions`.
  - `packages/style-dictionary/src/runner/errors.ts` — `SdConfigMissingError` class (CLI's exit-code mapper does `instanceof` check).
- **External references** (verified 2026-05-10):
  - `https://www.npmjs.com/package/commander` — commander v13.x (latest 2026), MIT.
  - `https://www.npmjs.com/package/jiti` — jiti v2.x (latest 2026), MIT, zero-config TS+ESM+CJS in-process.
  - `https://www.npmjs.com/package/chalk` — chalk v5.x (latest 2026), MIT, ESM-only since v5.
  - `https://www.npmjs.com/package/ora` — ora v8.x (latest 2026), MIT, ESM-only since v8.
  - `https://commander.js.org/` — commander API docs; `program.command('pull').command('tokens')` nested subcommand pattern.
  - `https://github.com/unjs/jiti` — jiti v2 README; `jiti(import.meta.url).import(path)` is the recommended ESM API.
- `.planning/intel/SYNTHESIS.md`, `.planning/intel/decisions.md`, `.planning/intel/constraints.md` — Pre-roadmap synthesis cross-references.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

Phases 1 + 2 + 3 + 4 + 5 + 6 shipped most of what Phase 7 consumes:

- **`SourceAdapter` + `SourceContext`** (`packages/core/src/interfaces/adapter.ts`): committed under semver from v1. `SourceAdapter = { name: string; pull: (ctx: SourceContext) => Promise<Ir> }`. `SourceContext = { log: Logger; cacheDir? }`. CLI passes a `LoggerWithCapture`-wrapped Logger for `validate` (D7-17), bare `consoleLogger` for `pull`.
- **`Emitter` + `EmitContext` + `EmitResult`** (`packages/core/src/interfaces/emitter.ts`): committed under semver from v1. `Emitter = { name: string; emit: (ir: Ir, ctx: EmitContext) => Promise<EmitResult> }`. `EmitContext = { log: Logger; outDir: string; dryRun: boolean }`. `EmitResult = { written: string[]; removed: string[]; issues: Issue[] }`. `outDir` is documented absolute — Phase 7's loader (D7-09 step 5) is the resolution point. `mdxEmitter` reads `outDir` from `ctx` (Phase 5 D5-16); `styleDictionaryEmitter` reads `sourceDir` from `opts` with fallback to `ctx.outDir` (Phase 6 D6-17).
- **`Config` + `ResolvedConfig`** (`packages/core/src/config/types.ts`): `Config` = user-written shape (relative paths allowed in `outDir`); `ResolvedConfig` = post-resolution (absolute paths). Phase 2 D2-15 invariant locked. Phase 7's loader resolves.
- **`defineConfig`** (`packages/core/src/config/defineConfig.ts`): identity helper for type inference per ADR-0005. Re-exported from CLI (D7-02 + D-07 LOCKED).
- **`runPipeline(ir, transforms, ctx) => { ir, issues }`** (`packages/core/src/pipeline/runner.ts`): synchronous; stamps `source: 'transform'` on issues; throws on transform error → CLI maps to exit 6.
- **`validateConfig` + `validateIr`** (`packages/core/src/config/schemas.ts`, `packages/core/src/ir/schemas.ts`): Zod-backed; throw `ZodError` on failure → CLI maps to exit 5.
- **`Issue` + `IssueLocation` + `warn`/`error`/`info` helpers** (`packages/core/src/interfaces/issue.ts`): `Issue.source` enum is `'source' | 'transform' | 'emitter' | 'validate'` — D7-16 step 6 stamps validate-side checks with `'validate'`.
- **`Logger` + `consoleLogger`** (`packages/core/src/interfaces/logger.ts`): synchronous; `debug`/`info`/`warn`/`error`. D7-17 `LoggerWithCapture` wraps for validate.
- **`figmaSource(opts)` + `FigmaApiError` + `inferTokens`** (`packages/figma/src/{source,client/errors,transforms/inferTokens}.ts`): Phase 4 D4-21 + D4-05 + D4-10. CLI's exit-code mapper does `instanceof FigmaApiError` check (D7-20). `figmaSource` reads token from `opts.token ?? process.env.FIGMA_TOKEN` (Phase 4 D4-21 + REQ-constraints).
- **`mdxEmitter(opts)` + `MdxEmitterOptions`** (`packages/mdx/src/{emitter,index}.ts`): Phase 5 D5-16. Empty options shape in v1; reads `outDir` from `EmitContext.outDir`. Discriminator-based cleanup (D5-13) means user-parked `.mdx` files survive.
- **`styleDictionaryEmitter(opts)` + `defaultSdConfig` + `SdConfigMissingError` + `SdEmitterOptions`** (`packages/style-dictionary/src/{emitter,defaultSdConfig,runner/errors,index}.ts`): Phase 6 D6-17 + D6-16 + D6-14. `opts.sdConfig` required (the absolute path the CLI resolves from user config). `defaultSdConfig` is `Array<Config>` per Phase 6 D6-16. `SdConfigMissingError` thrown from `emit()` on missing config — CLI catches + exit 7.
- **`packages/cli/` scaffolding** (Phase 1):
  - `package.json` — declares all four `@designspec/*: workspace:*`, `engines.node: ">=22"`, `sideEffects: false`, `type: "module"`, types-first exports for four subpaths (`.`, `./figma`, `./mdx`, `./style-dictionary`), `bin: { designspec: './bin/designspec.mjs' }`. Phase 7 adds `commander`, `jiti`, `chalk`, `ora` to `dependencies`; adds `scripts.test`.
  - `bin/designspec.mjs` — placeholder prints "designspec v0.0.0 — not yet implemented". Phase 7 replaces with the thin shim (D7-13).
  - `tsup.config.ts` — already wired with 4 entries (`index/figma/mdx/style-dictionary`) ESM+CJS dual + post-build `.d.mts/.d.cts` rename script. Phase 7 adds `cli` entry (or co-locates the commander wiring inside `index.ts` — planner picks; default add `cli` as a 5th entry so the bin shim's import path is unambiguous).
  - `vitest.config.ts` — defines the `cli` test project. Phase 7 inherits unchanged.
  - `src/index.ts` — placeholder export + `export *` from figma/mdx/style-dictionary. Phase 7 deletes the placeholder, ships the real public-surface barrel re-exporting `defineConfig`, `transforms`, `Config`, `ResolvedConfig` from `@designspec/core` (D7-02). The `export *` re-exports of figma/mdx/style-dictionary stay in the **subpath** entry files (`src/figma.ts`, `src/mdx.ts`, `src/style-dictionary.ts`), NOT in `src/index.ts`.
  - `src/figma.ts`, `src/mdx.ts`, `src/style-dictionary.ts` — one-line `export *` from each `@designspec/*` package (subpath re-exports per ADR-0007 / G1). Phase 7 keeps these as-is.
  - `tests/smoke.test.ts` — placeholder smoke. Phase 7 replaces with a real public-surface drift test (D7-30) and shaped tests under `tests/{config-loader,commands,manifest,errors,integration}/`.

### Established Patterns

These Phase 1+2+3+4+5+6 patterns constrain Phase 7:

- **`verbatimModuleSyntax: true`** (D1-05): every type-only import uses `import type`; runtime uses `.js`. Cross-package imports use bare package name.
- **Split-form barrels** (D2-08, D4-07, D5-02, D6-02): when a barrel exports both types and runtime values, two separate `export type { ... }` + `export { ... }` lines.
- **Flat top-level exports, no namespacing** (D2-21 / D2-06 / D4-07 / D5-02 / D6-02): Phase 7's `src/index.ts` exports `defineConfig`, `transforms` flat; type-only `Config`, `ResolvedConfig`, `ChangeManifest`. No `cli.commands` namespace or similar nesting.
- **CLI is the only package allowed to use `console.*` and chalk** (D2-13, D4-30, D5-18, D6-15): non-CLI packages route ALL output through `ctx.log` (the `Logger` from `EmitContext`/`SourceContext`). Phase 7's CLI substitutes a chalk-formatted Logger for `consoleLogger` and is the integration point for `chalk`/`ora`.
- **Tests live under `packages/<pkg>/tests/<concept>/`** (D1-08, D2-25, D4 layout, D5-21, D6-22): Phase 7 adds `tests/{config-loader,commands,manifest,errors,formatting,helpers,fixtures,integration}/`.
- **TS fixtures for IR; committed text fixtures for emitted artifacts** (D2-26 / D4-25 / D5-19/D5-20 / D6-21/D6-22): Phase 7 follows — TS `designspec.config.ts` fixtures; committed `.designspec/last-pull.json` text fixtures for snapshot diffing.
- **One bundled changeset per phase, minor bump** (D2-28, D3-33, D4-31, D5-28, D6-30 precedent): Phase 7 follows; `0.5.0` → `0.6.0` across all five packages.
- **Public-surface drift test per package** (D2-21 / D4-22 / D5-23 / D6-25 pattern): Phase 7 adds `packages/cli/tests/public-surface.test.ts` (D7-30).
- **Per-package test helpers via copy** (D4 / D5 / D6 precedent): `silentLogger` lives in each package's `tests/helpers/` — no shared test-helpers package.
- **Typed error classes for hard failures** (`packages/figma/src/client/errors.ts:24-39` + `packages/style-dictionary/src/runner/errors.ts:20-32`): Phase 7's exit-code mapper inspects via `instanceof`. The CLI may add its own error classes (`ConfigNotFoundError`, `ConfigLoadError`, `ConfigValidationError`) following the same pattern.

### Integration Points

- **Phase 4 (`@designspec/figma`)** — Phase 7 imports `figmaSource()` factory + `FigmaApiError` class. Source-adapter issues currently route through `ctx.log.warn(meta)` only (Phase 4 D4-29 deferred structured accumulation to Phase 7). D7-17 `LoggerWithCapture` IS that channel.
- **Phase 5 (`@designspec/mdx`)** — Phase 7 imports `mdxEmitter()` factory. Discriminator-based cleanup (Phase 5 D5-13) means user-parked `.mdx` files in `outDir` survive. `EmitResult.removed` flows into change manifest's `components.removed` bucket (D7-24).
- **Phase 6 (`@designspec/style-dictionary`)** — Phase 7 imports `styleDictionaryEmitter()` factory + `defaultSdConfig` (for `init`'s `serializeCjs`) + `SdConfigMissingError` (for exit-code mapper). `EmitResult.removed` flows into change manifest's `tokens.removed` bucket. `defaultSdConfig` is `Array<Config>` (Phase 6 D6-16 — `serializeCjs` walks the array structure).
- **Phase 8 (Documentation & worked example)** — Phase 7's `init` writes `AGENT.md` with starter content; Phase 8's worked example (`examples/basic/`) iterates on the wording. Phase 8 also documents the change-manifest schema reference for AI agents (the schema TS type is exported from CLI per D7-22).
- **`packages/core/tests/public-surface.test.ts`** — Phase 7 does NOT modify this file. Phase 7's own drift test lives at `packages/cli/tests/public-surface.test.ts` (D7-30).
- **No live-test contract in Phase 7** — the Figma adapter's live test (Phase 4 D4-24 at `packages/figma/tests/live/figma-source.live.test.ts`) covers the live API behavior. Phase 7's integration tests use the `fakeFigmaSource` helper (D7-29) — no live API calls. `pnpm test` runs all CLI tests; `pnpm test:live` is unchanged from Phase 4.
- **CI matrix** (D1-19 — `windows-latest`, `ubuntu-latest`, `macos-latest` × Node 22 + 24): Phase 7's tests MUST work on Windows. Use `node:path.join` (cross-platform), `os.tmpdir()` for temp dirs, `fs.mkdtempSync`, `fs.access` (cross-platform). The `init` command writes to `process.cwd()` — tests use a temp directory + `process.chdir()` (with afterEach restoration).
- **Subpath re-export wiring** (Phase 1 D1-13 + tsup config) — Phase 7 keeps the four subpath entries (`./`, `./figma`, `./mdx`, `./style-dictionary`); `package.json.exports` already wired by Phase 1.
</code_context>

<specifics>
## Specific Ideas

- **Pin `commander: ^13.1.0`, `jiti: ^2.6.0`, `chalk: ^5.6.0`, `ora: ^8.2.0`** (D7-04). All MIT. Caret-minor for jiti and ora because both are still maturing; chalk v5 is stable; commander v13 is current. Determinism + integration tests (D7-29) catch any minor-release drift.
- **`jiti` v2 chosen over `tsx` and Bun-native** (D7-08). In-process loading saves ~50-200ms cold start vs subprocess `tsx`; supports TS+ESM+CJS in one package; native Node 22 ESM compatible. Bun-native rejected because it limits the CLI to Bun users (REQ-non-functional/portability mandates Node-first).
- **`commander` v13 with literal subcommand syntax** (D7-11, D7-12). `program.command('pull').command('tokens')` for `pull tokens` — real subcommands, not `--scope` flag. Filtering by `Emitter.name` (`'mdx'` vs `'style-dictionary'` — Phase 5 D5-16 + Phase 6 D6-17 documented stable strings).
- **Change-manifest writer lives entirely in `packages/cli/src/manifest/`** (D7-21). Schema TS type re-exported from CLI public surface under semver-from-v1 (CON-change-manifest-schema). Hash via Node's built-in `node:crypto.createHash('sha256')` truncated to 16 hex chars (8 bytes) — sufficient for collision detection at v1 scale (≤200 components per REQ-non-functional). Stable JSON via in-package recursive sorted-key stringifier (~50 LOC, no `safe-stable-stringify` dep — matches Phase 4-6 minimal-dep precedent).
- **Identity matching uses `Component.id` / `TokenVariable.id` (Figma `key`)** (D7-24). Phase 4 D4-12 confirmed: `id` field in IR holds Figma's cross-file-stable `key`. Renames detected via id-match (`renamed` bucket); same-id-and-name with different content hash → `modified` bucket. Renamed-and-modified appears in `renamed` only (per Backlog G8 acceptance).
- **`init` writes 3 files independently with `--force` override** (D7-15). Per Backlog G4:390 verbatim: "refuses to overwrite each of the three files independently (warns, leaves the existing file alone, continues with the rest of `init`, exits non-zero if any was skipped)." Three files: `designspec.config.ts` (TS template literal), `style-dictionary.config.cjs` (custom `serializeCjs(defaultSdConfig)` walks `Array<Config>` literal-typed structure), `AGENT.md` (embedded TS string constant).
- **`serializeCjs` handles function values via `fn.toString()`** (D7-14). `defaultSdConfig`'s `filter: (token) => token.filePath.endsWith('Light.json')` (Phase 6 D6-16) is a JS function — `JSON.stringify` cannot serialize it. The custom serializer round-trips functions as their `toString()` form, valid JS literal in `.cjs` source.
- **`LoggerWithCapture` proxies `consoleLogger` (or `silentLogger` in `--json` mode)** (D7-17). Records `info`/`warn`/`error` calls into `Issue[]` while still forwarding to inner logger. Phase 4 D4-29 explicitly deferred this accumulation channel to Phase 7. No interface change to `SourceAdapter`/`SourceContext` (which are semver-committed per ADR-0007).
- **CLI-local `figmaUrl` builder** (D7-18). URL construction lives in CLI (single point of presentation logic), NOT in `@designspec/figma`. Format per `docs/technical-spec.md:406`: `https://www.figma.com/file/<fileId>/?node-id=<encoded-nodeId>`. `fileId` from `ResolvedConfig.source.opts.fileId`; `nodeId` from `IssueLocation.figmaNodeId` populated by `Slot.nodeId` (slot-scoped) or `Component.source.nodeId` (component-scoped).
- **Independent try/catch per emitter + max-priority exit-code mapping** (D7-19, D7-20). Both emitters always run (REQ-cli-commands partial-failure). Exit code = max-priority code observed when multiple categories co-occur (priority: 2 > 3 > 4 > 5 > 6 > 7 > 1). Pipeline failure aborts before emitters (Backlog G5 scopes partial-failure to *emitter* failure only).
- **chalk + ora wrappers degrade in non-TTY** (D7-26). `chalk` auto-disables color when `!process.stdout.isTTY`; `ora` returns no-op spinner that prints text once on `start()` and emits one-line completion on `stop()`.
- **stdout vs stderr discipline** (D7-27). stdout: programmatic output (`validate --json`, `pull` summary, `--help`/`--version`). stderr: warnings, errors, spinner output, `init` skip-warnings.
- **CLI tests use `fakeFigmaSource` helper, NOT live API calls** (D7-29). End-to-end CLI tests run hermetically against fixture configs that wire `fakeFigmaSource(fixtureName)` instead of `figmaSource({ fileId, token })`. Phase 4's live test covers actual API behavior.
- **Cross-platform tests** (D7-29). Use `node:path.join`, `os.tmpdir()`, `fs.mkdtempSync`, `fs.access`. CI matrix includes `windows-latest`. Tests that change working directory (`init`, `pull` writing to project root) restore via `afterEach`.
- **Bundled minor changeset bumps all five packages 0.5.0 → 0.6.0** (D7-31). Synchronized fixed-versioning per ADR-0007 + Phase 1 D1-14. Narrative summarizes Phase 7 deliverables.
</specifics>

<deferred>
## Deferred Ideas

- **`tsx`-based config loader** — rejected (D7-08). Subprocess hop slows cold starts; complicates test setup. Reconsider only if jiti v2 surfaces TS source-map quality issues.
- **Bun-native config loading** — rejected (D7-08). Limits CLI to Bun users; violates REQ-non-functional/portability (Node-first).
- **Node 22 `--experimental-strip-types`** — deferred (D7-08). Still warns to stderr; flag may be unstable across patch versions. Future ADR if/when stable.
- **Flag-based `pull` scope (`--scope=tokens|components`)** — rejected (D7-12). Diverges from locked CLI surface in technical-spec. Subcommand syntax matches verbatim.
- **Aborting on first emitter failure** — rejected (D7-19). Violates REQ-cli-commands partial-failure verbatim.
- **First-encountered exit code instead of max-priority** — rejected (D7-20). When auth AND emitter fail in one run, user wants exit 2 (auth — upstream blocker) not exit 7.
- **`safe-stable-stringify` dep for stable JSON** — rejected (D7-23). ~50 LOC in-package recursive function suffices; matches Phase 4-6 minimal-dep precedent.
- **xxhash for content hashing** — rejected (D7-23). Saves ~10ms per run but adds runtime dep; SHA-256 in `node:crypto` is built-in.
- **Manifest writer in `@designspec/core`** — rejected (D7-21). No v1 use case demands programmatic non-CLI manifest writing. Schema commitment guarantees DOWNSTREAM consumers can rely on JSON shape; WRITER is CLI implementation detail.
- **`JSON.stringify` for `style-dictionary.config.cjs`** — rejected (D7-14). Loses unquoted keys, no `module.exports` wrapper, cannot serialize function values (Phase 6 D6-16's `filter` callbacks are functions).
- **Abort entire `init` on first existing file** — rejected (D7-15). Backlog G4:390 explicitly mandates "continue with the rest of `init`".
- **`--dry-run` for `init`** — deferred (D7-15 Claude's Discretion). Default refusal-to-overwrite is the preview; `--dry-run` adds little value here.
- **`prettier` formatting for serialized `.cjs` output** — rejected (D7-14 Claude's Discretion). Adds dep for cosmetic improvement; in-package serializer's output is reviewable without external formatting.
- **`AGENT.md` as a separate template file under `packages/cli/templates/`** — rejected (D7-14 Claude's Discretion). `tsup` doesn't have first-class asset copy; embedding as TS string is one less moving part.
- **Adding `report` field to `SourceContext`** — rejected (D7-17 Alternative A). Public-API change to a semver-committed interface (ADR-0007). `LoggerWithCapture` proxy is backwards-compatible.
- **Skipping source-adapter issues in validate output** — rejected (D7-16 Alternative B). ROADMAP success criterion #5 says validate "produces a structured report listing each issue"; users want visibility into alias-misses and slot-drops.
- **URL construction in `@designspec/figma`** — rejected (D7-18). Couples package to URL conventions (which may evolve); CLI-local builder is the single point of presentation logic.
- **`--watch` mode** — V2-watch-mode in REQUIREMENTS.md.
- **Additional CLI commands beyond `init`/`pull`/`validate`** — out of scope. REQ-cli-commands lists exactly these. Future commands (`migrate`, `diff`, `clean`) are v2 candidates.
- **JSON / YAML config formats** — ADR-0005 LOCKED TypeScript-only in v1.
- **Plugin system / lifecycle hooks** — ADR-0004 LOCKED no plugins in v1.
- **`apply` command** (direct agent integration) — V2-agent-apply-command in REQUIREMENTS.md.
- **Two-way sync (code → Figma)** — ADR-0003 LOCKED rejected; design is the source of truth.
- **Multi-file Figma projects** — V2-multi-file-projects in REQUIREMENTS.md; v1 single-file only.
- **Atomic write-and-swap** for emit output — V2-atomic-write-swap; v1 writes directly per technical-spec Resolved Q#4.
- **Drift detection** for locally-edited generated content — V2-drift-detection in REQUIREMENTS.md.
- **Per-atomic-plan changesets** — rejected per Phase 2 D2-28 / Phase 3 D3-33 / Phase 4 D4-31 / Phase 5 D5-28 / Phase 6 D6-30 precedent; one bundled changeset at end of phase.
- **Frontmatter schema-version migration tooling** for change manifest — out of scope. v1 schema is `schemaVersion: 1`; future versioning is a future ADR's problem.
- **Hosted UI / web dashboard / Figma plugin** — vision-level out of scope.
- **CLI shipped as ESM-only** (drop CJS subpath build) — deferred (D7-28). Default keep dual ESM+CJS (matches the rest of the monorepo); planner verifies tsup handles ESM-only chalk/ora in CJS bundle and may switch to ESM-only for `cli.ts` only if needed.

### Reviewed Todos (not folded)

None — `gsd-sdk query todo.match-phase 7` returned `todo_count: 0`.
</deferred>
