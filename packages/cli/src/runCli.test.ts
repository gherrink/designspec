/**
 * `main(argv)` integration tests (Plan 07-06 Task 1).
 *
 * Covers the boundary that unit-tested `mapErrorToExitCode` (Plan 01) cannot
 * reach: the wiring between `commander.parseAsync` → `mapErrorToExitCode` →
 * the numeric return of `main`. Three classes of test:
 *
 *   1. Surface tests (Tests 1-6) — exercise `runCli([...])` end-to-end via the
 *      `tests/helpers/runCli.ts` capture helper. Verifies that the three
 *      `register*Command` calls inside `buildProgram()` actually happened by
 *      asserting on `--help` text + the per-subcommand `--help` flags.
 *   2. Exit-code matrix (Tests 7-12, 13) — drives `runPull`/`runValidate`
 *      DIRECTLY (with the `__testConfig` seam) so we can inject failure
 *      conditions (FigmaApiError 401/500/429, ConfigNotFoundError, pipeline
 *      throw, SdConfigMissingError). Each test asserts the numeric exit code
 *      matches D7-20's priority hierarchy. Test 13 (init refuses all 3 files
 *      → exit 1) DOES go through `runCli([...])` because init's failure path
 *      is the exact one we need to verify works at the commander layer.
 *   3. process.exit guard (Test 15) — vi.spyOn ensures `main` never calls
 *      `process.exit` directly (RESEARCH Pitfall 2).
 *
 * Strategy choice (per Plan 07-06 § action step 2):
 *   The plan's original idea was to drive Tests 7-12 via `runCli([...])` with
 *   a fixture `designspec.config.ts` that imports `createFakeFigmaSource` from
 *   the test-helper directory. Pitfall 4 in 07-RESEARCH.md flagged that
 *   resolving the helper path from inside an `os.tmpdir()` config file is
 *   fragile (jiti's resolution differs across Node versions and pnpm symlink
 *   layouts). We therefore drive Tests 7-12 via direct `runPull`/`runValidate`
 *   calls — same exit-code surface, same `mapErrorToExitCode` integration, no
 *   filesystem-fixture flakiness. The runCli boundary is covered by Tests 1-6
 *   and 13 (init refusal), which DO need the commander layer.
 */
import type {
  EmitContext,
  EmitResult,
  Emitter,
  Ir,
  ResolvedConfig,
} from '@designspec/core'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import process from 'node:process'
import { FigmaApiError } from '@designspec/figma'
import { SdConfigMissingError } from '@designspec/style-dictionary'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createFakeFigmaSource } from '../tests/helpers/fakeFigmaSource.js'
import { runCli } from '../tests/helpers/runCli.js'
import { silentLogger } from '../tests/helpers/silentLogger.js'
import { runPull } from './commands/pull.js'
import { runValidate } from './commands/validate.js'
import { mapErrorToExitCode } from './errors/exitCode.js'
import { ConfigNotFoundError } from './errors/index.js'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fakeMdxEmitter(written: string[] = ['Button.mdx']): Emitter {
  return {
    name: 'mdx',
    async emit(_ir: Ir, _ctx: EmitContext): Promise<EmitResult> {
      return { written, removed: [], issues: [] }
    },
  }
}

function fakeSdEmitter(written: string[] = ['tokens.css']): Emitter {
  return {
    name: 'style-dictionary',
    async emit(_ir: Ir, _ctx: EmitContext): Promise<EmitResult> {
      return { written, removed: [], issues: [] }
    },
  }
}

function throwEmitter(name: string, err: Error): Emitter {
  return {
    name,
    async emit() { throw err },
  }
}

function makeTestConfig(overrides: {
  source?: ResolvedConfig['source']
  emitters?: Emitter[]
  pipeline?: ResolvedConfig['pipeline']
  outDir: string
}): ResolvedConfig & { outDir: string } {
  return {
    source: overrides.source ?? createFakeFigmaSource('happy-path-3-components'),
    emitters: overrides.emitters ?? [fakeMdxEmitter(), fakeSdEmitter()],
    pipeline: overrides.pipeline ?? [],
    outDir: overrides.outDir,
  }
}

// ---------------------------------------------------------------------------
// Surface tests via runCli([...]) — Tests 1-6 (commander wiring assertions)
// ---------------------------------------------------------------------------

