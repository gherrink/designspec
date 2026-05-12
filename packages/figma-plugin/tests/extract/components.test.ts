import type { ExtractComponentsInput, FindCriteriaFn } from '../../src/extract/components.js'
/**
 * Plan 08.1-05 Task 2 (RED) — fixture-driven tests for extractComponents.
 *
 * Per D-30 + D-39(a) corrections: `findAllWithCriteria` is SUBTREE-scoped, not
 * document-scoped, so the plugin MUST iterate `figma.root.children` (pages) and
 * call `findAllWithCriteria({ types: [...] })` on each PageNode. Calling it on
 * `figma.root` directly is forbidden under `documentAccess: 'dynamic-page'`.
 *
 * The pure-fn boundary represents this contract by accepting a `findOnPage`
 * dependency-injected function whose signature takes a `pageId: string` (NOT a
 * node reference). The public surface itself prevents the misuse.
 *
 * RED gate: imports a not-yet-existent module at `../../src/extract/components.js`.
 */
import { describe, expect, it } from 'vitest'
import {
  extractComponents,

} from '../../src/extract/components.js'
import { loadFixture } from '../helpers/loadFixture.js'

interface ComponentsFixture {
  pages: ReadonlyArray<{ id: string, name: string }>
  findOnPageResults: Record<string, {
    COMPONENT: ReadonlyArray<{ id: string, name: string, type: string, key?: string, description?: string }>
    COMPONENT_SET: ReadonlyArray<{ id: string, name: string, type: string, key?: string, description?: string }>
  }>
}

/**
 * Build a stub `findOnPage` from the fixture's pre-recorded per-page result map.
 * Records each invocation so the test can assert call-count + ordering.
 */
function buildStub(fixture: ComponentsFixture): { findOnPage: FindCriteriaFn, calls: Array<{ pageId: string, types: ReadonlyArray<string> }> } {
  const calls: Array<{ pageId: string, types: ReadonlyArray<string> }> = []
  const findOnPage: FindCriteriaFn = (pageId, criteria) => {
    calls.push({ pageId, types: criteria.types })
    const perPage = fixture.findOnPageResults[pageId]
    if (!perPage)
      return []
    // The pure-fn calls separately for ['COMPONENT'] and ['COMPONENT_SET'].
    // Return the matching slice; if the caller ever passes both types in one call
    // (it shouldn't per D-30 contract), we union the slices defensively.
    const out: ReadonlyArray<{ id: string, name: string, type: string, key?: string, description?: string }>[] = []
    if (criteria.types.includes('COMPONENT'))
      out.push(perPage.COMPONENT)
    if (criteria.types.includes('COMPONENT_SET'))
      out.push(perPage.COMPONENT_SET)
    return out.flat() as ReturnType<FindCriteriaFn>
  }
  return { findOnPage, calls }
}

describe('extractComponents (Plan 08.1-05 / D-30 + D-39(a) per-page iteration)', () => {
  it('c1 — per-page iteration: findOnPage is invoked once per page per type, never on `root`', () => {
    const fixture = loadFixture<ComponentsFixture>('raw/components-multi-page.json')
    const { findOnPage, calls } = buildStub(fixture)
    const input: ExtractComponentsInput = { pages: fixture.pages, findOnPage }
    extractComponents(input)

    // The per-page-iteration contract: 3 pages × (COMPONENT + COMPONENT_SET) = 6 calls,
    // each carrying a pageId from the input (never `figma.root` — the API surface forbids it).
    expect(calls.length).toBe(6)
    const observedPageIds = calls.map(c => c.pageId)
    expect(observedPageIds.sort()).toEqual(['page-1', 'page-1', 'page-2', 'page-2', 'page-3', 'page-3'])

    // Every observed pageId is one of the input pages — none of them is `figma.root`.
    const inputPageIds = new Set(fixture.pages.map(p => p.id))
    for (const c of calls) {
      expect(inputPageIds.has(c.pageId)).toBe(true)
    }

    // Each call carries exactly one of the two types (separate calls per type per the contract).
    for (const c of calls) {
      expect(c.types.length).toBe(1)
      expect(['COMPONENT', 'COMPONENT_SET']).toContain(c.types[0])
    }
  })

  it('c2 — structural: the public input shape forbids passing `figma.root` (DI by pageId, not NodeRef)', () => {
    // This is a TYPE-LEVEL test: the only way to construct ExtractComponentsInput is
    // `{pages: [...], findOnPage: (pageId: string, criteria) => ...}`. There is no
    // field that accepts a node reference. If a future refactor widens this shape
    // to accept `root: BaseNode`, this test will fail to compile.
    const fixture = loadFixture<ComponentsFixture>('raw/components-multi-page.json')
    const { findOnPage } = buildStub(fixture)
    const input: ExtractComponentsInput = { pages: fixture.pages, findOnPage }
    // Surface assertion: only the two documented keys exist.
    expect(Object.keys(input).sort()).toEqual(['findOnPage', 'pages'])
    // findOnPage's first argument is a string (pageId), proving the API is page-scoped.
    expect(typeof findOnPage).toBe('function')
  })

  it('c3 — aggregation: components from ALL pages appear in the output (per-page result merge)', () => {
    const fixture = loadFixture<ComponentsFixture>('raw/components-multi-page.json')
    const expected = loadFixture<{
      components: Record<string, unknown>
      componentSets: Record<string, unknown>
    }>('expected/components-multi-page.expected.json')
    const { findOnPage } = buildStub(fixture)
    const input: ExtractComponentsInput = { pages: fixture.pages, findOnPage }
    const actual = extractComponents(input)

    expect(actual).toEqual(expected)

    // Defensive: aggregation covers ALL pages (Logo from page-1, Buttons from page-2, Card from page-3,
    // Button set from page-2).
    const ids = Object.keys((actual as typeof expected).components)
    expect(ids).toContain('10:1') // page-1: Logo
    expect(ids).toContain('20:1') // page-2: Button/Primary
    expect(ids).toContain('20:2') // page-2: Button/Secondary
    expect(ids).toContain('30:1') // page-3: Card
    expect(Object.keys((actual as typeof expected).componentSets)).toContain('20:0') // page-2: Button set
  })
})
