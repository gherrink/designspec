import type { Command } from 'commander'
/**
 * `designspec init` (Plan 07-03 Task 2, D7-14 + D7-15 + Backlog G4).
 *
 * Scaffolds three files in the user's CWD:
 *   1. `designspec.config.ts`         — DESIGNSPEC_CONFIG_TEMPLATE (TS string constant)
 *   2. `style-dictionary.config.cjs`  — emitSdConfigCjs(defaultSdConfig) (Plan 07-03 Task 1)
 *   3. `AGENT.md`                     — AGENT_MD_TEMPLATE (TS string constant)
 *
 * Per-file independent overwrite refusal (D7-15 / Backlog G4 verbatim:
 * "warns, leaves the existing file alone, continues with the rest of init,
 * exits non-zero if any was skipped"):
 *
 *   - Each file is checked via `fileExists` (try/catch around fs.access — see
 *     RESEARCH Pitfall 11: fs.access RESOLVES on existence and REJECTS on
 *     missing, so we never use the resolved value as a boolean).
 *   - If the file exists AND `--force` is NOT passed: warn to stderr, push
 *     to `skipped`, continue to the next file.
 *   - If the file exists AND `--force` IS passed: overwrite.
 *   - If the file does NOT exist: write.
 *
 * Exit-code policy (D7-15 step 2):
 *   - All written → exit 0
 *   - Any skipped without --force → exit 1 (generic; D7-15 explicitly excludes
 *     exit 5, which is reserved for malformed config — refusal is not
 *     "malformed", it is a different concern).
 *   - --force overwrote everything → exit 0
 *
 * The non-zero path is implemented by throwing a plain `Error` from the
 * commander `.action()` callback. main()'s catch routes it through
 * `mapErrorToExitCode([{ error: <Error> }], [])` → priority 1 (generic) →
 * exit 1, satisfying D7-15 without introducing a new error class.
 *
 * Threat note (T-7-05): templates are static string constants compiled into
 * the CLI bundle — no user-input flows into the written content. The
 * per-file overwrite refusal prevents accidental clobber of a user's
 * existing edits to `designspec.config.ts` or `AGENT.md`.
 */
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import process from 'node:process'
// Quick-260513-jh0: canonical path constant for the plugin-source guidance
// block. Imported from the figma barrel (NOT re-typed) so a future rename
// of the default directory propagates without source drift — see
// `packages/figma/src/index.ts` for the re-export rationale.
import { DEFAULT_ARTIFACTS_DIR } from '@designspec/figma'
import { defaultSdConfig } from '@designspec/style-dictionary'
import { confirm, select } from '@inquirer/prompts'

import { ConfigValidationError } from '../errors/index.js'
import { emitSdConfigCjs } from '../serialize/serializeCjs.js'
import { AGENT_MD_TEMPLATE } from '../templates/AGENT.md.template.js'
import { buildDesignspecConfigTemplate } from '../templates/designspec.config.template.js'

/**
 * Quick-260513-jh0: canonical display form of the default artifact directory.
 *
 * `DEFAULT_ARTIFACTS_DIR` is bare (`'.designspec/figma'`) — appropriate for
 * `path.join` / `path.resolve` callers in the figma package. The CLI's
 * guidance block surfaces a user-facing relative path with a leading `./`
 * and a trailing `/` so the user sees an unambiguous directory shape they
 * can copy-paste into a terminal. CONTEXT.md §Source of the artifact path
 * fixes this rendering.
 */
const DEFAULT_ARTIFACTS_DISPLAY = `./${DEFAULT_ARTIFACTS_DIR}/`

