# Phase 7: CLI integration - Discussion Log (Assumptions Mode)

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions captured in CONTEXT.md — this log preserves the analysis.

**Date:** 2026-05-10
**Phase:** 07-cli-integration
**Mode:** assumptions
**Areas analyzed:** Internal directory layout & plan decomposition; Config loader strategy; commander API shape & pull subcommand pattern; Change-manifest module location & hashing strategy; init command serialization, refusal-to-overwrite & AGENT.md sourcing; Validate command execution path & Issue source-tag aggregation; Partial-failure semantics & exit-code mapping

## Assumptions Presented

### Internal directory layout & plan decomposition
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Adopt `src/{commands,config-loader,manifest,formatting,errors}/` + top-level `cli.ts` + `bin/designspec.mjs` shim. Decompose Epic G into 8 atomic plans (07-01 wave-0 through 07-08 wave-3 changeset) following Phase 6 wave rhythm. | Likely | `docs/technical-spec.md:462-470`, `docs/backlog.md:357-436`, Phase 4 D4-06, Phase 5 D5-01, Phase 6 D6-01 |

### Config loader strategy (G2)
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Use `jiti` v2 in-process loader for `designspec.config.ts` (then `.js`/`.mjs`/`.cjs`); walks up from `process.cwd()`; honors `--config <path>` override; runs `validateConfig()` from core; resolves relative paths against config-file directory → `ResolvedConfig`. | Likely | ADR-0005 lists jiti/tsx/Bun-native; `docs/backlog.md:372`; `packages/core/src/config/types.ts:29-31`; Phase 2 D2-15 invariant |

### commander API shape and pull subcommand pattern (G3, G5)
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Use `commander` v13.x with literal subcommand syntax matching `docs/technical-spec.md:375-383` verbatim. `pull tokens`/`pull components` are real subcommands (NOT `--scope` flag). Filtering by `Emitter.name`. | Confident | `docs/technical-spec.md:373` + `docs/backlog.md:379` name commander; subcommand syntax verbatim in spec; `Emitter.name` documented stable per Phase 5 D5-16 + Phase 6 D6-17 |

### Change-manifest module location and hashing strategy (G8)
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| Manifest writer lives entirely in `packages/cli/src/manifest/`; schema TS type re-exported from CLI public surface under semver. Content hash via `node:crypto.createHash('sha256').digest('hex').slice(0, 16)`. Stable JSON via in-package recursive sorted-key stringifier (~50 LOC, no `safe-stable-stringify` dep). Identity matching via `Component.id`/`TokenVariable.id` (Figma `key` per Phase 4 D4-12). | Likely | `docs/technical-spec.md:485` (core has zero internal deps); Backlog G8 acceptance criterion at `docs/backlog.md:425-436`; PRD Resolved Decision #6; Phase 4 D4-12; SHA-256 in `node:crypto` is built-in |

### init command serialization, refusal-to-overwrite, and AGENT.md sourcing (G4)
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| `init` writes 3 files independently to `process.cwd()`: `designspec.config.ts` (TS template literal), `style-dictionary.config.cjs` (custom `serializeCjs(defaultSdConfig)` walks `Array<Config>` literal-typed structure with function-value support), `AGENT.md` (embedded TS string constant). Each file checked independently with `fs.access`; existing → warn to stderr, skip, continue; exit 1 if any skipped (unless `--force`). | Likely | Backlog G4:390 verbatim; ROADMAP success criterion #1; Phase 6 D6-16 (defaultSdConfig is `Array<Config>`); `JSON.stringify` cannot serialize functions; tsup config has no asset-copy plugin in current shape |

### Validate command execution path and Issue source-tag aggregation (G6)
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| `validate` runs `figmaSource().pull(ctx)` → `runPipeline()` → validate-side hygiene checks (no emitters). Aggregates 3 issue streams: (a) source-adapter issues via `LoggerWithCapture` proxy that records `ctx.log.warn/error` → `Issue[]` (Phase 4 D4-29 explicitly deferred), (b) `runPipeline().issues` (`source: 'transform'`), (c) validate-side checks (`source: 'validate'`). Pre-builds `figmaUrl` deep links from CLI-local builder. | Likely | Phase 4 D4-29 explicitly noted "accumulation channel is added in Phase 7"; `docs/technical-spec.md:389-410`; `docs/backlog.md:404-410`; `Issue.source` enum locked; `SourceAdapter`/`SourceContext` semver-committed per ADR-0007 |

### Partial-failure semantics and exit-code mapping (G5, G7)
| Assumption | Confidence | Evidence |
|------------|-----------|----------|
| `pull` runs token + component flows under independent try/catch in `pull/runEmitters.ts`. Both emitters always run regardless of either failing. Exit-code mapper at `errors/exitCode.ts` walks caught errors + aggregated `EmitResult.issues`, maps to highest-priority code per CON-error-handling (priority order: 2 > 3 > 4 > 5 > 6 > 7 > 1). `instanceof FigmaApiError`/`SdConfigMissingError`/`ZodError` checks. Pipeline failure aborts before emitters (Backlog G5 scopes partial-failure to *emitter* failure). | Likely | Phase 6 D6-13 explicitly noted CLI maps `EmitResult.issues` error → exit 7; `packages/figma/src/client/errors.ts:24`, `packages/style-dictionary/src/runner/errors.ts:20` (typed error classes); REQ-error-messages locks exit codes per `docs/technical-spec.md:412-421`; Phase 1 D1-04 fixed-versioning means single instanceof works |

## Corrections Made

No corrections — all 7 assumptions confirmed by user via "Yes, proceed" on the assumptions confirmation gate.

## Auto-Resolved

Not applicable — interactive mode (no `--auto` flag).

## External Research

No external research subagent was spawned. The analyzer flagged five "Needs External Research" topics for planner-time validation (NOT discussion-time blockers):

1. **commander v13 vs v12 vs v11 cold-start cost on Node 22** — verify v13 subcommand support shape and `--help` output; planner validates in Wave 0.
2. **`jiti` v2 ESM-import behavior on TypeScript config files that import from `designspec`** — verify `jiti.import()` honors the project's `node_modules` resolution and the CLI's `exports` map (`packages/cli/package.json:6-23`); planner validates in Wave 0.
3. **Style Dictionary v5 stdout/stderr capture for non-TTY mode** — Phase 6 D6-13 set `log: { warnings: 'disabled', verbosity: 'silent' }` in `defaultSdConfig`; CLI may need additional logger hook subscription; planner verifies via SD v5 API in Wave 0.
4. **`ora` v8 + `chalk` v5 ESM-only compatibility with the CLI's dual ESM+CJS build** — both libraries are ESM-only since v5/v8; the CLI's `dist/index.cjs` must use dynamic `import()` for both, OR the CLI may ship `cli.ts` as ESM-only since `bin/designspec.mjs` is `.mjs` natively; planner resolves the build-config decision early.
5. **Behavior of Node 22's `fs.access` on Windows for the three `init` overwrite checks** — confirm `fs.access(absolutePath, fs.constants.F_OK)` semantics on Windows match Linux/macOS; planner validates with cross-platform integration test on `windows-latest` CI matrix.

These are all build-time / Wave-0 verifications that fit naturally into the planner's research and execution flow; surfacing them at discussion time would not have changed the locked architectural decisions.
