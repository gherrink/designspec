/**
 * Integration tests for `runInit` + `registerInitCommand` (Plan 07-03 Task 2).
 *
 * Covers the D7-15 per-file overwrite-refusal contract (Backlog G4: "warns,
 * leaves the existing file alone, continues with the rest of init, exits
 * non-zero if any was skipped"), the `--force` override, and the commander
 * subcommand wiring (Pitfall 2: program.exitOverride() so --help does NOT
 * kill the test worker).
 *
 * Pitfall 7 (cwd leakage): every test uses a per-test `mkdtempSync` directory
 * passed as `opts.cwd` — never `process.chdir(...)` (cross-test pollution).
 */
import { Buffer } from 'node:buffer'
import * as fs from 'node:fs'
import { createRequire } from 'node:module'
import * as os from 'node:os'
import * as path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { defaultSdConfig } from '@designspec/style-dictionary'
import { Command } from 'commander'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { AGENT_MD_TEMPLATE } from '../templates/AGENT.md.template.js'
import { buildDesignspecConfigTemplate } from '../templates/designspec.config.template.js'
import { registerInitCommand, runInit } from './init.js'

/**
 * Phase 8.1 D-25 update: the config template is now a function (NOT a
 * string constant). The existing tests below were authored when the
 * template was a constant; they now use the `'plugin'/'plugin'` default
 * shape (matching what the interactive prompt's `select` default
 * produces) via `__testAnswers` so the test suite continues to verify
 * scaffolding behaviour without dragging the new prompt UX into every
 * test.
 */
/**
 * quick-260513-l2q: the test seam now carries `fileId` alongside the existing
 * triple — `init`'s prompt ladder asks for the Figma file id FIRST. The
 * placeholder below mirrors what a user would paste (a 22-char hash); the
 * scaffolded config interpolates it as a single-quoted literal so the
 * `process.env.FIGMA_FILE_ID!` line is gone for newly-scaffolded configs.
 */
const DEFAULT_TEST_ANSWERS = {
  fileId: 'TEST_FILE_ID_PLACEHOLDER' as const,
  sourceForFile: 'plugin' as const,
  sourceForVariables: 'plugin' as const,
  commitArtifacts: 'no' as const,
}
const SCAFFOLDED_CONFIG_DEFAULT = buildDesignspecConfigTemplate({
  fileId: 'TEST_FILE_ID_PLACEHOLDER',
  sourceForFile: 'plugin',
  sourceForVariables: 'plugin',
})

let tmpDir: string

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'designspec-init-'))
})

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

