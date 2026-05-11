/**
 * `pull` command (Phase 7 Plan 04 D7-12 + D7-19 + D7-29).
 *
 * The integration point where Phases 4 + 5 + 6 finally compose end-to-end:
 *
 *   1. Load config (Plan 02 `loadConfig`).
 *   2. Wrap log with `LoggerWithCapture` so source-adapter `ctx.log.*` calls
 *      surface in the manifest's `issues[]` (REQ-change-manifest, checker W7).
 *   3. `source.pull(ctx)` → IR.
 *   4. `runPipeline(ir, config.pipeline, { config, log })` — both `config`
 *      AND `log` are REQUIRED on the runCtx (verified at
 *      `packages/core/src/pipeline/types.ts:20-24`).
 *   5. `stripPulledAt(ir)` — REQ-non-functional/determinism guard.
 *   6. `runEmitters(...)` with partial-failure semantics (D7-19).
 *   7. Build + write manifest (skipped on `--dryRun`).
 *   8. Exit code via `mapErrorToExitCode` (Plan 01 priority hierarchy).
 *
 * Subcommand routing (D7-12):
 *   - `pull`            → all emitters
 *   - `pull tokens`     → filter to `Emitter.name === 'style-dictionary'`
 *   - `pull components` → filter to `Emitter.name === 'mdx'`
 */
import type {
  Emitter,
  Ir,
  Issue,
  Logger,
  ResolvedConfig,
} from '@designspec/core'
import type { Command } from 'commander'
import process from 'node:process'
import { consoleLogger, runPipeline } from '@designspec/core'
import { loadConfig } from '../config/loadConfig.js'
import { stripPulledAt } from '../determinism/stripPulledAt.js'
import { mapErrorToExitCode } from '../errors/exitCode.js'
import { LoggerWithCapture } from '../log/loggerCapture.js'
import {
  buildManifest,
  readPreviousIr,
  readPreviousManifest,
  writeIr,
  writeManifest,
} from '../manifest/buildManifest.js'
import { runEmitters } from '../runEmitters.js'

export type PullScope = 'all' | 'tokens' | 'components'

export interface PullOptions {
  /** Which emitters run. Default `'all'`. */
  scope?: PullScope
  /** When `true`, emitters write nothing AND the manifest is NOT written. */
  dryRun?: boolean
  /** `--config <path>` override. Forwarded to loadConfig. */
  configOverride?: string
  /** Default `process.cwd()`. */
  cwd?: string
  /** Default `consoleLogger`. */
  log?: Logger
  /**
   * Test seams. Avoid using these in production calls.
   *
   * `__testConfig` — bypass loadConfig and use the provided ResolvedConfig.
   * `__testConfigDir` — directory to use as the manifest target when
   * __testConfig is set. Required when __testConfig is provided.
   * `__testPreviousIr` — pre-supplied previous IR for diff testing without
   * needing a prior manifest write.
   * `__testFileId` — fileId to stamp into the manifest.source. Defaults to
   * `'unknown'` when neither this nor a configurable source.opts.fileId is
   * available.
   */
  __testConfig?: ResolvedConfig & { outDir: string }
  __testConfigDir?: string
  __testPreviousIr?: Ir
  __testFileId?: string
}

/**
 * Filter emitters by `Emitter.name` per D7-12.
 *
 * Stable name strings:
 *   - `'mdx'` — Phase 5 D5-16 (`packages/mdx/src/emitter.ts:83`)
 *   - `'style-dictionary'` — Phase 6 D6-17 (`packages/style-dictionary/src/emitter.ts:114`)
 *
 * `'all'` returns the input list unchanged so user-config order survives.
 */
export function filterEmitters(emitters: Emitter[], scope: PullScope): Emitter[] {
  switch (scope) {
    case 'tokens':
      return emitters.filter(e => e.name === 'style-dictionary')
    case 'components':
      return emitters.filter(e => e.name === 'mdx')
    case 'all':
    default:
      return emitters
  }
}

/**
 * Carries the runPull-computed exit code out to `main()`'s catch in
 * `runCli.ts`. `main()` inspects `instanceof ExitError` and returns
 * `err.code` directly — bypassing the exit-code mapper for already-mapped
 * codes (avoids double-mapping).
 */
export class ExitError extends Error {
  readonly code: number
  constructor(code: number) {
    super(`designspec exit ${code}`)
    this.name = 'ExitError'
    this.code = code
  }
}

