import type { TokenReference } from '@designspec/core'
import type { GetFileResponse } from '../../src/client/types.ts'
import { describe, expect, it } from 'vitest'
import { buildComponentKeyToName, extractComponentNodes } from '../../src/extractor/components.js'
import { normalizeComponent } from '../../src/normalizer/components.js'
import { loadFixture } from '../helpers/loadFixture.js'
import { silentLogger } from '../helpers/silentLogger.js'

describe('normalizeComponent (D4-09 step 5 composition)', () => {
  it('test 1: produces Component with id=key, source populated, variants=null, notes=[]', () => {
    const fixture = loadFixture<GetFileResponse>('components/traversal.json')
    const extracted = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {})
    const cardEntry = extracted.find(e => e.node.type === 'COMPONENT')!
    const { logger } = silentLogger()
    const { component } = normalizeComponent(
      cardEntry.node,
      cardEntry.parentSetKey,
      buildComponentKeyToName(fixture),
      new Map(),
      fixture.components,
      logger,
    )
    expect(component.id).toBe(cardEntry.node.key)
    expect(component.id.startsWith('VariableID:')).toBe(false)
    expect(component.source.figmaKey).toBe(cardEntry.node.key)
    expect(component.source.figmaName).toBe(cardEntry.node.name)
    expect(component.source.nodeId).toBe(cardEntry.node.id)
    expect(component.variants).toBe(null)
    expect(component.notes).toEqual([])
    // Phase 08.2 Plan 02 (D-01 / D-06): Component.tree is REQUIRED. The
    // walker always returns a single root; for COMPONENT inputs the root
    // is always an ElementNode (TEXT/INSTANCE/SLOT roots are unusual and
    // would still be the verbatim returned shape).
    expect(component.tree).toBeDefined()
    expect(component.tree.kind).toBe('element')
  })

  it('test 2: name normalized via normalizeComponentName (strips trailing =…)', () => {
    const fixture = loadFixture<GetFileResponse>('components/traversal.json')
    const node = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {}).find(n => n.node.type === 'COMPONENT')!.node
    // Mutate a copy: simulate a variant-child-style name
    const mutated = { ...node, name: 'Card=Primary' } as typeof node
    const { logger } = silentLogger()
    const { component } = normalizeComponent(
      mutated,
      undefined,
      buildComponentKeyToName(fixture),
      new Map(),
      fixture.components,
      logger,
    )
    expect(component.name).toBe('Card') // '=Primary' stripped
    expect(component.source.figmaName).toBe('Card=Primary') // figmaName preserved verbatim
  })

  it('test 3: description read VERBATIM from response.components metadata', () => {
    const fixture = loadFixture<GetFileResponse>('components/traversal.json')
    const node = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {}).find(n => n.node.type === 'COMPONENT')!.node
    const { logger } = silentLogger()
    const { component } = normalizeComponent(
      node,
      undefined,
      buildComponentKeyToName(fixture),
      new Map(),
      fixture.components,
      logger,
    )
    expect(component.description).toBe('A card component') // matches fixture
  })

  it('test 4: empty description omitted via conditional spread (no `description: ""`)', () => {
    const fixture = loadFixture<GetFileResponse>('components/boolean-prop.json')
    const node = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {}).find(n => n.node.type === 'COMPONENT')!.node
    // Force the metadata description to empty string
    const metaWithEmpty = { ...fixture.components }
    for (const key of Object.keys(metaWithEmpty)) {
      metaWithEmpty[key] = { ...metaWithEmpty[key]!, description: '' }
    }
    const { logger } = silentLogger()
    const { component } = normalizeComponent(
      node,
      undefined,
      buildComponentKeyToName(fixture),
      new Map(),
      metaWithEmpty,
      logger,
    )
    expect('description' in component).toBe(false) // conditional-spread omits empty
  })

  it('test 5: composes props + slots + tokensUsed', () => {
    const fixture = loadFixture<GetFileResponse>('components/slot-with-defaults.json')
    const node = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {}).find(n => n.node.type === 'COMPONENT')!.node
    const { logger } = silentLogger()
    const { component } = normalizeComponent(
      node,
      undefined,
      buildComponentKeyToName(fixture),
      new Map(),
      fixture.components,
      logger,
    )
    expect(component.slots.length).toBeGreaterThanOrEqual(1)
    expect(component.slots[0]!.name).toBe('content')
    expect(component.props).toBeInstanceOf(Array)
    expect(component.tokensUsed).toBeInstanceOf(Array)
  })

  it('test 6: token refs resolved via idLookup', () => {
    const fixture = loadFixture<GetFileResponse>('components/bound-color.json')
    const node = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {}).find(n => n.node.type === 'COMPONENT')!.node
    const idLookup = new Map<string, string>([['VariableID:1:1', 'color.brand.primary']])
    const { logger } = silentLogger()
    const { component } = normalizeComponent(
      node,
      undefined,
      buildComponentKeyToName(fixture),
      idLookup,
      fixture.components,
      logger,
    )
    expect(component.tokensUsed.length).toBeGreaterThanOrEqual(1)
    const bg = component.tokensUsed.find((r: TokenReference) => r.property === 'background')
    expect(bg).toBeDefined()
    expect(bg!.tokenName).toBe('color.brand.primary')
  })
})
