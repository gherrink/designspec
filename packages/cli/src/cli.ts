/**
 * Wave 0 placeholder for the bin shim entry (Phase 7 — Plan 01).
 *
 * Plan 07-08 replaces this file with the actual bin-shim wrapper:
 * `dist/cli.mjs` will be invoked by `bin/designspec.mjs`, which calls
 * `main(process.argv)` and then `process.exit(returnedExitCode)`.
 *
 * For Wave 0 we only need the file to exist so tsup's `cli` entry compiles
 * (tsup.config.ts adds `'cli': 'src/cli.ts'`). The simplest forward-compatible
 * shape is a re-export of `main` — Plan 07-08 keeps the re-export and adds
 * the wrapper logic.
 */
export { main } from './runCli.js'