export interface InitOptions {
  /**
   * The directory in which to scaffold the three files. Tests pass a
   * `mkdtempSync` directory; the commander `.action()` passes
   * `process.cwd()`. Never use `process.chdir(...)` (Pitfall 7: cwd leaks
   * across vitest workers).
   */
  cwd: string
  /**
   * When true, each existing target file is overwritten with the template
   * content. When false/undefined, existing files are warned-about and left
   * untouched (Backlog G4 default).
   */
  force?: boolean
  /**
   * Non-TTY flag (D-27): per-artifact source for `file.json`. When all three
   * non-TTY flags (`sourceForFile`, `sourceForVariables`, `commitArtifacts`)
   * are provided, prompts are skipped. In a TTY without these flags, the
   * `@inquirer/prompts.select` is used.
   *
   * Phase 8.1 — wired in Plan 08.1-07 Task 2 (GREEN).
   */
  sourceForFile?: 'plugin' | 'rest'
  /**
   * Non-TTY flag (D-27): per-artifact source for `variables.json`. See
   * `sourceForFile` for resolution priority.
   */
  sourceForVariables?: 'plugin' | 'rest'
  /**
   * Non-TTY flag (D-26): `'yes'` writes `./.designspec/figma/.gitkeep` to
   * track the artifact directory in git; `'no'` idempotently appends the
   * artifact dir to `.gitignore`.
   */
  commitArtifacts?: 'yes' | 'no'
  /**
   * Test seam (D-28) — mirrors the `__testConfig` pattern at
   * `packages/cli/src/commands/pull.ts:86-89`. When set, fully bypasses
   * prompts AND flag checks; production callers never provide this.
   *
   * quick-260513-l2q: the seam gains a `fileId` field. RED commit keeps it
   * optional so the template `BuildDesignspecConfigTemplateArgs.fileId`
   * (also optional during RED) round-trips cleanly. Task 3's GREEN commit
   * tightens both to required and wires the resolution ladder.
   */
  __testAnswers?: {
    fileId?: string
    sourceForFile: 'plugin' | 'rest'
    sourceForVariables: 'plugin' | 'rest'
    commitArtifacts: 'yes' | 'no'
  }
}

export interface InitResult {
  /** Basenames of files that WERE written (template content now on disk). */
  written: string[]
  /**
   * Basenames of files that already existed and were left alone (only
   * non-empty when `force` is false/undefined). When non-empty, the
   * commander handler exits the process with code 1.
   */
  skipped: string[]
  /**
   * Quick-260513-jh0: `true` iff the resolved `gatherAnswers` triple has
   * `sourceForFile === 'plugin'` OR `sourceForVariables === 'plugin'`.
   *
   * The gate is the resolved answers (NOT `options.sourceForFile` /
   * `options.sourceForVariables`), because those flags are `undefined` on
   * the interactive TTY path — only `gatherAnswers` knows the user's
   * resolved choice across the test-seam / non-TTY-flag / interactive
   * paths.
   *
   * Consumed by `registerInitCommand`'s action handler to gate the
   * plugin-guidance stdout block (printed in BOTH the all-written branch
   * AND the any-skipped branch — see the action callback below for the
   * exact placement).
   */
  sourcedFromPlugin: boolean
}

interface FileSpec {
  name: string
  content: string
}

/**
 * Per RESEARCH Pitfall 11: `fs.access(F_OK)` resolves on existence and
 * rejects on missing. NEVER use the resolved value as a boolean — the
 * resolved value is `undefined` (falsy), so a naive `if (await fs.access(p))`
 * would always take the "missing" branch. The try/catch wrapper below is
 * the canonical pattern for "does this path exist?".
 */
async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p, fs.constants.F_OK)
    return true
  }
  catch {
    return false
  }
}

/**
 * Phase 8.1 D-27 TTY check.
 *
 * Pitfall 9 (RESEARCH.md §7.2): Node sets `process.stdin.isTTY` to
 * `undefined` (NOT `false`) when stdin is piped or in CI. A naked
 * `if (process.stdin.isTTY)` can behave inconsistently across runtimes;
 * the `Boolean(...)` wrapper coerces `undefined` to `false`.
 *
 * Both stdin AND stdout must be TTYs — in GitHub Actions, stdin is
 * piped but stdout is a TTY; we still treat that as non-interactive
 * because prompts read from stdin.
 */
