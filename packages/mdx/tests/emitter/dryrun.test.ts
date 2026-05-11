/**
 * mdxEmitter dryRun — integration test (D5-14, D5-21).
 *
 * When `ctx.dryRun=true`:
 *   - NO files are written to disk.
 *   - `EmitResult.written` is still populated with the planned absolute paths.
 *   - `EmitResult.removed` is still populated with planned deletion paths.
 *   - Issues are still emitted.
 */
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mdxEmitter } from '../../src/emitter.js'
import { emptyIr } from '../fixtures/ir/empty-ir.js'
import { multiComponent, multiComponentWithoutCard } from '../fixtures/ir/multi-component.js'
import { singleButton } from '../fixtures/ir/single-button.js'
import { silentLogger } from '../helpers/silentLogger.js'

let tmpDir: string

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdx-dryrun-test-'))
})

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

function makeCtx(dryRun = false) {
  const { logger } = silentLogger()
  return { log: logger, outDir: tmpDir, dryRun }
}

describe('mdxEmitter dryRun', () => {
  it('returns no files on disk but planned paths in written[] when dryRun=true', async () => {
    const emitter = mdxEmitter()
    const result = await emitter.emit(singleButton, makeCtx(true))

    // written[] populated with planned paths.
    expect(result.written.length).toBeGreaterThan(0)
    for (const p of result.written) {
      expect(path.isAbsolute(p)).toBe(true)
      // NOT on disk.
      expect(fs.existsSync(p)).toBe(false)
    }

    expect(result.removed).toHaveLength(0)
  })

  it('returns written=[] when IR has no components', async () => {
    const emitter = mdxEmitter()
    const result = await emitter.emit(emptyIr, makeCtx(true))
    expect(result.written).toHaveLength(0)
    expect(result.removed).toHaveLength(0)
    expect(result.issues).toHaveLength(0)
  })

  it('populates removed[] with planned deletion paths without deleting when dryRun=true', async () => {
    const emitter = mdxEmitter()

    // Run 1: real write to create 3 files under v0.7 specs/ subdir.
    await emitter.emit(multiComponent, makeCtx(false))
    expect(fs.existsSync(path.join(tmpDir, 'specs', 'card.mdx'))).toBe(true)

    // Run 2: dryRun=true with Card removed from IR.
    const result = await emitter.emit(multiComponentWithoutCard, makeCtx(true))
    expect(result.removed).toHaveLength(1)
    expect(result.removed[0]).toBe(path.join(tmpDir, 'specs', 'card.mdx'))
    // File still on disk — dryRun did NOT delete.
    expect(fs.existsSync(path.join(tmpDir, 'specs', 'card.mdx'))).toBe(true)
  })

  it('all planned paths in written[] end with .mdx and live under outDir/specs/ (v0.7)', async () => {
    const emitter = mdxEmitter()
    const result = await emitter.emit(singleButton, makeCtx(true))

    const specsDir = path.join(tmpDir, 'specs')
    for (const p of result.written) {
      expect(p.endsWith('.mdx')).toBe(true)
      // Each planned path lives under <outDir>/specs/.
      expect(path.dirname(p)).toBe(specsDir)
    }
  })

  it('issues are still emitted even when dryRun=true', async () => {
    const emitter = mdxEmitter()

    // Pre-create a file with only the start delimiter (no end delimiter) at
    // the v0.7 specs/ subdir path — triggers refuse-to-overwrite warn issue.
    const specsDir = path.join(tmpDir, 'specs')
    fs.mkdirSync(specsDir, { recursive: true })
    const filePath = path.join(specsDir, 'button.mdx')
    fs.writeFileSync(filePath, '---\ndesignspec:\n  schemaVersion: 1\n---\n\n<!-- designspec:reference:start -->\norphan\n', 'utf8')

    // Only emit the Button component from singleButton — import the fixture.
    const result = await emitter.emit(singleButton, makeCtx(true))

    // The warn issue about refusing to overwrite should be present.
    const warnIssues = result.issues.filter(i => i.severity === 'warn')
    expect(warnIssues.length).toBeGreaterThan(0)
  })
})