describe('runInit (happy path)', () => {
  it('writes 3 files to cwd and returns { written, skipped: [] }', async () => {
    const result = await runInit({ cwd: tmpDir, __testAnswers: DEFAULT_TEST_ANSWERS })

    expect(result.written).toEqual([
      'designspec.config.ts',
      'style-dictionary.config.cjs',
      'AGENT.md',
    ])
    expect(result.skipped).toEqual([])

    expect(fs.existsSync(path.join(tmpDir, 'designspec.config.ts'))).toBe(true)
    expect(fs.existsSync(path.join(tmpDir, 'style-dictionary.config.cjs'))).toBe(true)
    expect(fs.existsSync(path.join(tmpDir, 'AGENT.md'))).toBe(true)
  })

  it('writes designspec.config.ts equal to buildDesignspecConfigTemplate(plugin,plugin) with required imports', async () => {
    await runInit({ cwd: tmpDir, __testAnswers: DEFAULT_TEST_ANSWERS })
    const content = fs.readFileSync(path.join(tmpDir, 'designspec.config.ts'), 'utf8')

    expect(content).toBe(SCAFFOLDED_CONFIG_DEFAULT)
    expect(content).toContain('import { defineConfig, transforms } from \'designspec\'')
    expect(content).toContain('import { figmaSource } from \'designspec/figma\'')
    expect(content).toContain('import { mdxEmitter } from \'designspec/mdx\'')
    expect(content).toContain('import { styleDictionaryEmitter } from \'designspec/style-dictionary\'')
  })

  it('writes style-dictionary.config.cjs that round-trips to defaultSdConfig via createRequire', async () => {
    await runInit({ cwd: tmpDir, __testAnswers: DEFAULT_TEST_ANSWERS })
    const sdPath = path.join(tmpDir, 'style-dictionary.config.cjs')
    const content = fs.readFileSync(sdPath, 'utf8')

    expect(content.startsWith('module.exports = [')).toBe(true)

    const require = createRequire(fileURLToPath(import.meta.url))
    const loaded = require(sdPath)
    expect(loaded).toEqual(defaultSdConfig)
  })

  it('writes AGENT.md equal to AGENT_MD_TEMPLATE with the substring "designspec"', async () => {
    await runInit({ cwd: tmpDir, __testAnswers: DEFAULT_TEST_ANSWERS })
    const content = fs.readFileSync(path.join(tmpDir, 'AGENT.md'), 'utf8')

    expect(content).toBe(AGENT_MD_TEMPLATE)
    expect(content).toContain('designspec')
  })

  /**
   * quick-260513-l2q: lock the new template-literal contract — the scaffolded
   * config bakes the resolved Figma file id as a single-quoted literal and
   * the `process.env.FIGMA_FILE_ID!` placeholder is fully gone. This is the
   * single source of truth for the template-builder's new behaviour (the
   * existing `expect(content).toBe(SCAFFOLDED_CONFIG_DEFAULT)` assertion
   * keeps the byte-for-byte comparison; this test adds the targeted
   * substring assertions so a future refactor of the template surface still
   * surfaces the contract-level intent in test output).
   */
  it('writes designspec.config.ts with the literal fileId baked in (no FIGMA_FILE_ID placeholder)', async () => {
    await runInit({ cwd: tmpDir, __testAnswers: DEFAULT_TEST_ANSWERS })
    const content = fs.readFileSync(path.join(tmpDir, 'designspec.config.ts'), 'utf8')

    expect(content).toContain(`fileId: 'TEST_FILE_ID_PLACEHOLDER',`)
    expect(content).not.toContain('process.env.FIGMA_FILE_ID')
  })

  /**
   * quick-260513-l2q: cover the URL-through-template round-trip via the
   * `__testAnswers` seam. The test passes a bare id (the seam bypasses the
   * `parseFigmaUrl` extractor — that's task-3 territory); this case is the
   * minimal proof that `runInit` threads `answers.fileId` into
   * `buildDesignspecConfigTemplate` correctly. The full URL-input round-trip
   * is covered by the `--file-id` flag tests at the bottom of the file.
   */
  it('passes fileId through to the scaffolded config when a different id is in __testAnswers', async () => {
    await runInit({
      cwd: tmpDir,
      __testAnswers: { ...DEFAULT_TEST_ANSWERS, fileId: 'aBcD1234EfGh' },
    })
    const content = fs.readFileSync(path.join(tmpDir, 'designspec.config.ts'), 'utf8')

    expect(content).toContain(`fileId: 'aBcD1234EfGh',`)
    expect(content).not.toContain('TEST_FILE_ID_PLACEHOLDER')
    expect(content).not.toContain('process.env.FIGMA_FILE_ID')
  })
})

describe('runInit (per-file overwrite refusal — D7-15 / Backlog G4)', () => {
  it('skips designspec.config.ts when it already exists, writes the other two', async () => {
    fs.writeFileSync(path.join(tmpDir, 'designspec.config.ts'), 'pre-existing', 'utf8')

    const result = await runInit({ cwd: tmpDir, __testAnswers: DEFAULT_TEST_ANSWERS })

    expect(result.skipped).toEqual(['designspec.config.ts'])
    expect(result.written).toEqual(['style-dictionary.config.cjs', 'AGENT.md'])

    // The pre-existing file is unchanged.
    expect(fs.readFileSync(path.join(tmpDir, 'designspec.config.ts'), 'utf8')).toBe('pre-existing')

    // The other two files WERE written (Backlog G4: "continues with the rest of init").
    expect(fs.existsSync(path.join(tmpDir, 'style-dictionary.config.cjs'))).toBe(true)
    expect(fs.existsSync(path.join(tmpDir, 'AGENT.md'))).toBe(true)
  })

  it('returns written=[] skipped=all-three when all three files already exist', async () => {
    fs.writeFileSync(path.join(tmpDir, 'designspec.config.ts'), 'a', 'utf8')
    fs.writeFileSync(path.join(tmpDir, 'style-dictionary.config.cjs'), 'b', 'utf8')
    fs.writeFileSync(path.join(tmpDir, 'AGENT.md'), 'c', 'utf8')

    const result = await runInit({ cwd: tmpDir, __testAnswers: DEFAULT_TEST_ANSWERS })

    expect(result.written).toEqual([])
    expect(result.skipped).toEqual([
      'designspec.config.ts',
      'style-dictionary.config.cjs',
      'AGENT.md',
    ])

    // None of the pre-existing contents are touched.
    expect(fs.readFileSync(path.join(tmpDir, 'designspec.config.ts'), 'utf8')).toBe('a')
    expect(fs.readFileSync(path.join(tmpDir, 'style-dictionary.config.cjs'), 'utf8')).toBe('b')
    expect(fs.readFileSync(path.join(tmpDir, 'AGENT.md'), 'utf8')).toBe('c')
  })
})

