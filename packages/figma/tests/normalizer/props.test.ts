import type { Issue } from '@designspec/core'
import type { FigmaComponentNode, GetFileResponse } from '../../src/client/types.ts'
import { describe, expect, it } from 'vitest'
import { buildComponentKeyToName, extractComponentNodes } from '../../src/extractor/components.js'
import { extractProps } from '../../src/normalizer/props.js'
import { loadFixture } from '../helpers/loadFixture.js'

describe('extractProps (D4-09 step 5)', () => {
  it('test 1: BOOLEAN → Prop { kind: "boolean", default }', () => {
    const fixture = loadFixture<GetFileResponse>('components/boolean-prop.json')
    const node = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {}).find(n => n.node.type === 'COMPONENT')!.node
    const issues: Omit<Issue, 'source'>[] = []
    const props = extractProps(node, buildComponentKeyToName(fixture), issues)
    const bool = props.find(p => p.kind === 'boolean')
    expect(bool).toBeDefined()
    expect(bool!.name).toBe('isDisabled')
    expect((bool as { default: boolean }).default).toBe(false)
  })

  it('test 2: TEXT → Prop { kind: "text", default? }', () => {
    const fixture = loadFixture<GetFileResponse>('components/text-prop.json')
    const node = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {}).find(n => n.node.type === 'COMPONENT')!.node
    const issues: Omit<Issue, 'source'>[] = []
    const props = extractProps(node, buildComponentKeyToName(fixture), issues)
    const text = props.find(p => p.kind === 'text')
    expect(text).toBeDefined()
    expect(text!.name).toBe('label')
    expect((text as { default?: string }).default).toBe('Click me')
  })

  it('test 3: INSTANCE_SWAP → resolves preferredValues to Component.name via lookup', () => {
    const fixture = loadFixture<GetFileResponse>('components/instance-swap-prop.json')
    const node = extractComponentNodes(fixture.document, fixture.components ?? {}, fixture.componentSets ?? {}).find(n => n.node.type === 'COMPONENT')!.node
    const issues: Omit<Issue, 'source'>[] = []
    const props = extractProps(node, buildComponentKeyToName(fixture), issues)
    const swap = props.find(p => p.kind === 'instanceSwap')
    expect(swap).toBeDefined()
    expect(swap!.name).toBe('icon')
    expect((swap as { allowedComponents: string[] }).allowedComponents).toContain('IconStar')
  })

  it('test 4: VARIANT type → SKIPPED (D4-09 step 6 — feeds VariantMatrix only)', () => {
    const node: FigmaComponentNode = {
      id: 'x',
      name: 'X',
      type: 'COMPONENT',
      key: 'x-key',
      componentPropertyDefinitions: {
        Tone: { type: 'VARIANT', defaultValue: 'Primary', variantOptions: ['Primary', 'Secondary'] },
        size: { type: 'BOOLEAN', defaultValue: true },
      },
    }
    const issues: Omit<Issue, 'source'>[] = []
    const props = extractProps(node, new Map(), issues)
    expect(props).toHaveLength(1) // VARIANT skipped
    expect(props[0]!.kind).toBe('boolean')
  })

  it('test 5: SLOT type → SKIPPED by extractProps (extractSlots handles it)', () => {
    const node: FigmaComponentNode = {
      id: 'x',
      name: 'X',
      type: 'COMPONENT',
      key: 'x-key',
      componentPropertyDefinitions: {
        content: { type: 'SLOT' },
        label: { type: 'TEXT', defaultValue: 'hi' },
      },
    }
    const issues: Omit<Issue, 'source'>[] = []
    const props = extractProps(node, new Map(), issues)
    expect(props).toHaveLength(1)
    expect(props[0]!.kind).toBe('text')
  })

  it('test 6: INSTANCE_SWAP with out-of-scope preferredValue → drops + warn', () => {
    const node: FigmaComponentNode = {
      id: 'x',
      name: 'X',
      type: 'COMPONENT',
      key: 'x-key',
      componentPropertyDefinitions: {
        icon: { type: 'INSTANCE_SWAP', defaultValue: 'k1', preferredValues: [{ type: 'COMPONENT', key: 'missing-key' }] },
      },
    }
    const issues: Omit<Issue, 'source'>[] = []
    const props = extractProps(node, new Map(), issues)
    const swap = props.find(p => p.kind === 'instanceSwap')!
    expect((swap as { allowedComponents: string[] }).allowedComponents).toEqual([])
    const warn = issues.find(i => i.severity === 'warn' && i.message.includes('out-of-scope'))
    expect(warn).toBeDefined()
  })
})