function isInteractive(): boolean {
  return Boolean(process.stdin.isTTY && process.stdout.isTTY)
}

interface ResolvedAnswers {
  /**
   * quick-260513-l2q: resolved Figma file id (canonical bare form). The
   * template builder interpolates this as a single-quoted literal into the
   * scaffolded `designspec.config.ts`. Task 2 GREEN threads it through the
   * test seam; Task 3 GREEN adds the production-path resolution (prompt
   * + `--file-id` flag + `parseFigmaUrl` extraction).
   */
  fileId: string
  sourceForFile: 'plugin' | 'rest'
  sourceForVariables: 'plugin' | 'rest'
  commitArtifacts: 'yes' | 'no'
}

/**
 * Phase 8.1 D-23..D-28: gather the three answers that drive scaffolding.
 *
 * Resolution order (RESEARCH.md §7.6):
 *   1. `__testAnswers` set → return verbatim (test seam, D-28).
 *   2. All three CLI flags set (`sourceForFile`, `sourceForVariables`,
 *      `commitArtifacts`) → validate enum values and return them (D-27
 *      non-TTY path).
 *   3. ANY flag set but not all three → `ConfigValidationError` (mixed-mode
 *      is ambiguous; non-TTY callers must supply the full triple).
 *   4. Not interactive (no TTY) → `ConfigValidationError` enumerating the
 *      three required flags (maps to exit 5 via `mapErrorToExitCode`).
 *   5. Interactive → `@inquirer/prompts.select` for source preference
 *      (single answer applied to BOTH `sourceForFile` and
 *      `sourceForVariables` per D-24) and `@inquirer/prompts.confirm` for
 *      commit-artifacts (default `false` per D-24).
 */
async function gatherAnswers(opts: InitOptions): Promise<ResolvedAnswers> {
  // quick-260513-l2q Task 2 GREEN minimum-viable wiring: a transitional
  // placeholder id is used whenever the caller does NOT supply a `fileId`
  // through the test seam. Task 3 GREEN replaces the placeholder with the
  // resolved prompt / `--file-id` flag value and tightens the seam to
  // require `fileId`. The placeholder is intentionally NOT a valid Figma id
  // — it surfaces immediately as a 404 at pull time, which is the right UX
  // for the brief window between Task 2 and Task 3.
  const TRANSITIONAL_FILE_ID_PLACEHOLDER = 'PLACEHOLDER_FILE_ID_TASK3_PENDING'

  // 1. Test seam — wins outright (D-28).
  if (opts.__testAnswers !== undefined) {
    return {
      fileId: opts.__testAnswers.fileId ?? TRANSITIONAL_FILE_ID_PLACEHOLDER,
      sourceForFile: opts.__testAnswers.sourceForFile,
      sourceForVariables: opts.__testAnswers.sourceForVariables,
      commitArtifacts: opts.__testAnswers.commitArtifacts,
    }
  }

  // 2/3. Non-TTY flag path validation (D-27). Validate enum values FIRST
  // so an invalid value surfaces with a precise error before the
  // "all-three-required" check kicks in.
  validateFlagEnumValues(opts)

  const flagsAllSet
    = opts.sourceForFile !== undefined
      && opts.sourceForVariables !== undefined
      && opts.commitArtifacts !== undefined
  const flagsAnySet
    = opts.sourceForFile !== undefined
      || opts.sourceForVariables !== undefined
      || opts.commitArtifacts !== undefined

  if (flagsAllSet) {
    return {
      fileId: TRANSITIONAL_FILE_ID_PLACEHOLDER,
      sourceForFile: opts.sourceForFile!,
      sourceForVariables: opts.sourceForVariables!,
      commitArtifacts: opts.commitArtifacts!,
    }
  }

  if (flagsAnySet) {
    // Partial-flag set is an error regardless of TTY — non-TTY callers
    // need the full triple; an interactive user shouldn't half-supply
    // flags either (we'd otherwise prompt for some and not others,
    // which is confusing).
    throw new ConfigValidationError(
      'init flags',
      new Error(
        'Partial init flags supplied. When passing any of '
        + '--source-for-file, --source-for-variables, or --commit-artifacts, '
        + 'all three must be provided.',
      ),
    )
  }

  // 4. No flags + non-TTY → exit-5 error enumerating the required flags (D-27).
  if (!isInteractive()) {
    throw new ConfigValidationError(
      'init flags',
      new Error(
        'designspec init is interactive but no TTY is attached. '
        + 'Pass --source-for-file <plugin|rest>, '
        + '--source-for-variables <plugin|rest>, '
        + 'and --commit-artifacts <yes|no> to run init non-interactively.',
      ),
    )
  }

  // 5. Interactive path (D-24, D-23).
  const sourcePref = await select<'plugin' | 'rest'>({
    message: 'How will you fetch Figma file content?',
    choices: [
      {
        name: 'Run the Figma plugin and place exports on disk (recommended)',
        value: 'plugin',
      },
      {
        name: 'Fetch via Figma REST API (requires Enterprise plan for Variables)',
        value: 'rest',
      },
    ],
    default: 'plugin',
  })

  const commit = await confirm({
    message: 'Commit Figma artifacts (file.json, variables.json) to git?',
    default: false,
  })

  return {
    fileId: TRANSITIONAL_FILE_ID_PLACEHOLDER,
    sourceForFile: sourcePref,
    sourceForVariables: sourcePref,
    commitArtifacts: commit ? 'yes' : 'no',
  }
}

