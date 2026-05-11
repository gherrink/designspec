/**
 * mdxEmitter round-trip preservation — integration test (D5-08, D5-21).
 *
 * Verifies that user prose outside the delimiter pair is preserved byte-for-byte
 * across multiple emit() calls. The reference block inside the delimiters IS
 * regenerated.
 */
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mdxEmitter } from '../../src/emitter.js'
import { singleButton } from '../fixtures/ir/single-button.js'
import { silentLogger } from '../helpers/silentLogger.js'

let tmpDir: string

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdx-roundtrip-test-'))
})

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

function makeCtx() {
  const { logger } = silentLogger()
  return { log: logger, outDir: tmpDir, dryRun: false }
}

describe('mdxEmitter round-trip', () => {
  it('preserves user prose appended after the end delimiter', async () => {
    const emitter = mdxEmitter()
    const ctx = makeCtx()

    // Step 1: fresh emit.
    await emitter.emit(singleButton, ctx)
    const buttonFile = path.join(tmpDir, 'specs', 'button.mdx')
    expect(fs.existsSync(buttonFile)).toBe(true)

    // Step 2: append user prose after the end delimiter.
    const userProse = '\n\n## My Custom Section\n\nSome user-written content that must survive.\n'
    fs.appendFileSync(buttonFile, userProse)
    const beforeContent = fs.readFileSync(buttonFile, 'utf8')
    expect(beforeContent).toContain('My Custom Section')
    expect(beforeContent).toContain('Some user-written content that must survive.')

    // Step 3: re-emit. User prose should survive byte-for-byte.
    await emitter.emit(singleButton, ctx)
    const afterContent = fs.readFileSync(buttonFile, 'utf8')
    expect(afterContent).toContain('My Custom Section')
    expect(afterContent).toContain('Some user-written content that must survive.')
  })

  it('regenerates the reference block between delimiters on re-emit', async () => {
    const emitter = mdxEmitter()
    const ctx = makeCtx()

    // Step 1: fresh emit.
    await emitter.emit(singleButton, ctx)
    const buttonFile = path.join(tmpDir, 'specs', 'button.mdx')

    // Step 2: mutate the reference block inside delimiters.
    const original = fs.readFileSync(buttonFile, 'utf8')
    const mutated = original.replace(
      '<!-- designspec:reference:start -->',
      '<!-- designspec:reference:start -->\nMUTATED CONTENT',
    )
    fs.writeFileSync(buttonFile, mutated, 'utf8')
    expect(fs.readFileSync(buttonFile, 'utf8')).toContain('MUTATED CONTENT')

    // Step 3: re-emit. Reference block should be regenerated (MUTATED CONTENT gone).
    await emitter.emit(singleButton, ctx)
    const afterContent = fs.readFileSync(buttonFile, 'utf8')
    expect(afterContent).not.toContain('MUTATED CONTENT')
    // The regenerated block still contains the expected content.
    expect(afterContent).toContain('<!-- designspec:reference:start -->')
    expect(afterContent).toContain('<!-- designspec:reference:end -->')
  })

  it('preserves user prose inserted ABOVE the start delimiter', async () => {
    const emitter = mdxEmitter()
    const ctx = makeCtx()

    // Step 1: fresh emit.
    await emitter.emit(singleButton, ctx)
    const buttonFile = path.join(tmpDir, 'specs', 'button.mdx')
    const original = fs.readFileSync(buttonFile, 'utf8')

    // Step 2: insert user prose between the description and the start delimiter.
    const insertionPoint = original.indexOf('<!-- designspec:reference:start -->')
    const modified
      = `${original.slice(0, insertionPoint)
      }User prose above the delimiter.\n\n${
        original.slice(insertionPoint)}`
    fs.writeFileSync(buttonFile, modified, 'utf8')
    expect(fs.readFileSync(buttonFile, 'utf8')).toContain('User prose above the delimiter.')

    // Step 3: re-emit. User prose above the start delimiter should survive.
    await emitter.emit(singleButton, ctx)
    const afterContent = fs.readFileSync(buttonFile, 'utf8')
    expect(afterContent).toContain('User prose above the delimiter.')
  })

  it('written[] includes all component paths after round-trip', async () => {
    const emitter = mdxEmitter()
    const ctx = makeCtx()

    // Fresh emit.
    const result1 = await emitter.emit(singleButton, ctx)
    expect(result1.written.length).toBeGreaterThan(0)

    // Re-emit.
    const result2 = await emitter.emit(singleButton, ctx)
    expect(result2.written).toEqual(result1.written)
  })

  it('file is byte-identical on consecutive re-emits (CR-03 determinism guard)', async () => {
    const emitter = mdxEmitter()
    const ctx = makeCtx()

    // First emit — produces the file fresh.
    await emitter.emit(singleButton, ctx)
    const buttonFile = path.join(tmpDir, 'specs', 'button.mdx')
    const after1 = fs.readFileSync(buttonFile)

    // Second emit — re-emits into the same file.
    await emitter.emit(singleButton, ctx)
    const after2 = fs.readFileSync(buttonFile)

    // Must be byte-identical — no trailing-newline accumulation (D5-06, D5-10).
    expect(after1.equals(after2)).toBe(true)
  })
})
