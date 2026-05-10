---
phase: 7
slug: cli-integration
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-10
---

# Phase 7 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> Source of truth for Validation Architecture is `07-RESEARCH.md` § Validation Architecture; this file extracts the actionable per-task map and sampling-rate contract.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (existing in monorepo via `packages/*/vitest.config.ts`) |
| **Config file** | `packages/cli/vitest.config.ts` (Wave 0 creates) |
| **Quick run command** | `pnpm --filter @designspec/cli test --run` |
| **Full suite command** | `pnpm -w test` |
| **Estimated runtime** | ~12s quick (CLI only); ~45s full (all packages) |

---

## Sampling Rate

- **After every task commit:** Run `pnpm --filter @designspec/cli test --run`
- **After every plan wave:** Run `pnpm -w test && pnpm -w typecheck`
- **Before `/gsd-verify-work`:** Full suite must be green; `pnpm -w build` must succeed
- **Max feedback latency:** 15 seconds (quick); 60 seconds (full)

---

## Per-Task Verification Map

> Tasks are organised by plan (01..08 per CONTEXT D7-03 decomposition). Test-type abbreviations: U=unit, I=integration, E=e2e (real adapter+emitter), D=determinism, X=exit-code, M=manual.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 7-01-01 | 01 | 0 | REQ-cli-commands | T-7-01 | Package scaffold builds clean; `bin` entry executable | U | `pnpm --filter @designspec/cli build` | ❌ W0 | ⬜ pending |
| 7-01-02 | 01 | 0 | REQ-cli-commands | — | Test infrastructure runs (vitest + tsx runner) | U | `pnpm --filter @designspec/cli test --run` | ❌ W0 | ⬜ pending |
| 7-01-03 | 01 | 0 | REQ-error-messages | T-7-02 | `ConfigValidationError` extends Error; carries `issues: ZodIssue[]` | U | `pnpm --filter @designspec/cli test errors --run` | ❌ W0 | ⬜ pending |
| 7-01-04 | 01 | 0 | REQ-error-messages | T-7-02 | `mapErrorToExitCode` returns categorised codes (auth=2, fig=3, rate=4, cfg=5, ir=6, emit=7, gen=1) | U | `pnpm --filter @designspec/cli test exitCode --run` | ❌ W0 | ⬜ pending |
| 7-01-05 | 01 | 0 | REQ-cli-commands | — | `runCli(argv)` returns exit code; never calls `process.exit` directly | U | `pnpm --filter @designspec/cli test runCli --run` | ❌ W0 | ⬜ pending |
| 7-02-01 | 02 | 1 | REQ-cli-commands | T-7-03 | `loadConfig()` resolves `designspec.config.ts` via jiti; returns typed `Config` | U | `pnpm --filter @designspec/cli test loadConfig --run` | ❌ W0 | ⬜ pending |
| 7-02-02 | 02 | 1 | REQ-cli-commands | T-7-03 | `loadConfig()` throws `ConfigValidationError` on schema fail | U | `pnpm --filter @designspec/cli test loadConfig --run` | ❌ W0 | ⬜ pending |
| 7-02-03 | 02 | 1 | REQ-cli-commands | T-7-04 | Missing config returns exit 5 with helpful message | U | `pnpm --filter @designspec/cli test loadConfig --run` | ❌ W0 | ⬜ pending |
| 7-02-04 | 02 | 1 | REQ-cli-commands | — | Path resolution from `cwd` works for monorepo + nested invocation | U | `pnpm --filter @designspec/cli test loadConfig --run` | ❌ W0 | ⬜ pending |
| 7-03-01 | 03 | 1 | REQ-cli-commands | T-7-05 | `init` writes 3 files: `designspec.config.ts`, `style-dictionary.config.cjs`, `AGENT.md` | I | `pnpm --filter @designspec/cli test init --run` | ❌ W0 | ⬜ pending |
| 7-03-02 | 03 | 1 | REQ-cli-commands | T-7-05 | `init` refuses overwrite (warns, exit 1) when any target exists | I | `pnpm --filter @designspec/cli test init --run` | ❌ W0 | ⬜ pending |
| 7-03-03 | 03 | 1 | REQ-cli-commands | T-7-05 | `style-dictionary.config.cjs` re-uses `defaultSdConfig` (verified by importing emitted file) | I | `pnpm --filter @designspec/cli test init --run` | ❌ W0 | ⬜ pending |
| 7-03-04 | 03 | 1 | REQ-cli-commands | T-7-05 | `serializeCjs(defaultSdConfig)` emits `module.exports = [{...}, {...}]` (Array path, not Object path) | U | `pnpm --filter @designspec/cli test serializeCjs --run` | ❌ W0 | ⬜ pending |
| 7-03-05 | 03 | 1 | REQ-cli-commands | — | `init` creates files atomically via `fs.writeFile` with `wx` flag (no partial writes on collision) | I | `pnpm --filter @designspec/cli test init --run` | ❌ W0 | ⬜ pending |
| 7-04-01 | 04 | 2 | REQ-cli-commands, REQ-change-manifest | T-7-06 | `pull` runs token + component flows independently; partial failure of one does not skip the other | I | `pnpm --filter @designspec/cli test pull-orchestration --run` | ❌ W0 | ⬜ pending |
| 7-04-02 | 04 | 2 | REQ-non-functional/determinism | T-7-08 | Re-running `pull` against unchanged Figma JSON produces zero file changes (`git status --porcelain` empty) | D | `pnpm --filter @designspec/cli test pull-determinism --run` | ❌ W0 | ⬜ pending |
| 7-04-03 | 04 | 2 | REQ-non-functional/determinism | T-7-08 | `source.pulledAt` field is stripped before emit (verified: emitted MDX/SD source contains no timestamp) | D | `pnpm --filter @designspec/cli test pull-determinism --run` | ❌ W0 | ⬜ pending |
| 7-04-04 | 04 | 2 | REQ-cli-commands | T-7-07 | `pull --dry-run` writes nothing (`fs.stat` on output paths fails); reports planned writes | I | `pnpm --filter @designspec/cli test pull-dry-run --run` | ❌ W0 | ⬜ pending |
| 7-04-05 | 04 | 2 | REQ-change-manifest | T-7-09 | `.designspec/last-pull.json` schema includes `schemaVersion: 1`; lists `components.{added,modified,removed}` keyed by `Component.id` | I | `pnpm --filter @designspec/cli test manifest-schema --run` | ❌ W0 | ⬜ pending |
| 7-04-06 | 04 | 2 | REQ-change-manifest | T-7-09 | Single-variant change → `components.modified` contains exactly that component's id (not a name match) | I | `pnpm --filter @designspec/cli test manifest-localized --run` | ❌ W0 | ⬜ pending |
| 7-04-07 | 04 | 2 | REQ-change-manifest | T-7-09 | Removed-in-Figma component → MDX file deleted AND listed under `components.removed` | I | `pnpm --filter @designspec/cli test manifest-removal --run` | ❌ W0 | ⬜ pending |
| 7-05-01 | 05 | 2 | REQ-validate-hygiene | T-7-10 | `validate` returns Issue[] aggregated across source + transforms; exit 0 with no issues | I | `pnpm --filter @designspec/cli test validate-collect --run` | ❌ W0 | ⬜ pending |
| 7-05-02 | 05 | 2 | REQ-validate-hygiene | T-7-10 | Default text renders one issue per line: `<severity>: <message> [<location>] <figmaUrl>` | U | `pnpm --filter @designspec/cli test validate-text --run` | ❌ W0 | ⬜ pending |
| 7-05-03 | 05 | 2 | REQ-validate-hygiene | T-7-10 | `validate --json` emits `{ issues: Issue[] }` matching CON-issue-shape exactly | U | `pnpm --filter @designspec/cli test validate-json --run` | ❌ W0 | ⬜ pending |
| 7-05-04 | 05 | 2 | REQ-validate-hygiene | T-7-10 | `validate` writes nothing (`git status --porcelain` empty after run on broken file) | I | `pnpm --filter @designspec/cli test validate-hygiene --run` | ❌ W0 | ⬜ pending |
| 7-06-01 | 06 | 2 | REQ-error-messages | T-7-11 | Auth failure → exit 2; message contains `figmaToken` hint | X | `pnpm --filter @designspec/cli test exit-codes --run` | ❌ W0 | ⬜ pending |
| 7-06-02 | 06 | 2 | REQ-error-messages | T-7-11 | Figma API error (non-rate-limit) → exit 3 | X | `pnpm --filter @designspec/cli test exit-codes --run` | ❌ W0 | ⬜ pending |
| 7-06-03 | 06 | 2 | REQ-error-messages | T-7-11 | Rate-limit-after-retries (429 + retryable=false) → exit 4 | X | `pnpm --filter @designspec/cli test exit-codes --run` | ❌ W0 | ⬜ pending |
| 7-06-04 | 06 | 2 | REQ-error-messages | T-7-11 | Config validation error → exit 5 | X | `pnpm --filter @designspec/cli test exit-codes --run` | ❌ W0 | ⬜ pending |
| 7-06-05 | 06 | 2 | REQ-error-messages | T-7-11 | IR/transform error → exit 6 | X | `pnpm --filter @designspec/cli test exit-codes --run` | ❌ W0 | ⬜ pending |
| 7-06-06 | 06 | 2 | REQ-error-messages | T-7-11 | Emitter error → exit 7 | X | `pnpm --filter @designspec/cli test exit-codes --run` | ❌ W0 | ⬜ pending |
| 7-06-07 | 06 | 2 | REQ-error-messages | T-7-11 | Generic/unknown error → exit 1 | X | `pnpm --filter @designspec/cli test exit-codes --run` | ❌ W0 | ⬜ pending |
| 7-07-01 | 07 | 3 | All | — | E2E: real Figma JSON fixture → `init && pull` produces tokens/ + ≥3 component MDX files | E | `pnpm --filter @designspec/cli test e2e --run` | ❌ W0 | ⬜ pending |
| 7-07-02 | 07 | 3 | REQ-non-functional/determinism | — | E2E: second `pull` produces zero diff (full pipeline) | E | `pnpm --filter @designspec/cli test e2e-determinism --run` | ❌ W0 | ⬜ pending |
| 7-07-03 | 07 | 3 | REQ-validate-hygiene | — | E2E: deliberately broken Figma fixture → `validate` reports issues; `--json` parses to schema-conformant Issue[] | E | `pnpm --filter @designspec/cli test e2e-validate --run` | ❌ W0 | ⬜ pending |
| 7-08-01 | 08 | 3 | REQ-cli-commands | — | `pnpm -w build` succeeds; `bin/designspec` is executable on Node 20 + 22 | I | `pnpm -w build && node packages/cli/dist/cli.js --version` | ❌ W0 | ⬜ pending |
| 7-08-02 | 08 | 3 | REQ-change-manifest | — | Manifest schema TypeScript type exported from `@designspec/cli` and committed under semver | U | `pnpm --filter @designspec/cli test manifest-export --run` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `packages/cli/package.json` — declares deps (commander@^14, jiti@^2, chalk@^5, ora@^9, zod@^3) and `bin` entry
- [ ] `packages/cli/tsconfig.json` — extends repo base
- [ ] `packages/cli/vitest.config.ts` — vitest config for CLI tests
- [ ] `packages/cli/src/cli.ts` — entry stub with `runCli(argv)` and `program.exitOverride()`
- [ ] `packages/cli/src/errors/index.ts` — `ConfigValidationError`, error class hierarchy
- [ ] `packages/cli/src/errors/exitCode.ts` — `mapErrorToExitCode` discriminator
- [ ] `packages/cli/test/__fixtures__/figma-snapshot.json` — committed Figma JSON for E2E
- [ ] `packages/cli/test/helpers/runCli.ts` — invokes `main(argv)` directly, returns exit code

*All tests are RED at Wave 0 entry — TDD mode is on for plans 02..06.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Real Figma file → `pull` produces useful tokens + 3+ MDX files | Acceptance #1 | Requires live Figma token + real file URL; cannot commit to repo | Set `FIGMA_TOKEN`; create `designspec.config.ts` pointing at example file; run `designspec init && designspec pull`; visually verify outputs |
| `figmaUrl` deep links resolve in browser | REQ-validate-hygiene | URL correctness can only be verified by clicking | Run `designspec validate` against fixture with known issues; click `figmaUrl` in output; confirm Figma opens at the offending node |
| Spinner UX (`ora`) renders correctly in different terminals | REQ-error-messages | Terminal-rendering is environment-dependent | Run `designspec pull` in: (a) plain bash, (b) zsh, (c) Warp, (d) tmux; confirm no garbled output, no leftover spinner on Ctrl+C |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 15s (quick) / < 60s (full)
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
