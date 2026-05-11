import type { FigmaComponentNode, GetFileResponse } from '../../src/client/types.ts'
import { describe, expect, it } from 'vitest'
import { buildComponentKeyToName, extractComponentNodes } from '../../src/extractor/components.js'
import { normalizeComponent } from '../../src/normalizer/components.js'
import { loadFixture } from '../helpers/loadFixture.js'
import { silentLogger } from '../helpers/silentLogger.js'

describe('extractComponentNodes (D4-16 Pass 1, Pitfalls 4 + 5)', () => {
  it('test 1: walks document.children recursively (CANVAS → FRAME → COMPONENT)', () => {
    const fixture = loadFixture<GetFileResponse>('components/traversal.json')
    const nodes = extractComponentNodes(fixture.document)
    expect(nodes.length).toBeGreaterThanOrEqual(1)
    const first = nodes.find(n => n.node.type === 'COMPONENT')
    expect(first).toBeDefined()
    // Depth-3 walk verification: the COMPONENT was nested under a CANVAS+FRAME (per fixture).
    expect(first!.node.name).toBe('Card')
    // Top-level traversal does NOT set parentSetKey (the COMPONENT is not inside a COMPONENT_SET in this fixture).
    expect(first!.parentSetKey).toBeUndefined()
  })

  it('test 2: COMPONENT children of a COMPONENT_SET carry parentSetKey (Pitfall 5)', () => {
    const fixture = loadFixture<GetFileResponse>('components/variant-set.json')
    const nodes = extractComponentNodes(fixture.document)
    const set = nodes.find(n => n.node.type === 'COMPONENT_SET')
    const children = nodes.filter(n => n.node.type === 'COMPONENT' && n.parentSetKey !== undefined)
    expect(set).toBeDefined()
    expect(children.length).toBe(2) // variant-set.json has 2 children
    for (const c of children) {
      expect(c.parentSetKey).toBe(set!.node.key)
    }
    // The COMPONENT_SET itself has parentSetKey undefined.
    expect(set!.parentSetKey).toBeUndefined()
  })

  it('test 3: ignores non-component nodes (FRAME, TEXT, etc.)', () => {
    const document = {
      id: '0:0',
      name: 'Document',
      type: 'DOCUMENT',
      children: [
        { id: '1:0', name: 'Canvas', type: 'CANVAS', children: [
          { id: '2:0', name: 'frame', type: 'FRAME', children: [
            { id: '3:0', name: 'text', type: 'TEXT' },
            { id: '3:1', name: 'rect', type: 'RECTANGLE' },
          ] },
        ] },
      ],
    }
    const nodes = extractComponentNodes(document)
    expect(nodes).toEqual([])
  })

  it('test 4: handles missing/empty children gracefully', () => {
    expect(extractComponentNodes({ id: '0:0', name: 'd', type: 'DOCUMENT' })).toEqual([])
    expect(extractComponentNodes({ id: '0:0', name: 'd', type: 'DOCUMENT', children: [] })).toEqual([])
  })
})

describe('buildComponentKeyToName (D4-09 step 4 / Pass 1 lookup, Pitfall 4 + 7)', () => {
  it('test 5: returns Map keyed by componentKey from `components` metadata Record', () => {
    const fixture = loadFixture<GetFileResponse>('components/variant-set.json')
    const lookup = buildComponentKeyToName(fixture)
    // Lookup uses componentKey (cross-file-stable) NOT node id (numeric)
    for (const [key, name] of lookup) {
      expect(typeof key).toBe('string')
      expect(typeof name).toBe('string')
      expect(name.length).toBeGreaterThan(0)
      // Numeric ids start with N:M format; cross-file keys do not
      expect(/^\d+:\d+$/.test(key)).toBe(false)
    }
    expect(lookup.size).toBeGreaterThanOrEqual(2) // at least the two variant children
  })
})

/**
 * Composition extraction (D8-04): COMPONENT/COMPONENT_SET nodes are walked
 * recursively; every INSTANCE-typed descendant is resolved against the
 * componentKeyToName lookup; the resulting names are deduplicated, sorted
 * alphabetically, and assigned to `Component.composition`. The walker STOPS
 * at SLOT boundaries — instances inside slot default content are NOT collected
 * (per ADR-0008 Scope contract + D8-04). Unresolved INSTANCE references emit
 * a warn Issue carrying source: 'source' (stamped at the figma-adapter boundary
 * via routeIssue → ctx.log.warn).
 *
 * Tests assemble synthetic FigmaComponentNode trees inline so the walker /
 * resolver behavior is exercised end-to-end through `normalizeComponent`,
 * which is the consumer responsible for populating composition.
 */
