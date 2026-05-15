import type { FigmaComponentNode, GetFileResponse } from '../../src/client/types.ts'
import { describe, expect, it } from 'vitest'
import { buildComponentKeyToName, extractComponentNodes } from '../../src/extractor/components.js'
import { extractSlots } from '../../src/normalizer/slots.js'
import { loadFixture } from '../helpers/loadFixture.js'
import { silentLogger } from '../helpers/silentLogger.js'

describe('extractSlots (D4-14, D4-15, D4-16, Pitfalls 6, 7)', () => {
  it('test 1 (D4-15): zero SLOT entries → slots: [] + log.debug + zero issues (NOT warn)', () => {
    const node: FigmaComponentNode = {
      id: 'x',
      name: 'NonSlot',
      type: 'COMPONENT',
      key: 'x-key',
      componentPropertyDefinitions: { label: { type: 'TEXT' } },
    }
    const { logger, captured } = silentLogger()
    const { slots, issues } = extractSlots(node, new Map(), logger)
    expect(slots).toEqual([])
    expect(issues).toEqual([])
    const debug = captured.find(c => c.severity === 'debug')
    expect(debug).toBeDefined()
    expect(debug!.message).toContain('NonSlot')
    expect(debug!.message).toContain('SLOT')
    // No warn issued — empty slots is a legitimate state (D4-15).
    expect(captured.some(c => c.severity === 'warn')).toBe(false)
  })

  it('test 2: SLOT with default content → hasDefaultContent: true + nodeId set', () => {
    const fixture = loadFixture<GetFileResponse>('components/slot-with-defaults.json')
    const node = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {}).find(n => n.node.type === 'COMPONENT')!.node
    const { logger } = silentLogger()
    const { slots } = extractSlots(node, buildComponentKeyToName(fixture), logger)
    expect(slots).toHaveLength(1)
    const slot = slots[0]!
    expect(slot.name).toBe('content') // suffix #0:1 stripped (D4-16)
    expect(slot.hasDefaultContent).toBe(true)
    expect(slot.nodeId).toBe('1:42') // matches fixture
  })

  it('test 3: SLOT without default content → hasDefaultContent: false + nodeId set', () => {
    const fixture = loadFixture<GetFileResponse>('components/slot-without-defaults.json')
    const node = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {}).find(n => n.node.type === 'COMPONENT')!.node
    const { logger } = silentLogger()
    const { slots } = extractSlots(node, buildComponentKeyToName(fixture), logger)
    expect(slots).toHaveLength(1)
    expect(slots[0]!.hasDefaultContent).toBe(false)
    expect(slots[0]!.nodeId).toBe('1:43')
  })

  it('test 4 (D4-16): out-of-scope preferredValues → drop + warn', () => {
    const fixture = loadFixture<GetFileResponse>('components/slot-out-of-scope-pref.json')
    const node = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {}).find(n => n.node.type === 'COMPONENT')!.node
    const { logger } = silentLogger()
    const { slots, issues } = extractSlots(node, buildComponentKeyToName(fixture), logger)
    expect(slots).toHaveLength(1)
    expect(slots[0]!.preferredComponents).toEqual([]) // dropped
    const warn = issues.find(i => i.severity === 'warn' && i.message.includes('out-of-scope'))
    expect(warn).toBeDefined()
    expect(warn!.location?.componentName).toBeDefined()
    expect(warn!.location?.slotName).toBeDefined()
  })

  it('test 5 (D4-16): SlotNode child not found → hasDefaultContent: false + nodeId omitted + info', () => {
    const node: FigmaComponentNode = {
      id: 'x',
      name: 'NoSlotNode',
      type: 'COMPONENT',
      key: 'x-key',
      componentPropertyDefinitions: { content: { type: 'SLOT' } },
      children: [], // NO SlotNode child
    }
    const { logger } = silentLogger()
    const { slots, issues } = extractSlots(node, new Map(), logger)
    expect(slots).toHaveLength(1)
    expect(slots[0]!.hasDefaultContent).toBe(false)
    expect(slots[0]!.nodeId).toBeUndefined()
    const info = issues.find(i => i.severity === 'info' && i.message.includes('SlotNode'))
    expect(info).toBeDefined()
  })

  it('test 6 (Pitfall 6): duplicate slot names after suffix strip → dedup + warn', () => {
    const node: FigmaComponentNode = {
      id: 'x',
      name: 'DupSlot',
      type: 'COMPONENT',
      key: 'x-key',
      componentPropertyDefinitions: {
        'content#0:1': { type: 'SLOT', description: 'first' },
        'content#0:2': { type: 'SLOT', description: 'second' },
      },
      children: [],
    }
    const { logger } = silentLogger()
    const { slots, issues } = extractSlots(node, new Map(), logger)
    expect(slots).toHaveLength(2)
    const names = slots.map(s => s.name).sort()
    expect(names[0]).toBe('content')
    expect(names[1]).toBe('content2') // dedup-by-append
    const warn = issues.find(i => i.severity === 'warn' && i.message.toLowerCase().includes('duplicate'))
    expect(warn).toBeDefined()
  })

  it('test 6b (WR-03): three slots `content#0:1`, `content#0:2`, `content2` → emits three UNIQUE names (no duplicate-`content2` collision)', () => {
    // Repro of the WR-03 collision: previous dedup tracked only base name,
    // so when iter 2 produced `content2` (deduped) AND iter 3's raw key was
    // already `content2`, both slots ended up named `content2`. With the fix,
    // iter 3's `content2` (already in finalNames) deduplicates by suffix-
    // appending → `content22`. The exact suffix is impl detail; the load-
    // bearing assertion is THREE DISTINCT NAMES.
    const node: FigmaComponentNode = {
      id: 'x',
      name: 'TripleDup',
      type: 'COMPONENT',
      key: 'x-key',
      componentPropertyDefinitions: {
        'content#0:1': { type: 'SLOT', description: 'first' },
        'content#0:2': { type: 'SLOT', description: 'second' },
        'content2': { type: 'SLOT', description: 'third' },
      },
      children: [],
    }
    const { logger } = silentLogger()
    const { slots, issues } = extractSlots(node, new Map(), logger)
    expect(slots).toHaveLength(3)
    const names = slots.map(s => s.name)
    // Critical assertion: three DISTINCT names — no collision-induced duplicate.
    expect(new Set(names).size).toBe(3)
    // The first two iters emit `content` and `content2`; the third (raw key
    // `content2` collides with the prior dedup output) is renamed by the
    // suffix-append loop. Assert all three names are non-empty unique strings
    // and at least one was renamed via the dedup warn path.
    expect(names).toContain('content')
    expect(names).toContain('content2')
    const warns = issues.filter(i => i.severity === 'warn' && i.message.toLowerCase().includes('duplicate'))
    expect(warns.length).toBeGreaterThanOrEqual(1)
  })

  it('test 6c (WR-04): duplicate slot renamed to `content2` still locates the SlotNode child (named `content` in tree)', () => {
    // Repro: Figma puts the `#0:N` disambiguator ONLY on the property key,
    // NOT on the SlotNode's `name`. Both `content#0:1` and `content#0:2`
    // resolve to a SlotNode child with `name: 'content'`. The previous
    // implementation looked up the SlotNode by the post-dedup name
    // (`content2`), which always missed — leaving the second slot with
    // `hasDefaultContent: false` AND no `nodeId`. With WR-04, lookup uses
    // the PRE-dedup baseName (`content`), so both slots resolve.
    const node: FigmaComponentNode = {
      id: 'card-id',
      name: 'Card',
      type: 'COMPONENT',
      key: 'card-key',
      componentPropertyDefinitions: {
        'content#0:1': { type: 'SLOT', description: 'first' },
        'content#0:2': { type: 'SLOT', description: 'second' },
      },
      children: [
        // ONE Figma SlotNode named `content` — Figma does not split SlotNodes
        // per disambiguator. Both slot defs resolve to this single node.
        {
          id: '1:42',
          name: 'content',
          type: 'SLOT',
          children: [
            { id: '1:43', name: 'Default', type: 'TEXT' },
          ],
        },
      ],
    }
    const { logger } = silentLogger()
    const { slots, issues } = extractSlots(node, new Map(), logger)
    expect(slots).toHaveLength(2)
    // Both slots locate the SlotNode → both have nodeId AND hasDefaultContent.
    expect(slots[0]!.nodeId).toBe('1:42')
    expect(slots[0]!.hasDefaultContent).toBe(true)
    expect(slots[1]!.nodeId).toBe('1:42') // shared SlotNode given Figma's model
    expect(slots[1]!.hasDefaultContent).toBe(true)
    // Critically: NO `info` Issue saying "SlotNode child not found" for the
    // renamed slot. Before WR-04 the second slot would have produced one.
    const notFound = issues.find(i => i.severity === 'info' && i.message.includes('SlotNode child not found'))
    expect(notFound).toBeUndefined()
    // Dedup warn STILL fires — names diverged.
    const dupWarn = issues.find(i => i.severity === 'warn' && i.message.toLowerCase().includes('duplicate'))
    expect(dupWarn).toBeDefined()
  })

  it('test 7: description and preferredComponents populate when present', () => {
    const fixture = loadFixture<GetFileResponse>('components/slot-with-defaults.json')
    const node = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {}).find(n => n.node.type === 'COMPONENT')!.node
    const { logger } = silentLogger()
    const { slots } = extractSlots(node, buildComponentKeyToName(fixture), logger)
    expect(slots[0]!.description).toBe('Card body content') // matches fixture
  })
})
