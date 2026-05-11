/**
 * `main(argv)` — the testable CLI entry point (Phase 7 D7-13).
 *
 * Per RESEARCH §362-410 + Pitfall 2: NEVER call the process-termination
 * primitive directly. Always RETURN a numeric exit code so test harnesses can
 * drive `main` in-process (the bin shim is responsible for converting the
 * returned number into an actual process exit). The same pattern is documented
 * for commander's testing cookbook — `program.exitOverride()` is the
 * non-negotiable second half: without it, `--help` and `--version` would
 * terminate the runtime and KILL the vitest worker mid-test.
 *
 * Wave 4 (Plan 07-06) wires the three subcommands. Each `register*Command`
 * helper is exported by its respective Wave 1/2/3 plan:
 *   - `init`     — Plan 07-03 (`commands/init.ts`)
 *   - `pull`     — Plan 07-04 (`commands/pull.ts`); also exports `ExitError`
 *   - `validate` — Plan 07-05 (`commands/validate.ts`)
 *
 * Failure routing (3-branch catch):
 *   - `ExitError` from a command's `.action()` callback → return `err.code`
 *     verbatim (already mapped by `runPull` / `runValidate` — avoids
 *     double-mapping a generic Error back through priority 1).
 *   - `CommanderError` (e.g., unknown command, missing required arg, --help,
 *     --version) → return commander's chosen `exitCode` directly. Commander
 *     already wrote help text or the structured error to its configured streams.
 *   - Anything else (raw throw from a command body that bypassed
 *     ExitError-wrapping, e.g. `init`'s "refused to overwrite" Error) → run
 *     through `mapErrorToExitCode` (D7-20).
 */
import { createRequire } from 'node:module'
import { Command, CommanderError } from 'commander'
import { registerInitCommand } from './commands/init.js'
import { ExitError, registerPullCommand } from './commands/pull.js'
import { registerValidateCommand } from './commands/validate.js'
import { mapErrorToExitCode } from './errors/exitCode.js'

/**
 * `__DESIGNSPEC_VERSION__` is replaced at build time by tsup's `define` with
 * the JSON-stringified `package.json#version` (see `tsup.config.ts`). The
 * declaration here keeps `runCli.ts` typecheckable in vitest (where tsup
 * does NOT run); the runtime fallback below fills the value when tsup's
 * substitution didn't fire (e.g. unit tests importing this file directly).
 *
 * Phase 7 WR-02 fix: replaces the hand-coded `.version('0.6.0')` literal so
 * `designspec --version` cannot drift from the published `package.json`
 * version.
 */
declare const __DESIGNSPEC_VERSION__: string | undefined

function resolveCliVersion(): string {
  // Build-time path: tsup substitutes the identifier inline.
  if (typeof __DESIGNSPEC_VERSION__ === 'string' && __DESIGNSPEC_VERSION__.length > 0)
    return __DESIGNSPEC_VERSION__
  // Test-time / unbundled path: read package.json relative to this module.
  // `createRequire(import.meta.url)` resolves the package.json relative to
  // the source file location, which works in vitest (source) AND in dist/
  // (production) — though production uses the build-time path above.
  try {
    const require = createRequire(import.meta.url)
    const pkg = require('../package.json') as { version: string }
    return pkg.version
  }
  catch {
    return '0.0.0'
  }
}

export function buildProgram(): Command {
  const program = new Command()
  program
    .name('designspec')
    .description('Capture design intent as structured, diff-friendly specs')
    .version(resolveCliVersion())
    .option('-c, --config <path>', 'path to designspec.config.{ts,js,mjs,cjs}')
    .option(
      '-v, --verbose',
      'Verbose output (surfaces debug-level logs from the Figma client and pipeline; '
      + '--json keeps stdout clean regardless)',
    )
    .exitOverride()
  // Subcommand registration (Plan 07-06 Wave 4 wiring). Each helper attaches
  // its own `.command(name)` chain plus the per-command options & action.
  registerInitCommand(program)
  registerPullCommand(program)
  registerValidateCommand(program)
  return program
}

export async function main(argv: string[]): Promise<number> {
  const program = buildProgram()
  try {
    await program.parseAsync(argv)
    return 0
  }
  catch (err) {
    if (err instanceof CommanderError) {
      // commander already routed help/version/error text to its configured streams.
      return err.exitCode
    }
    if (err instanceof ExitError) {
      // runPull (and any future runCommand) computed and mapped the exit code
      // already; surface it verbatim to avoid double-mapping a generic Error
      // back through priority 1.
      return err.code
    }
    return mapErrorToExitCode([{ error: err }], [])
  }
}
