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

  // -------------------------------------------------------------------------
  // D8.4-08 — INSTANCE_SWAP `defaultValue` projection (Phase 08.4 Plan 03)
  //
  // `extractProps` now resolves `def.defaultValue` (a Figma node-id string
  // like "38:4") through the same `componentKeyToName` Map already used for
  // `preferredValues` resolution, and conditionally-spreads `default:` onto
  // the produced Prop record (Pattern S5). On unresolved key / missing /
  // non-string defaultValue: `default:` is OMITTED (mirrors the TEXT branch
  // behaviour). NO new Issue category — the existing `preferredValues` warn
  // covers same-component misses (D8.4-08 explicit).
  // -------------------------------------------------------------------------

  it('d8.4-08: INSTANCE_SWAP with string defaultValue resolves via componentKeyToName', () => {
    const node: FigmaComponentNode = {
      id: 'x',
      name: 'X',
      type: 'COMPONENT',
      key: 'x-key',
      componentPropertyDefinitions: {
        'icon-leading-instance#39:111': {
          type: 'INSTANCE_SWAP',
          defaultValue: '38:4',
          preferredValues: [],
        },
      },
    }
    const issues: Omit<Issue, 'source'>[] = []
    const props = extractProps(node, new Map([['38:4', 'icon/chevron-right']]), issues)
    expect(props).toHaveLength(1)
    expect((props[0] as { default?: string }).default).toBe('icon/chevron-right')
  })

  it('d8.4-08: INSTANCE_SWAP with unresolvable defaultValue omits default (no Issue from this branch)', () => {
    const node: FigmaComponentNode = {
      id: 'x',
      name: 'X',
      type: 'COMPONENT',
      key: 'x-key',
      componentPropertyDefinitions: {
        'icon-leading-instance#39:111': {
          type: 'INSTANCE_SWAP',
          defaultValue: 'missing',
          preferredValues: [],
        },
      },
    }
    const issues: Omit<Issue, 'source'>[] = []
    const props = extractProps(node, new Map(), issues)
    expect(props).toHaveLength(1)
    expect('default' in (props[0] as object)).toBe(false)
    // NO new Issue containing "default" — D8.4-08 explicit (preferredValues
    // warn does not fire here either because preferredValues is empty).
    expect(issues.some(i => /default/.test(i.message))).toBe(false)
  })

  it('d8.4-08: INSTANCE_SWAP with missing defaultValue omits default', () => {
    const node: FigmaComponentNode = {
      id: 'x',
      name: 'X',
      type: 'COMPONENT',
      key: 'x-key',
      componentPropertyDefinitions: {
        'icon-leading-instance#39:111': {
          type: 'INSTANCE_SWAP',
          preferredValues: [],
        },
      },
    }
    const issues: Omit<Issue, 'source'>[] = []
    const props = extractProps(node, new Map(), issues)
    expect(props).toHaveLength(1)
    expect('default' in (props[0] as object)).toBe(false)
  })

  it('d8.4-08: INSTANCE_SWAP with non-string defaultValue (e.g. number) omits default', () => {
    const node: FigmaComponentNode = {
      id: 'x',
      name: 'X',
      type: 'COMPONENT',
      key: 'x-key',
      componentPropertyDefinitions: {
        'icon-leading-instance#39:111': {
          type: 'INSTANCE_SWAP',
          defaultValue: 42,
          preferredValues: [],
        },
      },
    }
    const issues: Omit<Issue, 'source'>[] = []
    const props = extractProps(node, new Map(), issues)
    expect(props).toHaveLength(1)
    expect('default' in (props[0] as object)).toBe(false)
  })
})
