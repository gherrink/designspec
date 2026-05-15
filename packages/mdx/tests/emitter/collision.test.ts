import type { Ir } from '@designspec/core'
/**
 * mdxEmitter kebab collision — D5-12 integration tests (plan-checker requirement).
 *
 * Test 1 (pure pair): `Button` + `button` → both produce error Issues, neither in `written[]`,
 *   no files on disk.
 *
 * Test 2 (mixed): `PageHeader` + `page-header` + `IconStar` → 2 colliding error Issues for
 *   the first pair, `icon-star.mdx` IS in `written[]` and exists on disk,
 *   `page-header.mdx` is in neither written[] nor disk.
 *
 * Also tests the detectKebabCollisions() helper directly.
 */
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { detectKebabCollisions, mdxEmitter } from '../../src/emitter.js'
import { silentLogger } from '../helpers/silentLogger.js'

let tmpDir: string

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdx-collision-test-'))
})

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

function makeCtx() {
  const { logger } = silentLogger()
  return { log: logger, outDir: tmpDir, dryRun: false }
}

function makeIr(componentNames: string[]): Ir {
  return {
    source: {
      fileId: 'collision-test',
      fileName: 'Collision Test',
      fileVersion: '1',
      pulledAt: '2026-05-08T00:00:00.000Z',
      designspecVersion: '0.1.0',
    },
    tokens: [],
    components: componentNames.map((name, i) => ({
      id: `cmp-${i}`,
      name,
      source: { figmaKey: `key-${i}`, figmaName: name, nodeId: `${i + 1}:1` },
      props: [],
      slots: [],
      tokensUsed: [],
      variants: null,
      notes: [],
      // Phase 08.2 / Plan 05 (D-01): tree REQUIRED. Atomic shape per Pitfall 6.
      tree: { kind: 'element' as const, id: `${i + 1}:1`, name, children: [] },
    })),
  } satisfies Ir
}

describe('detectKebabCollisions', () => {
  it('returns empty map when no collisions', () => {
    const collisions = detectKebabCollisions(['Button', 'Card', 'Header'])
    expect(collisions.size).toBe(0)
  })

  it('detects Button + button as a collision (both → "button")', () => {
    const collisions = detectKebabCollisions(['Button', 'button'])
    expect(collisions.size).toBe(1)
    const group = collisions.get('button')
    expect(group).toBeDefined()
    expect(group!.sort()).toEqual(['Button', 'button'].sort())
  })

  it('detects PageHeader + page-header as a collision (both → "page-header")', () => {
    const collisions = detectKebabCollisions(['PageHeader', 'page-header', 'IconStar'])
    expect(collisions.size).toBe(1)
    expect(collisions.has('page-header')).toBe(true)
    expect(collisions.has('icon-star')).toBe(false)
  })
})

describe('mdxEmitter kebab collision', () => {
  it('test 1 — pure pair: Button + button → both error Issues, neither in written[], no files on disk', async () => {
    const emitter = mdxEmitter()
    const ir = makeIr(['Button', 'button'])
    const result = await emitter.emit(ir, makeCtx())

    // Both components produce error Issues.
    const errorIssues = result.issues.filter(i => i.severity === 'error')
    expect(errorIssues.length).toBe(2)

    // Both Issues have source: 'emitter'.
    for (const issue of errorIssues) {
      expect(issue.source).toBe('emitter')
      expect(issue.message).toContain('kebab-collide')
    }

    // locationNames should include both colliding component names.
    const locationNames = errorIssues
      .filter(i => i.location?.componentName !== undefined)
      .map(i => i.location!.componentName!)
      .sort()
    expect(locationNames).toEqual(['Button', 'button'].sort())

    // Neither component in written[].
    expect(result.written).toHaveLength(0)

    // No files on disk (specs/ subdir may not even exist on disk when nothing
    // was written; if it does, it's empty of .mdx files).
    const specsDir = path.join(tmpDir, 'specs')
    const mdxFiles = fs.existsSync(specsDir)
      ? fs.readdirSync(specsDir).filter(f => f.endsWith('.mdx'))
      : []
    expect(mdxFiles).toHaveLength(0)
  })

  it('test 2 — mixed: PageHeader + page-header + IconStar → 2 error Issues for colliders, icon-star.mdx written', async () => {
    const emitter = mdxEmitter()
    const ir = makeIr(['PageHeader', 'page-header', 'IconStar'])
    const result = await emitter.emit(ir, makeCtx())

    // Only 2 error Issues (for the colliding pair).
    const errorIssues = result.issues.filter(i => i.severity === 'error')
    expect(errorIssues.length).toBe(2)

    // LocationNames: PageHeader and page-header.
    const collidingNames = errorIssues
      .filter(i => i.location?.componentName !== undefined)
      .map(i => i.location!.componentName!)
      .sort()
    expect(collidingNames).toEqual(['PageHeader', 'page-header'].sort())

    // icon-star.mdx IS in written[] and exists on disk (v0.7 specs/ subdir).
    const iconStarPath = path.join(tmpDir, 'specs', 'icon-star.mdx')
    expect(result.written).toContain(iconStarPath)
    expect(fs.existsSync(iconStarPath)).toBe(true)

    // page-header.mdx is NOT in written[] and NOT on disk.
    const pageHeaderPath = path.join(tmpDir, 'specs', 'page-header.mdx')
    expect(result.written).not.toContain(pageHeaderPath)
    expect(fs.existsSync(pageHeaderPath)).toBe(false)

    // written[] has exactly 1 entry: icon-star.mdx.
    expect(result.written).toHaveLength(1)
  })
})