describe('composition extraction (D8-04)', () => {
  /** Build a minimal componentKeyToName lookup that resolves the two leaves used by the happy-path tests. */
  function lookupWithLeaves(): Map<string, string> {
    const m = new Map<string, string>()
    m.set('logo-key', 'Logo')
    m.set('icon-button-key', 'IconButton')
    return m
  }

  function emptyMeta(): Record<string, never> {
    return {} as Record<string, never>
  }

  /** Synthesize a COMPONENT root with two INSTANCE descendants pointing at distinct keys. */
  function makeComponentWithTwoInstances(): FigmaComponentNode {
    return {
      id: '1:1',
      key: 'host-key',
      name: 'Host',
      type: 'COMPONENT',
      componentPropertyDefinitions: {},
      children: [
        // INSTANCE referencing Logo
        { id: '1:2', name: 'LogoInstance', type: 'INSTANCE', componentKey: 'logo-key' } as unknown as FigmaComponentNode,
        // INSTANCE referencing IconButton
        { id: '1:3', name: 'IconButtonInstance', type: 'INSTANCE', componentKey: 'icon-button-key' } as unknown as FigmaComponentNode,
      ],
    } as FigmaComponentNode
  }

  it('test 6: alphabetizes composition (two INSTANCE descendants → ["IconButton", "Logo"])', () => {
    const node = makeComponentWithTwoInstances()
    const { logger } = silentLogger()
    const { component } = normalizeComponent(
      node,
      undefined,
      lookupWithLeaves(),
      new Map(),
      emptyMeta(),
      logger,
    )
    expect(component.composition).toEqual(['IconButton', 'Logo'])
  })

  it('test 7: deduplicates composition by name (two INSTANCEs of same key → ["Logo"])', () => {
    const node: FigmaComponentNode = {
      id: '2:1',
      key: 'host-dupe-key',
      name: 'HostDupe',
      type: 'COMPONENT',
      componentPropertyDefinitions: {},
      children: [
        { id: '2:2', name: 'A', type: 'INSTANCE', componentKey: 'logo-key' } as unknown as FigmaComponentNode,
        { id: '2:3', name: 'B', type: 'INSTANCE', componentKey: 'logo-key' } as unknown as FigmaComponentNode,
      ],
    } as FigmaComponentNode
    const { logger } = silentLogger()
    const { component } = normalizeComponent(
      node,
      undefined,
      lookupWithLeaves(),
      new Map(),
      emptyMeta(),
      logger,
    )
    expect(component.composition).toEqual(['Logo'])
  })

  it('test 8: stops at SLOT boundaries — INSTANCE inside slot default content is NOT collected', () => {
    // The host COMPONENT has ONE direct INSTANCE descendant (Logo) and a SLOT
    // child whose own default content contains another INSTANCE (IconButton).
    // Per D8-04 the walker must NOT descend into the slot — composition is
    // ["Logo"] only.
    const node: FigmaComponentNode = {
      id: '3:1',
      key: 'host-slotted-key',
      name: 'HostSlotted',
      type: 'COMPONENT',
      componentPropertyDefinitions: {},
      children: [
        { id: '3:2', name: 'TopLogo', type: 'INSTANCE', componentKey: 'logo-key' } as unknown as FigmaComponentNode,
        {
          id: '3:3',
          name: 'content',
          type: 'SLOT',
          children: [
            { id: '3:4', name: 'NestedIcon', type: 'INSTANCE', componentKey: 'icon-button-key' } as unknown as FigmaComponentNode,
          ],
        } as unknown as FigmaComponentNode,
      ],
    } as FigmaComponentNode
    const { logger } = silentLogger()
    const { component } = normalizeComponent(
      node,
      undefined,
      lookupWithLeaves(),
      new Map(),
      emptyMeta(),
      logger,
    )
    expect(component.composition).toEqual(['Logo'])
    // Defensive: nested INSTANCE must NOT have leaked into composition.
    expect(component.composition).not.toContain('IconButton')
  })

  it('test 9: unresolved INSTANCE componentKey emits one warn Issue (out-of-scope reference)', () => {
    const node: FigmaComponentNode = {
      id: '4:1',
      key: 'host-unresolved-key',
      name: 'HostUnresolved',
      type: 'COMPONENT',
      componentPropertyDefinitions: {},
      children: [
        { id: '4:2', name: 'Phantom', type: 'INSTANCE', componentKey: 'phantom-key' } as unknown as FigmaComponentNode,
      ],
    } as FigmaComponentNode
    const { logger, captured } = silentLogger()
    const { component, issues } = normalizeComponent(
      node,
      undefined,
      lookupWithLeaves(),
      new Map(),
      emptyMeta(),
      logger,
    )
    // Unresolved key is dropped from composition entirely.
    expect(component.composition).toEqual([])
    // A warn-severity Issue was raised mentioning the unresolved key. The
    // normalizer returns issues as Omit<Issue, 'source'>[] — the caller
    // (defaultNormalizer) stamps source:'source' via routeIssue per D4-29.
    const composeWarns = issues.filter(i => i.severity === 'warn' && i.message.includes('phantom-key'))
    expect(composeWarns.length).toBe(1)
    expect(composeWarns[0]!.message).toMatch(/out-of-scope/)
    // Capture the logger surface too (defensive — confirms routing path used by callers).
    // We intentionally don't assert anything specific via captured here because
    // normalizeComponent does not route through `log.warn` directly for this
    // particular issue category (it accumulates onto `issues` for the caller).
    expect(Array.isArray(captured)).toBe(true)
  })

  it('test 10: zero INSTANCE descendants → composition: []', () => {
    const node: FigmaComponentNode = {
      id: '5:1',
      key: 'host-atomic-key',
      name: 'HostAtomic',
      type: 'COMPONENT',
      componentPropertyDefinitions: {},
      children: [
        // Just non-INSTANCE children
        { id: '5:2', name: 'frame', type: 'FRAME', children: [
          { id: '5:3', name: 'label', type: 'TEXT' },
        ] } as unknown as FigmaComponentNode,
      ],
    } as FigmaComponentNode
    const { logger } = silentLogger()
    const { component } = normalizeComponent(
      node,
      undefined,
      lookupWithLeaves(),
      new Map(),
      emptyMeta(),
      logger,
    )
    expect(component.composition).toEqual([])
  })
})
