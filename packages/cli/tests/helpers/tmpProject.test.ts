import type { TmpProject } from './tmpProject.js'
/**
 * Tests for `createTmpProject` + the four committed Figma JSON snapshots
 * (Plan 07-07 Task 1).
 *
 * Helper tests (1-4): construction side-effects (cwd change, symlinks, env
 * var), idempotent cleanup, fresh dir per call.
 *
 * Fixture-validity tests (5-8): each committed JSON snapshot parses, has the
 * expected structural shape, and the modified/removed variants differ from
 * the canonical exactly as planned (single-component diff and single-component
 * removal respectively).
 */
import * as fs from 'node:fs'
import * as path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { createTmpProject } from './tmpProject.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const FIXTURES_DIR = path.resolve(__dirname, '../__fixtures__')

let project: TmpProject | undefined

afterEach(() => {
  project?.cleanup()
  project = undefined
})

describe('createTmpProject — helper behaviour', () => {
  it('test 1 — returns { dir, origCwd, snapshotPath, cleanup, swapSnapshot } and cwd points at dir', () => {
    const before = process.cwd()
    project = createTmpProject({ snapshotName: 'figma-snapshot.json' })
    expect(project.origCwd).toBe(before)
    expect(fs.existsSync(project.dir)).toBe(true)
    expect(process.cwd()).toBe(project.dir)
    expect(project.snapshotPath).toBe(path.join(FIXTURES_DIR, 'figma-snapshot.json'))
    // designspec.config.ts is written by default (not bare).
    expect(fs.existsSync(path.join(project.dir, 'designspec.config.ts'))).toBe(true)
    // .git marker is set so loadConfig walk-up stops here.
    expect(fs.existsSync(path.join(project.dir, '.git'))).toBe(true)
    // node_modules/designspec symlinks to packages/cli (Pitfall 4 mitigation).
    const designspecLink = path.join(project.dir, 'node_modules', 'designspec')
    expect(fs.lstatSync(designspecLink).isSymbolicLink()).toBe(true)
    // @designspec/core, /figma, /mdx, /style-dictionary symlinks all present.
    for (const pkg of ['core', 'figma', 'mdx', 'style-dictionary']) {
      const link = path.join(project.dir, 'node_modules', '@designspec', pkg)
      expect(fs.lstatSync(link).isSymbolicLink()).toBe(true)
    }
    // TMP_PROJECT_SNAPSHOT env var is set for the fixture template to read.
    expect(process.env.TMP_PROJECT_SNAPSHOT).toBe(project.snapshotPath)
  })

  it('test 2 — cleanup() restores cwd, unsets env var, removes the temp dir', () => {
    const before = process.cwd()
    const local = createTmpProject({ snapshotName: 'figma-snapshot.json' })
    project = local
    const dir = local.dir
    expect(process.env.TMP_PROJECT_SNAPSHOT).toBeDefined()

    local.cleanup()
    project = undefined // already cleaned

    expect(process.cwd()).toBe(before)
    expect(process.env.TMP_PROJECT_SNAPSHOT).toBeUndefined()
    expect(fs.existsSync(dir)).toBe(false)
  })

  it('test 3 — two consecutive createTmpProject calls produce different dirs and don\'t collide', () => {
    const a = createTmpProject({ snapshotName: 'figma-snapshot.json' })
    expect(a.dir).toBeDefined()
    a.cleanup()

    const b = createTmpProject({ snapshotName: 'figma-snapshot.json' })
    project = b
    expect(b.dir).not.toBe(a.dir)
    expect(fs.existsSync(b.dir)).toBe(true)
  })

  it('test 4 — bare: true skips writing designspec.config.ts', () => {
    project = createTmpProject({ snapshotName: 'figma-snapshot.json', bare: true })
    expect(fs.existsSync(path.join(project.dir, 'designspec.config.ts'))).toBe(false)
    // node_modules + .git + env var still set.
    expect(fs.existsSync(path.join(project.dir, '.git'))).toBe(true)
    expect(fs.existsSync(path.join(project.dir, 'node_modules', 'designspec'))).toBe(true)
    expect(process.env.TMP_PROJECT_SNAPSHOT).toBeDefined()
  })

  it('test 4b — scaffoldSdConfig: false skips style-dictionary.config.cjs', () => {
    project = createTmpProject({ snapshotName: 'figma-snapshot.json', scaffoldSdConfig: false })
    expect(fs.existsSync(path.join(project.dir, 'style-dictionary.config.cjs'))).toBe(false)
  })

  it('test 4c — swapSnapshot updates env var to a different fixture path', () => {
    project = createTmpProject({ snapshotName: 'figma-snapshot.json' })
    const initial = process.env.TMP_PROJECT_SNAPSHOT
    const swapped = project.swapSnapshot('figma-snapshot-modified.json')
    expect(swapped).toBe(path.join(FIXTURES_DIR, 'figma-snapshot-modified.json'))
    expect(process.env.TMP_PROJECT_SNAPSHOT).toBe(swapped)
    expect(process.env.TMP_PROJECT_SNAPSHOT).not.toBe(initial)
  })

  it('test 4d — cleanup() is idempotent (safe to call multiple times)', () => {
    const local = createTmpProject({ snapshotName: 'figma-snapshot.json' })
    project = local
    local.cleanup()
    project = undefined
    expect(() => local.cleanup()).not.toThrow()
  })
})

