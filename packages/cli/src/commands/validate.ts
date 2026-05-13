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
import { printErrorAndMap } from '../errors/printError.js'
import { formatIssuesJson } from '../format/jsonFormatter.js'
import { formatIssuesText } from '../format/textFormatter.js'
import { filterLogger } from '../log/filterLogger.js'
import { LoggerWithCapture } from '../log/loggerCapture.js'
import { silentLogger } from '../log/silentLogger.js'
import { readSourceMetaIfPresent, resolveArtifactsDir } from '../util/sourceMeta.js'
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
   * Verbose mode (quick-260511-mlv). When `true`, the inner logger is
   * `filterLogger(consoleLogger, { verbose: true })` which forwards debug
   * calls verbatim (surfacing the Figma client's GET-attempt stream and
   * pipeline debug trace). When `false`/undefined, debug is dropped at the
   * CLI logger layer. Ignored when `opts.log` is set (test-seam contract)
   * OR when `--json` is set (json mode wins per CONTEXT.md locked decision).
   */
  verbose?: boolean
  /**
   * Inner logger for `LoggerWithCapture`. Default
   * `filterLogger(consoleLogger, { verbose })`; in `--json` mode the default
   * flips to `silentLogger()` so console writes don't interleave with the
   * JSON output on stdout. When set, the wrapper is bypassed entirely
   * (test-seam contract).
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
/**
 * Resolve the user-supplied `artifactsDir` override from the figma source
 * adapter options (mirrors `pull.ts:resolveArtifactsDirOverride`). Returns
 * `undefined` when the source isn't figma OR the user didn't set the
 * override — `resolveArtifactsDir` then falls back to `'.designspec/figma'`.
 */
