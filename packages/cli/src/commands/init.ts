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
import { confirm, input, select } from '@inquirer/prompts'

import { ConfigValidationError } from '../errors/index.js'
import { emitSdConfigCjs } from '../serialize/serializeCjs.js'
import { AGENT_MD_TEMPLATE } from '../templates/AGENT.md.template.js'
import { buildDesignspecConfigTemplate } from '../templates/designspec.config.template.js'
// quick-260513-l2q: extractor for the new `--file-id <id|url>` flag and the
// pre-source `input` prompt. Sibling of `buildFigmaUrl` per CONTEXT.md
// §Claude's Discretion — both URL builder and extractor stay colocated.
import { parseFigmaUrl } from '../validate/figmaUrl.js'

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
   * quick-260513-l2q: non-TTY flag — Figma file id OR a full Figma URL the
   * extractor pulls the id out of. Joins the existing triple
   * (`sourceForFile`, `sourceForVariables`, `commitArtifacts`) to form a
   * required QUAD per CONTEXT.md §Non-TTY path: partial supply raises a
   * `ConfigValidationError` enumerating all four flag names.
   *
   * Production paths: the commander option accepts `<id|url>`; `gatherAnswers`
   * resolves URL → bare id via `parseFigmaUrl` before returning.
   */
  fileId?: string
  /**
   * Test seam (D-28) — mirrors the `__testConfig` pattern at
   * `packages/cli/src/commands/pull.ts:86-89`. When set, fully bypasses
   * prompts AND flag checks; production callers never provide this.
   *
   * quick-260513-l2q: seam carries a REQUIRED `fileId: string` field
   * (matches the production resolution paths). The Task 2 GREEN commit
   * staged this as optional with a transitional placeholder; this Task 3
   * GREEN commit tightens it.
   */
  __testAnswers?: {
    fileId: string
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
 * Phase 8.1 D-23..D-28 + quick-260513-l2q D1..D4: gather the four answers
 * that drive scaffolding (Figma file id + source pair + commit-artifacts).
 *
 * Resolution order:
 *   1. `__testAnswers` set → return verbatim (test seam, D-28). Carries
 *      `fileId` directly; production-path callers go through the prompt /
 *      flag ladder.
 *   2. All FOUR CLI flags set (`fileId`, `sourceForFile`,
 *      `sourceForVariables`, `commitArtifacts`) → validate enum values,
 *      extract id from `--file-id` via `parseFigmaUrl`, return them
 *      (D-27 non-TTY path, quick-260513-l2q §Non-TTY path).
 *   3. ANY flag set but not all four → `ConfigValidationError` (mixed-mode
 *      is ambiguous; non-TTY callers must supply the full quad).
 *   4. Not interactive (no TTY) → `ConfigValidationError` enumerating the
 *      four required flags (maps to exit 5 via `mapErrorToExitCode`).
 *   5. Interactive → `input` prompt for the Figma file id FIRST (D-l2q
 *      §Order of prompts — identify the file before deciding how to fetch
 *      it), then `select` for source preference, then `confirm` for
 *      commit-artifacts.
 */
async function gatherAnswers(opts: InitOptions): Promise<ResolvedAnswers> {
  // 1. Test seam — wins outright (D-28).
  if (opts.__testAnswers !== undefined) {
    return { ...opts.__testAnswers }
  }

  // 2/3. Non-TTY flag path validation (D-27 + quick-260513-l2q D3).
  // Validate enum values FIRST so an invalid value surfaces with a precise
  // error before the "all-four-required" check kicks in. The validator
  // also runs `parseFigmaUrl` on `opts.fileId` (when defined) so an
  // unextractable URL surfaces here as a `ConfigValidationError` with the
  // same `--file-id` label.
  //
  // Implementation choice: `validateFlagEnumValues` mutates `opts.fileId`
  // in-place to the parsed bare id. This produces the smallest diff (no
  // new return type, no extra plumbing through gatherAnswers). The function
  // already had no return value and `gatherAnswers` is its sole caller,
  // so the side effect is contained.
  validateFlagEnumValues(opts)

  const flagsAllSet
    = opts.sourceForFile !== undefined
      && opts.sourceForVariables !== undefined
      && opts.commitArtifacts !== undefined
      && opts.fileId !== undefined
  const flagsAnySet
    = opts.sourceForFile !== undefined
      || opts.sourceForVariables !== undefined
      || opts.commitArtifacts !== undefined
      || opts.fileId !== undefined

  if (flagsAllSet) {
    return {
      // `opts.fileId` was already parsed-and-replaced in
      // `validateFlagEnumValues` above — return it verbatim.
      fileId: opts.fileId!,
      sourceForFile: opts.sourceForFile!,
      sourceForVariables: opts.sourceForVariables!,
      commitArtifacts: opts.commitArtifacts!,
    }
  }

  if (flagsAnySet) {
    // Partial-flag set is an error regardless of TTY — non-TTY callers
    // need the full quad; an interactive user shouldn't half-supply
    // flags either (we'd otherwise prompt for some and not others,
    // which is confusing).
    throw new ConfigValidationError(
      'init flags',
      new Error(
        'Partial init flags supplied. When passing any of '
        + '--source-for-file, --source-for-variables, --commit-artifacts, '
        + 'or --file-id, all four must be provided.',
      ),
    )
  }

  // 4. No flags + non-TTY → exit-5 error enumerating the required flags
  // (D-27 + quick-260513-l2q D3).
  if (!isInteractive()) {
    throw new ConfigValidationError(
      'init flags',
      new Error(
        'designspec init is interactive but no TTY is attached. '
        + 'Pass --source-for-file <plugin|rest>, '
        + '--source-for-variables <plugin|rest>, '
        + '--commit-artifacts <yes|no>, '
        + 'and --file-id <id|url> to run init non-interactively.',
      ),
    )
  }

  // 5. Interactive path (D-24, D-23, quick-260513-l2q §Order of prompts).
  // The id prompt runs FIRST — the natural mental model is "identify the
  // file, then decide how to fetch it". The `validate` callback loops the
  // prompt on bad input (returns the error message string inline)
  // instead of throwing on first submit.
  const idInput = await input({
    message: 'Figma file id or URL',
    // Surface the same parse contract pre-submit so the prompt loops on
    // empty / unparseable input. Final guard still lives below (the same
    // call site that the non-TTY path uses).
    validate: (raw: string) => {
      try {
        parseFigmaUrl(raw)
        return true
      }
      catch (err) {
        return err instanceof Error ? err.message : String(err)
      }
    },
  })
  // Defense in depth: re-run the extractor to get the canonical bare id.
  // The `validate` callback already proved this won't throw; the call is
  // cheap and keeps a single source of truth for the canonical-form rule.
  const fileId = parseFigmaUrl(idInput)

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
    fileId,
    sourceForFile: sourcePref,
    sourceForVariables: sourcePref,
    commitArtifacts: commit ? 'yes' : 'no',
  }
}