describe('runInit (--force override)', () => {
  it('overwrites all three files when force=true', async () => {
    fs.writeFileSync(path.join(tmpDir, 'designspec.config.ts'), 'pre-existing', 'utf8')
    fs.writeFileSync(path.join(tmpDir, 'AGENT.md'), 'old', 'utf8')

    const result = await runInit({ cwd: tmpDir, force: true, __testAnswers: DEFAULT_TEST_ANSWERS })

    expect(result.skipped).toEqual([])
    expect(result.written).toEqual([
      'designspec.config.ts',
      'style-dictionary.config.cjs',
      'AGENT.md',
    ])

    // Pre-existing content is replaced with the template.
    const cfg = fs.readFileSync(path.join(tmpDir, 'designspec.config.ts'), 'utf8')
    const agent = fs.readFileSync(path.join(tmpDir, 'AGENT.md'), 'utf8')
    expect(cfg).toBe(SCAFFOLDED_CONFIG_DEFAULT)
    expect(agent).toBe(AGENT_MD_TEMPLATE)
  })
})

describe('registerInitCommand (commander wiring — Pitfall 2)', () => {
  it('adds an `init` subcommand whose --help exits with CommanderError(0)', async () => {
    const program = new Command()
    program.exitOverride()
    // Suppress commander's default stdout/stderr writes during the test.
    program.configureOutput({
      writeOut: () => {},
      writeErr: () => {},
    })
    registerInitCommand(program)

    await expect(
      program.parseAsync(['node', 'designspec', 'init', '--help']),
    ).rejects.toMatchObject({ exitCode: 0 })
  })

  it('the init subcommand documents the --force flag', () => {
    const program = new Command()
    program.exitOverride()
    registerInitCommand(program)

    const initCmd = program.commands.find(c => c.name() === 'init')
    expect(initCmd).toBeDefined()
    const helpText = initCmd!.helpInformation()
    expect(helpText).toContain('--force')
  })

  it('warns to stderr when --config is passed (WR-07: --config has no effect on init)', async () => {
    const program = new Command()
    program.exitOverride()
    // Capture commander's writeErr so we can assert on the warning text.
    const errChunks: string[] = []
    program.configureOutput({
      writeOut: () => {},
      writeErr: chunk => void errChunks.push(chunk),
    })
    program.option('-c, --config <path>', 'path to designspec.config.{ts,js,mjs,cjs}')
    registerInitCommand(program)

    // Capture process.stderr.write directly — that's where init's WR-07
    // warning emits (NOT commander's writeErr). Replace just for this
    // test, restore on finally.
    const origStderrWrite = process.stderr.write.bind(process.stderr)
    const stderrChunks: string[] = []
    process.stderr.write = ((chunk: string | Uint8Array, ...rest: unknown[]) => {
      stderrChunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'))
      // Always claim success — tests never block on backpressure.
      const cb = rest.find(r => typeof r === 'function')
      if (typeof cb === 'function')
        (cb as (e?: Error) => void)()
      return true
    }) as typeof process.stderr.write

    const origCwd = process.cwd()
    process.chdir(tmpDir)
    try {
      await program.parseAsync([
        'node',
        'designspec',
        '--config',
        './alt.ts',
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
      const stderr = stderrChunks.join('')
      expect(stderr).toContain('--config has no effect on `init`')
      expect(stderr).toContain('./alt.ts')
    }
    finally {
      process.chdir(origCwd)
      process.stderr.write = origStderrWrite
    }
  })

  it('does NOT warn when --config is absent', async () => {
    const program = new Command()
    program.exitOverride()
    program.configureOutput({ writeOut: () => {}, writeErr: () => {} })
    program.option('-c, --config <path>', 'path to designspec.config.{ts,js,mjs,cjs}')
    registerInitCommand(program)

    const origStderrWrite = process.stderr.write.bind(process.stderr)
    const stderrChunks: string[] = []
    process.stderr.write = ((chunk: string | Uint8Array, ...rest: unknown[]) => {
      stderrChunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'))
      const cb = rest.find(r => typeof r === 'function')
      if (typeof cb === 'function')
        (cb as (e?: Error) => void)()
      return true
    }) as typeof process.stderr.write

    const origCwd = process.cwd()
    process.chdir(tmpDir)
    try {
      await program.parseAsync([
        'node',
        'designspec',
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
      const stderr = stderrChunks.join('')
      expect(stderr).not.toContain('--config has no effect')
    }
    finally {
      process.chdir(origCwd)
      process.stderr.write = origStderrWrite
    }
  })

  it('the action callback throws when any file is skipped (routes to exit 1 in main)', async () => {
    // Pre-create one file so init refuses to overwrite it.
    fs.writeFileSync(path.join(tmpDir, 'designspec.config.ts'), 'pre-existing', 'utf8')

    const program = new Command()
    program.exitOverride()
    program.configureOutput({ writeOut: () => {}, writeErr: () => {} })
    registerInitCommand(program)

    // The action runs in process.cwd() — chdir into tmpDir for the duration of this test.
    // (Pitfall 7 normally avoids chdir, but here we test the EXACT code path the bin
    // shim takes; restoring cwd in finally keeps cross-test isolation intact.)
    const origCwd = process.cwd()
    process.chdir(tmpDir)
    try {
      // The thrown Error propagates out of parseAsync. main() (Plan 01) catches and
      // hands it to mapErrorToExitCode → priority 1 (generic) → exit 1.
      await expect(
        program.parseAsync([
          'node',
          'designspec',
          'init',
          '--source-for-file',
          'plugin',
          '--source-for-variables',
          'plugin',
          '--commit-artifacts',
          'no',
          '--file-id',
          'TEST_FILE_ID_PLACEHOLDER',
        ]),
      ).rejects.toThrow(/init refused to overwrite/)
    }
    finally {
      process.chdir(origCwd)
    }
  })
})

/**
 * Quick task 260513-jh0: surface end-of-run guidance from `designspec init`
 * when at least one Figma source is resolved to `'plugin'`. The new
 * `sourcedFromPlugin` field on `InitResult` is the authoritative gate; the
 * action handler emits a 4-element block (artifact dir, three filenames,
 * `FIGMA_FILE_ID`, README pointer) on stdout AFTER `init complete (...)` and
 * BEFORE the skip-path `throw`.
 *
 * Assertions use `toContain(...)` per discrete content element (not
 * `toMatchSnapshot`/`toMatchInlineSnapshot`) so block wording can evolve
 * without test churn — CONTEXT.md is explicit about this.
 */
describe('runInit (sourcedFromPlugin flag — quick-260513-jh0)', () => {
  it('returns sourcedFromPlugin === true when both sources are plugin', async () => {
    const result = await runInit({
      cwd: tmpDir,
      __testAnswers: {
        fileId: 'TEST_FILE_ID_PLACEHOLDER',
        sourceForFile: 'plugin',
        sourceForVariables: 'plugin',
        commitArtifacts: 'no',
      },
    })
    expect(result.sourcedFromPlugin).toBe(true)
  })

  it('returns sourcedFromPlugin === false when BOTH sources are rest', async () => {
    const result = await runInit({
      cwd: tmpDir,
      __testAnswers: {
        fileId: 'TEST_FILE_ID_PLACEHOLDER',
        sourceForFile: 'rest',
        sourceForVariables: 'rest',
        commitArtifacts: 'no',
      },
    })
    expect(result.sourcedFromPlugin).toBe(false)
  })

  it('returns sourcedFromPlugin === true for the mixed plugin/rest triple', async () => {
    const result = await runInit({
      cwd: tmpDir,
      __testAnswers: {
        fileId: 'TEST_FILE_ID_PLACEHOLDER',
        sourceForFile: 'plugin',
        sourceForVariables: 'rest',
        commitArtifacts: 'no',
      },
    })
    expect(result.sourcedFromPlugin).toBe(true)
  })
})

describe('registerInitCommand (plugin guidance block — quick-260513-jh0)', () => {
  // Shared stdout-capture helper. Mirrors the WR-07 stderr-capture pattern
  // above but on process.stdout.write. ALWAYS restores the original write
  // in a finally so a failing assertion does not leak the patched write
  // into other tests (existing Pitfall 7 reminder generalised to stdout).
  function captureStdout(): {
    chunks: string[]
    restore: () => void
  } {
    const origStdoutWrite = process.stdout.write.bind(process.stdout)
    const chunks: string[] = []
    process.stdout.write = ((chunk: string | Uint8Array, ...rest: unknown[]) => {
      chunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'))
      const cb = rest.find(r => typeof r === 'function')
      if (typeof cb === 'function')
        (cb as (e?: Error) => void)()
      return true
    }) as typeof process.stdout.write
    return {
      chunks,
      restore: () => {
        process.stdout.write = origStdoutWrite
      },
    }
  }

  it('emits the plugin block on stdout when at least one source is plugin', async () => {
    const program = new Command()
    program.exitOverride()
    program.configureOutput({ writeOut: () => {}, writeErr: () => {} })
    registerInitCommand(program)

    const { chunks: stdoutChunks, restore } = captureStdout()
    const origCwd = process.cwd()
    process.chdir(tmpDir)
    try {
      await program.parseAsync([
        'node',
        'designspec',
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
      const stdout = stdoutChunks.join('')
      // Existing summary line is still present.
      expect(stdout).toContain('init complete')
      // Four content elements per CONTEXT.md §Content depth.
      expect(stdout).toContain('./.designspec/figma/')
      expect(stdout).toContain('file.json')
      expect(stdout).toContain('variables.json')
      expect(stdout).toContain('source.meta.json')
      // quick-260513-l2q: the guidance block's env-var reminder switches
      // from `FIGMA_FILE_ID` (now in the config) to `FIGMA_TOKEN` (the
      // only remaining env-var concern at pull time).
      expect(stdout).toContain('FIGMA_TOKEN')
      expect(stdout).toContain('packages/figma-plugin/README.md')
    }
    finally {
      process.chdir(origCwd)
      restore()
    }
  })

  it('does NOT emit the plugin block when both sources are rest', async () => {
    const program = new Command()
    program.exitOverride()
    program.configureOutput({ writeOut: () => {}, writeErr: () => {} })
    registerInitCommand(program)

    const { chunks: stdoutChunks, restore } = captureStdout()
    const origCwd = process.cwd()
    process.chdir(tmpDir)
    try {
      await program.parseAsync([
        'node',
        'designspec',
        'init',
        '--source-for-file',
        'rest',
        '--source-for-variables',
        'rest',
        '--commit-artifacts',
        'no',
        '--file-id',
        'TEST_FILE_ID_PLACEHOLDER',
      ])
      const stdout = stdoutChunks.join('')
      // Existing summary line still prints.
      expect(stdout).toContain('init complete')
      // Plugin-block content elements MUST NOT appear when both are rest.
      // quick-260513-l2q: the negative assertion follows the FIGMA_FILE_ID →
      // FIGMA_TOKEN flip — the rest-only path emits NO plugin block, so
      // neither env-var name should appear in stdout.
      expect(stdout).not.toContain('FIGMA_TOKEN')
      expect(stdout).not.toContain('packages/figma-plugin/README.md')
    }
    finally {
      process.chdir(origCwd)
      restore()
    }
  })

  it('still emits the plugin block on the skip-path (before the throw) so re-runs do not lose guidance', async () => {
    // Pre-create one file so the any-skipped branch fires and the action
    // handler throws after writing the summary + plugin block.
    fs.writeFileSync(path.join(tmpDir, 'designspec.config.ts'), 'pre-existing', 'utf8')

    const program = new Command()
    program.exitOverride()
    program.configureOutput({ writeOut: () => {}, writeErr: () => {} })
    registerInitCommand(program)

    const { chunks: stdoutChunks, restore } = captureStdout()
    const origCwd = process.cwd()
    process.chdir(tmpDir)
    try {
      await expect(
        program.parseAsync([
          'node',
          'designspec',
          'init',
          '--source-for-file',
          'plugin',
          '--source-for-variables',
          'plugin',
          '--commit-artifacts',
          'no',
          '--file-id',
          'TEST_FILE_ID_PLACEHOLDER',
        ]),
      ).rejects.toThrow(/init refused to overwrite/)
      const stdout = stdoutChunks.join('')
      // Existing skip-path summary line still prints.
      expect(stdout).toContain('init complete')
      expect(stdout).toContain('skipped — use --force to overwrite')
      // The plugin block was written before the throw — user keeps the pointer.
      // quick-260513-l2q: assert FIGMA_TOKEN (config now owns FIGMA_FILE_ID).
      expect(stdout).toContain('FIGMA_TOKEN')
      expect(stdout).toContain('packages/figma-plugin/README.md')
    }
    finally {
      process.chdir(origCwd)
      restore()
    }
  })
})

/**
 * quick-260513-l2q: `--file-id <id|url>` non-TTY flag — joins the existing
 * required triple (`--source-for-file`, `--source-for-variables`,
 * `--commit-artifacts`) to make a required QUAD. CONTEXT.md §Non-TTY path
 * locks this behaviour.
 *
 * Tests:
 *   - bare id round-trips into the scaffolded config literal.
 *   - URL input round-trips: the extractor pulls the id out of the URL and
 *     bakes the canonical bare form into the config.
 *   - partial-quad supply (missing --file-id) raises ConfigValidationError
 *     with a message naming all four flags.
 */
describe('registerInitCommand (--file-id flag — quick-260513-l2q)', () => {
  it('accepts a bare id via --file-id and bakes it into the scaffolded config', async () => {
    const program = new Command()
    program.exitOverride()
    program.configureOutput({ writeOut: () => {}, writeErr: () => {} })
    registerInitCommand(program)

    const origCwd = process.cwd()
    process.chdir(tmpDir)
    try {
      await program.parseAsync([
        'node',
        'designspec',
        'init',
        '--source-for-file',
        'plugin',
        '--source-for-variables',
        'plugin',
        '--commit-artifacts',
        'no',
        '--file-id',
        'aBcD1234EfGh',
      ])
      const content = fs.readFileSync(path.join(tmpDir, 'designspec.config.ts'), 'utf8')
      expect(content).toContain(`fileId: 'aBcD1234EfGh',`)
      expect(content).not.toContain('process.env.FIGMA_FILE_ID')
    }
    finally {
      process.chdir(origCwd)
    }
  })

  it('accepts a Figma URL via --file-id and bakes the extracted id into the scaffolded config', async () => {
    const program = new Command()
    program.exitOverride()
    program.configureOutput({ writeOut: () => {}, writeErr: () => {} })
    registerInitCommand(program)

    const origCwd = process.cwd()
    process.chdir(tmpDir)
    try {
      await program.parseAsync([
        'node',
        'designspec',
        'init',
        '--source-for-file',
        'plugin',
        '--source-for-variables',
        'plugin',
        '--commit-artifacts',
        'no',
        '--file-id',
        'https://www.figma.com/file/aBcD1234EfGh/My-File',
      ])
      const content = fs.readFileSync(path.join(tmpDir, 'designspec.config.ts'), 'utf8')
      // The URL got parsed; the bare id (NOT the URL) is what landed in the
      // literal — locks the parseFigmaUrl integration into runInit's path.
      expect(content).toContain(`fileId: 'aBcD1234EfGh',`)
      expect(content).not.toContain('https://www.figma.com')
      expect(content).not.toContain('process.env.FIGMA_FILE_ID')
    }
    finally {
      process.chdir(origCwd)
    }
  })

  it('throws ConfigValidationError when --file-id is omitted but other non-TTY flags are present (partial-quad)', async () => {
    const program = new Command()
    program.exitOverride()
    program.configureOutput({ writeOut: () => {}, writeErr: () => {} })
    registerInitCommand(program)

    const origCwd = process.cwd()
    process.chdir(tmpDir)
    try {
      await expect(
        program.parseAsync([
          'node',
          'designspec',
          'init',
          '--source-for-file',
          'plugin',
          '--source-for-variables',
          'plugin',
          '--commit-artifacts',
          'no',
        ]),
      ).rejects.toThrow(/all four must be provided/)
    }
    finally {
      process.chdir(origCwd)
    }
  })
})
