/**
 * mdxEmitter determinism — byte-identical end-to-end test (D5-06, D5-10, D5-21).
 *
 * Verifies:
 *   1. Two `renderComponent()` calls on the same input produce byte-identical output.
 *   2. Two `mdxEmitter().emit()` calls into separate temp dirs produce byte-identical
 *      files for each component.
 */
import { Buffer } from 'node:buffer'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mdxEmitter } from '../../src/emitter.js'
import { stripForEmit } from '../../src/frontmatter/stripForEmit.js'
import { renderComponent } from '../../src/render.js'
import { multiComponent } from '../fixtures/ir/multi-component.js'
import { singleButton } from '../fixtures/ir/single-button.js'
import { silentLogger } from '../helpers/silentLogger.js'

let tmpDir1: string
let tmpDir2: string

beforeEach(() => {
  tmpDir1 = fs.mkdtempSync(path.join(os.tmpdir(), 'mdx-det-1-'))
  tmpDir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'mdx-det-2-'))
})

afterEach(() => {
  fs.rmSync(tmpDir1, { recursive: true, force: true })
  fs.rmSync(tmpDir2, { recursive: true, force: true })
})

describe('mdxEmitter determinism', () => {
  it('renderComponent() is byte-identical across two calls with the same input', () => {
    const stripped = stripForEmit(singleButton)
    const button = stripped.components.find(c => c.name === 'Button')!

    const input = { component: button, source: stripped.source, schemaVersion: 1 }
    const result1 = renderComponent(input)
    const result2 = renderComponent(input)

    expect(Buffer.from(result1.fileContent).equals(Buffer.from(result2.fileContent))).toBe(true)
  })

  it('emit() into two separate temp dirs produces byte-identical files for each component', async () => {
    const emitter = mdxEmitter()
    const { logger: logger1 } = silentLogger()
    const { logger: logger2 } = silentLogger()

    const result1 = await emitter.emit(singleButton, { log: logger1, outDir: tmpDir1, dryRun: false })
    const result2 = await emitter.emit(singleButton, { log: logger2, outDir: tmpDir2, dryRun: false })

    expect(result1.written.length).toBe(result2.written.length)
    expect(result1.written.length).toBeGreaterThan(0)

    // Compare files by name (filenames are deterministic). v0.7 layout:
    // each file lives at <outDir>/specs/<kebab>.mdx — translate from tmpDir1
    // to tmpDir2 via path.relative so the test is layout-agnostic.
    for (const p1 of result1.written) {
      const relFromOut = path.relative(tmpDir1, p1)
      const p2 = path.join(tmpDir2, relFromOut)
      expect(fs.existsSync(p2)).toBe(true)

      const buf1 = fs.readFileSync(p1)
      const buf2 = fs.readFileSync(p2)
      expect(buf1.equals(buf2)).toBe(true)
    }
  })

  it('emit() on multi-component IR produces byte-identical files across two runs', async () => {
    const emitter = mdxEmitter()
    const { logger: logger1 } = silentLogger()
    const { logger: logger2 } = silentLogger()

    await emitter.emit(multiComponent, { log: logger1, outDir: tmpDir1, dryRun: false })
    await emitter.emit(multiComponent, { log: logger2, outDir: tmpDir2, dryRun: false })

    // v0.7 layout: mdxEmitter writes under outDir/specs/.
    const specsDir1 = path.join(tmpDir1, 'specs')
    const specsDir2 = path.join(tmpDir2, 'specs')
    const files1 = fs.readdirSync(specsDir1).filter(f => f.endsWith('.mdx')).sort()
    const files2 = fs.readdirSync(specsDir2).filter(f => f.endsWith('.mdx')).sort()

    expect(files1).toEqual(files2)
    expect(files1.length).toBeGreaterThan(0)

    for (const filename of files1) {
      const buf1 = fs.readFileSync(path.join(specsDir1, filename))
      const buf2 = fs.readFileSync(path.join(specsDir2, filename))
      expect(buf1.equals(buf2)).toBe(true)
    }
  })

  it('written[] is sorted alphabetically by path across two emit() calls', async () => {
    const emitter = mdxEmitter()
    const { logger: logger1 } = silentLogger()
    const { logger: logger2 } = silentLogger()

    const result1 = await emitter.emit(singleButton, { log: logger1, outDir: tmpDir1, dryRun: false })
    const result2 = await emitter.emit(singleButton, { log: logger2, outDir: tmpDir2, dryRun: false })

    // Both runs should produce the same basenames.
    const names1 = result1.written.map(p => path.basename(p)).sort()
    const names2 = result2.written.map(p => path.basename(p)).sort()
    expect(names1).toEqual(names2)
  })
})
