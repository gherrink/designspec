/**
 * Tsup entry for the `designspec` bin shim (Phase 7 — Plan 07-08 D7-13/D7-28).
 *
 * The bin shim (`bin/designspec.mjs`) imports `main` from `../dist/cli.mjs`,
 * which tsup produces from THIS file by re-exporting `runCli.ts`'s `main`.
 *
 * Two reasons for the indirection:
 *  1. Tsup needs an explicit entry per dist artifact (D7-28 + tsup.config.ts:17 —
 *     `'cli': 'src/cli.ts'`). Without this file, the build fails with ENOENT
 *     before producing `dist/cli.mjs`.
 *  2. `runCli.ts` lives at `src/runCli.ts` — the test-friendly path that the
 *     test helpers and `runCli.test.ts` import directly. The bin shim should
 *     not reach into that test-coupled module path; `cli.ts` is the stable
 *     build-output address that the published `bin/designspec.mjs` depends on.
 *
 * This file is deliberately tiny (one re-export). All real logic lives in
 * `runCli.ts` (the testable `main(argv): Promise<number>` entry).
 */
export { buildProgram, main } from './runCli.js'