function resolveValidateArtifactsDirOverride(
  config: ResolvedConfig & { outDir?: string },
): string | undefined {
  if (config.source.name !== 'figma')
    return undefined
  const override = (config.source as { artifactsDir?: unknown }).artifactsDir
  if (typeof override === 'string' && override.length > 0)
    return override
  return undefined
}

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
  // Logger derivation (quick-260511-mlv three-branch logic):
  //   1. opts.log set    → use it verbatim (TEST SEAM — bypasses filter).
  //   2. opts.json true  → silentLogger() so JSON stdout stays clean
  //                        (--json wins over --verbose per CONTEXT.md
  //                        locked decision; both flags coexisting MUST
  //                        keep stdout parseable).
  //   3. else            → filterLogger(consoleLogger, { verbose }) so the
  //                        GET-attempt debug chatter from the figma client
  //                        is filtered at the CLI logger layer (production
  //                        path).
  const innerLog: Logger = opts.log
    ?? (opts.json
      ? silentLogger()
      : filterLogger(consoleLogger, { verbose: opts.verbose === true }))

  // Step 1 — load config (or use the test seam).
  let config: ResolvedConfig & { outDir?: string }
  // configDir is forwarded into `SourceContext` so adapters that load sibling
  // files (figma's variables.json fallback) resolve paths against the user's
  // config location. Test seam paths fall back to `cwd` because `__testConfig`
  // tests never exercise the file-fallback path.
  let configDir: string = cwd
  // Step 2 — wrap logger to capture source-adapter Issues (Phase 4 D4-29 channel).
  // Built BEFORE Step 1's catch so the loadConfig path can emit a curated
  // `Loading config…` info line via captureLog (which propagates to both
  // the user-visible stderr/stdout AND the captured Issue stream).
  const captureLog = new LoggerWithCapture(innerLog)
  if (opts.__testConfig !== undefined) {
    config = opts.__testConfig
  }
  else {
    innerLog.info('Loading config…')
    try {
      const loaded = await loadConfig({
        cwd,
        ...(opts.configOverride !== undefined ? { configOverride: opts.configOverride } : {}),
      })
      config = loaded.config
      configDir = loaded.configDir
    }
    catch (err) {
      return printErrorAndMap(err, { json: opts.json === true })
    }
  }

  // Step 3 — source.pull. May throw FigmaApiError → exit 2/3/4 via mapper.
  // Curated info line names the source + figma fileId (when resolvable) so
  // the user sees which stage is running even at the default level.
  const fileIdForInfo = resolveFileId(config, opts.__testFileId)
  const sourceLabel = config.source.name === 'figma' && fileIdForInfo !== undefined
    ? `Fetching from source 'figma' (file ${fileIdForInfo})…`
    : `Fetching from source '${config.source.name}'…`
  innerLog.info(sourceLabel)
  // Note: the curated info() lines emitted above go through innerLog, NOT
  // captureLog — they are STATUS messages, not Issues. Routing them
  // through captureLog would pollute manifest.issues / validate output
  // with cli-internal status records (which would break the canonical
  // 3-stream contract: source → transform → validate). The status lines
  // still reach the user-visible stderr at the default level because
  // innerLog is filterLogger(consoleLogger, …) — info is never filtered.
  let ir
  try {
    ir = await config.source.pull({ log: captureLog, configDir })
  }
  catch (err) {
    return printErrorAndMap(err, { json: opts.json === true })
  }

  // Step 4 — pipeline. Synchronous; throws on transform error → exit 6.
  // BOTH `config` AND `log` REQUIRED on the runCtx (Plan-checker B2).
  // Skip the curated info line when the pipeline is empty (locked decision:
  // at most ~5 status lines per command at the default level).
  if (config.pipeline.length > 0)
    innerLog.info(`Running pipeline (${config.pipeline.length} transforms)…`)
  let piped
  try {
    piped = runPipeline(ir, config.pipeline, { config, log: captureLog })
  }
  catch (err) {
    return printErrorAndMap(err, { kind: 'pipeline', json: opts.json === true })
  }

  // Step 5 — run validate-side hygiene checks (each Issue stamped `source: 'validate'`).
  innerLog.info('Running validate checks…')
  const validateIssues = runChecks(piped.ir)

  // Step 5b (Plan 08.1-08 D-36 / RESEARCH §11.1) — freshness threshold warn.
  //
  // Read `<artifactsDir>/source.meta.json` and warn for any artifact older
  // than `config.validate?.freshnessDays` (default 30 days per ADR-0009).
  //
  // Defensive Config read: `validate.freshnessDays` is OPTIONAL — Plan 08.1-08
  // decision (per `<interfaces>` in PLAN.md) is to NOT extend the
  // `@designspec/core` Config type at the end of the phase. The runtime
  // tolerates `undefined`. A future plan may add the field to the Config
  // type proper; the call site already accepts it.
  //
  // Warns flow through `innerLog.warn(...)` so they reach the user-visible
  // stderr surface but DO NOT pollute the structured `Issue[]` stream
  // (validate's canonical 3-stream contract is source → transform →
  // validate; freshness is a CLI-side advisory, not a hygiene Issue).
  const freshnessDays
    = (config as { validate?: { freshnessDays?: unknown } }).validate?.freshnessDays
  const threshold = typeof freshnessDays === 'number' && freshnessDays > 0
    ? freshnessDays
    : 30
  const artifactsDir = resolveArtifactsDir(
    configDir,
    resolveValidateArtifactsDirOverride(config),
  )
  const meta = readSourceMetaIfPresent(artifactsDir)
  if (meta) {
    const now = Date.now()
    for (const artifact of ['file', 'variables'] as const) {
      const fetchedAt = meta[artifact]?.fetchedAt
      if (!fetchedAt)
        continue
      const fetchedAtMs = new Date(fetchedAt).getTime()
      if (!Number.isFinite(fetchedAtMs))
        continue
      const ageDays = (now - fetchedAtMs) / 86_400_000
      if (ageDays > threshold) {
        innerLog.warn(
          `Figma artifact '${artifact}' was last fetched ${Math.floor(ageDays)} days ago `
          + `(threshold: ${threshold}). Re-run the plugin (or set source.${artifact}: 'rest' `
          + `and re-pull) to refresh.`,
        )
      }
    }
  }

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
  const finalCode = mapErrorToExitCode([], decorated)

  // quick-260511-mlv: when the computed exit code is non-zero, surface a
  // SINGLE summary line on stderr BEFORE returning. The detailed issue
  // list already printed via formatIssuesText/Json above; this line is the
  // grep-able marker that the run failed and why (which source channels
  // contributed). Skip when --json so the JSON output remains the only
  // structured signal on stdout — but per the locked CONTEXT.md decision,
  // the stderr summary is additive and parseable separately.
  if (finalCode !== 0) {
    const errorIssues = decorated.filter(i => i.severity === 'error')
    const sources = Array.from(new Set(errorIssues.map(i => i.source))).join(', ')
    process.stderr.write(
      `error: validate found ${errorIssues.length} error-severity issue(s) `
      + `(sources: ${sources}). See output above.\n`,
    )
  }
  return finalCode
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
      const parentOpts = cmd.parent?.opts() as { config?: string, verbose?: boolean } | undefined
      const code = await runValidate({
        ...(options.json !== undefined ? { json: options.json } : {}),
        ...(parentOpts?.config !== undefined ? { configOverride: parentOpts.config } : {}),
        ...(parentOpts?.verbose === true ? { verbose: true } : {}),
      })
      if (code !== 0)
        throw new ExitError(code)
    })
}
