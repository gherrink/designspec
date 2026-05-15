import type { FigmaComponentNode, GetFileResponse } from '../../src/client/types.ts'
import { describe, expect, it } from 'vitest'
import { buildComponentKeyToName, extractComponentNodes } from '../../src/extractor/components.js'
import { normalizeComponent } from '../../src/normalizer/components.js'
import { loadFixture } from '../helpers/loadFixture.js'
import { silentLogger } from '../helpers/silentLogger.js'

describe('extractComponentNodes (D4-16 Pass 1, Pitfalls 4 + 5)', () => {
  it('test 1: walks document.children recursively (CANVAS → FRAME → COMPONENT)', () => {
    const fixture = loadFixture<GetFileResponse>('components/traversal.json')
    const nodes = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {})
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
    const nodes = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {})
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
    const nodes = extractComponentNodes(document, {}, {})
    expect(nodes).toEqual([])
  })

  it('test 4: handles missing/empty children gracefully', () => {
    expect(extractComponentNodes({ id: '0:0', name: 'd', type: 'DOCUMENT' }, {}, {})).toEqual([])
    expect(extractComponentNodes({ id: '0:0', name: 'd', type: 'DOCUMENT', children: [] }, {}, {})).toEqual([])
  })
})

/**
 * REST-shape regression tests (260515-cfa Bug A).
 *
 * The Figma REST API omits the `key` field on COMPONENT / COMPONENT_SET tree
 * nodes — the cross-file-stable hash lives only on the top-level
 * `response.components[nodeId].key` / `response.componentSets[nodeId].key`
 * Records. The plugin path populates `node.key` directly, so plugin
 * fixtures (which all existing tests above use) never surfaced the bug.
 *
 * `resolveNodeKey` (internal helper) resolves keys in 4-branch priority:
 *   1. node.key (plugin path — first branch wins, never reached on REST)
 *   2. components[node.id]?.key (REST COMPONENT)
 *   3. componentSets[node.id]?.key (REST COMPONENT_SET)
 *   4. node.id (defensive — prevents Map<undefined,...> collapse for
 *      malformed inputs)
 *
 * The extractor is the only normalization boundary between REST and plugin
 * shapes; once the walker spreads `{ ...node, key: resolveNodeKey(...) }`
 * into the output, every downstream reader (`componentToParentSet`,
 * `componentKeyToName` overlay, slot/instance resolvers) sees a populated
 * string `key` and never has to know which path produced it.
 */
