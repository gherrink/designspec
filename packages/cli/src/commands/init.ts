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
import { defaultSdConfig } from '@designspec/style-dictionary'
import { confirm, select } from '@inquirer/prompts'

import { ConfigValidationError } from '../errors/index.js'
import { emitSdConfigCjs } from '../serialize/serializeCjs.js'
import { AGENT_MD_TEMPLATE } from '../templates/AGENT.md.template.js'
import { buildDesignspecConfigTemplate } from '../templates/designspec.config.template.js'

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
   * Non-TTY flag (D-26): `'yes'` writes `./designspec/figma/.gitkeep` to
   * track the artifact directory in git; `'no'` idempotently appends the
   * artifact dir to `.gitignore`.
   */
  commitArtifacts?: 'yes' | 'no'
  /**
   * Test seam (D-28) — mirrors the `__testConfig` pattern at
   * `packages/cli/src/commands/pull.ts:86-89`. When set, fully bypasses
   * prompts AND flag checks; production callers never provide this.
   */
  __testAnswers?: {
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
  // 1. Test seam — wins outright (D-28).
  if (opts.__testAnswers !== undefined) {
    return { ...opts.__testAnswers }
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
  //   designspec/figma     designspec/figma/
  //   /designspec/figma    /designspec/figma/
  // git's .gitignore tolerates duplicates, but the function's contract
  // says "idempotent". Comments (`# designspec/figma/`) are skipped so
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

  // Computed at call time (NOT module-load time) so that the imported
  // `defaultSdConfig` is the live reference — if Phase 6 ever ships a
  // hot-reloadable config registry, init scaffolds the current value.
  const files: FileSpec[] = [
    {
      name: 'designspec.config.ts',
      content: buildDesignspecConfigTemplate({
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
    const figmaDir = path.join(opts.cwd, 'designspec', 'figma')
    await fs.mkdir(figmaDir, { recursive: true })
    await fs.writeFile(path.join(figmaDir, '.gitkeep'), '', 'utf8')
  }
  else {
    // commitArtifacts === 'no' — append the artifact directory to
    // .gitignore so the user's plugin exports are ignored by git. The
    // append is idempotent so re-running `designspec init` does not
    // duplicate the line (D-26).
    await idempotentGitignoreAppend(opts.cwd, 'designspec/figma/')
  }

  return { written, skipped }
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
        return
      }

      process.stdout.write(
        `init complete (${writtenCount} file${writtenCount === 1 ? '' : 's'} written, ${skippedCount} skipped — use --force to overwrite)\n`,
      )
      // main()'s catch routes plain Error → mapErrorToExitCode → priority 1 → exit 1.
      // D7-15 step 2: "exit 1 if any skipped, NOT exit 5".
      throw new Error(`init refused to overwrite ${skippedCount} file(s)`)
    })
}
