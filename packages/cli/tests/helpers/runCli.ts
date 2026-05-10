/**
 * `runCli(args)` — drives `main(argv)` directly via `program.exitOverride()`,
 * captures stdout / stderr writes, and returns a structured `CliRun` record
 * (Phase 7 D7-29 + RESEARCH Pitfall 2).
 *
 * Why NOT `child_process.spawn`:
 *   - 100x slower per invocation (~30 ms → ~3 s) — Plan 02..06 each ship 5-15
 *     CLI tests; spawn-per-test would push test suites into double-digit seconds.
 *   - Loses TypeScript stack traces and breakpoints.
 *   - Cannot share fixtures / fakes (e.g., a fake Figma client) across the
 *     test boundary.
 *
 * Stream capture is monkey-patch on `process.stdout.write` / `process.stderr.write`,
 * scoped to the lifetime of one `main()` call. The `try/finally` block restores
 * the originals even when `main` throws (defense in depth — `main` should never
 * throw because of `mapErrorToExitCode` + `exitOverride`, but tests for the
 * unhappy path still need clean isolation).
 */
import { Buffer } from 'node:buffer'
import process from 'node:process'

import { main } from '../../src/runCli.js'

export interface CliRun {
  exitCode: number
  stdout: string
  stderr: string
}

export async function runCli(args: string[]): Promise<CliRun> {
  let stdout = ''
  let stderr = ''

  const origStdoutWrite = process.stdout.write.bind(process.stdout)
  const origStderrWrite = process.stderr.write.bind(process.stderr)

  // Runtime monkey-patch for capture; restored in finally.
  process.stdout.write = ((chunk: string | Uint8Array): boolean => {
    stdout += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8')
    return true
  }) as typeof process.stdout.write
  process.stderr.write = ((chunk: string | Uint8Array): boolean => {
    stderr += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8')
    return true
  }) as typeof process.stderr.write

  try {
    const exitCode = await main(['node', 'designspec', ...args])
    return { exitCode, stdout, stderr }
  }
  finally {
    process.stdout.write = origStdoutWrite
    process.stderr.write = origStderrWrite
  }
}