export async function runPull(opts: PullOptions = {}): Promise<number> {
  const cwd = opts.cwd ?? process.cwd()
  const log = opts.log ?? consoleLogger
  const scope: PullScope = opts.scope ?? 'all'
  const dryRun = opts.dryRun ?? false

  // Step 1 — load config (or use the test seam).
  let config: ResolvedConfig & { outDir: string }
  let configDir: string
  if (opts.__testConfig !== undefined) {
    if (opts.__testConfigDir === undefined) {
      // Test misuse — surface as a generic error.
      return mapErrorToExitCode(
        [{ error: new Error('__testConfig requires __testConfigDir') }],
        [],
      )
    }
    config = opts.__testConfig
    configDir = opts.__testConfigDir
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

  // Step 2 — wrap the logger so source-adapter ctx.log.{info,warn,error} calls
  // surface in the change manifest's `issues[]` per REQ-change-manifest
  // (checker W7). Debug is forwarded but NOT captured (D7-17).
  const captureLog = new LoggerWithCapture(log)

  // Step 3 — source.pull. May throw FigmaApiError → exit 2/3/4 via mapper.
  // `configDir` is forwarded so source adapters that load sibling files
  // (e.g. the figma adapter's variables.json fallback) resolve relative
  // paths against the user's config location, not the CLI's cwd.
  let irFromSource: Ir
  try {
    irFromSource = await config.source.pull({ log: captureLog, configDir })
  }
  catch (err) {
    return mapErrorToExitCode([{ error: err }], [])
  }

  // Step 4 — pipeline (synchronous; throws on transform error → exit 6).
  // Pass `captureLog` so transforms that call ctx.log.* are forwarded too;
  // pipeline-reported Issues are already stamped `source: 'transform'` by
  // the runner. Both `config` AND `log` are REQUIRED here.
  let piped: { ir: Ir, issues: Issue[] }
  try {
    piped = runPipeline(irFromSource, config.pipeline, { config, log: captureLog })
  }
  catch (err) {
    return mapErrorToExitCode([{ error: err, kind: 'pipeline' }], [])
  }
  const pipelineIssues = piped.issues

  // Step 5 — strip pulledAt for downstream determinism (REQ-non-functional).
  const irForEmit = stripPulledAt(piped.ir)

  // Step 6 — filter emitters by scope and run with partial-failure semantics.
  const selected = filterEmitters(config.emitters, scope)
  if (selected.length === 0) {
    process.stderr.write(
      `No emitters matching scope '${scope}' (looking for ${scope === 'tokens' ? '\'style-dictionary\'' : scope === 'components' ? '\'mdx\'' : 'any name'})\n`,
    )
    return 0
  }
  const { results, errors } = await runEmitters(irForEmit, selected, {
    log,
    outDir: config.outDir,
    dryRun,
  })

  // Step 7 — aggregate issues. Order: source → transform → emitter.
  // Source-adapter logger calls were captured by `captureLog` in Step 2;
  // stamp them `source: 'source'` here (per REQ-change-manifest).
  const sourceIssues: Issue[] = captureLog.captured.map(c => ({ ...c, source: 'source' as const }))
  const allIssues: Issue[] = [
    ...sourceIssues,
    ...pipelineIssues,
    ...results.flatMap(r => r.result.issues),
  ]

  // Step 8 — write manifest + persist IR (only on non-dryRun; safe to write
  // even when every emitter failed — the manifest is the change record, not
  // the build output).
  //
  // Previous-IR resolution priority (REQ-change-manifest 4-bucket diff):
  //   1. opts.__testPreviousIr (test seam — Plan 04 unit-style integration)
  //   2. readPreviousIr(configDir) — the persisted IR from the last run
  //      written by writeIr below. Without this, every CLI-driven pull
  //      would fall back to "everything added" and ROADMAP criteria #3/#4
  //      would be unobservable.
  if (!dryRun) {
    const fileId = resolveFileId(config, opts.__testFileId)
    // v0.7 (quick-260511-lr3): manifest reader/writer now anchor to
    // `config.outDir` (was `configDir`). In the default case (`outDir:
    // './.designspec'`) the physical path is identical to before, so
    // existing default-config users keep finding their `last-pull.json`
    // after upgrade. `configDir` is still passed to `source.pull()` above
    // because source adapters resolve sibling files (e.g. figmaSource's
    // variables.json fallback) relative to the config location.
    const previous = await readPreviousManifest(config.outDir)
    const previousIr = opts.__testPreviousIr !== undefined
      ? opts.__testPreviousIr
      : await readPreviousIr(config.outDir)
    const manifest = buildManifest({
      previous,
      previousIr,
      ir: irForEmit,
      fileId,
      issues: allIssues,
      pulledAt: new Date().toISOString(),
    })
    try {
      await writeManifest(config.outDir, manifest)
      // Persist the post-stripPulledAt IR so the next run can compute
      // bucket assignments. Stripped IR (no pulledAt) keeps the persisted
      // file deterministic across runs that pulled at different times.
      await writeIr(config.outDir, irForEmit)
    }
    catch (err) {
      // Manifest write failure routes through the emitter exit-code path
      // (priority 7) — the manifest writer is part of the emit phase
      // contract.
      errors.push({ emitter: 'manifest', error: err })
    }
  }

  // Step 9 — exit code via max-priority mapper.
  return mapErrorToExitCode(errors, allIssues)
}

/**
 * Resolve the Figma fileId for the change manifest.
 *
 * Post Phase 7 CR-01 fix: `figmaSource()` (Phase 4 `@designspec/figma`) now
 * exposes a read-only `fileId` field on the returned adapter (typed as
 * `FigmaSourceAdapter`). Production callers read it directly off
 * `config.source.fileId` — no structural duck-typing.
 *
 * The `__testFileId` test seam remains useful for tests that wire a
 * `fakeFigmaSource` (which builds a generic `SourceAdapter` without a
 * `fileId` field — adding one to every test fixture is friction-heavy).
 *
 * Production policy:
 *   - For `source.name === 'figma'` adapters that DON'T expose `fileId`
 *     (legacy or third-party), fall back to the `'unknown'` sentinel — this
 *     keeps the manifest writer's contract (`fileId: string`) satisfied while
 *     making the missing data observable. v2 may relax `fileId` to optional.
 */
function resolveFileId(
  config: ResolvedConfig & { outDir: string },
  testFileId: string | undefined,
): string {
  if (testFileId !== undefined)
    return testFileId
  if (config.source.name === 'figma') {
    const fileId = (config.source as { fileId?: unknown }).fileId
    if (typeof fileId === 'string' && fileId.length > 0)
      return fileId
  }
  return 'unknown'
}

/**
 * Wire `pull`, `pull tokens`, `pull components` onto a commander Program
 * (D7-12).
 *
 * Each subcommand reads the root program's `--config` option (set by
 * `runCli.buildProgram()`) so users can run e.g. `designspec --config
 * ./alt.config.ts pull --dry-run`.
 */
export function registerPullCommand(program: Command): void {
  const pullCmd = program
    .command('pull')
    .description('Pull source IR, run pipeline, write outputs')
    .option('--dry-run', 'Print planned actions without writing files')
    .action(async (options: { dryRun?: boolean }, cmd: Command) => {
      const config = (cmd.parent?.opts() as { config?: string } | undefined)?.config
      const code = await runPull({
        scope: 'all',
        ...(options.dryRun !== undefined ? { dryRun: options.dryRun } : {}),
        ...(config !== undefined ? { configOverride: config } : {}),
      })
      if (code !== 0)
        throw new ExitError(code)
    })

  pullCmd
    .command('tokens')
    .description('Pull tokens only (Style Dictionary emitter)')
    .option('--dry-run', 'Print planned actions without writing files')
    .action(async (options: { dryRun?: boolean }, cmd: Command) => {
      const root = cmd.parent?.parent // root program — pull is on parent, root is parent.parent
      const config = (root?.opts() as { config?: string } | undefined)?.config
      const code = await runPull({
        scope: 'tokens',
        ...(options.dryRun !== undefined ? { dryRun: options.dryRun } : {}),
        ...(config !== undefined ? { configOverride: config } : {}),
      })
      if (code !== 0)
        throw new ExitError(code)
    })

  pullCmd
    .command('components')
    .description('Pull components only (MDX emitter)')
    .option('--dry-run', 'Print planned actions without writing files')
    .action(async (options: { dryRun?: boolean }, cmd: Command) => {
      const root = cmd.parent?.parent
      const config = (root?.opts() as { config?: string } | undefined)?.config
      const code = await runPull({
        scope: 'components',
        ...(options.dryRun !== undefined ? { dryRun: options.dryRun } : {}),
        ...(config !== undefined ? { configOverride: config } : {}),
      })
      if (code !== 0)
        throw new ExitError(code)
    })
}
