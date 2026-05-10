# Phase 7: CLI integration - Research

**Researched:** 2026-05-10
**Domain:** CLI orchestration (commander v14 + jiti v2 + chalk v5 + ora v9), TS config loading, partial-failure semantics, change-manifest schema, structured-issue reporting, deterministic end-to-end pull
**Confidence:** HIGH (all npm versions verified live; commander/jiti/ora API verified against docs; integration points re-verified against shipped Phase 4/5/6 source)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

All 31 decisions D7-01 through D7-31 from `07-CONTEXT.md` are locked. The binding ones for research scope:

- **D7-01:** Internal layout `packages/cli/src/{cli.ts, config-loader/, commands/{init,pull,validate}/, manifest/, formatting/, errors/, index.ts, figma.ts, mdx.ts, style-dictionary.ts}` plus `bin/designspec.mjs` shim.
- **D7-02:** `src/index.ts` re-exports `defineConfig`, `transforms` (runtime) + `Config`, `ResolvedConfig` (types) from `@designspec/core`; plus CLI's own `ChangeManifest` / `ChangeManifestComponentBuckets` / `ChangeManifestTokenBuckets` type-only exports.
- **D7-03:** 8 atomic plans (Wave 0 / Wave 1 TDD × 3 / Wave 2 TDD × 3 / Wave 3 finalization).
- **D7-04:** Four new runtime deps: `commander ^13.1.0`, `jiti ^2.6.0`, `chalk ^5.6.0`, `ora ^8.2.0`. **Research updates:** see "State of the Art" — `commander@^14.0.3`, `jiti@^2.7.0`, `chalk@^5.6.2`, `ora@^9.4.0` are the current latests; engines.node `>=22` already covers their requirements.
- **D7-08:** `jiti` v2 chosen over `tsx` and Bun-native (in-process; supports TS+ESM+CJS uniformly).
- **D7-09:** Loader algorithm — walk-up resolution looking for `designspec.config.{ts,js,mjs,cjs}`; absolute-path resolution against config file; return `{ config: ResolvedConfig, configPath, configDir }`.
- **D7-11/12:** `commander` literal subcommand syntax (`program.command('pull').command('tokens')`); filtering by `Emitter.name` (`'mdx'` / `'style-dictionary'`).
- **D7-14/15:** `init` writes 3 files independently with per-file `fs.access` check; `--force` override; `JSON.stringify` rejected for SD config; custom `serializeCjs(defaultSdConfig)`.
- **D7-16/17:** `validate` aggregates 3 issue streams (source via `LoggerWithCapture` proxy / transform via `runPipeline().issues` / validate via in-package checks); `--json` emits `{ issues: Issue[] }`; default text printer prefixes severity, suffixes `figmaUrl`.
- **D7-19/20:** Per-emitter independent try/catch; max-priority exit-code mapper (priority 2 > 3 > 4 > 5 > 6 > 7 > 1).
- **D7-21:** Change-manifest writer lives entirely in `packages/cli/src/manifest/`; schema TS type re-exported from CLI public surface under semver-from-v1.
- **D7-23:** Stable JSON-stringify (~50 LOC in-package) + `node:crypto` SHA-256 + 16-hex-char prefix; identity matched by `Component.id` / `TokenVariable.id`.
- **D7-24:** 4-bucket diff (`added`/`removed`/`renamed`/`modified`); renamed-and-modified appears in `renamed` only.
- **D7-26/27:** chalk + ora wrappers degrade in non-TTY; stdout for programmatic output, stderr for warnings/errors/spinners.
- **D7-29:** Test layout `tests/{config-loader, commands, manifest, errors, formatting, helpers, fixtures, integration}/`; `runCli.ts` invokes `main(argv)` directly via `program.exitOverride()` — NOT via `child_process.spawn`.
- **D7-31:** One bundled `minor` changeset bumping all five packages `0.5.0 → 0.6.0` under fixed-versioning.

### Claude's Discretion (planner-owned, research-informed)

- **Exact `commander` v14 API patterns** (D7-11): nested `program.command('pull').command('tokens')` works in v14 unchanged. `--config` declared with `.option('-c, --config <path>')` on the **root program**, then read via `program.opts().config` from each command handler. Inheritance is automatic at creation time.
- **Exact `jiti` v2 invocation** (D7-09): `createJiti(import.meta.url).import(absolutePath)`. The `import.meta.url` baseUrl tells jiti where to start module resolution — using the CLI bundle's URL means `import 'designspec'` from the user's `designspec.config.ts` resolves through the CLI's own `node_modules` (where `designspec` lives because the user installed `designspec` and the CLI's `dist/cli.mjs` is what's executing). No `alias` config needed for the standard case.
- **Wording of error messages** (D7-09): planner picks; defaults below.
- **Whether `--dry-run` for `init`** (D7-15): default NO (refusal-to-overwrite IS the preview).
- **Whether `LoggerWithCapture` captures `info`-severity** (D7-17): default YES; planner may filter to `warn`/`error` if `info` is too noisy.
- **`validate` exit code policy** (D7-16 step 10): default exit 0 if zero error-severity issues; warns are non-blocking.
- **Hash-prefix length** (D7-23): default 16 hex chars.
- **`init` writing `.designspec/.gitignore`**: default NO.

### Deferred Ideas (OUT OF SCOPE)

