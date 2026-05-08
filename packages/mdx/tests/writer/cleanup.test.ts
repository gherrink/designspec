/**
 * cleanup — tests for the frontmatter-marker discriminator + user-file protection (D5-13, E4).
 */
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mdxEmitter } from '../../src/emitter.js'
import { stripForEmit } from '../../src/frontmatter/stripForEmit.js'
import { cleanup } from '../../src/writer/cleanup.js'
import { multiComponent, multiComponentWithoutCard } from '../fixtures/ir/multi-component.js'
import { silentLogger } from '../helpers/silentLogger.js'

let tmpDir: string

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdx-cleanup-test-'))
})

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

function makeCtx(dryRun = false) {
  const { logger } = silentLogger()
  return { log: logger, outDir: tmpDir, dryRun }
}

describe('cleanup', () => {
  it('returns [] when outDir does not exist', async () => {
    const nonexistent = path.join(tmpDir, 'does-not-exist')
    const stripped = stripForEmit(multiComponent)
    const result = await cleanup(stripped, { ...makeCtx(), outDir: nonexistent })
    expect(result.removed).toHaveLength(0)
    expect(result.issues).toHaveLength(0)
  })

  it('deletes emitter-produced file for component no longer in IR (Run 1 → Run 2)', async () => {
    const emitter = mdxEmitter()
    const ctx = makeCtx()

    // Run 1: emit Button, Card, Header → 3 files.
    await emitter.emit(multiComponent, ctx)
    expect(fs.existsSync(path.join(tmpDir, 'button.mdx'))).toBe(true)
    expect(fs.existsSync(path.join(tmpDir, 'card.mdx'))).toBe(true)
    expect(fs.existsSync(path.join(tmpDir, 'header.mdx'))).toBe(true)

    // Run 2: emit Button, Header only → card.mdx should be deleted.
    const result = await emitter.emit(multiComponentWithoutCard, ctx)
    expect(result.removed).toHaveLength(1)
    expect(result.removed[0]).toBe(path.join(tmpDir, 'card.mdx'))
    expect(fs.existsSync(path.join(tmpDir, 'card.mdx'))).toBe(false)
    // Button and Header still exist.
    expect(fs.existsSync(path.join(tmpDir, 'button.mdx'))).toBe(true)
    expect(fs.existsSync(path.join(tmpDir, 'header.mdx'))).toBe(true)
  })

  it('does NOT delete user-parked .mdx files (no designspec.schemaVersion discriminator)', async () => {
    const emitter = mdxEmitter()
    const ctx = makeCtx()

    // Run 1: emit Button, Header.
    await emitter.emit(multiComponentWithoutCard, ctx)

    // Place a user-authored .mdx file in the same directory (no designspec frontmatter).
    const userFile = path.join(tmpDir, 'notes.mdx')
    fs.writeFileSync(userFile, '# My Notes\n\nSome user content.\n', 'utf8')
    expect(fs.existsSync(userFile)).toBe(true)

    // Run 2: emit again — user file should survive.
    const result = await emitter.emit(multiComponentWithoutCard, ctx)
    expect(result.removed).toHaveLength(0)
    expect(fs.existsSync(userFile)).toBe(true)
  })

  it('honors dryRun=true — records removed paths but does NOT call fs.unlink', async () => {
    const emitter = mdxEmitter()
    const ctx = makeCtx()

    // Run 1: emit Button, Card, Header → 3 files (real write).
    await emitter.emit(multiComponent, ctx)
    expect(fs.existsSync(path.join(tmpDir, 'card.mdx'))).toBe(true)

    // Run 2: dryRun=true, Card removed from IR.
    const dryCtx = makeCtx(true)
    const result = await emitter.emit(multiComponentWithoutCard, dryCtx)

    expect(result.removed).toHaveLength(1)
    expect(result.removed[0]).toBe(path.join(tmpDir, 'card.mdx'))
    // File still exists — dryRun did NOT delete.
    expect(fs.existsSync(path.join(tmpDir, 'card.mdx'))).toBe(true)
  })

  it('leaves files with no frontmatter untouched', async () => {
    // Create a .mdx file with no frontmatter at all.
    const noFm = path.join(tmpDir, 'no-frontmatter.mdx')
    fs.writeFileSync(noFm, 'Just a plain mdx file.\n', 'utf8')

    const stripped = stripForEmit(multiComponentWithoutCard)
    const result = await cleanup(stripped, makeCtx())
    expect(result.removed).toHaveLength(0)
    expect(fs.existsSync(noFm)).toBe(true)
  })
})