describe('extractComponentNodes — REST node.key resolution (260515-cfa Bug A)', () => {
  it('rEST regression: COMPONENT_SET node with absent `.key` resolves via `componentSets[nodeId].key`', () => {
    // REST-shape fixture: tree node omits `.key`; outer Record is keyed by
    // nodeId with the cross-file hash as inner `.key`.
    const document = {
      id: '0:0',
      name: 'Document',
      type: 'DOCUMENT',
      children: [
        {
          id: '0:1',
          name: 'Page 1',
          type: 'CANVAS',
          children: [
            {
              id: '37:74',
              name: 'Button',
              type: 'COMPONENT_SET',
              // NO `key` field — REST shape.
              componentPropertyDefinitions: {},
              children: [],
            } as unknown as FigmaComponentNode,
          ],
        },
      ],
    }
    const components = {}
    const componentSets = {
      // REST: outer key is nodeId; inner `.key` is the cross-file hash.
      '37:74': { key: 'hash-cs', name: 'Button', description: '' },
    }
    const nodes = extractComponentNodes(document, components, componentSets)
    const set = nodes.find(n => n.node.type === 'COMPONENT_SET')
    expect(set).toBeDefined()
    expect(set!.node.key).toBe('hash-cs')
  })

  it('rEST regression: COMPONENT node with absent `.key` resolves via `components[nodeId].key` AND parentSetKey uses the resolved set key', () => {
    // REST-shape fixture: BOTH the COMPONENT_SET parent and its COMPONENT
    // child omit `.key` on the tree. Critical assertion: parentSetKey
    // threading must use the RESOLVED set key (`hash-cs`), not the absent
    // tree-level field.
    const document = {
      id: '0:0',
      name: 'Document',
      type: 'DOCUMENT',
      children: [
        {
          id: '0:1',
          name: 'Page 1',
          type: 'CANVAS',
          children: [
            {
              id: '37:74',
              name: 'Button',
              type: 'COMPONENT_SET',
              componentPropertyDefinitions: {},
              children: [
                {
                  id: '69:647',
                  name: 'Button/primary, size=l, state=default',
                  type: 'COMPONENT',
                  componentPropertyDefinitions: {},
                  children: [],
                } as unknown as FigmaComponentNode,
              ],
            } as unknown as FigmaComponentNode,
          ],
        },
      ],
    }
    const components = {
      '69:647': { key: 'hash-c', name: 'Button/primary, size=l, state=default', description: '', componentSetId: '37:74' },
    }
    const componentSets = {
      '37:74': { key: 'hash-cs', name: 'Button', description: '' },
    }
    const nodes = extractComponentNodes(document, components, componentSets)
    const child = nodes.find(n => n.node.type === 'COMPONENT')
    expect(child).toBeDefined()
    // 1. Child node carries the resolved hash key from `components[nodeId].key`.
    expect(child!.node.key).toBe('hash-c')
    // 2. parentSetKey uses the resolved set key, not the absent tree-level field.
    expect(child!.parentSetKey).toBe('hash-cs')
  })

  it('plugin parity: `node.key` populated wins over both Records (first branch short-circuits)', () => {
    // Plugin-shape fixture: tree node carries `.key` directly; Records empty.
    // Plugin path must remain unaffected — first branch of resolveNodeKey wins.
    const document = {
      id: '0:0',
      name: 'Document',
      type: 'DOCUMENT',
      children: [
        {
          id: '1:1',
          name: 'Card',
          type: 'COMPONENT',
          key: 'hash-from-plugin',
          componentPropertyDefinitions: {},
          children: [],
        } as unknown as FigmaComponentNode,
      ],
    }
    const nodes = extractComponentNodes(document, {}, {})
    expect(nodes).toHaveLength(1)
    expect(nodes[0]!.node.key).toBe('hash-from-plugin')
  })

  it('fallback: node missing `.key` AND no Record entry → returns `node.id` (no Map<undefined> collapse)', () => {
    // Defensive branch — should never happen on a well-formed Figma file but
    // must produce a usable string rather than `undefined`.
    const document = {
      id: '0:0',
      name: 'Document',
      type: 'DOCUMENT',
      children: [
        {
          id: '99:99',
          name: 'Orphan',
          type: 'COMPONENT',
          componentPropertyDefinitions: {},
          children: [],
        } as unknown as FigmaComponentNode,
      ],
    }
    const nodes = extractComponentNodes(document, {}, {})
    expect(nodes).toHaveLength(1)
    expect(nodes[0]!.node.key).toBe('99:99')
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

  it('rEST regression: components Record keyed by nodeId → lookup uses meta.key (hash), NOT outer nodeId (260515-cfa Bug A / Pitfall 7)', () => {
    // REST shape: outer key is nodeId, inner `.key` is the hash. Lookup
    // must surface the hash so downstream resolvers (instance-swap,
    // slot.preferredComponents) match Figma's cross-file componentKey
    // contract (Pitfall 7).
    const response = {
      name: 'REST Lookup Fixture',
      lastModified: '2026-01-01T00:00:00Z',
      version: 'v1',
      schemaVersion: 0,
      styles: {},
      components: {
        '69:647': { key: 'hash-c', name: 'Foo', description: '' },
      },
      componentSets: {
        '37:74': { key: 'hash-cs', name: 'FooSet', description: '' },
      },
      document: { id: '0:0', name: 'd', type: 'DOCUMENT' },
    } as unknown as GetFileResponse
    const lookup = buildComponentKeyToName(response)
    expect(lookup.get('hash-c')).toBe('Foo')
    expect(lookup.get('hash-cs')).toBe('FooSet')
    // REST nodeId must NOT appear as a key — that's the bug this regression catches.
    expect(lookup.has('69:647')).toBe(false)
    expect(lookup.has('37:74')).toBe(false)
  })

  it('plugin-parity: components Record with absent inner `.key` falls back to outer key (`meta.key ?? outerKey`)', () => {
    // Pre-existing plugin shape: outer key IS the hash; inner `.key` may be
    // absent (or also the hash — both reduce to identity via `??`).
    const response = {
      name: 'Plugin Lookup Fixture',
      lastModified: '2026-01-01T00:00:00Z',
      version: 'v1',
      schemaVersion: 0,
      styles: {},
      components: {
        // outer key IS the hash, inner `.key` absent → outerKey wins via `??`.
        'hash-c': { name: 'Foo', description: '' },
      },
      componentSets: {},
      document: { id: '0:0', name: 'd', type: 'DOCUMENT' },
    } as unknown as GetFileResponse
    const lookup = buildComponentKeyToName(response)
    expect(lookup.get('hash-c')).toBe('Foo')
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
