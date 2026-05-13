/**
 * Unit tests for `runInit` (Phase 8.1, Plan 08.1-07) covering the new
 * per-artifact-source + commit-artifacts flow (D-23..D-28).
 *
 * Five describe blocks (per PLAN.md Task 1 <behavior>):
 *
 *   1. `__testAnswers test seam (D-28)` — bypass prompts AND flags
 *   2. `non-TTY flag path (D-27)` — three flags drive the flow
 *   3. `commit-artifacts: yes → .gitkeep (D-26)` — adds a tracked sentinel
 *   4. `commit-artifacts: no → .gitignore (idempotent, D-26)` — append-once
 *   5. `flag enum validation (D-27)` — invalid values throw
 *
 * Test scaffold mirrors the existing per-test `mkdtempSync` pattern used in
 * `packages/cli/src/commands/init.test.ts` (and `packages/figma/tests/variablesFile.test.ts`).
 *
 * Pitfall 7 (cwd leakage): NEVER `process.chdir(...)` — pass `cwd` directly.
 * Pitfall 9 (RESEARCH.md §7.2): TTY check must use `Boolean(...)` because
 * Node sets `isTTY` to `undefined` (not `false`) when stdin is piped.
 * We exercise the non-TTY path by stubbing `process.stdin.isTTY` to
 * `undefined` via `Object.defineProperty` (the only working stub for
 * Node's non-writable globals — vitest's `vi.stubGlobal` does not reach
 * `process.stdin`).
 */
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import process from 'node:process'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { runInit } from '../../src/commands/init.js'

let tmpDir: string

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'designspec-init-07-'))
})

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

function readConfig(): string {
  return fs.readFileSync(path.join(tmpDir, 'designspec.config.ts'), 'utf8')
}

function readGitignore(): string {
  return fs.readFileSync(path.join(tmpDir, '.gitignore'), 'utf8')
}

