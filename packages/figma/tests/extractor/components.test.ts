import type { GetFileResponse } from '../../src/client/types.ts'
import { describe, expect, it } from 'vitest'
import { buildComponentKeyToName, extractComponentNodes } from '../../src/extractor/components.js'
import { loadFixture } from '../helpers/loadFixture.js'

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