describe('main(argv) — surface (commander wiring)', () => {
  it('test 1 — runCli([\'--help\']) returns exitCode 0 and lists name + 3 subcommands + --config', async () => {
    const result = await runCli(['--help'])
    expect(result.exitCode).toBe(0)
    expect(result.stdout).toContain('designspec')
    expect(result.stdout).toContain('init')
    expect(result.stdout).toContain('pull')
    expect(result.stdout).toContain('validate')
    expect(result.stdout).toContain('-c, --config')
  })

  it('test 2 — runCli([\'--version\']) returns exitCode 0 and prints 0.6.0', async () => {
    const result = await runCli(['--version'])
    expect(result.exitCode).toBe(0)
    expect(result.stdout).toContain('0.6.0')
  })

  it('test 3 — runCli([\'unknown-command\']) returns exitCode 1 (commander unknown-command default)', async () => {
    const result = await runCli(['unknown-command'])
    expect(result.exitCode).toBe(1)
  })

  it('test 4 — runCli([\'init\', \'--help\']) returns 0 and documents --force', async () => {
    const result = await runCli(['init', '--help'])
    expect(result.exitCode).toBe(0)
    expect(result.stdout).toContain('--force')
  })

  it('test 5 — runCli([\'pull\', \'--help\']) returns 0 and documents --dry-run', async () => {
    const result = await runCli(['pull', '--help'])
    expect(result.exitCode).toBe(0)
    expect(result.stdout).toContain('--dry-run')
  })

  it('test 6 — runCli([\'validate\', \'--help\']) returns 0 and documents --json', async () => {
    const result = await runCli(['validate', '--help'])
    expect(result.exitCode).toBe(0)
    expect(result.stdout).toContain('--json')
  })
})

// ---------------------------------------------------------------------------
// Exit-code matrix via direct runPull/runValidate calls — Tests 7-12
// ---------------------------------------------------------------------------

