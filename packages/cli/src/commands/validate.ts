import type {
  Issue,
  Logger,
  ResolvedConfig,
} from '@designspec/core'
/**
 * `validate` command (Phase 7 Plan 05 D7-16 + REQ-validate-hygiene).
 *
 * Execution path mirrors `pull` BUT invokes NO emitters and writes nothing
 * to disk. Steps:
 *
 *   1. Load config (Plan 02 `loadConfig`) or use the `__testConfig` seam.
 *   2. Wrap the inner logger with `LoggerWithCapture` so source-adapter
 *      `ctx.log.{info,warn,error}` calls surface in the validate output's
 *      `source: 'source'` group (Phase 4 D4-29 channel).
 *   3. `source.pull(ctx)` → IR (FigmaApiError → exit 2/3/4 via mapper).
 *   4. `runPipeline(ir, config.pipeline, { config, log: captureLog })` —
 *      both `config` AND `log` are REQUIRED on the runCtx (per
 *      `packages/core/src/pipeline/types.ts:20-24`). Pipeline-reported
 *      Issues are already stamped `source: 'transform'` by the runner.
 *   5. Run validate-side hygiene checks via `runChecks(piped.ir)` — each
 *      result Issue is stamped `source: 'validate'` at the check site.
 *   6. Aggregate three streams in CANONICAL ORDER (RESEARCH Pitfall 12):
 *      `source → transform → validate`. (Emitter Issues are absent here
 *      because validate runs no emitters.)
 *   7. Decorate Issues whose `location.figmaNodeId` is set with `figmaUrl`
 *      via `buildFigmaUrl(fileId, nodeId)` — ONLY when the source adapter
 *      is `'figma'` AND the fileId is readable.
 *   8. Output: text via `formatIssuesText` (default) or JSON via
 *      `formatIssuesJson` (`--json`).
 *   9. Exit 0 on no error-severity issues; exit 6 otherwise (D7-16 step 10
 *      default — warns are non-blocking).
 *
 * The plan-checker requirements are honoured:
 *   - B1: `silentLogger` is imported from `'../log/silentLogger.js'`
 *     (production source — NOT from `'../../tests/helpers/silentLogger.js'`).
 *   - B2: `runPipeline(...)` is invoked with `{ config, log: captureLog }`
 *     — both fields REQUIRED.
 *   - LoggerWithCapture is imported from `'../log/loggerCapture.js'` (Plan 04
 *     ships the canonical class).
 *
 * REQ-validate-hygiene: this command writes NOTHING to disk. The
 * post-condition `git status --porcelain` returns empty after a run on a
 * broken fixture.
 */
import type { Command } from 'commander'
import process from 'node:process'
import { consoleLogger, runPipeline } from '@designspec/core'
import { loadConfig } from '../config/loadConfig.js'
import { mapErrorToExitCode } from '../errors/exitCode.js'
import { formatIssuesJson } from '../format/jsonFormatter.js'
import { formatIssuesText } from '../format/textFormatter.js'
import { LoggerWithCapture } from '../log/loggerCapture.js'
import { silentLogger } from '../log/silentLogger.js'
import { runChecks } from '../validate/checks/index.js'
import { buildFigmaUrl } from '../validate/figmaUrl.js'
import { ExitError } from './pull.js'

export interface ValidateOptions {
  /** Output `{ issues: Issue[] }` JSON to stdout instead of human text. */
  json?: boolean
  /** `--config <path>` override. Forwarded to loadConfig. */
  configOverride?: string
  /** Default `process.cwd()`. */
  cwd?: string
  /**
   * Inner logger for `LoggerWithCapture`. Default `consoleLogger`; in
   * `--json` mode the default flips to `silentLogger()` so console writes
   * don't interleave with the JSON output on stdout.
   */
  log?: Logger
  /**
   * Test seams — bypass `loadConfig` for unit-style integration tests.
   * Production callers MUST NOT pass these.
   */
  __testConfig?: ResolvedConfig & { outDir: string }
  __testFileId?: string
}

/**
 * Decorate Issues whose `location.figmaNodeId` is set with a pre-built
 * `figmaUrl`. ONLY runs when:
 *   - the source adapter's `name` is exactly `'figma'`, AND
 *   - a non-empty `fileId` is available.
 *
 * Non-Figma sources (hypothetical in v1; v2 candidate) get no URL — the
 * `figmaUrl` field is intentionally Figma-specific (CON-issue-shape).
 */
function decorateWithFigmaUrl(
  issues: Issue[],
  sourceName: string,
  fileId: string | undefined,
): Issue[] {
  if (sourceName !== 'figma' || !fileId)
    return issues
  return issues.map((issue) => {
    const nodeId = issue.location?.figmaNodeId
    if (!nodeId)
      return issue
    return {
      ...issue,
      location: { ...issue.location, figmaUrl: buildFigmaUrl(fileId, nodeId) },
    }
  })
}

/**
 * Resolve the Figma fileId for `figmaUrl` deep-link decoration (mirrors
 * `pull.ts:resolveFileId`).
 *
 * Post Phase 7 CR-01 fix: `figmaSource()` (Phase 4 `@designspec/figma`) now
 * exposes a read-only `fileId` field on the returned adapter. Production
 * callers read it directly off `config.source.fileId` — no structural
 * duck-typing through `opts`.
 *
 * The `__testFileId` test seam remains useful for tests that wire a
 * `fakeFigmaSource` (which builds a generic `SourceAdapter` without a
 * `fileId` field).
 *
 * Returns `undefined` (not a sentinel) when the source isn't Figma or
 * doesn't expose `fileId` — `decorateWithFigmaUrl` early-returns and the
 * issue's `figmaUrl` simply stays unset.
 */
