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

  it('rEST regression: components Record keyed by nodeId → lookup includes meta.key (hash) AS WELL AS outer nodeId (260515-cfa Bug A / Pitfall 7; D8.3-06 dual-index)', () => {
    // REST shape: outer key is nodeId, inner `.key` is the hash.
    //
    // Pre-D8.3-06: lookup was indexed by hash only; node-ids were NOT in
    // the Map (the original assertion of this test).
    //
    // Post-D8.3-06: lookup is dual-indexed by BOTH the hash (the Figma
    // cross-file-stable componentKey, used by slot.preferredComponents
    // resolution per Pitfall 7) AND the outer node-id (used by in-file
    // INSTANCE resolution per RESEARCH §D8.3-06, where 0/1089 INSTANCE
    // nodes in the smoketest carry `componentKey` — every one carries only
    // `componentId = nodeId`). Both branches resolve to the same
    // `meta.name`. The hash branch writes last so it wins on collision —
    // though collision is impossible in practice (hashes are 40-char hex;
    // node-ids are `\d+:\d+`; the character sets are disjoint).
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
    // Hash branch (Pitfall 7 — slot.preferredComponents path) — preserved.
    expect(lookup.get('hash-c')).toBe('Foo')
    expect(lookup.get('hash-cs')).toBe('FooSet')
    // Node-id branch (D8.3-06 — in-file INSTANCE path) — NEW.
    expect(lookup.get('69:647')).toBe('Foo')
    expect(lookup.get('37:74')).toBe('FooSet')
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
 * D8.3-06 — dual-index regression tests.
 *
 * Per RESEARCH §D8.3-06, the smoketest scan found **0 of 1089 INSTANCE nodes
 * carry `componentKey`** — every one carries only `componentId = nodeId`.
 * The current `meta.key ?? outerKey`-indexed lookup misses 100% of in-file
 * INSTANCEs. Plan 08.3-02 adds a secondary `outerKey (nodeId) → meta.name`
 * branch so `componentKeyToName.get(nodeId)` resolves. The cross-file hash
 * branch (Priority 1) is written AFTER the node-id branch (Priority 2) so
 * collisions resolve to the hash. In practice no collision is possible —
 * Figma componentKeys are 40-char hex hashes; node-ids are `\d+:\d+` —
 * disjoint character sets.
 */
describe('buildComponentKeyToName — D8.3-06 dual-index (node-id + componentKey)', () => {
  it('d8.3-06-A: indexes components by outer node-id AS WELL AS inner componentKey hash', () => {
    // RESEARCH-cited canonical case: in-file INSTANCEs reference icons by
    // componentId (the node-id `'38:4'`); the lookup must resolve that
    // path to the meta.name (`'icon/chevron-right'`).
    const response = {
      name: 'D8.3-06-A Fixture',
      lastModified: '2026-01-01T00:00:00Z',
      version: 'v1',
      schemaVersion: 0,
      styles: {},
      components: {
        '38:4': { key: '354286abc', name: 'icon/chevron-right', description: '' },
      },
      componentSets: {},
      document: { id: '0:0', name: 'd', type: 'DOCUMENT' },
    } as unknown as GetFileResponse
    const lookup = buildComponentKeyToName(response)
    // Node-id branch (the new D8.3-06 functionality) — currently UNDEFINED on
    // the pre-implementation code.
    expect(lookup.get('38:4')).toBe('icon/chevron-right')
    // Hash branch (existing functionality) — preserved.
    expect(lookup.get('354286abc')).toBe('icon/chevron-right')
  })

  it('d8.3-06-B: hash-branch priority — cross-file hash overwrites node-id branch on collision', () => {
    // Contrived collision (impossible in practice — hashes vs ids have
    // disjoint character sets): two entries where one's outer key value
    // equals another's inner `.key`. The hash branch MUST win because it
    // writes AFTER the node-id branch in the dual-loop pattern.
    const response = {
      name: 'D8.3-06-B Fixture',
      lastModified: '2026-01-01T00:00:00Z',
      version: 'v1',
      schemaVersion: 0,
      styles: {},
      components: {
        X: { key: 'Y', name: 'A', description: '' },
        Y: { key: 'Z', name: 'B', description: '' },
      },
      componentSets: {},
      document: { id: '0:0', name: 'd', type: 'DOCUMENT' },
    } as unknown as GetFileResponse
    const lookup = buildComponentKeyToName(response)
    // Both entries claim 'Y' as a lookup key:
    //   - entry X writes hash 'Y' → name 'A' (Priority 1).
    //   - entry Y writes outerKey 'Y' → name 'B' (Priority 2 — written first; overwritten).
    // Priority 1 wins → 'A'.
    expect(lookup.get('Y')).toBe('A')
    // Other lookups still resolve:
    expect(lookup.get('X')).toBe('A') // outer node-id of entry X
    expect(lookup.get('Z')).toBe('B') // hash of entry Y
  })

  it('d8.3-06-C: componentSets indexed both ways (outer node-id AND inner componentKey hash)', () => {
    // The component-sets Record gets the same dual-index treatment — needed
    // for SLOT.preferredValues that reference COMPONENT_SET nodes by id.
    const response = {
      name: 'D8.3-06-C Fixture',
      lastModified: '2026-01-01T00:00:00Z',
      version: 'v1',
      schemaVersion: 0,
      styles: {},
      components: {},
      componentSets: {
        '37:74': { key: 'set-hash-abc', name: 'Button', description: '' },
      },
      document: { id: '0:0', name: 'd', type: 'DOCUMENT' },
    } as unknown as GetFileResponse
    const lookup = buildComponentKeyToName(response)
    expect(lookup.get('37:74')).toBe('Button')
    expect(lookup.get('set-hash-abc')).toBe('Button')
  })

  it('d8.3-06-D regression: plugin path with absent `meta.key` still works (`meta.key ?? outerKey` fallback preserved)', () => {
    // Plugin path: outer Record key IS the hash; inner `.key` may be absent.
    // Both passes of the dual-loop converge on `outerKey` for this entry
    // (the node-id branch writes outerKey → name; the hash branch's
    // `meta.key ?? outerKey` falls back to outerKey too). The final lookup
    // still resolves correctly.
    const response = {
      name: 'D8.3-06-D Fixture',
      lastModified: '2026-01-01T00:00:00Z',
      version: 'v1',
      schemaVersion: 0,
      styles: {},
      components: {
        'plugin-key-only': { name: 'X', description: '' },
      },
      componentSets: {},
      document: { id: '0:0', name: 'd', type: 'DOCUMENT' },
    } as unknown as GetFileResponse
    const lookup = buildComponentKeyToName(response)
    expect(lookup.get('plugin-key-only')).toBe('X')
  })
})

/**
 * D8.4-04 / D8.4-05 — parent-set walk regression tests.
 *
 * Phase 08.3 dual-indexed `componentKeyToName` (node-id branch + componentKey
 * hash branch). Phase 08.4 D8.4-04 extends the NODE-ID BRANCH ONLY: when a
 * variant-cell COMPONENT carries `meta.componentSetId` AND
 * `response.componentSets[setId].name` is a non-empty string, the lookup
 * stores the PARENT COMPONENT_SET name (e.g. `'Button'`) instead of the
 * variant-cell's own name (e.g. `'variant=primary, size=s, state=default'`).
 *
 * The componentKey-hash branch (Priority 1) is UNCHANGED — the hash uniquely
 * identifies the variant cell across files; `extractProps.preferredValues`
 * matches by hash and genuinely wants the cell. The `componentSets` node-id
 * branch is also UNCHANGED — `FigmaComponentSetMeta` carries no
 * `componentSetId` field.
 *
 * D8.4-05 — fallback policy is silent. Missing `componentSetId`, missing
 * `componentSets[setId]`, or empty parent name all fall through to
 * `meta.name`. No new Issue category is emitted (the existing INSTANCE-miss
 * Issue at `tree.ts:192-197` continues to fire only on full lookup-Map miss).
 */
describe('buildComponentKeyToName — D8.4-04 parent-set walk', () => {
  it('d8.4-04: variant-cell COMPONENT with componentSetId resolves to parent COMPONENT_SET name in node-id branch', () => {
    // RESEARCH-cited canonical case: COMPONENT_SET "Button" id=37:74; variant
    // cell `37:2` (COMPONENT named `"variant=primary"`) carries
    // `componentSetId: "37:74"`. After D8.4-04, the node-id lookup must
    // resolve `'37:2'` to `'Button'` (the parent-set name), NOT to
    // `'variant=primary'` (the variant-cell name).
    const response = {
      name: 'D8.4-04 E1 Fixture',
      lastModified: '2026-01-01T00:00:00Z',
      version: 'v1',
      schemaVersion: 0,
      styles: {},
      components: {
        '37:2': { key: 'cell-key', name: 'variant=primary', description: '', componentSetId: '37:74' },
      },
      componentSets: {
        '37:74': { key: 'button-set-key', name: 'Button', description: '' },
      },
      document: { id: '0:0', name: 'd', type: 'DOCUMENT' },
    } as unknown as GetFileResponse
    const lookup = buildComponentKeyToName(response)
    expect(lookup.get('37:2')).toBe('Button')
  })

  it('d8.4-05: variant-cell with missing componentSetId falls back to meta.name silently', () => {
    // No `componentSetId` on the component — the parent-set walk's first
    // guard `typeof setId === 'string' && setId.length > 0` fails, so we
    // fall through to the original `lookup.set(outerKey, meta.name)` path.
    // No Issue is emitted (D8.4-05); silence verified by absence of any
    // side channel on this function (signature takes only `response`).
    const response = {
      name: 'D8.4-05 E2 Fixture',
      lastModified: '2026-01-01T00:00:00Z',
      version: 'v1',
      schemaVersion: 0,
      styles: {},
      components: {
        '37:2': { key: 'cell-key', name: 'standalone', description: '' },
      },
      componentSets: {},
      document: { id: '0:0', name: 'd', type: 'DOCUMENT' },
    } as unknown as GetFileResponse
    const lookup = buildComponentKeyToName(response)
    expect(lookup.get('37:2')).toBe('standalone')
  })

  it('d8.4-05: componentSetId present but componentSets[setId] missing falls back to meta.name silently', () => {
    // `componentSetId: 'missing'` passes the first guard but
    // `response.componentSets['missing']` is undefined, so the second guard
    // `typeof parentName === 'string' && parentName.length > 0` fails and
    // the loop falls through to `meta.name`. No Issue emitted.
    const response = {
      name: 'D8.4-05 E3 Fixture',
      lastModified: '2026-01-01T00:00:00Z',
      version: 'v1',
      schemaVersion: 0,
      styles: {},
      components: {
        '37:2': { key: 'k', name: 'cell', description: '', componentSetId: 'missing' },
      },
      componentSets: {},
      document: { id: '0:0', name: 'd', type: 'DOCUMENT' },
    } as unknown as GetFileResponse
    const lookup = buildComponentKeyToName(response)
    expect(lookup.get('37:2')).toBe('cell')
  })

  it('d8.4-05: componentSetId resolves but parent name is empty-string falls back to meta.name silently', () => {
    // `componentSets[setId]` exists but `.name === ''` — the empty-string
    // guard (`.length > 0`) fails, so we fall through to `meta.name`.
    // Mirrors `resolveNodeKey`'s `typeof x === 'string' && x.length > 0`
    // discipline (`components.ts:48-63`).
    const response = {
      name: 'D8.4-05 E4 Fixture',
      lastModified: '2026-01-01T00:00:00Z',
      version: 'v1',
      schemaVersion: 0,
      styles: {},
      components: {
        '37:2': { key: 'k', name: 'cell', description: '', componentSetId: '37:74' },
      },
      componentSets: {
        '37:74': { key: 'set', name: '', description: '' },
      },
      document: { id: '0:0', name: 'd', type: 'DOCUMENT' },
    } as unknown as GetFileResponse
    const lookup = buildComponentKeyToName(response)
    expect(lookup.get('37:2')).toBe('cell')
  })

  it('d8.4-04: componentKey-hash branch preserves variant-cell name (NOT parent-set name)', () => {
    // The componentKey-hash branch (Priority 1) is INTENTIONALLY UNCHANGED.
    // `extractProps.preferredValues` matches by hash and genuinely wants the
    // variant-cell name (not the parent-set name) for cross-file resolution.
    // Same fixture as E1; assert the hash branch resolves to the cell.
    const response = {
      name: 'D8.4-04 E5 Fixture',
      lastModified: '2026-01-01T00:00:00Z',
      version: 'v1',
      schemaVersion: 0,
      styles: {},
      components: {
        '37:2': { key: 'cell-key', name: 'variant=primary', description: '', componentSetId: '37:74' },
      },
      componentSets: {
        '37:74': { key: 'button-set-key', name: 'Button', description: '' },
      },
      document: { id: '0:0', name: 'd', type: 'DOCUMENT' },
    } as unknown as GetFileResponse
    const lookup = buildComponentKeyToName(response)
    expect(lookup.get('cell-key')).toBe('variant=primary')
  })
})

/**
 * Composition derivation via tree walk (Phase 08.2 D-01 / D-32).
 *
 * Per Phase 08.2 D-01 the standalone `Component.composition: string[]` field
 * is REMOVED from the IR. Composition is now derived ON DEMAND by walking
 * `component.tree` and collecting every `InstanceNode.componentName`
 * (D-32 — performed at emit time inside `mdx/render.ts`'s
 * `buildFrontmatterValue`). These tests verify the SOURCE-side contract:
 * `normalizeComponent` populates `Component.tree` with the InstanceNodes
 * downstream consumers will need, and the SLOT-boundary stop (D-08) is
 * honored — instances inside slot default content do NOT appear in the tree.
 *
 * Out-of-scope INSTANCE references (componentKey not in
 * `componentKeyToName`) fall through to InstanceNode.componentName === the
 * raw figma name (extractor/tree.ts default branch). The dedicated
 * out-of-scope warn Issue (D8-04 / extractComposition) is REMOVED — the
 * composition warn was specific to the flat string[] roll-up; per D10-04 the
 * walker is the single source of truth and out-of-scope INSTANCEs surface as
 * tree nodes carrying the raw name.
 */
function deriveCompositionFromTree(tree: import('@designspec/core').TreeNode): string[] {
  // Walk DFS pre-order, collect InstanceNode.componentName, dedup via Set,
  // sort alphabetical — mirrors Plan 04 D-32's emit-time derivation.
  const names = new Set<string>()
  walk(tree)
  function walk(node: import('@designspec/core').TreeNode): void {
    if (node.kind === 'instance') {
      names.add(node.componentName)
      return
    }
    if (node.kind === 'element') {
      for (const c of node.children) walk(c)
    }
    // text/slot: leaves
  }
  return [...names].sort()
}

describe('tree-derived composition (Phase 08.2 D-01 / D-32; supersedes D8-04 extractComposition)', () => {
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

  it('test 6 (D-32 derive at consumer): tree-walk derives ["IconButton", "Logo"] from two INSTANCE descendants', () => {
    const node = makeComponentWithTwoInstances()
    const { logger } = silentLogger()
    const { component } = normalizeComponent(
      node,
      undefined,
      undefined, // D8.3-05: no parent-set
      lookupWithLeaves(),
      new Map(),
      emptyMeta(),
      logger,
    )
    expect(deriveCompositionFromTree(component.tree)).toEqual(['IconButton', 'Logo'])
  })

  it('test 7 (D-32 dedup): two INSTANCEs of same componentName collapse to ["Logo"] in the derived list', () => {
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
      undefined, // D8.3-05: no parent-set
      lookupWithLeaves(),
      new Map(),
      emptyMeta(),
      logger,
    )
    // Tree carries BOTH InstanceNodes (per D-10/D-32: the walker is the
    // single source of truth; dedup happens at the derive-time consumer).
    const root = component.tree as import('@designspec/core').ElementNode
    const instances = root.children.filter(c => c.kind === 'instance')
    expect(instances.length).toBe(2)
    // Derived composition dedups by componentName.
    expect(deriveCompositionFromTree(component.tree)).toEqual(['Logo'])
  })

  it('test 8 (D-08 SLOT boundary): INSTANCE inside slot default content is NOT in the tree (so derived composition is ["Logo"])', () => {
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
      undefined, // D8.3-05: no parent-set
      lookupWithLeaves(),
      new Map(),
      emptyMeta(),
      logger,
    )
    expect(deriveCompositionFromTree(component.tree)).toEqual(['Logo'])
    expect(deriveCompositionFromTree(component.tree)).not.toContain('IconButton')
    // Defensive: SlotNode is in the tree but carries NO children (D-08 boundary stop).
    const root = component.tree as import('@designspec/core').ElementNode
    const slot = root.children.find(c => c.kind === 'slot')
    expect(slot).toBeDefined()
    expect((slot as unknown as { children?: unknown }).children).toBeUndefined()
  })

  it('test 9 (D-08 fallback for unresolved INSTANCE): unresolved componentKey → InstanceNode.componentName falls back to the raw figma name (no warn Issue at extract time)', () => {
    // Per Phase 08.2 D-01: the standalone D8-04 extractComposition warn for
    // out-of-scope INSTANCE references is REMOVED. The walker is the single
    // source of truth (D10-04); unresolved INSTANCEs surface in the tree
    // carrying the raw figma name so downstream validators can flag them.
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
      undefined, // D8.3-05: no parent-set
      lookupWithLeaves(),
      new Map(),
      emptyMeta(),
      logger,
    )
    // The InstanceNode IS in the tree, with componentName === raw figma name.
    const root = component.tree as import('@designspec/core').ElementNode
    const phantom = root.children.find(c => c.kind === 'instance') as import('@designspec/core').InstanceNode
    expect(phantom).toBeDefined()
    expect(phantom.componentName).toBe('Phantom')
    // No phantom-key composition warn — that issue category is REMOVED by D-01.
    const composeWarns = issues.filter(i => i.severity === 'warn' && i.message.includes('phantom-key'))
    expect(composeWarns.length).toBe(0)
    expect(Array.isArray(captured)).toBe(true)
  })

  it('test 10 (D-32 atomic): zero INSTANCE descendants → derived composition is []', () => {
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
      undefined, // D8.3-05: no parent-set
      lookupWithLeaves(),
      new Map(),
      emptyMeta(),
      logger,
    )
    expect(deriveCompositionFromTree(component.tree)).toEqual([])
  })
})