describe('runInit (Phase 8.1 extensions)', () => {
  describe('__testAnswers test seam (D-28)', () => {
    it('test 1: __testAnswers={plugin,plugin,no} - scaffolded config contains source.file=plugin AND source.variables=plugin', async () => {
      const result = await runInit({
        cwd: tmpDir,
        __testAnswers: { fileId: 'TEST_FILE_ID_PLACEHOLDER', sourceForFile: 'plugin', sourceForVariables: 'plugin', commitArtifacts: 'no' },
      })

      expect(result.written).toContain('designspec.config.ts')
      const content = readConfig()
      expect(content).toContain('source: figmaSource({')
      expect(content).toContain('file: \'plugin\',')
      expect(content).toContain('variables: \'plugin\',')
      // The old `// token defaults to process.env.FIGMA_TOKEN — never written to disk.`
      // line was REPLACED by the per-artifact `source: {file, variables}` block (D-25).
      expect(content).not.toMatch(/^\s*\/\/ token defaults to process\.env\.FIGMA_TOKEN/m)
    })

    it('test 2: __testAnswers={rest,plugin,yes} → mixed-mode block (file=rest, variables=plugin)', async () => {
      await runInit({
        cwd: tmpDir,
        __testAnswers: { fileId: 'TEST_FILE_ID_PLACEHOLDER', sourceForFile: 'rest', sourceForVariables: 'plugin', commitArtifacts: 'yes' },
      })

      const content = readConfig()
      expect(content).toContain('file: \'rest\',')
      expect(content).toContain('variables: \'plugin\',')
    })
  })

  describe('non-TTY flag path (D-27)', () => {
    let originalStdinIsTTY: boolean | undefined
    let originalStdoutIsTTY: boolean | undefined

    beforeEach(() => {
      originalStdinIsTTY = process.stdin.isTTY
      originalStdoutIsTTY = process.stdout.isTTY
      Object.defineProperty(process.stdin, 'isTTY', { value: undefined, configurable: true, writable: true })
      Object.defineProperty(process.stdout, 'isTTY', { value: undefined, configurable: true, writable: true })
    })

    afterEach(() => {
      Object.defineProperty(process.stdin, 'isTTY', { value: originalStdinIsTTY, configurable: true, writable: true })
      Object.defineProperty(process.stdout, 'isTTY', { value: originalStdoutIsTTY, configurable: true, writable: true })
    })

    it('test 3: all 4 flags present (stdin.isTTY=undefined) → writes config + appends .designspec/figma/ to .gitignore', async () => {
      // quick-260513-l2q: the non-TTY contract is now a QUAD — `--file-id`
      // joins the triple as a required fourth flag (CONTEXT.md §Non-TTY path).
      const result = await runInit({
        cwd: tmpDir,
        sourceForFile: 'rest',
        sourceForVariables: 'rest',
        commitArtifacts: 'no',
        fileId: 'TEST_FILE_ID_PLACEHOLDER',
      })

      expect(result.written).toContain('designspec.config.ts')
      const cfg = readConfig()
      expect(cfg).toContain('file: \'rest\',')
      expect(cfg).toContain('variables: \'rest\',')
      // quick-260513-l2q: the resolved id is baked into the literal.
      expect(cfg).toContain(`fileId: 'TEST_FILE_ID_PLACEHOLDER',`)

      // No .gitkeep on the no path.
      expect(fs.existsSync(path.join(tmpDir, '.designspec', 'figma', '.gitkeep'))).toBe(false)
      // .gitignore contains the pattern.
      const gi = readGitignore()
      expect(gi).toContain('.designspec/figma/')
    })

    it('test 4: missing --source-for-file (with the other two present) in non-TTY → throws an error mentioning all 4 flags', async () => {
      await expect(
        runInit({
          cwd: tmpDir,
          // sourceForFile intentionally omitted
          sourceForVariables: 'plugin',
          commitArtifacts: 'no',
        }),
      ).rejects.toThrow(/all four must be provided/)
    })

    it('test 5: all 4 flags missing in non-TTY → throws an error', async () => {
      // quick-260513-l2q: the non-TTY error message now enumerates all four
      // required flags (including `--file-id <id|url>`).
      await expect(
        runInit({ cwd: tmpDir }),
      ).rejects.toThrow(/--source-for-file|--file-id|TTY|interactive/i)
    })
  })

  describe('commit-artifacts: yes → .gitkeep (D-26)', () => {
    it('test 6: commitArtifacts=yes → <cwd>/.designspec/figma/.gitkeep exists and is empty', async () => {
      await runInit({
        cwd: tmpDir,
        __testAnswers: { fileId: 'TEST_FILE_ID_PLACEHOLDER', sourceForFile: 'plugin', sourceForVariables: 'plugin', commitArtifacts: 'yes' },
      })

      const gitkeep = path.join(tmpDir, '.designspec', 'figma', '.gitkeep')
      expect(fs.existsSync(gitkeep)).toBe(true)
      expect(fs.readFileSync(gitkeep, 'utf8')).toBe('')
    })

    it('test 7: commitArtifacts=yes → .gitignore is NOT modified (file absent stays absent)', async () => {
      await runInit({
        cwd: tmpDir,
        __testAnswers: { fileId: 'TEST_FILE_ID_PLACEHOLDER', sourceForFile: 'plugin', sourceForVariables: 'plugin', commitArtifacts: 'yes' },
      })

      expect(fs.existsSync(path.join(tmpDir, '.gitignore'))).toBe(false)
    })
  })

  describe('commit-artifacts: no → .gitignore (idempotent, D-26)', () => {
    it('test 8: no pre-existing .gitignore → creates one containing exactly .designspec/figma/\n', async () => {
      await runInit({
        cwd: tmpDir,
        __testAnswers: { fileId: 'TEST_FILE_ID_PLACEHOLDER', sourceForFile: 'plugin', sourceForVariables: 'plugin', commitArtifacts: 'no' },
      })

      const gi = readGitignore()
      // Single line + trailing newline.
      const lines = gi.split('\n').filter(l => l.trim() === '.designspec/figma/')
      expect(lines.length).toBe(1)
      expect(gi.endsWith('\n')).toBe(true)
    })

    it('test 9: pre-existing .gitignore (node_modules\n) → appends .designspec/figma/ (final file has both lines)', async () => {
      fs.writeFileSync(path.join(tmpDir, '.gitignore'), 'node_modules\n', 'utf8')

      await runInit({
        cwd: tmpDir,
        __testAnswers: { fileId: 'TEST_FILE_ID_PLACEHOLDER', sourceForFile: 'plugin', sourceForVariables: 'plugin', commitArtifacts: 'no' },
      })

      const gi = readGitignore()
      expect(gi).toContain('node_modules')
      expect(gi).toContain('.designspec/figma/')
      const designspecLines = gi.split('\n').filter(l => l.trim() === '.designspec/figma/')
      expect(designspecLines.length).toBe(1)
    })

    it('test 10 (idempotent): running runInit twice with commitArtifacts=no → .gitignore contains EXACTLY ONE .designspec/figma/ line', async () => {
      // First run.
      await runInit({
        cwd: tmpDir,
        __testAnswers: { fileId: 'TEST_FILE_ID_PLACEHOLDER', sourceForFile: 'plugin', sourceForVariables: 'plugin', commitArtifacts: 'no' },
        force: true,
      })
      // Second run with --force to bypass overwrite refusal for the 3 scaffold files.
      await runInit({
        cwd: tmpDir,
        __testAnswers: { fileId: 'TEST_FILE_ID_PLACEHOLDER', sourceForFile: 'plugin', sourceForVariables: 'plugin', commitArtifacts: 'no' },
        force: true,
      })

      const gi = readGitignore()
      const lines = gi.split('\n').filter(l => l.trim() === '.designspec/figma/')
      expect(lines.length).toBe(1)
    })

    it('test 11: existing .gitignore already contains .designspec/figma/ → no append; line count unchanged', async () => {
      fs.writeFileSync(path.join(tmpDir, '.gitignore'), 'node_modules\n.designspec/figma/\n', 'utf8')
      const before = readGitignore()

      await runInit({
        cwd: tmpDir,
        __testAnswers: { fileId: 'TEST_FILE_ID_PLACEHOLDER', sourceForFile: 'plugin', sourceForVariables: 'plugin', commitArtifacts: 'no' },
      })

      const after = readGitignore()
      expect(after).toBe(before)
    })

    it('test 12: existing .gitignore uses CRLF → append preserves CRLF', async () => {
      fs.writeFileSync(path.join(tmpDir, '.gitignore'), 'node_modules\r\n', 'utf8')

      await runInit({
        cwd: tmpDir,
        __testAnswers: { fileId: 'TEST_FILE_ID_PLACEHOLDER', sourceForFile: 'plugin', sourceForVariables: 'plugin', commitArtifacts: 'no' },
      })

      const gi = readGitignore()
      expect(gi).toContain('\r\n')
      expect(gi.endsWith('\r\n')).toBe(true)
      const designspecLines = gi.split('\r\n').filter(l => l.trim() === '.designspec/figma/')
      expect(designspecLines.length).toBe(1)
    })

    // WR-04 regression: the dedup check previously only matched the
    // exact pattern and the no-trailing-slash variant. A user who
    // manually anchored the pattern to the repo root (leading slash —
    // valid .gitignore syntax) got a duplicate append.
    it('wR-04: existing /.designspec/figma/ entry (leading slash) → no append', async () => {
      fs.writeFileSync(path.join(tmpDir, '.gitignore'), 'node_modules\n/.designspec/figma/\n', 'utf8')
      const before = readGitignore()

      await runInit({
        cwd: tmpDir,
        __testAnswers: { fileId: 'TEST_FILE_ID_PLACEHOLDER', sourceForFile: 'plugin', sourceForVariables: 'plugin', commitArtifacts: 'no' },
      })

      const after = readGitignore()
      expect(after).toBe(before)
    })

    it('wR-04: existing /.designspec/figma (leading slash, no trailing) → no append', async () => {
      fs.writeFileSync(path.join(tmpDir, '.gitignore'), '/.designspec/figma\n', 'utf8')
      const before = readGitignore()

      await runInit({
        cwd: tmpDir,
        __testAnswers: { fileId: 'TEST_FILE_ID_PLACEHOLDER', sourceForFile: 'plugin', sourceForVariables: 'plugin', commitArtifacts: 'no' },
      })

      const after = readGitignore()
      expect(after).toBe(before)
    })

    it('wR-04: commented out entry (`# .designspec/figma/`) → does NOT suppress real append', async () => {
      fs.writeFileSync(path.join(tmpDir, '.gitignore'), '# .designspec/figma/\nnode_modules\n', 'utf8')

      await runInit({
        cwd: tmpDir,
        __testAnswers: { fileId: 'TEST_FILE_ID_PLACEHOLDER', sourceForFile: 'plugin', sourceForVariables: 'plugin', commitArtifacts: 'no' },
      })

      const gi = readGitignore()
      const designspecLines = gi.split('\n').filter(l => l.trim() === '.designspec/figma/')
      expect(designspecLines.length).toBe(1)
    })
  })

  describe('flag enum validation (D-27)', () => {
    let originalStdinIsTTY: boolean | undefined
    let originalStdoutIsTTY: boolean | undefined

    beforeEach(() => {
      originalStdinIsTTY = process.stdin.isTTY
      originalStdoutIsTTY = process.stdout.isTTY
      Object.defineProperty(process.stdin, 'isTTY', { value: undefined, configurable: true, writable: true })
      Object.defineProperty(process.stdout, 'isTTY', { value: undefined, configurable: true, writable: true })
    })

    afterEach(() => {
      Object.defineProperty(process.stdin, 'isTTY', { value: originalStdinIsTTY, configurable: true, writable: true })
      Object.defineProperty(process.stdout, 'isTTY', { value: originalStdoutIsTTY, configurable: true, writable: true })
    })

    it('test 13: invalid --source-for-file value → throws with message mentioning the flag', async () => {
      await expect(
        runInit({
          cwd: tmpDir,
          // @ts-expect-error — driving invalid input on purpose
          sourceForFile: 'invalid',
          sourceForVariables: 'plugin',
          commitArtifacts: 'no',
        }),
      ).rejects.toThrow(/source-for-file|plugin|rest/i)
    })
  })
})