describe('committed Figma JSON fixtures', () => {
  function loadFixture(name: string): { source: { fileId: string }, components: Array<{ id: string, name: string, description?: string }>, tokens: Array<{ id: string, name: string, variables: Array<{ id: string, name: string }> }> } {
    const text = fs.readFileSync(path.join(FIXTURES_DIR, name), 'utf8')
    return JSON.parse(text)
  }

  it('test 5 — figma-snapshot.json parses; has 3 components and 1 token collection', () => {
    const ir = loadFixture('figma-snapshot.json')
    expect(ir.components.length).toBe(3)
    expect(ir.components.map(c => c.name).sort()).toEqual(['Button', 'Card', 'Modal'])
    expect(ir.tokens.length).toBe(1)
    expect(ir.tokens[0]?.variables.length).toBe(1)
  })

  it('test 6 — figma-broken.json parses; has at least one non-PascalCase component AND a slot with empty preferredComponents AND a non-dot.path token', () => {
    const ir = loadFixture('figma-broken.json')
    const hasBadComponent = ir.components.some(c => /^[a-z]/.test(c.name))
    expect(hasBadComponent).toBe(true)
    const hasEmptySlotPref = ir.components.some((c) => {
      const slots = (c as unknown as { slots?: Array<{ preferredComponents: string[] }> }).slots
      return Array.isArray(slots) && slots.some(s => s.preferredComponents.length === 0)
    })
    expect(hasEmptySlotPref).toBe(true)
    const hasBadToken = ir.tokens.some(col => col.variables.some(v => /^[A-Z]/.test(v.name)))
    expect(hasBadToken).toBe(true)
  })

  it('test 7 — figma-snapshot-modified.json differs from canonical only in Card.slots (id + name unchanged)', () => {
    const baseline = loadFixture('figma-snapshot.json')
    const modified = loadFixture('figma-snapshot-modified.json')
    expect(modified.components.length).toBe(baseline.components.length)
    expect(modified.components.map(c => c.id).sort()).toEqual(baseline.components.map(c => c.id).sort())
    expect(modified.components.map(c => c.name).sort()).toEqual(baseline.components.map(c => c.name).sort())
    const baselineCard = baseline.components.find(c => c.id === 'C-CARD') as unknown as { slots: unknown[] }
    const modifiedCard = modified.components.find(c => c.id === 'C-CARD') as unknown as { slots: unknown[] }
    expect(baselineCard.slots).toEqual([])
    expect(modifiedCard.slots.length).toBe(1)
    // Other components are byte-identical.
    const baselineButton = baseline.components.find(c => c.id === 'C-BUTTON')
    const modifiedButton = modified.components.find(c => c.id === 'C-BUTTON')
    expect(modifiedButton).toEqual(baselineButton)
  })

  it('test 8 — figma-snapshot-removed.json differs from canonical by exactly one component (Card removed)', () => {
    const baseline = loadFixture('figma-snapshot.json')
    const removed = loadFixture('figma-snapshot-removed.json')
    expect(removed.components.length).toBe(baseline.components.length - 1)
    const removedIds = removed.components.map(c => c.id)
    expect(removedIds).not.toContain('C-CARD')
    expect(removedIds).toContain('C-BUTTON')
    expect(removedIds).toContain('C-MODAL')
  })
})
