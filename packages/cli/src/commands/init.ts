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

import { emitSdConfigCjs } from '../serialize/serializeCjs.js'
import { AGENT_MD_TEMPLATE } from '../templates/AGENT.md.template.js'
import { DESIGNSPEC_CONFIG_TEMPLATE } from '../templates/designspec.config.template.js'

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

export async function runInit(opts: InitOptions): Promise<InitResult> {
  // Computed at call time (NOT module-load time) so that the imported
  // `defaultSdConfig` is the live reference — if Phase 6 ever ships a
  // hot-reloadable config registry, init scaffolds the current value.
  const files: FileSpec[] = [
    { name: 'designspec.config.ts', content: DESIGNSPEC_CONFIG_TEMPLATE },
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
    .action(async (options: { force?: boolean }, cmd: Command) => {
      // WR-07: surface that --config is inert for init. The flag exists at
      // the root program level for pull/validate; init has no config to
      // load. Warn to stderr (visible in CI logs) but do NOT fail — the
      // command still succeeds, the flag is just a no-op.
      const rootConfig = (cmd.parent?.opts() as { config?: string } | undefined)?.config
      if (rootConfig !== undefined) {
        process.stderr.write(
          `⚠ --config has no effect on \`init\` (init scaffolds files; it does not load a config). Ignoring \`--config ${rootConfig}\`.\n`,
        )
      }

      const result = await runInit({ cwd: process.cwd(), force: options.force })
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
