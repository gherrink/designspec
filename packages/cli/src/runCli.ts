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
 * Wave 0 keeps `main` minimal — only `--help` / `--version` / `--config <path>`
 * are wired here. Plans 03/04/05 attach `init`/`pull`/`validate` subcommands
 * by extending the `buildProgram()` helper (its return value is mutable
 * commander state).
 *
 * Failure routing:
 *   - CommanderError (e.g., unknown option, missing required arg, --help) →
 *     return commander's chosen `exitCode` directly. Commander already wrote
 *     help text or the structured error to its configured streams.
 *   - Anything else → run through `mapErrorToExitCode` (D7-20).
 */
import { Command, CommanderError } from 'commander'
import { ExitError } from './commands/pull.js'
import { mapErrorToExitCode } from './errors/exitCode.js'

export function buildProgram(): Command {
  const program = new Command()
  program
    .name('designspec')
    .description('Capture design intent as structured, diff-friendly specs')
    .version('0.6.0')
    .option('-c, --config <path>', 'path to designspec.config.{ts,js,mjs,cjs}')
    .exitOverride()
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