/**
 * D-27 enum validation. Commander does NOT validate enum values by default;
 * we re-check here so direct `runInit` callers (the action handler AND
 * unit tests) surface the same error path.
 */
function validateFlagEnumValues(opts: InitOptions): void {
  const sourceEnums: Array<['source-for-file' | 'source-for-variables', 'plugin' | 'rest' | undefined]> = [
    ['source-for-file', opts.sourceForFile],
    ['source-for-variables', opts.sourceForVariables],
  ]
  for (const [flag, val] of sourceEnums) {
    if (val !== undefined && val !== 'plugin' && val !== 'rest') {
      throw new ConfigValidationError(
        'init flags',
        new Error(`--${flag} must be 'plugin' or 'rest', got '${String(val)}'`),
      )
    }
  }
  if (
    opts.commitArtifacts !== undefined
    && opts.commitArtifacts !== 'yes'
    && opts.commitArtifacts !== 'no'
  ) {
    throw new ConfigValidationError(
      'init flags',
      new Error(`--commit-artifacts must be 'yes' or 'no', got '${String(opts.commitArtifacts)}'`),
    )
  }
}

/**
 * Idempotent append to `.gitignore` (Phase 8.1 D-26, RESEARCH.md §7.5).
 *
 * Behaviour:
 *   - Missing file → create with `${pattern}\n`. Returns `'created'`.
 *   - Existing file already contains the pattern (exact match or
 *     no-trailing-slash variant) → no-op. Returns `'skipped'`.
 *   - Otherwise → append, preserving the file's existing line-ending
 *     style (CRLF on Windows-authored .gitignores, LF elsewhere).
 *     Returns `'appended'`.
 */