function resolveFileId(
  config: ResolvedConfig & { outDir?: string },
  testFileId: string | undefined,
): string | undefined {
  if (testFileId !== undefined)
    return testFileId
  if (config.source.name === 'figma') {
    const fileId = (config.source as { fileId?: unknown }).fileId
    if (typeof fileId === 'string' && fileId.length > 0)
      return fileId
  }
  return undefined
}

export async function runValidate(opts: ValidateOptions = {}): Promise<number> {
  const cwd = opts.cwd ?? process.cwd()
  // In --json mode, default the inner logger to silentLogger so the JSON on
  // stdout is not polluted by interleaved console output.
  const innerLog: Logger = opts.log ?? (opts.json ? silentLogger() : consoleLogger)

  // Step 1 — load config (or use the test seam).
  let config: ResolvedConfig & { outDir?: string }
  // configDir is forwarded into `SourceContext` so adapters that load sibling
  // files (figma's variables.json fallback) resolve paths against the user's
  // config location. Test seam paths fall back to `cwd` because `__testConfig`
  // tests never exercise the file-fallback path.
  let configDir: string = cwd
  if (opts.__testConfig !== undefined) {
    config = opts.__testConfig
  }
  else {
    try {
      const loaded = await loadConfig({
        cwd,
        ...(opts.configOverride !== undefined ? { configOverride: opts.configOverride } : {}),
      })
      config = loaded.config
      configDir = loaded.configDir
    }
    catch (err) {
      return mapErrorToExitCode([{ error: err }], [])
    }
  }

  // Step 2 — wrap logger to capture source-adapter Issues (Phase 4 D4-29 channel).
  const captureLog = new LoggerWithCapture(innerLog)

  // Step 3 — source.pull. May throw FigmaApiError → exit 2/3/4 via mapper.
  let ir
  try {
    ir = await config.source.pull({ log: captureLog, configDir })
  }
  catch (err) {
    return mapErrorToExitCode([{ error: err }], [])
  }

  // Step 4 — pipeline. Synchronous; throws on transform error → exit 6.
  // BOTH `config` AND `log` REQUIRED on the runCtx (Plan-checker B2).
  let piped
  try {
    piped = runPipeline(ir, config.pipeline, { config, log: captureLog })
  }
  catch (err) {
    return mapErrorToExitCode([{ error: err, kind: 'pipeline' }], [])
  }

  // Step 5 — run validate-side hygiene checks (each Issue stamped `source: 'validate'`).
  const validateIssues = runChecks(piped.ir)

  // Step 6 — aggregate 3 streams in canonical order: source → transform → validate.
  // Stamp `source: 'source'` on the captured records here (mirrors the
  // pull-side stamping at packages/cli/src/commands/pull.ts:192).
  const sourceIssues: Issue[] = captureLog.captured.map(c => ({ ...c, source: 'source' as const }))
  const allIssues: Issue[] = [
    ...sourceIssues,
    ...piped.issues,
    ...validateIssues,
  ]

  // Step 7 — decorate with figmaUrl when the source is Figma + fileId known.
  const fileId = resolveFileId(config, opts.__testFileId)
  const decorated = decorateWithFigmaUrl(allIssues, config.source.name, fileId)

  // Step 8 — output. Default: human text (one-line per Issue, grouped by source).
  // --json: structured `{ issues: Issue[] }` matching CON-issue-shape.
  if (opts.json) {
    process.stdout.write(formatIssuesJson(decorated))
  }
  else {
    const text = formatIssuesText(decorated)
    if (text.length > 0)
      process.stdout.write(`${text}\n`)
  }

  // Step 9 — exit code via the same mapper `pull` uses (Phase 7 WR-01 fix).
  // Pre-fix `validate` hand-rolled `hasError ? 6 : 0`, which disagreed with
  // `pull`'s `mapErrorToExitCode` for the same source-adapter Issue
  // (pull → 7, validate → 6). With the per-source escalation in the mapper
  // (`source` → 3, `transform`/`validate` → 6, `emitter` → 7), validate now
  // emits the SAME exit code as pull for the SAME aggregated Issues —
  // satisfying CON-error-handling's invariant that "the same condition
  // produces the same exit code regardless of command".
  return mapErrorToExitCode([], decorated)
}

/**
 * Wire `validate [--json]` onto a commander Program.
 *
 * Reads the root program's `--config` option (set by
 * `runCli.buildProgram()`) so users can run e.g.
 * `designspec --config ./alt.config.ts validate --json`.
 */
export function registerValidateCommand(program: Command): void {
  program
    .command('validate')
    .description('Validate Figma file hygiene; reports Issue[] in text or --json')
    .option('--json', 'Output structured Issue[] as JSON to stdout')
    .action(async (options: { json?: boolean }, cmd: Command) => {
      const config = (cmd.parent?.opts() as { config?: string } | undefined)?.config
      const code = await runValidate({
        ...(options.json !== undefined ? { json: options.json } : {}),
        ...(config !== undefined ? { configOverride: config } : {}),
      })
      if (code !== 0)
        throw new ExitError(code)
    })
}
