/**
 * writeComponent — unit + integration tests (D5-13 / D5-14 / D5-21).
 *
 * Uses os.tmpdir() + fs.mkdtempSync for cross-platform FS isolation (CI matrix:
 * windows-latest, ubuntu-latest, macos-latest — D5-21 Integration Points).
 */
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { stripForEmit } from '../../src/frontmatter/stripForEmit.js'
import { writeComponent } from '../../src/writer/write.js'
import { singleButton } from '../fixtures/ir/single-button.js'

const stripped = stripForEmit(singleButton)
const buttonComponent = stripped.components.find(c => c.name === 'Button')!
const irSource = stripped.source
const SCHEMA_VERSION = 1

let tmpDir: string

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdx-write-test-'))
})

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

describe('writeComponent', () => {
  it('writes a .mdx file to outDir/specs/ when dryRun=false', async () => {
    const result = await writeComponent({
      outDir: tmpDir,
      kebabName: 'button',
      renderInput: { component: buttonComponent, source: irSource, schemaVersion: SCHEMA_VERSION },
      dryRun: false,
    })

    expect(result.refusedOverwrite).toBe(false)
    expect(result.filePath).toBe(path.join(tmpDir, 'specs', 'button.mdx'))
    expect(fs.existsSync(result.filePath)).toBe(true)

    const content = fs.readFileSync(result.filePath, 'utf8')
    expect(content).toContain('schemaVersion: 1')
    expect(content).toContain('name: Button')
    expect(result.issues).toHaveLength(0)
  })

  it('does NOT write a file when dryRun=true but returns the planned path (under specs/)', async () => {
    const result = await writeComponent({
      outDir: tmpDir,
      kebabName: 'button',
      renderInput: { component: buttonComponent, source: irSource, schemaVersion: SCHEMA_VERSION },
      dryRun: true,
    })

    expect(result.refusedOverwrite).toBe(false)
    expect(result.filePath).toBe(path.join(tmpDir, 'specs', 'button.mdx'))
    // No file on disk.
    expect(fs.existsSync(result.filePath)).toBe(false)
    expect(result.issues).toHaveLength(0)
  })

  it('reads existing file and forwards it for round-trip preservation', async () => {
    // Write the file first.
    await writeComponent({
      outDir: tmpDir,
      kebabName: 'button',
      renderInput: { component: buttonComponent, source: irSource, schemaVersion: SCHEMA_VERSION },
      dryRun: false,
    })

    const filePath = path.join(tmpDir, 'specs', 'button.mdx')

    // Append user prose AFTER the end delimiter.
    fs.appendFileSync(filePath, '\n\nUser note that should survive.\n')
    const beforeContent = fs.readFileSync(filePath, 'utf8')
    expect(beforeContent).toContain('User note that should survive.')

    // Re-run: existing file should be read and round-tripped.
    const result2 = await writeComponent({
      outDir: tmpDir,
      kebabName: 'button',
      renderInput: { component: buttonComponent, source: irSource, schemaVersion: SCHEMA_VERSION },
      dryRun: false,
    })

    expect(result2.refusedOverwrite).toBe(false)
    const afterContent = fs.readFileSync(filePath, 'utf8')
    expect(afterContent).toContain('User note that should survive.')
  })

  it('creates outDir if it does not exist', async () => {
    const nestedDir = path.join(tmpDir, 'nested', 'output')
    expect(fs.existsSync(nestedDir)).toBe(false)

    const result = await writeComponent({
      outDir: nestedDir,
      kebabName: 'button',
      renderInput: { component: buttonComponent, source: irSource, schemaVersion: SCHEMA_VERSION },
      dryRun: false,
    })

    expect(result.refusedOverwrite).toBe(false)
    expect(fs.existsSync(result.filePath)).toBe(true)
  })

  it('returns refusedOverwrite=true and no write when missing end delimiter', async () => {
    // Pre-create a file with only the start delimiter (no end delimiter) at
    // the v0.7 specs/ subdir path so writeComponent finds it as existing.
    const specsDir = path.join(tmpDir, 'specs')
    fs.mkdirSync(specsDir, { recursive: true })
    const filePath = path.join(specsDir, 'button.mdx')
    fs.writeFileSync(filePath, '---\ndesignspec:\n  schemaVersion: 1\n---\n\n<!-- designspec:reference:start -->\norphan content\n', 'utf8')

    const result = await writeComponent({
      outDir: tmpDir,
      kebabName: 'button',
      renderInput: { component: buttonComponent, source: irSource, schemaVersion: SCHEMA_VERSION },
      dryRun: false,
    })

    expect(result.refusedOverwrite).toBe(true)
    expect(result.issues.length).toBeGreaterThan(0)
    expect(result.issues[0]!.severity).toBe('warn')
    // File on disk unchanged.
    const content = fs.readFileSync(filePath, 'utf8')
    expect(content).toContain('orphan content')
  })

  it('returns absolute path using path.join (cross-platform)', async () => {
    const result = await writeComponent({
      outDir: tmpDir,
      kebabName: 'button',
      renderInput: { component: buttonComponent, source: irSource, schemaVersion: SCHEMA_VERSION },
      dryRun: true,
    })

    // path.join guarantees platform-correct separators.
    expect(result.filePath).toBe(path.join(tmpDir, 'specs', 'button.mdx'))
    expect(path.isAbsolute(result.filePath)).toBe(true)
  })
})
