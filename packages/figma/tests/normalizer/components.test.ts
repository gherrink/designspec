import type { TokenReference } from '@designspec/core'
import type { FigmaComponentNode, GetFileResponse } from '../../src/client/types.ts'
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

/**
 * D8.3-05 — COMPONENT_SET prop pull-through.
 *
 * In Figma, a variant child COMPONENT carries `componentPropertyDefinitions`
 * ONLY for VARIANT props (the axis values). The non-VARIANT defs
 * (TEXT / BOOLEAN / INSTANCE_SWAP) live exclusively on the parent
 * COMPONENT_SET. Without pull-through, button.mdx's Props table is empty.
 *
 * Plan 08.3-02 Task 2 adds `parentSetNode: FigmaComponentNode | undefined`
 * as the 3rd argument to `normalizeComponent` (after `parentSetKey`). When
 * present, its `componentPropertyDefinitions` is merged with the child's
 * and threaded into `extractProps`. `extractProps` already skips VARIANT
 * entries (props.ts:28-29) so duplicate VARIANT defs collapse silently.
 *
 * The tests below pass the new 4th arg via `@ts-expect-error` suppression
 * because Task 1 lands BEFORE Task 2 — the signature change comes in
 * Task 2 and the suppressions are removed there. The runtime call still
 * receives the new arg (the function silently discards extra args on the
 * pre-implementation code, but reads the (now-shifted) componentKeyToName
 * from the wrong slot, producing the expected RED failure).
 */
describe('normalizeComponent — D8.3-05 COMPONENT_SET prop pull-through', () => {
  it('d8.3-05-A: variant child receives parent-set non-VARIANT props (label, icon-leading boolean, icon-leading-instance INSTANCE_SWAP)', () => {
    // Parent COMPONENT_SET: cpd carries VARIANT (axis) AND non-VARIANT defs.
    const parentSetNode = {
      id: '37:74',
      key: 'set-button-hash',
      name: 'Button',
      type: 'COMPONENT_SET',
      componentPropertyDefinitions: {
        'label#39:0': { type: 'TEXT', defaultValue: 'Button Label' },
        'icon-leading#39:37': { type: 'BOOLEAN', defaultValue: false },
        'icon-leading-instance#39:111': {
          type: 'INSTANCE_SWAP',
          defaultValue: '38:4',
          preferredValues: [{ type: 'COMPONENT', key: '38:4' }],
        },
        'variant': {
          type: 'VARIANT',
          defaultValue: 'primary',
          variantOptions: ['primary', 'secondary'],
        },
      },
      children: [],
    } as unknown as FigmaComponentNode
    // Child variant COMPONENT: cpd carries ONLY the VARIANT (mirrors real REST shape).
    const childNode = {
      id: '37:2',
      key: 'cmp-button-primary-hash',
      name: 'variant=primary',
      type: 'COMPONENT',
      componentPropertyDefinitions: {
        variant: {
          type: 'VARIANT',
          defaultValue: 'primary',
          variantOptions: ['primary', 'secondary'],
        },
      },
      componentSetId: '37:74',
      children: [],
    } as unknown as FigmaComponentNode
    // Seed componentKeyToName so INSTANCE_SWAP `preferredValues` resolve.
    const componentKeyToName = new Map<string, string>([
      ['38:4', 'icon/chevron-right'],
    ])
    const { logger } = silentLogger()
    const { component } = normalizeComponent(
      childNode,
      parentSetNode.key,
      parentSetNode,
      componentKeyToName,
      new Map(),
      { [childNode.key]: { key: childNode.key, name: childNode.name, description: '' } },
      // @ts-expect-error - parentSetNode param lands in Task 2 (D8.3-05); this 7th arg surplus is intentional RED-phase noise
      logger,
    )
    // The 5 missing rows from button.mdx's Props table — present after pull-through.
    // Suffix preserved per RESEARCH Q2 — only schematic attrs strip; props table preserves.
    const propNames = component.props.map(p => p.name)
    expect(propNames).toContain('label#39:0')
    expect(propNames).toContain('icon-leading#39:37')
    expect(propNames).toContain('icon-leading-instance#39:111')
    // VARIANT entry must NOT appear (extractProps skips VARIANT).
    expect(propNames).not.toContain('variant')
    // Spot-check shapes:
    const labelProp = component.props.find(p => p.name === 'label#39:0')
    expect(labelProp?.kind).toBe('text')
    expect((labelProp as { default?: string }).default).toBe('Button Label')
    const iconBoolProp = component.props.find(p => p.name === 'icon-leading#39:37')
    expect(iconBoolProp?.kind).toBe('boolean')
    const instSwapProp = component.props.find(p => p.name === 'icon-leading-instance#39:111')
    expect(instSwapProp?.kind).toBe('instanceSwap')
    expect((instSwapProp as { allowedComponents: string[] }).allowedComponents).toContain('icon/chevron-right')
  })

  it('d8.3-05-B: standalone component (no parent-set) — parentSetNode=undefined collapses cleanly to child\'s own defs', () => {
    const node = {
      id: '180:1',
      key: 'cmp-headline-hash',
      name: 'Headline',
      type: 'COMPONENT',
      componentPropertyDefinitions: {
        'title#180:1': { type: 'TEXT', defaultValue: 'Headline' },
      },
      children: [],
    } as unknown as FigmaComponentNode
    const { logger } = silentLogger()
    const { component } = normalizeComponent(
      node,
      undefined,
      undefined,
      new Map(),
      new Map(),
      { [node.key]: { key: node.key, name: node.name, description: '' } },
      // @ts-expect-error - parentSetNode param lands in Task 2 (D8.3-05); this 7th arg surplus is intentional RED-phase noise
      logger,
    )
    expect(component.props).toHaveLength(1)
    expect(component.props[0]!.name).toBe('title#180:1')
    expect(component.props[0]!.kind).toBe('text')
    expect((component.props[0] as { default?: string }).default).toBe('Headline')
  })

  it('d8.3-05-C: component with NO componentPropertyDefinitions and no parent-set → props is [] (not undefined, no throw)', () => {
    const node = {
      id: '999:1',
      key: 'cmp-empty-hash',
      name: 'Empty',
      type: 'COMPONENT',
      // No componentPropertyDefinitions at all.
      children: [],
    } as unknown as FigmaComponentNode
    const { logger } = silentLogger()
    const { component, issues } = normalizeComponent(
      node,
      undefined,
      undefined,
      new Map(),
      new Map(),
      { [node.key]: { key: node.key, name: node.name, description: '' } },
      // @ts-expect-error - parentSetNode param lands in Task 2 (D8.3-05); this 7th arg surplus is intentional RED-phase noise
      logger,
    )
    expect(Array.isArray(component.props)).toBe(true)
    expect(component.props).toEqual([])
    // No prop-related Issue should fire for empty defs.
    expect(issues.filter(i => i.message.includes('prop'))).toHaveLength(0)
  })
})
