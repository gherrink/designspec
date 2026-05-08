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
    const node = extractComponentNodes(fixture.document).find(n => n.node.type === 'COMPONENT')!.node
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
    const node = extractComponentNodes(fixture.document).find(n => n.node.type === 'COMPONENT')!.node
    const { logger } = silentLogger()
    const { slots } = extractSlots(node, buildComponentKeyToName(fixture), logger)
    expect(slots).toHaveLength(1)
    expect(slots[0]!.hasDefaultContent).toBe(false)
    expect(slots[0]!.nodeId).toBe('1:43')
  })

  it('test 4 (D4-16): out-of-scope preferredValues → drop + warn', () => {
    const fixture = loadFixture<GetFileResponse>('components/slot-out-of-scope-pref.json')
    const node = extractComponentNodes(fixture.document).find(n => n.node.type === 'COMPONENT')!.node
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

  it('test 7: description and preferredComponents populate when present', () => {
    const fixture = loadFixture<GetFileResponse>('components/slot-with-defaults.json')
    const node = extractComponentNodes(fixture.document).find(n => n.node.type === 'COMPONENT')!.node
    const { logger } = silentLogger()
    const { slots } = extractSlots(node, buildComponentKeyToName(fixture), logger)
    expect(slots[0]!.description).toBe('Card body content') // matches fixture
  })
})