describe('main(argv) — exit-code matrix (per D7-20 priority hierarchy)', () => {
  let tmpDir: string

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'designspec-runCli-'))
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  it('test 7 — FigmaApiError(401) → exit 2 (auth)', async () => {
    const authErr = new FigmaApiError({ status: 401, retryable: false, figmaMessage: 'Unauthorized' })
    const config = makeTestConfig({
      outDir: tmpDir,
      source: createFakeFigmaSource('happy-path-3-components', { throwOnPull: authErr }),
    })
    const code = await runPull({
      log: silentLogger().logger,
      __testConfig: config,
      __testConfigDir: tmpDir,
      __testFileId: 'F-HAPPY',
    })
    expect(code).toBe(2)
  })

  it('test 8 — FigmaApiError(500) → exit 3 (figma-api)', async () => {
    const apiErr = new FigmaApiError({ status: 500, retryable: false, figmaMessage: 'Internal Server Error' })
    const config = makeTestConfig({
      outDir: tmpDir,
      source: createFakeFigmaSource('happy-path-3-components', { throwOnPull: apiErr }),
    })
    const code = await runPull({
      log: silentLogger().logger,
      __testConfig: config,
      __testConfigDir: tmpDir,
      __testFileId: 'F-HAPPY',
    })
    expect(code).toBe(3)
  })

  it('test 9 — FigmaApiError(429, retryable=false) → exit 4 (rate-limit)', async () => {
    const rateErr = new FigmaApiError({
      status: 429,
      retryable: false,
      figmaMessage: 'rate limit exhausted after 3 retries',
    })
    const config = makeTestConfig({
      outDir: tmpDir,
      source: createFakeFigmaSource('happy-path-3-components', { throwOnPull: rateErr }),
    })
    const code = await runPull({
      log: silentLogger().logger,
      __testConfig: config,
      __testConfigDir: tmpDir,
      __testFileId: 'F-HAPPY',
    })
    expect(code).toBe(4)
  })

  it('test 10 — ConfigNotFoundError (no config in tmpDir) → exit 5 via runCli', async () => {
    // Drive via runCli so we exercise loadConfig → ConfigNotFoundError →
    // runPull catch → mapErrorToExitCode → ExitError → main return path.
    const origCwd = process.cwd()
    process.chdir(tmpDir)
    try {
      const result = await runCli(['pull'])
      expect(result.exitCode).toBe(5)
    }
    finally {
      process.chdir(origCwd)
    }
  })

  it('test 11 — pipeline transform throws → exit 6 (ir/transform)', async () => {
    const config = makeTestConfig({
      outDir: tmpDir,
      pipeline: [() => { throw new Error('pipeline boom') }],
    })
    const code = await runPull({
      log: silentLogger().logger,
      __testConfig: config,
      __testConfigDir: tmpDir,
      __testFileId: 'F-HAPPY',
    })
    expect(code).toBe(6)
  })

  it('test 12 — emitter throws SdConfigMissingError → exit 7 (emitter)', async () => {
    const sdErr = new SdConfigMissingError({ configPath: '/nonexistent/sd.cjs' })
    const config = makeTestConfig({
      outDir: tmpDir,
      emitters: [fakeMdxEmitter(), throwEmitter('style-dictionary', sdErr)],
    })
    const code = await runPull({
      log: silentLogger().logger,
      __testConfig: config,
      __testConfigDir: tmpDir,
      __testFileId: 'F-HAPPY',
    })
    expect(code).toBe(7)
  })

  it('test 13 — `init` writes 0 of 3 (all already existed, no --force) → exit 1', async () => {
    // Pre-create all three files so init refuses each.
    fs.writeFileSync(path.join(tmpDir, 'designspec.config.ts'), 'pre', 'utf8')
    fs.writeFileSync(path.join(tmpDir, 'style-dictionary.config.cjs'), 'pre', 'utf8')
    fs.writeFileSync(path.join(tmpDir, 'AGENT.md'), 'pre', 'utf8')

    const origCwd = process.cwd()
    process.chdir(tmpDir)
    try {
      // Phase 8.1 D-27 + quick-260513-l2q: in non-TTY contexts (vitest pipes
      // stdin), the init flow REQUIRES four flags. Pass all four explicitly
      // so the refusal path (exit 1) is what we exercise here — not the
      // missing-flags path (which would surface as exit 5).
      const result = await runCli([
        'init',
        '--source-for-file',
        'plugin',
        '--source-for-variables',
        'plugin',
        '--commit-artifacts',
        'no',
        '--file-id',
        'TEST_FILE_ID_PLACEHOLDER',
      ])
      expect(result.exitCode).toBe(1)
    }
    finally {
      process.chdir(origCwd)
    }
  })

  it('test 14 — runValidate happy path: exit 0 (success category)', async () => {
    // Round-trip success: every category covered by tests 7-13 except 0.
    const config = makeTestConfig({ outDir: tmpDir })
    const code = await runValidate({
      log: silentLogger().logger,
      __testConfig: config,
      __testFileId: 'F-HAPPY',
    })
    expect(code).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// Realistic max-priority co-occurrence at the runCli boundary — Test 14b
// ---------------------------------------------------------------------------

describe('main(argv) — realistic max-priority at integration boundary', () => {
  it('test 14b — config-not-found short-circuits BEFORE any emitter runs (exit 5, not 7)', async () => {
    // Per D7-19, source/config failures abort BEFORE emitters run. This proves
    // the orchestration order: a missing config never even reaches the
    // emitter that WOULD have thrown SdConfigMissingError. Hence the realistic
    // "co-occurrence" surface at the integration boundary degenerates to
    // single-error scenarios — the multi-error mapper math is unit-tested
    // separately in errors/exitCode.test.ts (Plan 01 + Task 2 of this plan).
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'designspec-runCli-noconfig-'))
    const origCwd = process.cwd()
    process.chdir(tmpDir)
    try {
      const result = await runCli(['pull'])
      expect(result.exitCode).toBe(5)
    }
    finally {
      process.chdir(origCwd)
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it('test 14c — mapErrorToExitCode([{auth},{emitter}]) === 2 (max-priority math, unit-level)', () => {
    // Mirrors Plan 01's Test 14 — auth(2) wins over emitter(7). This guards
    // the mapper math directly; the realistic integration co-occurrence is
    // impossible per D7-19 (auth aborts before emitter runs) but the math
    // MUST be correct for any future orchestration that aggregates both
    // streams (e.g., a v2 partial-failure flow that retries auth + reports
    // emitter Issues separately).
    const auth = new FigmaApiError({ status: 401, retryable: false })
    const sd = new SdConfigMissingError({ configPath: '/x/sd.cjs' })
    expect(mapErrorToExitCode([{ error: auth }, { error: sd }], [])).toBe(2)
  })
})

// ---------------------------------------------------------------------------
// process.exit guard — Test 15
// ---------------------------------------------------------------------------

describe('main(argv) — never calls process.exit (Pitfall 2)', () => {
  it('test 15 — runCli([\'--help\']) does NOT trigger process.exit', async () => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
      // If main ever tries to exit, the test infra would die — make it a noop
      // and assert on the spy below.
      throw new Error(`process.exit(${code}) was called by main()`)
    }) as never)
    try {
      const result = await runCli(['--help'])
      expect(result.exitCode).toBe(0)
      expect(exitSpy).not.toHaveBeenCalled()
    }
    finally {
      exitSpy.mockRestore()
    }
  })

  it('test 15b — runCli([\'unknown\']) does NOT trigger process.exit', async () => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
      throw new Error(`process.exit(${code}) was called by main()`)
    }) as never)
    try {
      const result = await runCli(['unknown-cmd'])
      expect(result.exitCode).toBe(1)
      expect(exitSpy).not.toHaveBeenCalled()
    }
    finally {
      exitSpy.mockRestore()
    }
  })
})

// Ensure ConfigNotFoundError is referenced (silence unused-import warning when
// the runtime path is sufficient; future tests may construct it directly).
void ConfigNotFoundError