- `tsx`-based loader (rejected — D7-08).
- Bun-native loader (rejected — D7-08).
- Node 22 `--experimental-strip-types` (deferred until stable — D7-08).
- Flag-based `pull` scope `--scope=tokens|components` (rejected — D7-12).
- Aborting on first emitter failure (rejected — D7-19).
- First-encountered exit code over max-priority (rejected — D7-20).
- `safe-stable-stringify` dep (rejected — D7-23 minimal-dep precedent).
- `xxhash` runtime dep (rejected — D7-23).
- Manifest writer in `@designspec/core` (rejected — D7-21).
- `JSON.stringify` for `style-dictionary.config.cjs` (rejected — cannot serialize functions).
- Abort-on-first-existing in `init` (rejected — Backlog G4 mandates "continue").
- `--watch` mode (V2-watch-mode).
- Additional CLI commands beyond `init`/`pull`/`validate` (out of scope; v2 candidates).
- JSON / YAML config formats (ADR-0005 LOCKED).
- Plugin system / lifecycle hooks (ADR-0004 LOCKED).
- `apply` command (V2-agent-apply-command).
- Two-way sync (ADR-0003 LOCKED rejected).
- Multi-file Figma projects (V2-multi-file-projects).
- Atomic write-and-swap (V2-atomic-write-swap).
- Drift detection on locally-edited generated content (V2-drift-detection).
- Per-atomic-plan changesets (precedent: one bundled changeset per phase).
- Hosted UI / web dashboard / Figma plugin (vision-level out of scope).
- Schema-version migration tooling for change manifest (out of scope; v1 schema is `schemaVersion: 1`).
- `peerDependencies` for any of commander/jiti/chalk/ora (CLI bundles them).
- Independent versioning (ADR-0007 fixed-versioning until end of v1.x).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| **REQ-cli-commands** | Provide `init`, `pull`, `pull tokens`, `pull components`, `validate`. `pull*` accept `--dry-run`. `init` scaffolds 3 files independently; refuses to overwrite. `pull` runs both flows under partial-failure semantics. `validate` writes nothing; reports `Issue[]` text or `--json`. | commander v14 verified for nested subcommands (D7-11); `Emitter.name` filtering verified against shipped Phase 5 (`'mdx'`) + Phase 6 (`'style-dictionary'`). `figmaSource().pull(ctx)` verified at `packages/figma/src/source.ts:42-73` (single-call, throws on failure). `mdxEmitter.emit(ir, ctx)` and `styleDictionaryEmitter.emit(ir, ctx)` verified against `EmitContext.dryRun` semantics — both honor `dryRun: true` cleanly. |
| **REQ-error-messages** | Categorized exit codes (auth=2, Figma API=3, rate-limit=4, config=5, IR/transform=6, emitter=7, generic=1). 429 backoff already shipped in Phase 4 (`packages/figma/src/client/retry.ts`). | Exit-code categorization verified against `packages/figma/src/client/errors.ts:24-39` (`FigmaApiError.status` discriminator) + `packages/style-dictionary/src/runner/errors.ts:20-32` (`SdConfigMissingError`). `validateConfig` from core throws plain `Error` (NOT `ZodError` — see Pitfall 5), so the mapper must catch `Error` whose `.message.startsWith('Invalid Config:')`. Phase 4's retry helper already throws `FigmaApiError({ status: 429, retryable: false, figmaMessage: 'rate limit exhausted after 3 retries' })` — the mapper discriminates rate-limit-after-retries (priority 4) from generic 429 (priority 3) via `figmaMessage.includes('rate limit exhausted')`. |
| **REQ-validate-hygiene** | Issues conform to `Issue` shape. Slot-level issues populate `figmaNodeId` from `Slot.nodeId`; component-level from `Component.source.nodeId`. Pre-built `figmaUrl` deep links. | `Issue` shape verified at `packages/core/src/interfaces/issue.ts:8-15`. `IssueLocation.figmaNodeId` and `figmaUrl` fields already in the type. `Slot.nodeId` carried by Phase 4 (per technical-spec Resolved Q#5). `figmaUrl` builder is CLI-local (D7-18) per `docs/technical-spec.md:406`. |
| **REQ-change-manifest** | After every successful `pull`, write `.designspec/last-pull.json` per `docs/technical-spec.md:511-545`. Identity by `Component.id` / `TokenVariable.id` (Figma `key` per Phase 4 D4-12). 4 buckets per category. Issues array preserves `source` field. Schema committed under semver-from-v1. | Schema verified verbatim at `docs/technical-spec.md:511-545`. `Component.id` semantics confirmed: Phase 4 D4-12 set `IR.Component.id = Figma.key` (cross-file-stable). `TokenVariable.id` likewise. Stable hash via `node:crypto.createHash('sha256').update(stableStringify(value)).digest('hex').slice(0, 16)` — Node 22 built-in, zero new deps. Stable stringify implemented in-package per Phase 4-6 minimal-dep precedent. |
</phase_requirements>

---

## Summary

Phase 7 ships the `designspec` CLI binary — the orchestration layer that wires `figmaSource()` (Phase 4) + user pipeline (Phase 3 `runPipeline`) + `mdxEmitter()` (Phase 5) + `styleDictionaryEmitter()` (Phase 6) into the user-facing `init`, `pull` (with `--dry-run`, partial-failure, change manifest), and `validate` (with `--json`) commands. This is where v1 acceptance criteria 1–4 and 6 become observable end-to-end.

The implementation surface is decided through D7-01..D7-31 in CONTEXT.md. Research **verifies** the technical claims in CONTEXT.md against (a) live npm registry data, (b) the actual code surfaces of Phase 4/5/6 packages already shipped at `packages/{figma,mdx,style-dictionary}/src/`, (c) commander v14 / jiti v2 / chalk v5 / ora v9 documentation, and (d) the canonical error/issue/manifest schemas in `docs/technical-spec.md`.

Three integration realities discovered during research that bind the planner:

1. **`validateConfig` throws plain `Error`, NOT `ZodError`** (verified at `packages/core/src/config/validate.ts:26-31`). The exit-code mapper at `src/errors/exitCode.ts` (D7-20) cannot use `instanceof ZodError` for config validation — it must catch `Error` and discriminate via `message.startsWith('Invalid Config:')` OR via the dedicated CLI-local `ConfigValidationError` wrapper class. Recommend wrapping `validateConfig`'s throw in a CLI-local `ConfigValidationError` class for clean `instanceof` discrimination.

2. **Phase 4's `FigmaApiError` already encodes the rate-limit-after-retries case** as `figmaMessage: 'rate limit exhausted after 3 retries'` (verified at `packages/figma/src/client/retry.ts:87-91`). The mapper (D7-20) discriminates priority 4 (rate-limit-after-retries) from priority 3 (other Figma API errors) via the message substring OR via `status === 429 && retryable === false`. CONTEXT.md D7-20 notes a "default to a `kind: 'rate-limit-exhausted'` field on `FigmaApiError`" — research recommends NOT modifying Phase 4's typed error (semver-committed surface; additive but unnecessary). The substring discriminator works today; planner picks.

3. **`commander@14.0.3` and `ora@9.4.0` are the current latests** (verified `npm view` 2026-05-10). Both require Node 20+; the CLI engines.node already locks `>=22`. CONTEXT.md D7-04 pinned older versions (`commander ^13.1.0`, `ora ^8.2.0`); research recommends bumping to `^14` and `^9` respectively unless the planner has a specific reason to stay on v13/v8. Both bumps are pure Node-version requirements (no API changes affect the documented usage).

**Primary recommendation:** Execute the 8 atomic plans per D7-03 in strict wave order (Wave 0 deps → Wave 1 config-loader/cli/validate/init in parallel-friendly TDD → Wave 2 pull/exit-codes/manifest in TDD → Wave 3 public surface + e2e + changeset). Use `program.exitOverride()` everywhere a test invokes `main(argv)` directly so commander throws `CommanderError` instead of calling `process.exit()`. Use `createJiti(import.meta.url).import(absolutePath)` (jiti v2 recommended API) for the config loader. Implement the change-manifest stable JSON-stringify as ~50 LOC in `src/manifest/hash.ts` per D7-23 — no `safe-stable-stringify` dep.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| CLI argv parsing + subcommand dispatch | Library (`commander@^14`) | CLI (`src/cli.ts`) | commander owns the parser; CLI wires command handlers + `exitOverride` for testability. |
| TS config loading from disk | Library (`jiti@^2`) | CLI (`src/config-loader/load.ts`) | jiti.import() runs in-process; CLI walks up directory tree + builds `ConfigNotFoundError`. |
| Config Zod validation | Library (`@designspec/core` `validateConfig`) | CLI (catches plain `Error`, wraps in `ConfigValidationError`) | core owns Zod schema; CLI translates throws into typed CLI errors for the exit-code mapper. |
| Path resolution (config-relative → absolute) | CLI (`src/config-loader/resolve.ts`) | `node:path` | Phase 2 D2-15 invariant: `ResolvedConfig` has absolute paths. CLI satisfies. |
| Source-adapter invocation | Library (`@designspec/figma` `figmaSource()`) | CLI (passes `SourceContext`) | CLI builds `SourceContext = { log: LoggerWithCapture | consoleLogger }` and awaits `pull(ctx)`. |
| Pipeline execution | Library (`@designspec/core` `runPipeline`) | CLI (passes `TransformContext` partial) | core's runner stamps `source: 'transform'` on Issues; CLI receives `{ ir, issues }`. |
| Per-emitter dispatch with try/catch | CLI (`src/commands/pull/runEmitters.ts`) | — | Owns partial-failure semantics; aggregates `EmitResult[]` + `errors[]`. |
| Issue collection across source/transform/emitter/validate | CLI (`src/commands/{validate,pull}/index.ts`) | `LoggerWithCapture` proxy + emitter `EmitResult.issues` | Multiple sources merged in CLI; each issue retains its `source` field. |
| `figmaUrl` deep-link construction | CLI (`src/commands/validate/figmaUrl.ts`) | — | Per D7-18 — single point of presentation logic; CLI-local. |
| Stable hash + 4-bucket diff | CLI (`src/manifest/{hash,diff}.ts`) | `node:crypto` (built-in) | Identity matching per `Component.id`; pure functions; no third-party dep. |
| Change-manifest write | CLI (`src/manifest/write.ts`) | `node:fs/promises` | Writes `.designspec/last-pull.json`; creates dir if absent. |
| Init template emit (`designspec.config.ts`, `style-dictionary.config.cjs`, `AGENT.md`) | CLI (`src/commands/init/`) | `node:fs/promises` (`fs.access`, `fs.writeFile`) | Per-file overwrite check + `--force`; `serializeCjs(defaultSdConfig)` for the `.cjs` content. |
| Color formatting | Library (`chalk@^5`) | CLI (`src/formatting/chalk.ts`) | chalk auto-disables in non-TTY; CLI wraps for explicit `level=0` defense. |
| Spinner | Library (`ora@^9`) | CLI (`src/formatting/spinner.ts`) | ora returns no-op spinner shape in non-TTY; CLI wraps to print `text` once on `start()`. |
| Exit-code mapping | CLI (`src/errors/exitCode.ts`) | `instanceof` checks | Max-priority logic; reads typed errors from `FigmaApiError`, `SdConfigMissingError`, `ConfigValidationError`, `ConfigNotFoundError`, generic; aggregates `EmitResult.issues` for severity escalation. |

---

## Standard Stack

### Core (4 new runtime deps)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `commander` | `^14.0.3` (latest 2026-05-10) | CLI argument parser + subcommand wiring + `--help` / `--version` | MIT. Commander is the canonical mature, low-magic CLI parser called out by `docs/technical-spec.md:373`. Nested subcommand pattern (`program.command('pull').command('tokens')`) works in v14 unchanged from v13. `program.exitOverride()` is the standard test-mode entry point (no `process.exit` calls). Engines.node >=20 — already covered. [VERIFIED: `npm view commander version` → 14.0.3 (2026-05-10); commander.js docs/README — nested subcommands + exitOverride] |
| `jiti` | `^2.7.0` (latest 2026-05-10) | TS / ESM / CJS in-process module loader for `designspec.config.ts` | MIT. Per ADR-0005's three candidates (`jiti`, `tsx`, Bun-native), jiti is in-process (no subprocess fork — faster cold start than `tsx`); supports `.ts/.js/.mjs/.cjs` uniformly. Recommended API: `createJiti(import.meta.url).import(absolutePath)`. [VERIFIED: `npm view jiti version` → 2.7.0 (2026-05-10); github.com/unjs/jiti README] |
| `chalk` | `^5.6.2` (latest 2026-05-10) | ANSI color formatting (semantic palette: red/yellow/cyan/dim) | MIT. ESM-only since v5. Auto-disables when `!process.stdout.isTTY`. Called out at `docs/technical-spec.md:373`. [VERIFIED: `npm view chalk version` → 5.6.2 (2026-05-10)] |
| `ora` | `^9.4.0` (latest 2026-05-10) | Terminal spinner (`pull`, `validate` long-running operations) | MIT. ESM-only since v8. Engines.node >=20 (v9.0). Called out at `docs/technical-spec.md:373`. [VERIFIED: `npm view ora version` → 9.4.0 (2026-05-10); ora release notes for v9 (Node 20 requirement)] |

### Supporting (built-in / workspace / test)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@designspec/core` | `workspace:*` | `defineConfig`, `transforms`, `runPipeline`, `validateConfig`, `Config`, `ResolvedConfig`, `Issue`, `Logger`, `consoleLogger`, `warn`/`error`/`info`, `Emitter`, `SourceAdapter`, `EmitContext`, `EmitResult` | All CLI orchestration — these are the contracts the CLI implements/composes against. [VERIFIED: codebase] |
| `@designspec/figma` | `workspace:*` | `figmaSource()` factory + `FigmaApiError` (typed-error class) + `inferTokens` | `figmaSource()` is consumed by user `designspec.config.ts`; `FigmaApiError` is consumed by exit-code mapper via `instanceof`. [VERIFIED: codebase] |
| `@designspec/mdx` | `workspace:*` | `mdxEmitter()` factory + `MdxEmitterOptions` | Consumed by user config; `mdxEmitter().name === 'mdx'` (verified). [VERIFIED: codebase `packages/mdx/src/emitter.ts:81-82`] |
| `@designspec/style-dictionary` | `workspace:*` | `styleDictionaryEmitter()` + `defaultSdConfig` (Array<Config>) + `SdConfigMissingError` (typed-error class) + `SdEmitterOptions` | `defaultSdConfig` is consumed by `init`'s `serializeCjs`; `SdConfigMissingError` by exit-code mapper. `styleDictionaryEmitter().name === 'style-dictionary'`. [VERIFIED: codebase] |
| `node:crypto` | built-in | `createHash('sha256')` for change-manifest content hashing | `node:crypto.createHash('sha256').update(stableJsonString).digest('hex').slice(0, 16)` per D7-23. [VERIFIED: Node 22 built-in] |
| `node:fs/promises` | built-in | `access`, `mkdir`, `readFile`, `writeFile` for init / manifest write / config existence checks | All CLI file ops. Cross-platform. [VERIFIED: Node 22 built-in] |
| `node:path` | built-in | `resolve`, `join`, `dirname`, `isAbsolute` for cross-platform path handling | All path math; works on Windows + POSIX. [VERIFIED: Node 22 built-in] |
| `node:os` | built-in | `os.tmpdir()` for tests | Test-side temp project directories. [VERIFIED: Node 22 built-in] |
| `node:process` | built-in | `process.cwd()`, `process.argv`, `process.exit()`, `process.stdout/.stderr.isTTY`, `process.env` | argv source + cwd source; exit only at the bin shim's catch-all + commander's `exitOverride` exit translator. [VERIFIED: Node 22 built-in] |
| `vitest` | workspace (root) | Test runner | Already configured at `packages/cli/vitest.config.ts`. [VERIFIED: codebase] |
| `silentLogger` (per-package copy) | — | `Logger` proxy that captures calls in tests | Copy from `packages/figma/tests/helpers/silentLogger.ts:14-30` per Phase 4/5/6 precedent. [VERIFIED: codebase] |

### Alternatives Considered (all rejected — decisions locked in CONTEXT.md)

| Instead of | Could Use | Rejection Reason |
|------------|-----------|-----------------|
| `commander@^14` | `commander@^13` (CONTEXT D7-04 pin) | v14 is current latest; only breaking change vs v13 is Node 20+ requirement (already covered by engines.node `>=22`). Sticking with v13 ships intentionally-stale dep. **Recommend: bump to ^14 unless the planner finds a v14-specific regression.** |
| `commander@^14` | `yargs` | yargs is heavier; commander is the locked choice per technical-spec.md:373. [LOCKED: technical-spec] |
| `commander@^14` | `cac` / `clipanion` / `meow` | Niche; commander has the largest ecosystem and matches the locked surface. [LOCKED: technical-spec] |
| `jiti@^2` | `tsx` | Subprocess hop adds ~50-200ms cold start; complicates test setup; no shared cache with vitest. [LOCKED: D7-08] |
| `jiti@^2` | Bun-native `import` | Limits CLI to Bun users. Violates REQ-non-functional/portability (Node-first). [LOCKED: D7-08] |
| `jiti@^2` | Node 22 `--experimental-strip-types` | Still emits stderr warning in 22.x; flag may be unstable across patch versions. [LOCKED: D7-08; deferred] |
| `jiti@^2` | `@swc-node/register` | Heavier; SWC dependency tree is large; `jiti` is purpose-built for config loading. |
| `chalk@^5` | `picocolors` (smaller, faster) | technical-spec.md:373 says `chalk`. picocolors lacks chalk's nested API; the plan-checker won't have a reason to object. [LOCKED: technical-spec] |
| `ora@^9` | `cli-spinners` (just frames, no animation) | Lower-level; ora is the locked choice. [LOCKED: technical-spec] |
| `ora@^9` | `ora@^8` (CONTEXT D7-04 pin) | v9.0 only breaking change is Node 20 requirement (already covered). **Recommend: bump to ^9.** |
| In-package stable JSON-stringify | `safe-stable-stringify` | ~50 LOC of recursive code; matches Phase 4-6 minimal-dep precedent. [LOCKED: D7-23] |
| `node:crypto` SHA-256 | `xxhash-wasm` (faster) | Saves ~10ms per run; adds runtime dep + WASM artifact. [LOCKED: D7-23] |
| Manifest writer in `@designspec/core` | — | No v1 use case; aggregating multi-emitter `EmitResult` + reading previous manifest from disk are CLI concerns. [LOCKED: D7-21] |
| `JSON.stringify` for SD config | Custom `serializeCjs` | `JSON.stringify` cannot serialize function values; `.cjs` users edit `filter` callbacks. [LOCKED: D7-14] |
| `child_process.spawn` for tests | Direct `main(argv)` invocation w/ `program.exitOverride()` | Spawn is slow, gives noisy stack traces, complicates stdout/stderr capture. [LOCKED: D7-29] |

**Installation (4 new deps, all to `packages/cli/package.json` `dependencies`):**

```bash
pnpm --filter designspec add 'commander@^14.0.3' 'jiti@^2.7.0' 'chalk@^5.6.2' 'ora@^9.4.0'
```

**Version verification (live `npm view` 2026-05-10):**

| Package | Latest | Engines.node | License | Notes |
|---------|--------|--------------|---------|-------|
| `commander` | 14.0.3 | `>=20` | MIT | v14 breaking changes vs v13: Node 20+ requirement; stricter option flag validation; excess command-args throw. None impact documented usage. |
| `jiti` | 2.7.0 | (no explicit) | MIT | `createJiti(baseUrl).import(path)` is the v2 idiomatic API. ESM-from-CJS interop supported via async import. |
| `chalk` | 5.6.2 | `>=12` | MIT | ESM-only since v5. Auto-disables in non-TTY (chalk's default `supportsColor` detection). |
| `ora` | 9.4.0 | `>=20` | MIT | ESM-only since v8. v9.0 is Node 20 requirement; no API change vs v8. |

`engines.node: ">=22"` (current root setting) covers all four.

---

## Architecture Patterns

### System Architecture Diagram

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  bin/designspec.mjs  (#!/usr/bin/env node — thin shim)                       │
│                                                                              │
│   import { main } from '../dist/cli.mjs'                                     │
│   main(process.argv).catch(err => { stderr; process.exit(1) })               │
└─────────────────────────────────────┬────────────────────────────────────────┘
                                      │ (process.argv)
                                      ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│  src/cli.ts  main(argv): Promise<number>  (commander wiring + exitOverride)  │
│                                                                              │
│   program                                                                    │
│     .name('designspec').version('…')                                         │
│     .option('-c, --config <path>')          ← root option                    │
│     .exitOverride()                          ← throw CommanderError          │
│     .command('init')   .option('--force')                                    │
│     .command('validate').option('--json')                                    │
│     .command('pull')   .option('--dry-run')                                  │
│       .command('tokens')    .option('--dry-run')                             │
│       .command('components').option('--dry-run')                             │
│   await program.parseAsync(argv)                                             │
└────────────┬───────────────────────────────────┬───────────────┬─────────────┘
             │                                   │               │
             ▼                                   ▼               ▼
   ┌─────────────────────┐          ┌────────────────────┐   ┌─────────────┐
   │ commands/init/      │          │ commands/pull/     │   │ commands/   │
   │   - serializeCjs    │          │   - runEmitters    │   │   validate/ │
   │   - 3 templates     │          │   - filterEmitters │   │   - checks/ │
   │   - per-file fs.    │          │ commands/pull      │   │   - logger  │
   │     access check    │          │   ↓                │   │     Capture │
   └─────────────────────┘          │                    │   │   - figma   │
                                    │ load config        │   │     Url     │
                                    │   ↓                │   └─────────────┘
                                    │ source.pull(ctx)   │
                                    │   ↓                │
                                    │ runPipeline(...)   │
                                    │   ↓                │
                                    │ for emitter in     │
                                    │   selected:        │
                                    │   try { emit }     │
                                    │   catch { errors+ }│
                                    │   ↓                │
                                    │ manifest/diff      │
                                    │   ↓                │
                                    │ manifest/write     │
                                    │   ↓                │
                                    │ summary printer    │
                                    └────────────────────┘
                                              │
                                              ▼ (on failure → errors[])
                                    ┌────────────────────┐
                                    │ errors/exitCode.ts │
                                    │   classify by      │
                                    │   instanceof +     │
                                    │   max-priority     │
                                    │   → return code    │
                                    └─────────┬──────────┘
                                              │
                                              ▼
                                    process exits with code
                                    (0 / 2 / 3 / 4 / 5 / 6 / 7 / 1)


  config-loader/                         manifest/                 formatting/
   ├── load.ts (jiti walk-up)             ├── schema.ts             ├── chalk.ts
   ├── resolve.ts (paths→abs)             ├── hash.ts (sha256+strg) │  (TTY guard)
   └── errors.ts                          ├── diff.ts (4-bucket)    └── spinner.ts
       ConfigNotFoundError                ├── write.ts (fs.write)       (TTY guard)
       ConfigLoadError                    └── summary.ts (stdout)
       ConfigValidationError
```

The diagram traces the primary use case (`designspec pull`) from `process.argv` arrival at the bin shim through commander dispatch to the `pull` command body, source/pipeline/emitter composition, manifest write, summary print, and exit-code resolution. `init` and `validate` branch off commander and consume only a subset of the modules (init: templates + serializeCjs; validate: source + pipeline + checks + figmaUrl + JSON formatter — but no emitters and no manifest).

### Recommended Project Structure

```
packages/cli/
├── bin/
│   └── designspec.mjs              # thin shim (D7-13)
├── src/
│   ├── cli.ts                       # commander wiring + main(argv) (D7-09)
│   ├── config-loader/
│   │   ├── load.ts                  # jiti walk-up + import (D7-09)
│   │   ├── resolve.ts               # path resolution → ResolvedConfig (D7-09 step 5)
│   │   └── errors.ts                # ConfigNotFoundError, ConfigLoadError, ConfigValidationError (D7-08)
│   ├── commands/
│   │   ├── init/
│   │   │   ├── index.ts             # init body — per-file fs.access + --force (D7-15)
│   │   │   ├── serializeCjs.ts      # JS-tree → module.exports = … with fn.toString() support (D7-14)
│   │   │   └── templates/
│   │   │       ├── designspec.config.ts.template.ts  # exported string constant
│   │   │       └── agent.md.template.ts              # exported string constant
│   │   ├── pull/
│   │   │   ├── index.ts             # orchestration body + --dry-run (D7-19)
│   │   │   ├── runEmitters.ts       # per-emitter try/catch (D7-19)
│   │   │   └── filterEmitters.ts    # by Emitter.name (D7-12)
│   │   └── validate/
│   │       ├── index.ts             # validate body + --json (D7-16)
│   │       ├── checks/              # in-package hygiene checks (source: 'validate')
│   │       │   ├── slot-without-preferred-components.ts
│   │       │   └── naming-convention.ts
│   │       ├── loggerCapture.ts     # LoggerWithCapture proxy (D7-17)
│   │       └── figmaUrl.ts          # https://www.figma.com/file/<id>/?node-id=<encoded> (D7-18)
│   ├── manifest/
│   │   ├── schema.ts                # ChangeManifest TS type (re-exported from public surface)
│   │   ├── hash.ts                  # ~50 LOC stable stringify + sha256 + .slice(0,16) (D7-23)
│   │   ├── diff.ts                  # 4-bucket diff (added/removed/renamed/modified) (D7-24)
│   │   ├── write.ts                 # fs.writeFile .designspec/last-pull.json
│   │   └── summary.ts               # one-screen stdout summary (D7-25)
│   ├── formatting/
│   │   ├── chalk.ts                 # wrapped chalk; level=0 if !isTTY (D7-26)
│   │   └── spinner.ts               # ora wrapper; no-op in non-TTY (D7-26)
│   ├── errors/
│   │   ├── exitCode.ts              # max-priority mapper (D7-20)
│   │   └── classify.ts              # instanceof helpers
│   ├── index.ts                     # PUBLIC SURFACE BARREL (D7-02)
│   ├── figma.ts                     # subpath: export * from '@designspec/figma' (Phase 1 D1-13)
│   ├── mdx.ts                       # subpath: export * from '@designspec/mdx' (Phase 1 D1-13)
│   └── style-dictionary.ts          # subpath: export * from '@designspec/style-dictionary' (Phase 1 D1-13)
└── tests/
    ├── helpers/
    │   ├── silentLogger.ts          # copy from packages/figma/tests/helpers/silentLogger.ts:14-30
    │   ├── fakeFigmaSource.ts       # createFakeFigmaSource(fixtureName): SourceAdapter
    │   ├── tmpProject.ts            # mkdtempSync + cleanup + chdir-restore
    │   └── runCli.ts                # invokes main(argv) directly via exitOverride; captures stdout/stderr
    ├── fixtures/
    │   ├── configs/                 # *.config.ts files for loader tests
    │   ├── figma-responses/         # minimal IR JSONs for fakeFigmaSource
    │   └── expected-manifests/      # committed last-pull.json text fixtures
    ├── config-loader/
    │   ├── load.test.ts
    │   ├── resolve.test.ts
    │   └── errors.test.ts
    ├── commands/
    │   ├── init/
    │   │   ├── init.test.ts
    │   │   ├── serializeCjs.test.ts
    │   │   └── templates.test.ts
    │   ├── pull/
    │   │   ├── pull.test.ts
    │   │   ├── dryrun.test.ts
    │   │   ├── subcommands.test.ts
    │   │   └── partial-failure.test.ts
    │   └── validate/
    │       ├── validate.test.ts
    │       ├── loggerCapture.test.ts
    │       ├── figmaUrl.test.ts
    │       └── checks.test.ts
    ├── manifest/
    │   ├── hash.test.ts
    │   ├── diff.test.ts
    │   └── write.test.ts
    ├── errors/
    │   └── exitCode.test.ts
    ├── integration/
    │   ├── e2e-happy-path.test.ts          # ROADMAP success criterion #1
    │   ├── e2e-determinism.test.ts          # #2
    │   ├── e2e-localized-diff.test.ts       # #3
    │   ├── e2e-removal-flow.test.ts         # #4
    │   ├── e2e-validate.test.ts             # #5
    │   └── e2e-partial-failure.test.ts      # #6
    └── public-surface.test.ts        # drift test (D7-30)
```

### Pattern 1: Bin shim → main(argv) entry point with exitOverride

**What:** A two-file separation between the OS-level entry (`bin/designspec.mjs`) and the testable `main(argv)` function (`src/cli.ts`).

**When to use:** Every Node CLI that wants integration tests without `child_process.spawn`. This is the standard mature pattern (commander docs explicitly recommend `exitOverride()` for testability).

**Example:**

```js
// bin/designspec.mjs
#!/usr/bin/env node
import { main } from '../dist/cli.mjs'

main(process.argv).catch((err) => {
  process.stderr.write(`${err.stack ?? err.message ?? String(err)}\n`)
  process.exit(1)
})
```

```ts
// src/cli.ts (sketch)
// Source: commander v14 README — exitOverride section
import { Command, CommanderError } from 'commander'
import { mapToExitCode } from './errors/exitCode.js'

export async function main(argv: string[]): Promise<number> {
  const program = new Command()
  program
    .name('designspec')
    .version('0.6.0')
    .option('-c, --config <path>', 'path to designspec.config.ts')
    .exitOverride()  // throws CommanderError on --help / --version / parse error

  // commands declared here…

  try {
    await program.parseAsync(argv)
    return 0
  }
  catch (err) {
    if (err instanceof CommanderError) {
      // commander's own exit codes for help (0), version (0), parse errors (1)
      return err.exitCode
    }
    // Error from a command body — route through the mapper
    return mapToExitCode([{ error: err }], /* allIssues */ [])
  }
}
```

**Test usage:**

```ts
// tests/helpers/runCli.ts
import { main } from '../../src/cli.js'
export async function runCli(argv: string[]): Promise<{ exitCode: number, stdout: string, stderr: string }> {
  // ...capture process.stdout / process.stderr write calls during main()
  const exitCode = await main(['node', 'designspec', ...argv])
  return { exitCode, stdout: capturedStdout, stderr: capturedStderr }
}
```

### Pattern 2: jiti v2 config loader with directory walk-up

**What:** Walk up from `process.cwd()` looking for `designspec.config.{ts,js,mjs,cjs}`; load via jiti's in-process import.

**When to use:** Any TS-config-loading CLI on Node 22+ where config can live anywhere up the directory tree from where the user invoked the command (matches Vite, Vitest, Astro behavior).

**Example:**

```ts
// src/config-loader/load.ts (sketch)
// Source: jiti v2 README — createJiti API
import type { Config } from '@designspec/core'
import { existsSync } from 'node:fs'
import * as path from 'node:path'
import * as process from 'node:process'
import { createJiti } from 'jiti'
import { validateConfig } from '@designspec/core'
import { ConfigNotFoundError, ConfigLoadError, ConfigValidationError } from './errors.js'

const FILENAMES = ['designspec.config.ts', 'designspec.config.js', 'designspec.config.mjs', 'designspec.config.cjs']

export async function findConfig(startDir: string, override?: string): Promise<string> {
  if (override) {
    const abs = path.resolve(process.cwd(), override)
    if (!existsSync(abs)) throw new ConfigNotFoundError(abs)
    return abs
  }
  let dir = path.resolve(startDir)
  while (true) {
    for (const name of FILENAMES) {
      const abs = path.join(dir, name)
      if (existsSync(abs)) return abs
    }
    const parent = path.dirname(dir)
    if (parent === dir || existsSync(path.join(dir, '.git'))) {
      throw new ConfigNotFoundError(dir)
    }
    dir = parent
  }
}

export async function loadConfig(override?: string): Promise<{ config: Config, configPath: string, configDir: string }> {
  const configPath = await findConfig(process.cwd(), override)
  const jiti = createJiti(import.meta.url)
  let mod: { default?: unknown }
  try {
    mod = await jiti.import(configPath) as { default?: unknown }
  }
  catch (err) {
    throw new ConfigLoadError(configPath, err)
  }
  let validated: Config
  try {
    validated = validateConfig(mod.default)
  }
  catch (err) {
    throw new ConfigValidationError(configPath, err as Error)
  }
  return { config: validated, configPath, configDir: path.dirname(configPath) }
}
```

The `jiti.import()` call resolves bare specifiers (`import 'designspec'` from the user's config) using the file's own `node_modules` resolution, which works because the user installed `designspec` (which contains `dist/cli.mjs` plus its own `node_modules` linked to `@designspec/*`).

### Pattern 3: Per-emitter independent try/catch with EmitResult aggregation

**What:** Loop over selected emitters; each runs in its own try/catch; failures collected as `errors[]`; successes as `results[]`. **Both emitters always run** regardless of either failing — the partial-failure semantics from REQ-cli-commands.

**When to use:** Any CLI that orchestrates >1 independent producer where one's failure should not abort the others (`pull` runs token + component flows; failure of one does not silently skip the other).

**Example:**

```ts
// src/commands/pull/runEmitters.ts (sketch)
// Source: D7-19 algorithm
import type { Emitter, EmitContext, EmitResult, Ir, Logger } from '@designspec/core'

export interface EmitterRun {
  results: Array<{ emitter: string, result: EmitResult }>
  errors: Array<{ emitter: string, error: unknown }>
}

export async function runEmitters(
  ir: Ir,
  emitters: Emitter[],
  ctx: { log: Logger, outDir: string, dryRun: boolean },
): Promise<EmitterRun> {
  const results: EmitterRun['results'] = []
  const errors: EmitterRun['errors'] = []
  for (const emitter of emitters) {
    const emitCtx: EmitContext = { log: ctx.log, outDir: ctx.outDir, dryRun: ctx.dryRun }
    try {
      const result = await emitter.emit(ir, emitCtx)
      results.push({ emitter: emitter.name, result })
    }
    catch (error) {
      errors.push({ emitter: emitter.name, error })
    }
  }
  return { results, errors }
}
```

**Note on outDir:** `EmitContext.outDir` is documented absolute (Phase 5 D5-15). The CLI resolves a per-emitter `outDir` based on either `Config.outDir` (project default) or per-emitter options; for v1 the simpler form is `outDir = path.resolve(configDir, config.outDir ?? '.')` and per-emitter overrides happen inside the emitter's options (e.g. `mdxEmitter({ outDir })` — not currently used; `mdxEmitter` reads `ctx.outDir` only). The `styleDictionaryEmitter` also reads `ctx.outDir` as a fallback for `sourceDir`.

### Pattern 4: 4-bucket diff with id-based identity matching

**What:** Compute `added` / `removed` / `renamed` / `modified` buckets per category by joining previous and current sets on stable id, and computing a content hash to detect modifications.

**When to use:** Any change-tracking system where renames must be detected as `{ from, to }` rather than remove+add (e.g., AI-agent-consumed manifests where deleting a file and re-adding it loses code references).

**Example:**

```ts
// src/manifest/diff.ts (sketch)
// Source: docs/backlog.md:425-429 + D7-24
export interface ComponentDiffEntry {
  added: string[]
  removed: string[]
  renamed: Array<{ from: string, to: string }>
  modified: string[]
}

export interface IndexedItem {
  id: string
  name: string
  hash: string
}

export function diffById(prev: IndexedItem[], curr: IndexedItem[]): ComponentDiffEntry {
  const prevById = new Map(prev.map(p => [p.id, p]))
  const currById = new Map(curr.map(c => [c.id, c]))

  const added: string[] = []
  const removed: string[] = []
  const renamed: Array<{ from: string, to: string }> = []
  const modified: string[] = []

  for (const [id, currItem] of currById) {
    const prevItem = prevById.get(id)
    if (!prevItem) {
      added.push(currItem.name)
    }
    else if (prevItem.name !== currItem.name) {
      // Renamed (regardless of hash difference — Backlog G8 acceptance:
      // "renamed entry whose content also changed appears in renamed only")
      renamed.push({ from: prevItem.name, to: currItem.name })
    }
    else if (prevItem.hash !== currItem.hash) {
      modified.push(currItem.name)
    }
  }
  for (const [id, prevItem] of prevById) {
    if (!currById.has(id)) {
      removed.push(prevItem.name)
    }
  }

  return { added, removed, renamed, modified }
}
```

### Pattern 5: Stable JSON-stringify (no external dep)

**What:** Recursive serializer that sorts object keys lexicographically; preserves array order; uses `JSON.stringify` for primitives + escaping.

**When to use:** Hash-input serialization where output must be byte-identical across runs and across machines (V8 insertion-order has historically been stable but isn't guaranteed for non-integer keys; sorting is safer).

**Example:**

```ts
// src/manifest/hash.ts (sketch)
// Source: D7-23 — ~50 LOC; matches Phase 4-6 minimal-dep precedent
import { createHash } from 'node:crypto'

export function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return 'null'
  const t = typeof value
  if (t === 'number' || t === 'boolean') return JSON.stringify(value)
  if (t === 'string') return JSON.stringify(value)
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`
  }
  if (t === 'object') {
    const obj = value as Record<string, unknown>
    const keys = Object.keys(obj).sort()
    return `{${keys.map(k => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`
  }
  // function / symbol / undefined → 'null' for hash purposes
  return 'null'
}

export function contentHash(value: unknown): string {
  return createHash('sha256').update(stableStringify(value)).digest('hex').slice(0, 16)
}
```

**Hash inputs (per D7-23 + Backlog G8):**
- Component hash: `stableStringify(componentMinusIdAndSourceNodeId)` — strip `id` (matching key) and `source.nodeId` (changes when designer moves component without semantic change).
- Token hash: `stableStringify(tokenMinusId)` — strip `id` only; include all per-mode values + alias refs.

### Pattern 6: serializeCjs for `style-dictionary.config.cjs`

**What:** Custom serializer that walks an `Array<Config>` literal-typed structure and emits `module.exports = [...]` with proper quoting, function-value support via `fn.toString()`, and human-readable formatting.

**When to use:** Generating `.cjs` config files from runtime objects when `JSON.stringify` cannot represent function values.

**Example:**

```ts
// src/commands/init/serializeCjs.ts (sketch)
// Source: D7-14
export function serializeCjs(value: unknown, indent = 0): string {
  const pad = '  '.repeat(indent)
  const padInner = '  '.repeat(indent + 1)
  if (value === null || value === undefined) return 'null'
  const t = typeof value
  if (t === 'number' || t === 'boolean') return String(value)
  if (t === 'string') return JSON.stringify(value)
  if (t === 'function') {
    // Round-trip via toString — JS function literals are valid in .cjs
    return (value as Function).toString()
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]'
    return `[\n${value.map(v => `${padInner}${serializeCjs(v, indent + 1)}`).join(',\n')},\n${pad}]`
  }
  if (t === 'object') {
    const obj = value as Record<string, unknown>
    const keys = Object.keys(obj)
    if (keys.length === 0) return '{}'
    const entries = keys.map((k) => {
      const keyStr = /^[a-z_$][\w$]*$/i.test(k) ? k : JSON.stringify(k)
      return `${padInner}${keyStr}: ${serializeCjs(obj[k], indent + 1)}`
    })
    return `{\n${entries.join(',\n')},\n${pad}}`
  }
  return 'null'
}

export function emitSdConfigCjs(defaultSdConfig: unknown): string {
  return `module.exports = ${serializeCjs(defaultSdConfig)}\n`
}
```

The bare-key regex (`^[a-z_$][\w$]*$/i`) keeps unquoted keys for normal identifiers and quotes `'css-light'`, `'data-theme'`, etc. via `JSON.stringify`.

### Pattern 7: LoggerWithCapture proxy for Issue accumulation

**What:** A `Logger` proxy that forwards calls to an inner Logger AND captures them as `Omit<Issue, 'source'>` records.

**When to use:** When you need to surface log events as structured issues without changing the Logger interface (which is semver-committed in `@designspec/core`). This is the "accumulation channel" Phase 4 D4-29 deferred to Phase 7.

**Example:**

```ts
// src/commands/validate/loggerCapture.ts (sketch)
// Source: D7-17
import type { Issue, IssueLocation, Logger } from '@designspec/core'
import { error, info, warn } from '@designspec/core'

export class LoggerWithCapture implements Logger {
  readonly captured: Array<Omit<Issue, 'source'>> = []
  constructor(private readonly inner: Logger) {}

  debug(message: string, meta?: Record<string, unknown>): void {
    this.inner.debug(message, meta)
    // debug NOT captured — too noisy
  }

  info(message: string, meta?: Record<string, unknown>): void {
    this.inner.info(message, meta)
    this.captured.push(info(message, this.coerceLocation(meta)))
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    this.inner.warn(message, meta)
    this.captured.push(warn(message, this.coerceLocation(meta)))
  }

  error(message: string, meta?: Record<string, unknown>): void {
    this.inner.error(message, meta)
    this.captured.push(error(message, this.coerceLocation(meta)))
  }

  private coerceLocation(meta?: Record<string, unknown>): IssueLocation | undefined {
    if (!meta) return undefined
    // Best-effort coerce — Logger meta is open-ended; only keep IssueLocation-shaped fields
    const out: IssueLocation = {}
    if (typeof meta.componentName === 'string') out.componentName = meta.componentName
    if (typeof meta.slotName === 'string') out.slotName = meta.slotName
    if (typeof meta.tokenName === 'string') out.tokenName = meta.tokenName
    if (typeof meta.figmaNodeId === 'string') out.figmaNodeId = meta.figmaNodeId
    return Object.keys(out).length ? out : undefined
  }
}
```

The `validate` command then aggregates `LoggerWithCapture.captured.map(c => ({ ...c, source: 'source' as const }))` with `runPipeline().issues` and the validate-side checks.

### Anti-Patterns to Avoid

- **`process.exit()` from inside `main()`** — breaks tests; use `return exitCode` and let the bin shim call `process.exit()`. Exception: the bin shim's `.catch()` callback (last-resort).
- **`require('designspec.config.ts')`** — `require` cannot load TS files without a transpiler; use jiti's `import()`.
- **Loading config eagerly at module top-level** — couples test setup to a real config; load lazily inside command handlers.
- **`JSON.stringify` for `.cjs` content** — loses functions (Phase 6 `defaultSdConfig` `filter` callbacks if added later); use `serializeCjs`.
- **Silent emitter failure** — both emitters MUST run; aggregate errors and report them. Per REQ-cli-commands.
- **Mutating IR between emitters** — emitters receive the same IR; emitters that mutate input break determinism for the next emitter. (Phase 5 + 6 emitters are pure inputs — verified.)
- **Reading `process.env.FIGMA_TOKEN` from CLI code** — already handled inside `figmaSource()` (Phase 4 D4-21). CLI code MUST NOT access `process.env.FIGMA_TOKEN` (security boundary preserved at the package layer).
- **Spinning indefinitely in non-TTY** — `ora` hides itself in non-TTY but the start/stop messages must still print (otherwise CI logs are empty during long ops); wrap accordingly.
- **First-encountered exit code** — when auth AND emitter fail in one run, the user wants exit 2 (auth, the upstream blocker), not exit 7 (emitter, downstream symptom). Use max-priority ordering.
- **Subprocess-based integration tests** — slow, noisy, awkward stdout/stderr capture; use `program.exitOverride()` + `main(argv)` direct call.
- **Hard-coding the manifest schema version 1 in 47 places** — define it once at `src/manifest/schema.ts` `export const MANIFEST_SCHEMA_VERSION = 1 as const`; reference everywhere.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| CLI argument parsing + subcommand dispatch | Custom argv parser | `commander@^14` | Tested by millions of CLI projects; nested subcommands, type-safe options, `--help` / `--version` automation, `exitOverride` for testability. [LOCKED: technical-spec.md:373] |
| TS file loading at runtime | Custom `eval()` / `vm` / fork-tsx-subprocess | `jiti@^2` | In-process; supports TS+ESM+CJS; native Node 22 ESM; ~50-200ms cold-start advantage over `tsx`. [LOCKED: D7-08] |
| Color formatting + non-TTY detection | Custom ANSI escapes + `isTTY` checks | `chalk@^5` | chalk auto-detects TTY; nested API; standard semantic palette; ESM-only since v5. [LOCKED: technical-spec.md:373] |
| Terminal spinner | Custom `\r`-based animation | `ora@^9` | Handles cursor restore, clears on Ctrl+C, degrades in non-TTY. [LOCKED: technical-spec.md:373] |
| Stable JSON-stringify | Reach for `safe-stable-stringify` | ~50 LOC recursive in `src/manifest/hash.ts` | Matches Phase 4-6 minimal-dep precedent; the recursive form is trivial to write and unit-test; SHA-256 + 16-hex-char prefix is sufficient for ≤200 components. [LOCKED: D7-23] |
| Content hashing | Reach for `xxhash-wasm` (faster) | `node:crypto.createHash('sha256')` | Node built-in; 0 deps; "faster" only saves ~10ms per run on a typical Figma file. [LOCKED: D7-23] |
| `figmaUrl` URL construction | URL builder library | Template literal + `encodeURIComponent` | Format is fixed (`docs/technical-spec.md:406`); CLI-local builder is the single point of presentation logic. [LOCKED: D7-18] |
| `Issue` schema validation | Custom validator | `Issue` is already typed in `@designspec/core` | The Issue contract is committed; validation at the type level is sufficient. |
| Stable hash-input shape (drop `id`, drop `source.nodeId`) | New utility | Inline `omit` per `src/manifest/hash.ts` | Two fields, two unit tests; no library needed. |
| Path resolution config-relative → absolute | New library | `node:path.resolve(configDir, relPath)` | Built-in. Phase 6 already uses identical pattern. |
| Test-side CLI invocation | `child_process.spawn` | `main(argv)` direct call + `program.exitOverride()` | commander's documented test pattern; faster + cleaner stack traces. [LOCKED: D7-29] |

**Key insight:** Phase 7 sits at the orchestration layer. Almost everything that COULD be hand-rolled has a battle-tested third-party (commander, jiti, chalk, ora) or a Node built-in (`crypto`, `fs`, `path`, `os`). The only genuinely-custom pieces — `serializeCjs`, the stable-stringify helper, the `figmaUrl` builder, the LoggerWithCapture proxy — are each ~30-60 LOC and are unit-testable in isolation. The CLI's job is composition, not invention.

---

## Runtime State Inventory

> Phase 7 is greenfield wiring of the CLI binary. There is no rename or refactor. **Skipped — not applicable.**

---

## Common Pitfalls

### Pitfall 1: `validateConfig` throws plain `Error`, NOT `ZodError`

**What goes wrong:** Code in the exit-code mapper (D7-20) writes `if (err instanceof ZodError) return 5` — but `validateConfig` from `@designspec/core` throws plain `Error` whose `.message` is the `z.prettifyError`-formatted string. The `instanceof ZodError` check never matches, and the config-validation error falls through to the generic exit-1 bucket.

**Why it happens:** `packages/core/src/config/validate.ts:26-31` deliberately throws `Error` (not `ZodError`) so consumers don't need a `zod` peer-dep. The format is `"Invalid Config:\n<prettified>"`.

**How to avoid:** Wrap `validateConfig`'s throw in a CLI-local `ConfigValidationError extends Error` class:

```ts
// src/config-loader/errors.ts
export class ConfigValidationError extends Error {
  readonly configPath: string
  readonly cause: Error
  constructor(configPath: string, cause: Error) {
    super(`Invalid config at ${configPath}: ${cause.message}`)
    this.name = 'ConfigValidationError'
    this.configPath = configPath
    this.cause = cause
  }
}
```

The exit-code mapper then does `if (err instanceof ConfigValidationError) return 5`. Same pattern for `ConfigNotFoundError` and `ConfigLoadError`.

**Warning signs:** Tests that assert exit-code 5 on bad config get exit-1 instead.

**Verification:** Read `packages/core/src/config/validate.ts:26-31` 2026-05-10.

### Pitfall 2: `program.parseAsync()` calls `process.exit` on `--help` / `--version` unless `.exitOverride()`

**What goes wrong:** A test that does `await main(['node', 'designspec', '--help'])` causes the entire vitest worker to exit. The test never completes; subsequent tests never run.

**Why it happens:** commander's default behavior is to call `process.exit(0)` after rendering help/version. This kills the test process.

**How to avoid:** Call `program.exitOverride()` before `program.parseAsync(argv)`. commander then throws a `CommanderError` (with `exitCode === 0` for help/version) instead of exiting. Catch it in `main()` and return the `exitCode`:

```ts
try {
  await program.parseAsync(argv)
  return 0
}
catch (err) {
  if (err instanceof CommanderError) return err.exitCode
  // ...real-error path → exitCode mapper
}
```

**Warning signs:** Vitest reports "tests interrupted" or hangs; running a single test with `--help` makes the worker disappear.

**Verification:** commander v14 README "Override exit and output handling" section.

### Pitfall 3: `EmitContext.outDir` is documented absolute — relative paths break Phase 5 + 6 emitters

**What goes wrong:** CLI passes `outDir: 'specs/components'` (relative) to `emitter.emit()`. Phase 5's MDX emitter then writes to `process.cwd() + 'specs/components'` — but `process.cwd()` may differ from the config directory, especially under tests that `process.chdir(tmpProject)` or invocations from a sub-directory of the project.

**Why it happens:** Phase 5 D5-15 documented `EmitContext.outDir` as absolute. Phase 5's writer uses the value verbatim with `path.join` / `fs.writeFile` and assumes resolution has happened upstream.

**How to avoid:** The CLI's config loader (D7-09 step 5) resolves `Config.outDir` against the config-file directory:

```ts
// src/config-loader/resolve.ts (sketch)
const resolvedOutDir = config.outDir
  ? path.resolve(configDir, config.outDir)
  : configDir
```

Then pass `resolvedOutDir` (absolute) into `EmitContext.outDir`. Per-emitter `outDir` overrides (e.g. `mdxEmitter({ outDir: 'specs' })`) work the same way — but note that Phase 5's `mdxEmitter` currently reads `outDir` ONLY from `ctx.outDir` (its `MdxEmitterOptions` is empty). For now, the project-level `outDir` is the only knob; per-emitter outDir is a planned future option.

For `styleDictionaryEmitter`, the `opts.sourceDir` (resolved against configDir) takes precedence over `ctx.outDir` — verified at `packages/style-dictionary/src/emitter.ts:121` (`const sourceDir = opts.sourceDir ?? ctx.outDir`).

**Warning signs:** Tests pass when run from the project root but fail under `vitest run --dir packages/cli` because `process.cwd()` differs.

**Verification:** Read `packages/mdx/src/emitter.ts:84-156` and `packages/style-dictionary/src/emitter.ts:115-122` 2026-05-10.

### Pitfall 4: jiti's `node_modules` resolution is from the file's path, not the CLI's path

**What goes wrong:** A user's `designspec.config.ts` lives at `/tmp/my-project/designspec.config.ts` and imports `from 'designspec'`. jiti tries to resolve `designspec` from `/tmp/my-project/node_modules/designspec` — which exists if the user ran `pnpm add -D designspec`, but FAILS in tests where the temp project has no `node_modules`.

**Why it happens:** jiti follows Node's standard resolution from the imported file's location upward.

**How to avoid:** In tests, use `tmpProject.ts` to create the temp dir with a `node_modules` symlink to the workspace root, OR pre-populate `tmpProject/node_modules/designspec` with a stub package.json that re-exports from the workspace's CLI. Recommended pattern: `fs.symlinkSync('/abs/path/to/workspace/packages/cli', '/tmp/tmpProject/node_modules/designspec', 'dir')`.

Alternative: provide jiti with `alias: { designspec: '/abs/path/to/cli/dist/index.mjs' }` for tests only.

**Warning signs:** `MODULE_NOT_FOUND: Cannot find module 'designspec'` thrown from inside `loadConfig` during tests.

**Verification:** jiti v2 README — "Module Resolution" section + Node's NodeNext spec.

### Pitfall 5: Commander v14 stricter excess-argument validation

**What goes wrong:** Code that worked under commander v13 like `program.command('pull').arguments('[scope]')` now throws "error: too many arguments" if the user runs `designspec pull tokens extra`.

**Why it happens:** v14's `#2223` change makes excess command arguments throw by default rather than being silently accepted.

**How to avoid:** Use real subcommands (`program.command('pull').command('tokens')`) per D7-12 — the locked design already avoids variadic arg lists. Don't use `.arguments('[scope]')` patterns. If a future CLI version takes a positional argument (e.g. `designspec pull --filter <name>`), use `--filter <name>` not a positional.

**Warning signs:** Tests that pass under commander v13 fail under v14 with "too many arguments".

**Verification:** commander v14 changelog (#2223).

### Pitfall 6: `defaultSdConfig` is `Array<Config>` — `serializeCjs` must walk arrays

**What goes wrong:** A naive `serializeCjs(defaultSdConfig)` written assuming a single object emits `module.exports = { … }` — but `defaultSdConfig` is an `Array<Config>` per Phase 6 D6-16 + RESEARCH Pitfall 1. The resulting `.cjs` file is malformed (or, worse, only covers the first mode).

**Why it happens:** Phase 6 ships `defaultSdConfig` as a 2-element array (light + dark), each element a separate SD config — required to avoid SD's deep-merge collisions (Phase 6 RESEARCH Pitfall 1).

**How to avoid:** `serializeCjs` recurses into `Array.isArray(value)` first, emitting `[\n  {…},\n  {…}\n]`. Verified pattern in Pattern 6.

**Warning signs:** `init` produces `style-dictionary.config.cjs` containing `module.exports = { 0: {…}, 1: {…} }` (object with numeric keys) instead of `module.exports = [{…}, {…}]`.

**Verification:** Read `packages/style-dictionary/src/defaultSdConfig.ts:40-73` 2026-05-10.

### Pitfall 7: `process.cwd()` changes between tests if `init` does `process.chdir`

**What goes wrong:** A test in `tests/commands/init/init.test.ts` does `process.chdir(tmpDir)` to test scaffolding behavior; subsequent tests inherit the changed cwd; `loadConfig()` walks up from the wrong directory.

**Why it happens:** `process.cwd()` is process-global; vitest runs multiple test files in the same worker by default; one test's `chdir` leaks.

**How to avoid:** In `tests/helpers/tmpProject.ts`, save `process.cwd()` on enter and restore in `afterEach`. Better: pass `cwd` explicitly into command handlers (e.g. `loadConfig({ cwd: tmpDir, configOverride })`) instead of reading `process.cwd()` directly.

**Warning signs:** Tests pass in isolation (`vitest run init.test.ts`) but fail when the full suite runs.

### Pitfall 8: ora's spinner conflicts with chalk-prefixed log output

**What goes wrong:** A spinner is running while an emitter calls `ctx.log.warn('something')` — the spinner's `\r` cursor-restoration eats the warning text.

**Why it happens:** ora rewrites the current terminal line on each animation frame; concurrent stderr writes get clobbered.

**How to avoid:** Pause the spinner before forwarding log calls (`spinner.stop()` → write log → `spinner.start()`). Better: use a single chalk-formatted Logger that internally pauses the active spinner. Simplest for v1: don't run spinners during emitter execution — only during the long-running fetch step (`source.pull`). Emitter execution is fast (≤30s for ≤200 components per REQ-non-functional/performance) and doesn't need a spinner.

**Warning signs:** Emitter warnings disappear from CI logs; log output is interleaved with `⠋` spinner glyphs.

### Pitfall 9: Module-cache pollution in tests when re-loading the same config

**What goes wrong:** Test 1 loads `tests/fixtures/configs/valid.config.ts`; Test 2 mutates the file's content via `fs.writeFile` then re-loads; jiti returns the cached version from Test 1.

**Why it happens:** jiti caches resolved modules in its internal map (and `node_modules/.cache/jiti`). The cache is per-`createJiti` instance.

**How to avoid:** Create a fresh `createJiti(import.meta.url)` per test that mutates configs, OR avoid mutation by writing each test's config to a unique temp path. In production runtime the cache is fine (one config load per CLI invocation).

**Warning signs:** Test 2 sees Test 1's config; mutating the source file has no effect.

### Pitfall 10: `commander` consumes `--` differently from typical Unix CLIs

**What goes wrong:** A test that passes `argv = ['node', 'designspec', '--', 'pull']` expects commander to ignore `--` and dispatch to `pull` — but commander treats `--` as the end-of-options marker, leaving `pull` as a positional argument the program wasn't expecting.

**Why it happens:** commander honors POSIX-style `--` semantics.

**How to avoid:** Construct test argv arrays as `['node', 'designspec', 'pull', '--dry-run']` — no `--` separator. Position commander options BEFORE positional args.

**Warning signs:** Test "should run pull command" fails with "unknown option: pull".

### Pitfall 11: `fs.access(F_OK)` resolves on existing file, rejects on missing — opposite of "predicate"

**What goes wrong:** `init`'s overwrite check writes `if (await fs.access(p, fs.constants.F_OK)) skip` — but `fs.access` resolves with no return value when the file exists and rejects with `ENOENT` when it doesn't. The `if` always passes through (resolved-to-undefined is falsy).

**Why it happens:** Node's `fs.access` is rejection-on-failure, not boolean.

**How to avoid:** Wrap in try/catch:

```ts
async function fileExists(p: string): Promise<boolean> {
  try { await fs.access(p, fs.constants.F_OK); return true }
  catch { return false }
}
```

Or use `fs.existsSync(p)` (sync, but acceptable for `init`'s single-pass use).

**Warning signs:** `init` overwrites files that already exist; `--force` has no observable effect.

### Pitfall 12: Order-sensitive `Issue.source` in JSON output

**What goes wrong:** `validate --json` test expects `issues[0].source === 'source'` but gets `'transform'` because the CLI groups issues differently.

**Why it happens:** D7-16 step 9 says default text output groups by source (`source ▸ transform ▸ validate`); JSON output preserves a single flat `Issue[]` — the order depends on the aggregation order in step 6. If the CLI aggregates `[...transform, ...source, ...validate]` instead of `[...source, ...transform, ...validate]`, JSON consumers see a different order.

**How to avoid:** Document the canonical aggregation order ONCE: `[...source-from-LoggerWithCapture, ...transform-from-runPipeline, ...emitter-from-EmitResult.issues, ...validate-from-checks]`. Tests assert ordering. JSON consumers can't depend on this if not documented; making it a documented contract (or alphabetizing within JSON only) is safer.

**Warning signs:** Test order assertions flap; JSON consumers receive issues in different order across CLI versions.

---

## Code Examples

### `init` per-file overwrite check + serializeCjs

```ts
// src/commands/init/index.ts (sketch)
// Source: D7-15 + Pitfall 11
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import * as process from 'node:process'
import { defaultSdConfig } from '@designspec/style-dictionary'
import { emitSdConfigCjs } from './serializeCjs.js'
import { CONFIG_TEMPLATE } from './templates/designspec.config.ts.template.js'
import { AGENT_TEMPLATE } from './templates/agent.md.template.js'

interface InitOpts { force?: boolean, cwd?: string }

interface FileSpec { name: string, content: string }

async function fileExists(p: string): Promise<boolean> {
  try { await fs.access(p, fs.constants.F_OK); return true }
  catch { return false }
}

export async function runInit(opts: InitOpts = {}): Promise<{ written: string[], skipped: string[] }> {
  const cwd = opts.cwd ?? process.cwd()
  const files: FileSpec[] = [
    { name: 'designspec.config.ts', content: CONFIG_TEMPLATE },
    { name: 'style-dictionary.config.cjs', content: emitSdConfigCjs(defaultSdConfig) },
    { name: 'AGENT.md', content: AGENT_TEMPLATE },
  ]
  const written: string[] = []
  const skipped: string[] = []
  for (const file of files) {
    const abs = path.join(cwd, file.name)
    if (await fileExists(abs) && !opts.force) {
      skipped.push(file.name)
      continue
    }
    await fs.writeFile(abs, file.content, 'utf8')
    written.push(file.name)
  }
  return { written, skipped }
}
```

### `pull` orchestration flow

```ts
// src/commands/pull/index.ts (sketch)
// Source: D7-19 + D7-20 + change-manifest write
import { runPipeline, consoleLogger } from '@designspec/core'
import { loadConfig } from '../../config-loader/load.js'
import { runEmitters } from './runEmitters.js'
import { filterEmitters } from './filterEmitters.js'
import { writeManifest } from '../../manifest/write.js'
import { mapToExitCode } from '../../errors/exitCode.js'
import { resolveOutDir } from '../../config-loader/resolve.js'

interface PullOpts { scope?: 'tokens' | 'components' | 'all', dryRun?: boolean, configOverride?: string }

export async function runPull(opts: PullOpts): Promise<number> {
  // 1. Load config (may throw ConfigNotFoundError / ConfigLoadError / ConfigValidationError)
  const { config, configDir } = await loadConfig(opts.configOverride)

  // 2. Source pull (may throw FigmaApiError or other Source errors)
  const ctx = { log: consoleLogger }
  const ir = await config.source.pull(ctx)

  // 3. Pipeline (may throw — Backlog G5 scopes partial-failure to *emitter* only)
  const { ir: piped, issues: pipelineIssues } = runPipeline(ir, config.pipeline, { config })

  // 4. Filter emitters
  const selected = filterEmitters(config.emitters, opts.scope ?? 'all')

  // 5. Per-emitter try/catch (partial failure)
  const outDir = resolveOutDir(config, configDir)
  const { results, errors } = await runEmitters(piped, selected, {
    log: consoleLogger,
    outDir,
    dryRun: opts.dryRun ?? false,
  })

  // 6. Aggregate issues
  const allIssues = [
    ...pipelineIssues,
    ...results.flatMap(r => r.result.issues),
  ]

  // 7. Write change manifest (only if NOT dryRun and at least one emitter succeeded)
  if (!opts.dryRun && results.length > 0) {
    await writeManifest({ configDir, ir: piped, results, issues: allIssues })
  }

  // 8. Print summary

  // 9. Exit code via max-priority mapper
  return mapToExitCode(errors, allIssues)
}
```

### `validate` command (3-stream issue aggregation)

```ts
// src/commands/validate/index.ts (sketch)
// Source: D7-16 + D7-17
import * as process from 'node:process'
import { runPipeline, consoleLogger } from '@designspec/core'
import { loadConfig } from '../../config-loader/load.js'
import { LoggerWithCapture } from './loggerCapture.js'
import { buildFigmaUrl } from './figmaUrl.js'
import { runChecks } from './checks/index.js'

interface ValidateOpts { json?: boolean, configOverride?: string }

export async function runValidate(opts: ValidateOpts): Promise<number> {
  const { config } = await loadConfig(opts.configOverride)
  const inner = opts.json ? silentLogger : consoleLogger
  const captureLog = new LoggerWithCapture(inner)

  const ir = await config.source.pull({ log: captureLog })
  const { ir: piped, issues: pipelineIssues } = runPipeline(ir, config.pipeline, { config })
  const validateIssues = runChecks(piped)  // returns Issue[] with source: 'validate'

  // Aggregate canonical order: source → transform → validate
  const allIssues = [
    ...captureLog.captured.map(c => ({ ...c, source: 'source' as const })),
    ...pipelineIssues,
    ...validateIssues,
  ]

  // Decorate with figmaUrl (component-scoped + slot-scoped)
  const fileId = (config.source as any).opts?.fileId ?? '' // read defensively
  const decorated = allIssues.map((issue) => {
    if (issue.location?.figmaNodeId && fileId && config.source.name === 'figma') {
      return { ...issue, location: { ...issue.location, figmaUrl: buildFigmaUrl(fileId, issue.location.figmaNodeId) } }
    }
    return issue
  })

  // Output
  if (opts.json) {
    process.stdout.write(`${JSON.stringify({ issues: decorated }, null, 2)}\n`)
  }
  else {
    for (const issue of decorated) printIssue(issue)
  }

  // Exit 0 if zero error-severity, exit 6 otherwise (D7-16 step 10 default)
  const hasError = decorated.some(i => i.severity === 'error')
  return hasError ? 6 : 0
}
```

### Exit-code mapper (max-priority logic)

```ts
// src/errors/exitCode.ts (sketch)
// Source: D7-20 + Pitfall 1
import { FigmaApiError } from '@designspec/figma'
import { SdConfigMissingError } from '@designspec/style-dictionary'
import { ConfigNotFoundError, ConfigLoadError, ConfigValidationError } from '../config-loader/errors.js'
import type { Issue } from '@designspec/core'

export function mapToExitCode(
  errors: Array<{ emitter?: string, error: unknown }>,
  allIssues: Issue[],
): number {
  // Walk in max-priority order; first match wins
  let priority = 0  // 0 = success
  const update = (p: number) => { if (p > priority || priority === 0) priority = Math.max(priority, p) }
  // Priority 2: auth (Figma 401 / 403)
  // Priority 3: Figma API (other status)
  // Priority 4: rate-limit-after-retries (Figma 429 retryable=false)
  // Priority 5: config (Not found, load, validation)
  // Priority 6: pipeline / IR / transform
  // Priority 7: emitter (SdConfigMissingError, error-severity in EmitResult.issues)
  for (const { error: e } of errors) {
    if (e instanceof FigmaApiError) {
      if (e.status === 401 || e.status === 403) update(2)
      else if (e.status === 429 && !e.retryable) update(4)
      else update(3)
    }
    else if (e instanceof ConfigNotFoundError) update(5)
    else if (e instanceof ConfigLoadError) update(5)
    else if (e instanceof ConfigValidationError) update(5)
    else if (e instanceof SdConfigMissingError) update(7)
    else if (e instanceof Error && e.message.startsWith('Invalid Config:')) update(5) // safety net for direct validateConfig throws
    else update(1)
  }
  // Walk Issues for error-severity → priority 7 (emitter) per D6-13
  if (allIssues.some(i => i.severity === 'error')) update(7)

  // Priority hierarchy: 2 > 3 > 4 > 5 > 6 > 7 > 1 (lowest number = highest urgency)
  // Translate priority into exit code
  return priority
}
```

**Note on max-priority ordering:** The "max-priority" wording in CONTEXT.md D7-20 means *most-important-error-wins*, where auth (2) is more important than emitter (7) because the auth failure is the root cause and the emitter failure is a downstream symptom. Numerically the priorities map directly to exit codes (2 = auth, 7 = emitter, 1 = generic). When multiple errors are present, the smallest non-1 number wins (with 1 at the bottom as a fallback). The pseudo-code above uses a "first non-zero, then keep updating to lower priorities" pattern; the planner should write this with explicit comparison logic + tests for the conflict scenarios (e.g. "auth + emitter → 2").

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `tsx` subprocess for TS config loading | `jiti` v2 in-process | jiti v2.0 (2024) | Faster cold start; integrated test loading; supports CJS+ESM uniformly |
| `commander` v12 (Node 18+) | `commander` v14 (Node 20+) | commander v14.0 (Apr 2026) | Stricter validation (excess args throw); `Help.wrap()` refactored; nested subcommand syntax unchanged |
| `chalk` v4 (CJS-friendly) | `chalk` v5 (ESM-only) | chalk v5.0 (Aug 2022) | ESM-only consumption; auto TTY detection; no API change |
| `ora` v6 (Node 12+) | `ora` v9 (Node 20+) | ora v9.0 (early 2026) | Pure Node-version bump; no API change vs v8 |
| Hand-rolled CLI argv parsing | `commander` v14 | n/a (project standard from v1) | Mature, low-magic, type-safe |
| `Function('return …')` for TS configs | `jiti` v2 | n/a | Sandboxed; respects tsconfig paths; production-grade |
| `child_process.spawn` for CLI tests | `program.exitOverride()` + `main(argv)` direct call | n/a (commander best practice) | Fast, clean stack traces, easy stdout/stderr capture |

**Deprecated/outdated (do not use):**

- `commander.parse(argv, { from: 'user' })` — old API; use `parseAsync(argv)` for async commands.
- `chalk.default` — chalk's named import `import chalk from 'chalk'` is the only documented form on v5.
- `ora()(...)` constructor-call style — use `ora({ text, ...opts })` factory call.
- `JSON.parse(fs.readFileSync(...))` for config — TypeScript only per ADR-0005; use jiti.
- Top-level `await import('chalk')` in CJS bundles — function-local `import('chalk')` works (or just import statically; chalk is ESM-only and tsup handles dual builds correctly when chalk is consumed inside an `async` function body).

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `commander@^14.0.3` works for nested subcommands `program.command('pull').command('tokens')` identically to v13 | Standard Stack | LOW — v14 changelog confirms unchanged; planner verifies with one smoke test in Wave 0 |
| A2 | `jiti.import(absolutePath)` from `createJiti(import.meta.url)` correctly resolves bare specifier `'designspec'` from a user config in their own project | Pattern 2 + Pitfall 4 | MEDIUM — pinned to user's `node_modules` layout; the test helper `tmpProject.ts` will need to symlink `designspec` into the temp dir's `node_modules` |
| A3 | `validateConfig` throws plain `Error`, NOT `ZodError` | Pitfall 1 | RESOLVED — verified at `packages/core/src/config/validate.ts:26-31` |
| A4 | `defaultSdConfig` is `Array<Config>` (not single Config) | Pitfall 6 + serializeCjs | RESOLVED — verified at `packages/style-dictionary/src/defaultSdConfig.ts:40-73` |
| A5 | `EmitContext.outDir` is documented absolute and Phase 5/6 emitters trust the upstream resolution | Pitfall 3 | RESOLVED — verified at `packages/core/src/interfaces/emitter.ts:13` + `packages/style-dictionary/src/emitter.ts:121` |
| A6 | `Phase 4 D4-12` set `IR.Component.id = Figma.key` (cross-file-stable) | Pattern 4 + REQ-change-manifest | LOW — confirmed via Phase 4 SUMMARY + IR design intent; planner verifies with one fixture test |
| A7 | `commander@^14`'s default behavior calls `process.exit` and must be overridden via `.exitOverride()` for tests | Pitfall 2 | LOW — commander v14 README confirms |
| A8 | `chalk@^5` and `ora@^9` work correctly in tsup's CJS bundle when consumed only inside async function bodies | Pitfall (architecture) | MEDIUM — Phase 6 `style-dictionary` emitter pattern (Phase 6 D6-06 / Pitfall 3) confirms function-local dynamic-import works; chalk and ora are simple enough to import statically in `cli.ts` because the CLI bundle's CJS variant only loads at user runtime under Node 22+ where `import()` is universally supported. Planner verifies in Wave 0 — falls back to "ship `cli.ts` ESM-only" if CJS bundle breaks |
| A9 | The `pull` command's manifest write happens AFTER all emitters complete (regardless of partial failure), so the manifest reflects the final IR state and includes issues from failed emitters | `pull` orchestration | LOW — D7-19 + Pattern 3 confirm; planner verifies via `e2e-partial-failure.test.ts` |
| A10 | `process.cwd()` at the time `main()` runs is the project root for the CLI invocation (i.e. user runs `designspec pull` from their project directory) | Pattern 2 (config walk-up) | RESOLVED — Node convention; tests use `tmpProject.ts` to control |
| A11 | The `Logger.meta` field, when present from the source adapter (Phase 4), can be coerced into `IssueLocation` via best-effort field-by-field shape check | Pattern 7 | LOW — Phase 4 D4-29 / D4-30 logged via `ctx.log.warn(message, meta)`; the meta shape isn't strictly typed but adapters follow the IssueLocation field-name convention. Planner adds a fixture test |
| A12 | `serializeCjs` round-trip for `defaultSdConfig` produces a `.cjs` file that Phase 6's `runner/resolveConfig.ts` can `createRequire` and feed into Style Dictionary | Pattern 6 + Pitfall 6 | LOW — Phase 6 already loads `.cjs` via `createRequire`; the Plan's Wave 0 includes a round-trip test (`serializeCjs(defaultSdConfig)` → write → `createRequire` → deepEqual to original) |
| A13 | Stable JSON-stringify with sorted keys + `JSON.stringify(value)` for primitives produces byte-identical output across Node versions and platforms | Pattern 5 + Pitfall (determinism) | LOW — Node's `JSON.stringify` for primitives is deterministic; for `number` values the stringification is locale-independent. Planner adds a determinism test |
| A14 | Per-emitter try/catch is sufficient; pipeline failure aborts before either emitter runs (Backlog G5 scopes partial-failure to *emitter* only) | D7-19 + Pattern 3 | RESOLVED — D7-19 explicit |
| A15 | `commander@^14`'s `program.opts().config` from a sub-command correctly returns the root-level `--config` value (commander auto-inherits root options) | Pattern 1 | LOW — commander docs confirm "automatically copies the inherited settings" at `.command()` time |
| A16 | An MIT-licensed CLI that bundles MIT runtime deps (`commander`, `jiti`, `chalk`, `ora`) is fully MIT-compatible per ADR-0006 | Standard Stack | RESOLVED — all four are MIT, ADR-0006 LOCKED MIT |
| A17 | `path.resolve` produces a Windows-compatible absolute path on Windows (no manual normalization needed) | Pattern 3 + cross-platform | RESOLVED — Node's `path` module is platform-aware; `node:path/posix` only needed for POSIX-forced paths (e.g. SD's filePath) |

**Note for planner / discuss-phase:** No assumption flagged HIGH risk. A2, A8, A11 are MEDIUM and need a Wave 0 spike or explicit verification step. A1, A6, A7, A9, A12-A17 are LOW; planner adds verification tests in the corresponding Wave 1/2 plan.

---

## Open Questions (RESOLVED)

1. **Should the CLI bundle ship `cli.ts` as ESM-only or dual ESM+CJS?**
   - What we know: the bin shim is `.mjs` and imports from `dist/cli.mjs` (ESM); CJS form exists only for power users who `require('designspec')` from a CJS context. chalk and ora are ESM-only, requiring async dynamic import in the CJS bundle. The other three subpath barrels (`figma`, `mdx`, `style-dictionary`) need dual ESM+CJS for `require('designspec/figma')`.
   - What's unclear: whether tsup successfully inlines chalk/ora as dynamic imports in the CJS bundle for `cli.ts`, or whether the CJS bundle of `cli.ts` will fail at build/load time.
   - Recommendation: in Wave 0, attempt the dual build for `cli.ts` AND verify `node -e "require('./packages/cli/dist/cli.cjs').main(['node','designspec','--help'])"` works. If it fails, ship `cli.ts` as ESM-only (the bin shim is `.mjs`-only anyway, and the four other entry points keep their dual builds). Document the chosen approach in a Plan 07-08 decision.
   - **RESOLVED:** ESM-only for `cli.ts`. Node 20+ supports ESM natively; `chalk@5` and `ora@9` are ESM-only and would force dynamic imports in any CJS bundle; `packages/cli/package.json` already declares `"type": "module"`. Plan 01 sets `tsup` to emit `cli.{mjs,d.mts}` only (no `.cjs`). The four other subpath barrels (`index`, `figma`, `mdx`, `style-dictionary`) keep their dual ESM+CJS builds — only the entry-point `cli.ts` is ESM-only. The bin shim Plan 08 ships is `.mjs` and imports from `dist/cli.mjs`.

2. **Should `init` create `.designspec/` and a `.gitignore` inside it?**
   - What we know: `.designspec/last-pull.json` lives there; CONTEXT D7-21 says users SHOULD commit it (so AI agents can read it from a fresh clone).
   - What's unclear: whether to scaffold the directory + a `.gitignore` (with `*.tmp` or similar exclusions) at `init` time, or leave it to the first `pull`.
   - Recommendation: defer until first `pull` writes it. `init`'s scope per Backlog G4 is the three files in the project root.
   - **RESOLVED:** No. `init` writes ONLY the three documented files (`designspec.config.ts`, `style-dictionary.config.cjs`, `AGENT.md`) to the project root. The `.designspec/` directory is created lazily by the first `pull` (via `fs.mkdir(..., { recursive: true })` inside `writeManifest`). No `.gitignore` is scaffolded — users add `.designspec/last-pull.json` to their root `.gitignore` themselves, and the AGENT.md template mentions the manifest's role so users understand what they are committing/ignoring. Plan 03 enforces the 3-file scope.

3. **Exact wording of error messages** (D7-09 Claude's Discretion).
   - Default sketches in CONTEXT D7-09; planner picks. Recommend mirroring Phase 6 `SdConfigMissingError` style: short message + actionable next step.
   - **RESOLVED:** Use the wording sketched in CONTEXT D7-09 verbatim. Each typed error class (`ConfigNotFoundError`, `ConfigLoadError`, `ConfigValidationError`, plus the Phase 4 / Phase 6 errors `FigmaApiError`, `SdConfigMissingError`) exposes a `userMessage` getter (or equivalent toString form) returning the locked phrasing — short message + actionable next step, mirroring `SdConfigMissingError`'s style. Plan 01 Task 3 enforces this in the error-class definitions; the exit-code mapper preserves the `userMessage` when emitting to stderr.

4. **Should `pull` reuse the previous manifest's issue array on dry-run, or omit issues entirely on dry-run?**
   - What we know: dry-run writes nothing.
   - What's unclear: whether `pull --dry-run` should print "would write manifest with N issues" or skip the manifest entirely.
   - Recommendation: skip the manifest write entirely (per "writes nothing"); print the planned manifest summary to stdout so users see the would-be diff.
   - **RESOLVED:** Skip the manifest write entirely on `--dry-run`. The CLI prints a planned-manifest summary to stdout (counts of `components.{added,modified,removed,renamed}` and `tokens.{added,modified,removed,renamed}`) but never touches `.designspec/last-pull.json`. The previous manifest is still read for diff computation so the summary is meaningful, but no write occurs. Plan 04 Task 3 enforces this in the partial-failure / dry-run branch of `runPull`.

5. **How does `pull tokens` / `pull components` behave when an emitter is missing from the user's config?**
   - What we know: filter by `Emitter.name`; if no emitters match, the filtered list is empty.
   - What's unclear: should `pull tokens` exit non-zero when no `style-dictionary` emitter is configured, or silently no-op?
   - Recommendation: warn to stderr ("No emitters matching scope 'tokens' (looking for `Emitter.name === 'style-dictionary'`)") and exit 0. The pipeline still ran; user sees the summary.
   - **RESOLVED:** Warn to stderr and exit 0 when the matching emitter is missing OR when the matching emitter returns no results. The pipeline still runs (so transform-side issues surface and the user sees the summary). The other scope's flow runs to completion if both are requested. Plan 04 Task 3 enforces this in the filterEmitters / partial-failure logic.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Runtime | yes | 24.13.0 (verified `node --version`) | engines.node `>=22` — Node 22+ acceptable |
| pnpm | Package manager | yes | (verified `pnpm` on PATH) | — |
| commander (npm registry) | dep install | yes | 14.0.3 (latest 2026-05-10) | — |
| jiti (npm registry) | dep install | yes | 2.7.0 (latest 2026-05-10) | — |
| chalk (npm registry) | dep install | yes | 5.6.2 (latest 2026-05-10) | — |
| ora (npm registry) | dep install | yes | 9.4.0 (latest 2026-05-10) | — |
| Workspace packages (`@designspec/{core,figma,mdx,style-dictionary}`) | CLI dep | yes | workspace:* (already in `packages/cli/package.json`) | — |
| `node:crypto`, `node:fs/promises`, `node:path`, `node:os`, `node:process` | All CLI ops | yes | Node 22+ built-in | — |
| Vitest | Test runner | yes | ^4.1.5 (root devDep) | — |
| `tsup` | Build | yes | ^8.5.1 (root devDep) | — |
| TypeScript | Build | yes | ^5.9.0 (root devDep) | — |

**Missing dependencies with no fallback:** None.

**Missing dependencies with fallback:** None.

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest ^4.1.5 (root devDep) |
| Config file | `packages/cli/vitest.config.ts` (already exists; defines project name `'cli'` + `include: ['src/**/*.test.ts', 'tests/**/*.test.ts']`) |
| Quick run command | `pnpm --filter designspec test` |
| Full suite command | `pnpm test` (runs all 5 vitest projects) |
| Live test command | n/a (Phase 7 has no live API contract; Phase 4's `pnpm test:live` is unchanged) |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| REQ-cli-commands | `init` creates 3 files in temp project | integration | `pnpm --filter designspec test tests/commands/init/init.test.ts` | ❌ Wave 0 |
| REQ-cli-commands | `init` refuses to overwrite each file independently | integration | `pnpm --filter designspec test tests/commands/init/init.test.ts -t overwrite` | ❌ Wave 0 |
| REQ-cli-commands | `init --force` overwrites all three | integration | `pnpm --filter designspec test tests/commands/init/init.test.ts -t force` | ❌ Wave 0 |
| REQ-cli-commands | `pull` runs source + pipeline + both emitters | integration | `pnpm --filter designspec test tests/integration/e2e-happy-path.test.ts` | ❌ Wave 0 |
| REQ-cli-commands | `pull --dry-run` writes nothing but prints plan | integration | `pnpm --filter designspec test tests/commands/pull/dryrun.test.ts` | ❌ Wave 0 |
| REQ-cli-commands | `pull tokens` filters to SD emitter only | integration | `pnpm --filter designspec test tests/commands/pull/subcommands.test.ts -t tokens` | ❌ Wave 0 |
| REQ-cli-commands | `pull components` filters to MDX emitter only | integration | `pnpm --filter designspec test tests/commands/pull/subcommands.test.ts -t components` | ❌ Wave 0 |
| REQ-cli-commands | Partial failure: one emitter throws, other still produces output | integration | `pnpm --filter designspec test tests/integration/e2e-partial-failure.test.ts` | ❌ Wave 0 |
| REQ-cli-commands | `validate --json` outputs `{ issues: Issue[] }` | integration | `pnpm --filter designspec test tests/commands/validate/validate.test.ts -t json` | ❌ Wave 0 |
| REQ-cli-commands | `validate` writes nothing | integration | `pnpm --filter designspec test tests/integration/e2e-validate.test.ts` | ❌ Wave 0 |
| REQ-error-messages | Auth failure → exit 2 | unit | `pnpm --filter designspec test tests/errors/exitCode.test.ts -t auth` | ❌ Wave 0 |
| REQ-error-messages | Generic Figma API error → exit 3 | unit | `pnpm --filter designspec test tests/errors/exitCode.test.ts -t figma-api` | ❌ Wave 0 |
| REQ-error-messages | Rate-limit-after-retries → exit 4 | unit | `pnpm --filter designspec test tests/errors/exitCode.test.ts -t rate-limit` | ❌ Wave 0 |
| REQ-error-messages | Config errors → exit 5 | unit | `pnpm --filter designspec test tests/errors/exitCode.test.ts -t config` | ❌ Wave 0 |
| REQ-error-messages | IR/transform errors → exit 6 | unit | `pnpm --filter designspec test tests/errors/exitCode.test.ts -t pipeline` | ❌ Wave 0 |
| REQ-error-messages | Emitter errors → exit 7 | unit | `pnpm --filter designspec test tests/errors/exitCode.test.ts -t emitter` | ❌ Wave 0 |
| REQ-error-messages | Multiple errors → max-priority wins (e.g. auth > emitter) | unit | `pnpm --filter designspec test tests/errors/exitCode.test.ts -t max-priority` | ❌ Wave 0 |
| REQ-validate-hygiene | Component-scoped issues populate `figmaNodeId` from `Component.source.nodeId` | unit | `pnpm --filter designspec test tests/commands/validate/checks.test.ts -t component-scope` | ❌ Wave 0 |
| REQ-validate-hygiene | Slot-scoped issues populate `figmaNodeId` from `Slot.nodeId` | unit | `pnpm --filter designspec test tests/commands/validate/checks.test.ts -t slot-scope` | ❌ Wave 0 |
| REQ-validate-hygiene | `figmaUrl` is well-formed `https://www.figma.com/file/<id>/?node-id=<encoded>` | unit | `pnpm --filter designspec test tests/commands/validate/figmaUrl.test.ts` | ❌ Wave 0 |
| REQ-change-manifest | Identity matched by `Component.id` (id-based, not name-based) | integration | `pnpm --filter designspec test tests/integration/e2e-localized-diff.test.ts` | ❌ Wave 0 |
| REQ-change-manifest | Renamed component appears in `renamed`, not `removed`+`added` | integration | `pnpm --filter designspec test tests/manifest/diff.test.ts -t rename` | ❌ Wave 0 |
| REQ-change-manifest | Renamed-AND-modified appears in `renamed` only | unit | `pnpm --filter designspec test tests/manifest/diff.test.ts -t renamed-and-modified` | ❌ Wave 0 |
| REQ-change-manifest | 4 buckets per category | unit | `pnpm --filter designspec test tests/manifest/diff.test.ts -t buckets` | ❌ Wave 0 |
| REQ-change-manifest | `last-pull.json` schema matches `docs/technical-spec.md:511-545` | integration | `pnpm --filter designspec test tests/manifest/write.test.ts -t schema` | ❌ Wave 0 |
| REQ-change-manifest | Stable hash byte-identical across runs | unit | `pnpm --filter designspec test tests/manifest/hash.test.ts -t deterministic` | ❌ Wave 0 |
| REQ-change-manifest | Issues array preserves `source` field | unit | `pnpm --filter designspec test tests/manifest/write.test.ts -t issue-source` | ❌ Wave 0 |
| Determinism (acceptance #2) | Two runs against unchanged Figma → byte-identical | integration | `pnpm --filter designspec test tests/integration/e2e-determinism.test.ts` | ❌ Wave 0 |
| Removal flow (acceptance #4) | Deleting component removes MDX + lists in `components.removed` | integration | `pnpm --filter designspec test tests/integration/e2e-removal-flow.test.ts` | ❌ Wave 0 |

### Sampling Rate

- **Per task commit:** `pnpm --filter designspec test` (CLI package only).
- **Per wave merge:** `pnpm test` (workspace).
- **Phase gate:** `pnpm test && pnpm typecheck && pnpm lint && pnpm build` green before `/gsd-verify-work`.

### Wave 0 Gaps

- [ ] `packages/cli/tests/helpers/silentLogger.ts` — copy from `packages/figma/tests/helpers/silentLogger.ts:14-30`
- [ ] `packages/cli/tests/helpers/fakeFigmaSource.ts` — `createFakeFigmaSource(fixtureName: string): SourceAdapter` returning hand-built IR
- [ ] `packages/cli/tests/helpers/tmpProject.ts` — `mkdtempSync` + cleanup + cwd-restore + `node_modules/designspec` symlink
- [ ] `packages/cli/tests/helpers/runCli.ts` — invokes `main(argv)` with stdout/stderr capture; relies on `program.exitOverride()`
- [ ] `packages/cli/tests/fixtures/configs/` — at least 4: `valid-minimal.config.ts`, `missing-source.config.ts`, `invalid-pipeline.config.ts`, `with-relative-outDir.config.ts`
- [ ] `packages/cli/tests/fixtures/figma-responses/` — minimal IR JSONs for fakeFigmaSource (3 fixtures: `happy-path-with-3-components`, `with-1-component-modified`, `with-1-component-removed`)
- [ ] `packages/cli/tests/fixtures/expected-manifests/` — committed `last-pull.json` text fixtures for snapshot diffing
- [ ] `packages/cli/package.json` — add `"test": "vitest run"` to scripts (currently only `build` + `typecheck`); add `commander/jiti/chalk/ora` to dependencies
- [ ] `packages/cli/tests/smoke.test.ts` — DELETE after public-surface drift test ships (Phase 5/6 precedent)

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | `FIGMA_TOKEN` env var only — never written to disk by the tool (REQ-constraints). Phase 4 D4-30 already enforces (`figmaSource()` reads `process.env.FIGMA_TOKEN` inside the package; CLI never reads it). |
| V3 Session Management | no | CLI is single-shot; no sessions. |
| V4 Access Control | no | No multi-user; CLI runs as the invoking user. |
| V5 Input Validation | yes | Zod-backed `validateConfig` (`@designspec/core`); CLI's `--config <path>` resolved via `path.resolve` (no symlink-following bypass risk because the user controls the input). |
| V6 Cryptography | partial | SHA-256 (`node:crypto`) used only as a content fingerprint in the change manifest — NOT a security control. No password storage, no key management. |
| V7 Error Handling | yes | Exit codes per CON-error-handling; error messages do NOT leak `FIGMA_TOKEN` (verified by Phase 4 D4-30 token-redaction tests). CLI's catch blocks must continue this — never include `process.env.FIGMA_TOKEN` in any thrown message or log. |
| V8 Data Protection | yes | `.designspec/last-pull.json` + emitted MDX/CSS files contain Figma file metadata; no secrets. The token is in-memory only (Phase 4). |
| V9 Communications | partial | All Figma API calls go through Phase 4's `FigmaClient` over HTTPS (Phase 4 D4-21 baseUrl `https://api.figma.com`). `baseUrl` is test-only override; CLI MUST NOT expose it on user-facing config (SSRF risk per Phase 4 source.ts:22-28 comment). |
| V10 Malicious Code | yes | jiti executes user TS code from `designspec.config.ts` — this is intentional (it's the user's own config). The CLI does NOT load arbitrary remote modules; jiti reads only files on disk. The user is responsible for trusting their config file. Document in README. |
| V11 Business Logic | no | n/a |
| V12 Files and Resources | yes | CLI writes to `process.cwd()` (init) and `outDir` (pull) and `.designspec/` (manifest). No path-traversal vulnerability because all paths are user-provided via config. CLI does NOT read user files outside the project. |
| V13 API and Web Service | yes | Figma REST API rate-limit handling already in Phase 4 (CON-error-handling, REQ-error-messages). |
| V14 Configuration | yes | TS config file is the user's own code; no remote config load. |

### Known Threat Patterns for {Node CLI / Figma API consumer / file scaffolder}

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Auth token leakage in error messages or logs | Information Disclosure | `FigmaApiError` constructor strips token (Phase 4 D4-30); CLI's exit-code mapper uses `instanceof` checks, never prints `error.toString()` blindly; log meta MUST NOT include `process.env.FIGMA_TOKEN` (Phase 4 D4-30 already enforced) |
| Path traversal via user config (`outDir: '../../etc'`) | Tampering | Phase 6 emitter docs state `<sourceDir>` is "wholly emitter-owned"; CLI does NOT validate user paths beyond `path.resolve(configDir, p)` because users own their config. README + AGENT.md document the trust boundary |
| `serializeCjs` injection (function value coerced to malicious code at scaffold time) | Tampering | `serializeCjs` only runs against `defaultSdConfig` from `@designspec/style-dictionary` — a workspace-trusted source. NOT against arbitrary user input |
| `jiti` arbitrary code execution from a malicious config | Elevation of Privilege | The user owns `designspec.config.ts`; this is "your own code runs in your own process" — same model as Vite/Vitest/Astro. Document trust boundary |
| SSRF via `baseUrl` override | Spoofing | Phase 4 D4-21 + `packages/figma/src/source.ts:22-28` documents `baseUrl` as test-only; CLI MUST NOT expose `baseUrl` on user-facing config (Phase 7 D7-04 confirms only `fileId` is plumbed) |
| Manifest tampering by another process between read + write | TOCTOU / Tampering | Acceptable for v1 — `pull` is idempotent; users review git diff. ATOMIC-WRITE-AND-SWAP deferred to V2 per technical-spec Resolved Q#4 |
| `process.exit` from inside parsed user code (DoS) | DoS | Out of scope — user owns their config. Same trust model as any TS-config tool |
| Unbounded retries against Figma API | DoS (against Figma) | Phase 4's retry helper limits to 3 retries with full-jitter exponential backoff + 60s `Retry-After` ceiling (verified `packages/figma/src/client/retry.ts`) |

---

## Project Constraints (from CLAUDE.md)

No project-level `./CLAUDE.md` file exists in the working directory (verified `cat ./CLAUDE.md` → file does not exist). Global user CLAUDE.md (`~/.claude/CLAUDE.md`) covers RTK and Semble usage but does not impose project-specific constraints relevant to Phase 7 implementation.

Constraint surface for Phase 7 comes from:

- **`.planning/PROJECT.md`** `<decisions>` block — D-01..D-07 LOCKED.
- **`.planning/REQUIREMENTS.md`** — REQ-cli-commands, REQ-error-messages, REQ-validate-hygiene, REQ-change-manifest, REQ-non-functional, REQ-constraints.
- **`docs/technical-spec.md`** — CLI Surface (lines 371-389), Error Handling (lines 412-421), Project Structure (lines 423-475), Inter-package dependencies (478-485), Change Manifest (502-547), Resolved Technical Question #5 (`Slot.nodeId` for `validate` deep-links).
- **`docs/adr/0001-style-dictionary-for-tokens.md`** — `init` scaffolds `style-dictionary.config.cjs`; no in-package runtime fallback.
- **`docs/adr/0003-one-way-sync.md`** — `pull` overwrites generated portions unconditionally.
- **`docs/adr/0004-functional-pipeline.md`** — pipeline is `Transform[]`; transforms pure synchronous; `runPipeline` orchestrates.
- **`docs/adr/0005-typescript-config.md`** — TS-only config; loaded with `jiti`/`tsx`/Bun-native.
- **`docs/adr/0006-license-mit.md`** — project is MIT.
- **`docs/adr/0007-multi-package-architecture.md`** — synchronized fixed-versioning; subpath re-exports.

All directives are honored by the locked decisions in CONTEXT.md. The planner verifies compliance during `gsd-plan-phase`.

---

## Sources

### Primary (HIGH confidence)

- **`packages/{core,figma,mdx,style-dictionary}/src/`** — actual shipped source code of all four downstream packages. Specifically read 2026-05-10:
  - `packages/core/src/index.ts` (public surface — verifies `defineConfig`, `transforms`, `runPipeline`, `validateConfig`, `consoleLogger`, `warn`/`error`/`info`, `Issue`, `Logger`, `Emitter`, `SourceAdapter`, `Config`, `ResolvedConfig` are exported)
  - `packages/core/src/config/validate.ts` (verifies `validateConfig` throws plain `Error`, NOT `ZodError`)
  - `packages/core/src/config/types.ts` (verifies `Config` shape — `outDir` is optional)
  - `packages/core/src/config/schema.ts` (verifies Zod schema)
  - `packages/core/src/config/defineConfig.ts` (identity helper)
  - `packages/core/src/pipeline/runner.ts` (verifies `runPipeline` signature; throws on transform error)
  - `packages/core/src/interfaces/{adapter,emitter,issue,logger}.ts` (verifies `EmitContext.outDir` documented absolute, `Issue.source` enum, `Logger` shape, `consoleLogger` reference impl)
  - `packages/figma/src/source.ts` (verifies `figmaSource()` factory; `name: 'figma'`; reads `process.env.FIGMA_TOKEN`)
  - `packages/figma/src/client/errors.ts` (verifies `FigmaApiError` shape)
  - `packages/figma/src/client/retry.ts` (verifies retry semantics; rate-limit-exhausted message)
  - `packages/mdx/src/emitter.ts` (verifies `mdxEmitter` reads `ctx.outDir`; emits `name: 'mdx'`)
  - `packages/style-dictionary/src/defaultSdConfig.ts` (verifies `Array<Config>` shape with light + dark)
  - `packages/style-dictionary/src/emitter.ts` (verifies `name: 'style-dictionary'`; reads `opts.sourceDir ?? ctx.outDir`)
  - `packages/style-dictionary/src/runner/errors.ts` (verifies `SdConfigMissingError` shape + message)
  - `packages/cli/{src/index.ts,src/{figma,mdx,style-dictionary}.ts,bin/designspec.mjs,package.json,tsup.config.ts,vitest.config.ts}` (Phase 1 scaffolding state)
- **`docs/technical-spec.md`** lines 371-475, 502-547 — CLI surface, error handling, project structure, change manifest schema.
- **`docs/backlog.md`** lines 357-436 — Epic G (G1–G8) acceptance criteria.
- **`docs/adr/{0001,0003,0004,0005,0006,0007}.md`** — locked architecture decisions.
- **`docs/prd.md`** lines 123-133 — Resolved Decisions #1-#8 (especially #6 for change manifest).
- **`.planning/REQUIREMENTS.md`** lines 31-34 — REQ-cli-commands, REQ-error-messages, REQ-validate-hygiene, REQ-change-manifest verbatim.
- **`.planning/ROADMAP.md`** lines 131-142 — Phase 7 goal + success criteria.
- **`.planning/PROJECT.md`** `<decisions>` block — D-01..D-07.
- **`.planning/phases/{04,05,06}-*/06-07-SUMMARY.md`** — closing-plan templates from prior phases.

### Secondary (MEDIUM confidence)

- **commander v14 README + changelog** — nested subcommands, `exitOverride`, error handling, v14 breaking changes. Verified at github.com/tj/commander.js (2026-05-10).
- **jiti v2 README** — `createJiti(import.meta.url).import(path)` API; `alias`, `tsconfigPaths`, `nativeModules`, `transformModules` options. Verified at github.com/unjs/jiti (2026-05-10).
- **chalk v5 docs** — ESM-only; `chalk.level = 0` for explicit color disable.
- **ora v9 release notes** — Node 20 requirement; no API change vs v8.
- **`npm view {commander,jiti,chalk,ora} version`** — live registry check 2026-05-10.

### Tertiary (LOW confidence — flagged for validation)

- None. All claims verified at HIGH or MEDIUM.

---

## Metadata

**Confidence breakdown:**

- Standard stack: **HIGH** — all four new deps verified live `npm view`; all integration points verified against shipped source code in `packages/{core,figma,mdx,style-dictionary}/src/`.
- Architecture: **HIGH** — patterns derived from Phase 4/5/6 precedent (split-form barrels, per-package drift tests, bundled changesets, copy-helpers convention) plus locked CONTEXT.md decisions.
- Pitfalls: **HIGH** — Pitfalls 1, 3, 4, 6, 11 verified against shipped source code 2026-05-10. Pitfalls 2, 5 verified against commander v14 docs. Pitfalls 7-10, 12 derived from established Node CLI patterns + CONTEXT.md decisions.

**Research date:** 2026-05-10

**Valid until:** 2026-06-09 (30 days — stable npm registry; commander/jiti/chalk/ora release cadence is monthly-ish but breaking changes have always come with major bumps).

## RESEARCH COMPLETE