/**
 * D-27 enum validation. Commander does NOT validate enum values by default;
 * we re-check here so direct `runInit` callers (the action handler AND
 * unit tests) surface the same error path.
 *
 * quick-260513-l2q: when `opts.fileId` is defined, run `parseFigmaUrl` to
 * (a) reject empty / unextractable inputs as `ConfigValidationError` and
 * (b) replace the raw flag value with the canonical bare id so downstream
 * callers in `gatherAnswers` can return it without re-parsing. The mutation
 * is contained — `gatherAnswers` is the only call site and consumes
 * `opts.fileId` immediately after.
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
  if (opts.fileId !== undefined) {
    // parseFigmaUrl already throws `ConfigValidationError('--file-id', ...)`
    // for empty input and unextractable URLs — let it propagate verbatim.
    // The successful return value is the canonical bare id.
    opts.fileId = parseFigmaUrl(opts.fileId)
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
 * Quick-260513-jh0 (revised by quick-260513-l2q): emit the plugin guidance
 * block on stdout.
 *
 * Called by `registerInitCommand`'s action handler when `result.sourcedFromPlugin`
 * is true — in BOTH the all-written branch (after the `init complete (...)`
 * line and before the early `return`) AND the any-skipped branch (after
 * the skip-path summary line and BEFORE the `throw new Error(...)` so the
 * thrown exit-1 path does not strip context the user might still need on
 * a re-run).
 *
 * Content order:
 *   1. Default artifact-directory path (with note that `artifactsDir` in
 *      `designspec.config.ts` can override it — init can't honour the
 *      override because `--config has no effect on init`).
 *   2. The three expected filenames: `file.json`, `variables.json`,
 *      `source.meta.json`.
 *   3. quick-260513-l2q: confirmation that the Figma file id is recorded
 *      in `designspec.config.ts` (no env var needed). Replaces the
 *      pre-l2q `Set FIGMA_FILE_ID` reminder because the id is now baked
 *      into the scaffolded literal.
 *   4. `FIGMA_TOKEN` reminder — the ONLY remaining env-var concern at
 *      pull time. D-21 keeps the token env-only because it IS a secret.
 *   5. Pointer to `packages/figma-plugin/README.md` for install
 *      instructions.
 *
 * Tone: directive, no exclamation — consistent with
 * `RestEntitlementGapError.message`.
 *
 * The block is intentionally plain text (no chalk colourisation) so it
 * stays grep-able in CI logs. Wording is allowed to evolve — tests assert
 * presence of discrete content elements (`toContain` per element), NOT
 * full-paragraph snapshots.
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
  // quick-260513-l2q: the id now lives in designspec.config.ts (baked at
  // init time); only FIGMA_TOKEN stays env-only because it's a secret
  // (D-21 / Phase 4 D4-21 — secrets never on disk).
  process.stdout.write(
    '- Your Figma file id is recorded in designspec.config.ts (no env var needed).\n',
  )
  process.stdout.write(
    '- Set FIGMA_TOKEN before running `designspec pull` (token stays in your environment — never in the config).\n',
  )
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
    // Phase 8.1 D-27 + quick-260513-l2q D3 non-TTY flags: when stdin is
    // piped (CI, scripted invocations), these FOUR flags are REQUIRED to
    // drive the new init flow without interactive prompts. All four must
    // be provided together; partial sets surface a ConfigValidationError →
    // exit 5. `--file-id` accepts either a bare id or a Figma URL the
    // extractor pulls the id out of (parseFigmaUrl in validate/figmaUrl.ts).
    .option('--source-for-file <plugin|rest>', 'Non-TTY: source preference for file.json')
    .option('--source-for-variables <plugin|rest>', 'Non-TTY: source preference for variables.json')
    .option('--commit-artifacts <yes|no>', 'Non-TTY: yes = .gitkeep, no = .gitignore append')
    .option('--file-id <id|url>', 'Non-TTY: Figma file id or URL (id is extracted from URLs)')
    .action(async (options: {
      force?: boolean
      sourceForFile?: string
      sourceForVariables?: string
      commitArtifacts?: string
      fileId?: string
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
      // quick-260513-l2q: forward `--file-id` raw; `validateFlagEnumValues`
      // routes it through `parseFigmaUrl` for URL-extraction + empty-input
      // rejection, mutating `opts.fileId` to the canonical bare id.
      const result = await runInit({
        cwd: process.cwd(),
        force: options.force,
        sourceForFile: options.sourceForFile as 'plugin' | 'rest' | undefined,
        sourceForVariables: options.sourceForVariables as 'plugin' | 'rest' | undefined,
        commitArtifacts: options.commitArtifacts as 'yes' | 'no' | undefined,
        fileId: options.fileId,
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