async function idempotentGitignoreAppend(
  cwd: string,
  pattern: string,
): Promise<'created' | 'appended' | 'skipped'> {
  const gitignorePath = path.join(cwd, '.gitignore')
  let existing = ''
  try {
    existing = await fs.readFile(gitignorePath, 'utf8')
  }
  catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT')
      throw err
    // File missing — write fresh.
    await fs.writeFile(gitignorePath, `${pattern}\n`, 'utf8')
    return 'created'
  }

  // Idempotency check (WR-04): normalise line endings + leading/trailing
  // slashes so all four valid spellings collapse to one:
  //   .designspec/figma     .designspec/figma/
  //   /.designspec/figma    /.designspec/figma/
  // git's .gitignore tolerates duplicates, but the function's contract
  // says "idempotent". Comments (`# .designspec/figma/`) are skipped so
  // they don't accidentally suppress a real append.
  const lines = existing.replace(/\r\n/g, '\n').split('\n').map(l => l.trim())
  const wanted = pattern.replace(/^\//, '').replace(/\/$/, '')
  const alreadyHas = lines.some((l) => {
    if (l.startsWith('#'))
      return false
    const normalized = l.replace(/^\//, '').replace(/\/$/, '')
    return normalized === wanted
  })
  if (alreadyHas)
    return 'skipped'

  // Append. Preserve the file's existing line-ending style (best-effort).
  const eol = existing.includes('\r\n') ? '\r\n' : '\n'
  const separator = existing.endsWith(eol) ? '' : eol
  await fs.writeFile(gitignorePath, `${existing}${separator}${pattern}${eol}`, 'utf8')
  return 'appended'
}

export async function runInit(opts: InitOptions): Promise<InitResult> {
  // Phase 8.1 D-24..D-28: resolve the per-artifact source + commit-artifacts
  // answers BEFORE the file-write loop so the scaffolded config reflects the
  // user's preference. Non-TTY callers without flags throw here → exit 5.
  const answers = await gatherAnswers(opts)

  // Quick-260513-jh0: derive the gate for the plugin-guidance stdout block
  // from the RESOLVED answers (NOT `opts.sourceForFile` / `opts.sourceForVariables`,
  // which are `undefined` on the interactive TTY path). Surfaced on the
  // returned `InitResult` so the action handler can branch without
  // recomputing — keeps the runInit return value the single source of
  // truth for "what did the user pick".
  const sourcedFromPlugin
    = answers.sourceForFile === 'plugin' || answers.sourceForVariables === 'plugin'

  // Computed at call time (NOT module-load time) so that the imported
  // `defaultSdConfig` is the live reference — if Phase 6 ever ships a
  // hot-reloadable config registry, init scaffolds the current value.
  const files: FileSpec[] = [
    {
      name: 'designspec.config.ts',
      content: buildDesignspecConfigTemplate({
        fileId: answers.fileId,
        sourceForFile: answers.sourceForFile,
        sourceForVariables: answers.sourceForVariables,
      }),
    },
    { name: 'style-dictionary.config.cjs', content: emitSdConfigCjs(defaultSdConfig) },
    { name: 'AGENT.md', content: AGENT_MD_TEMPLATE },
  ]

  const written: string[] = []
  const skipped: string[] = []

  for (const file of files) {
    const abs = path.join(opts.cwd, file.name)

    if (await fileExists(abs) && !opts.force) {
      // Warn to stderr per D7-15 step 1. The chalk wrapper from Plan 07-08
      // can later format this with chalk.yellow; for Wave 1 we keep stderr
      // plain-text so the message is grep-able in CI logs.
      process.stderr.write(`⚠ ${file.name} already exists; skipping\n`)
      skipped.push(file.name)
      continue
    }

    await fs.writeFile(abs, file.content, 'utf8')
    written.push(file.name)
  }

  // Phase 8.1 D-26: post-write artifact-directory setup. Independent of the
  // per-file overwrite refusal — even if all three files were skipped, the
  // user's commit-artifacts preference still governs git tracking of the
  // artifact directory.
  if (answers.commitArtifacts === 'yes') {
    // .gitkeep sentinel — track the directory in git so a freshly-cloned
    // repo has the expected layout even before the first plugin export.
    // Quick-260513-kfm: derive the directory from the canonical
    // `DEFAULT_ARTIFACTS_DIR` constant rather than re-typing a literal,
    // so future moves of the path require no CLI edit (T-quick-kfm-02).
    const figmaDir = path.join(opts.cwd, DEFAULT_ARTIFACTS_DIR)
    await fs.mkdir(figmaDir, { recursive: true })
    await fs.writeFile(path.join(figmaDir, '.gitkeep'), '', 'utf8')
  }
  else {
    // commitArtifacts === 'no' — append the artifact directory to
    // .gitignore so the user's plugin exports are ignored by git. The
    // append is idempotent so re-running `designspec init` does not
    // duplicate the line (D-26). Trailing slash is the canonical
    // .gitignore display form (CONTEXT.md D-14); the constant is bare.
    await idempotentGitignoreAppend(opts.cwd, `${DEFAULT_ARTIFACTS_DIR}/`)
  }

  return { written, skipped, sourcedFromPlugin }
}

/**
 * Quick-260513-jh0: emit the four-element plugin guidance block on stdout.
 *
 * Called by `registerInitCommand`'s action handler when `result.sourcedFromPlugin`
 * is true — in BOTH the all-written branch (after the `init complete (...)`
 * line and before the early `return`) AND the any-skipped branch (after
 * the skip-path summary line and BEFORE the `throw new Error(...)` so the
 * thrown exit-1 path does not strip context the user might still need on
 * a re-run).
 *
 * Content order per CONTEXT.md §Content depth:
 *   1. Default artifact-directory path (with note that `artifactsDir` in
 *      `designspec.config.ts` can override it — init can't honour the
 *      override because `--config has no effect on init`).
 *   2. The three expected filenames: `file.json`, `variables.json`,
 *      `source.meta.json` (all three mentioned regardless of which
 *      artifact is plugin-sourced — `source.meta.json` is needed for
 *      BOTH and the cross-checks in source.ts enforce that).
 *   3. `FIGMA_FILE_ID` reminder (the scaffolded `designspec.config.ts`
 *      reads `process.env.FIGMA_FILE_ID!`).
 *   4. Pointer to `packages/figma-plugin/README.md` for install
 *      instructions.
 *
 * Tone: directive, no exclamation — consistent with
 * `RestEntitlementGapError.message`:
 *   "To fix: set source.variables: 'plugin' in designspec.config.ts,
 *    run the Figma plugin, and place variables.json at <artifactsDir>/variables.json."
 *
 * The block is intentionally plain text (no chalk colourisation) so it
 * stays grep-able in CI logs. Wording is allowed to evolve — tests assert
 * presence of discrete content elements (`toContain` per element), NOT
 * full-paragraph snapshots (CONTEXT.md §Test coverage is explicit).
 */
function writePluginGuidanceBlock(): void {
  // Leading blank line separates the block from the `init complete (...)`
  // summary line — keeps the existing single-line summary visually distinct
  // from the multi-line guidance (CONTEXT.md §Order of the existing line).
  process.stdout.write('\n')
  process.stdout.write('Plugin source selected. Next steps:\n')
  process.stdout.write(
    `- Drop plugin exports under ${DEFAULT_ARTIFACTS_DISPLAY} (the default; `
    + `override via \`artifactsDir\` in designspec.config.ts). The directory `
    + `should contain file.json, variables.json, and source.meta.json.\n`,
  )
  process.stdout.write('- Set FIGMA_FILE_ID before running `designspec pull`.\n')
  process.stdout.write('- Install the Figma plugin — see packages/figma-plugin/README.md.\n')
}

/**
 * Wires `designspec init [--force]` onto a commander Program. Plan 04 (or
 * Plan 06) calls this from runCli.ts's `buildProgram()` to attach the
 * subcommand alongside `pull` and `validate`.
 *
 * The `.action()` callback bridges the runInit return value into the
 * commander exit-code surface:
 *   - skippedCount === 0 → print summary on stdout, return normally
 *     (commander's parseAsync resolves → main() returns 0).
 *   - skippedCount > 0   → print summary on stdout, then THROW a plain
 *     Error so main()'s catch routes through `mapErrorToExitCode` → 1.
 *
 * Phase 7 WR-07 fix: the root program declares `-c, --config <path>` as a
 * top-level option (`runCli.ts:41`). `pull` and `validate` consume it via
 * `cmd.parent?.opts().config`; `init` does NOT (it has no config to
 * load). Pre-fix, users running `designspec --config ./alt.config.ts init`
 * got NO indication that `--config` was inert here — silently surprising.
 * The fix emits a stderr warning so the user knows the flag was ignored.
 */
export function registerInitCommand(program: Command): void {
  program
    .command('init')
    .description('Scaffold designspec.config.ts, style-dictionary.config.cjs, and AGENT.md in the current directory (NOTE: --config has no effect)')
    .option('--force', 'Overwrite existing files')
    // Phase 8.1 D-27 non-TTY flags: when stdin is piped (CI, scripted
    // invocations), these three flags are REQUIRED to drive the new init
    // flow without interactive prompts. All three must be provided together;
    // partial sets surface a ConfigValidationError → exit 5.
    .option('--source-for-file <plugin|rest>', 'Non-TTY: source preference for file.json')
    .option('--source-for-variables <plugin|rest>', 'Non-TTY: source preference for variables.json')
    .option('--commit-artifacts <yes|no>', 'Non-TTY: yes = .gitkeep, no = .gitignore append')
    .action(async (options: {
      force?: boolean
      sourceForFile?: string
      sourceForVariables?: string
      commitArtifacts?: string
    }, cmd: Command) => {
      // WR-07: surface that --config is inert for init. The flag exists at
      // the root program level for pull/validate; init has no config to
      // load. Warn to stderr (visible in CI logs) but do NOT fail — the
      // command still succeeds, the flag is just a no-op.
      const rootOpts = cmd.parent?.opts() as { config?: string, verbose?: boolean } | undefined
      const rootConfig = rootOpts?.config
      if (rootConfig !== undefined) {
        process.stderr.write(
          `⚠ --config has no effect on \`init\` (init scaffolds files; it does not load a config). Ignoring \`--config ${rootConfig}\`.\n`,
        )
      }

      // Phase 8.1 WR-11: --verbose is ALSO inert on init. init does not
      // run a pipeline or call source adapters, so there is no log
      // chatter to surface. Mirror the --config warning so users who
      // pass `designspec --config x --verbose init` see BOTH no-ops,
      // not just one.
      if (rootOpts?.verbose === true) {
        process.stderr.write(
          `⚠ --verbose has no effect on \`init\` (init scaffolds files; no pipeline or source). Ignoring.\n`,
        )
      }

      // Commander returns strings; cast to the narrow union after passing
      // through `validateFlagEnumValues` (called inside `gatherAnswers`).
      const result = await runInit({
        cwd: process.cwd(),
        force: options.force,
        sourceForFile: options.sourceForFile as 'plugin' | 'rest' | undefined,
        sourceForVariables: options.sourceForVariables as 'plugin' | 'rest' | undefined,
        commitArtifacts: options.commitArtifacts as 'yes' | 'no' | undefined,
      })
      const writtenCount = result.written.length
      const skippedCount = result.skipped.length

      if (skippedCount === 0) {
        process.stdout.write(`init complete (${writtenCount} files written)\n`)
        // Quick-260513-jh0: emit the plugin guidance block AFTER the
        // summary line and BEFORE the early return. Skipped when the user
        // chose REST for BOTH artifacts (the existing summary line stands
        // alone — no plugin-side context to surface).
        if (result.sourcedFromPlugin)
          writePluginGuidanceBlock()
        return
      }

      process.stdout.write(
        `init complete (${writtenCount} file${writtenCount === 1 ? '' : 's'} written, ${skippedCount} skipped — use --force to overwrite)\n`,
      )
      // Quick-260513-jh0: emit the plugin guidance block on the skip-path
      // too, BEFORE the throw — a user re-running init without --force
      // should NOT lose the FIGMA_FILE_ID / artifact-dir / README pointers
      // just because their previous run left files behind. The throw still
      // routes through mapErrorToExitCode → priority 1 → exit 1 unchanged.
      if (result.sourcedFromPlugin)
        writePluginGuidanceBlock()
      // main()'s catch routes plain Error → mapErrorToExitCode → priority 1 → exit 1.
      // D7-15 step 2: "exit 1 if any skipped, NOT exit 5".
      throw new Error(`init refused to overwrite ${skippedCount} file(s)`)
    })
}
