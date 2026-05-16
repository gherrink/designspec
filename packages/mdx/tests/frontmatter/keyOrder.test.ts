import type { Pair } from 'yaml'
import { describe, expect, it } from 'vitest'
import { Scalar, stringify } from 'yaml'
import { keyOrderComparator } from '../../src/frontmatter/keyOrder.js'

// Helper to build a fake Pair with a scalar key.
const pair = (key: string): Pair => ({ key: new Scalar(key), value: new Scalar(null) } as Pair)

describe('keyOrderComparator (D5-05)', () => {
  it('test 1 — top level: designspec < component', () => {
    expect(keyOrderComparator(pair('designspec'), pair('component'))).toBeLessThan(0)
    expect(keyOrderComparator(pair('component'), pair('designspec'))).toBeGreaterThan(0)
  })
  it('test 2 — within designspec: schemaVersion < source', () => {
    expect(keyOrderComparator(pair('schemaVersion'), pair('source'))).toBeLessThan(0)
  })
  it('test 3 — within component: name < variants < props < slots < tokensUsed', () => {
    const order = ['name', 'variants', 'props', 'slots', 'tokensUsed']
    for (let i = 0; i < order.length - 1; i++) {
      expect(keyOrderComparator(pair(order[i]!), pair(order[i + 1]!))).toBeLessThan(0)
    }
  })
  it('test 4 — alphabetical fallback for unknown keys', () => {
    expect(keyOrderComparator(pair('apple'), pair('zebra'))).toBeLessThan(0)
    expect(keyOrderComparator(pair('zebra'), pair('apple'))).toBeGreaterThan(0)
    expect(keyOrderComparator(pair('apple'), pair('apple'))).toBe(0)
  })
  it('test 5 — known key sorts before unknown key (any nesting)', () => {
    // 'name' is in COMPONENT_ORDER; 'zebra' is not.
    expect(keyOrderComparator(pair('name'), pair('zebra'))).toBeLessThan(0)
  })
  it('test 6 — accepts plain-string Pair key (defensive Pitfall 1)', () => {
    const plainPair = (k: string): Pair => ({ key: k, value: null } as unknown as Pair)
    expect(keyOrderComparator(plainPair('designspec'), plainPair('component'))).toBeLessThan(0)
  })
  it('test 7 — integration: yaml.stringify emits four-group order', () => {
    const yaml = stringify({
      designspec: { schemaVersion: 1, source: { fileId: 'x', fileVersion: 'y' } },
      component: { tokensUsed: [], slots: [], props: [], variants: null, name: 'Btn' },
    }, { sortMapEntries: keyOrderComparator, directives: false })
    // designspec: appears before component:
    expect(yaml.indexOf('designspec:')).toBeLessThan(yaml.indexOf('component:'))
    // Within component: name, variants, props, slots, tokensUsed in order
    const i = (s: string) => yaml.indexOf(s)
    expect(i('  name:')).toBeLessThan(i('  variants:'))
    expect(i('  variants:')).toBeLessThan(i('  props:'))
    expect(i('  props:')).toBeLessThan(i('  slots:'))
    expect(i('  slots:')).toBeLessThan(i('  tokensUsed:'))
  })
})

describe('phase 8 key-order extensions (D8-07, D8-09)', () => {
  it('test 1 — COMPONENT_ORDER: composition ranks AFTER tokensUsed (D8-07)', () => {
    // Direct comparator check
    expect(keyOrderComparator(pair('tokensUsed'), pair('composition'))).toBeLessThan(0)
    expect(keyOrderComparator(pair('composition'), pair('tokensUsed'))).toBeGreaterThan(0)
    // composition should also rank AFTER every other component key
    for (const earlier of ['name', 'variants', 'props', 'slots', 'tokensUsed']) {
      expect(keyOrderComparator(pair(earlier), pair('composition'))).toBeLessThan(0)
    }
  })
  it('test 2 — integration: yaml.stringify emits composition after tokensUsed', () => {
    const yaml = stringify({
      designspec: { schemaVersion: 1, source: { fileId: 'x', fileVersion: 'y' } },
      component: {
        composition: ['Foo'],
        tokensUsed: [{ property: 'background', tokenName: 'color.brand.primary' }],
        slots: [],
        props: [],
        variants: null,
        name: 'Btn',
      },
    }, { sortMapEntries: keyOrderComparator, directives: false })
    const i = (s: string) => yaml.indexOf(s)
    expect(i('  tokensUsed:')).toBeLessThan(i('  composition:'))
  })
  it('test 3 — SLOT_FIELD_ORDER: preferredComponents ranks BEFORE description (D8-09)', () => {
    // D8-09 new order: name → preferredComponents → hasDefaultContent → description
    expect(keyOrderComparator(pair('preferredComponents'), pair('description'))).toBeLessThan(0)
    expect(keyOrderComparator(pair('hasDefaultContent'), pair('description'))).toBeLessThan(0)
    expect(keyOrderComparator(pair('name'), pair('preferredComponents'))).toBeLessThan(0)
    expect(keyOrderComparator(pair('preferredComponents'), pair('hasDefaultContent'))).toBeLessThan(0)
  })
  it('test 4 — integration: yaml.stringify emits slot fields in new order (D8-09)', () => {
    // Slot field order must be name → preferredComponents → hasDefaultContent → description
    const yaml = stringify({
      description: 'desc',
      hasDefaultContent: true,
      preferredComponents: ['Icon'],
      name: 'content',
    }, { sortMapEntries: keyOrderComparator, directives: false })
    const i = (s: string) => yaml.indexOf(s)
    expect(i('name:')).toBeLessThan(i('preferredComponents:'))
    expect(i('preferredComponents:')).toBeLessThan(i('hasDefaultContent:'))
    expect(i('hasDefaultContent:')).toBeLessThan(i('description:'))
  })
  it('test 5 — VARIANT_FIELD_ORDER: default ranks AFTER values (D8-09)', () => {
    expect(keyOrderComparator(pair('values'), pair('default'))).toBeLessThan(0)
    expect(keyOrderComparator(pair('name'), pair('default'))).toBeLessThan(0)
    expect(keyOrderComparator(pair('default'), pair('values'))).toBeGreaterThan(0)
  })
  it('test 6 — integration: yaml.stringify emits variant axis fields name → values → default', () => {
    const yaml = stringify({
      default: 'primary',
      values: ['primary', 'secondary'],
      name: 'tone',
    }, { sortMapEntries: keyOrderComparator, directives: false })
    const i = (s: string) => yaml.indexOf(s)
    expect(i('name:')).toBeLessThan(i('values:'))
    expect(i('values:')).toBeLessThan(i('default:'))
  })
})

describe('phase 08.5 key-order extensions (D8.5-10)', () => {
  it('test 1 — DESIGNSPEC_ORDER: generator ranks between schemaVersion and source (D8.5-10)', () => {
    // schemaVersion (rank 0) < generator (rank 1) < source (rank 2)
    expect(keyOrderComparator(pair('schemaVersion'), pair('generator'))).toBeLessThan(0)
    expect(keyOrderComparator(pair('generator'), pair('source'))).toBeLessThan(0)
    expect(keyOrderComparator(pair('schemaVersion'), pair('source'))).toBeLessThan(0)
    // Symmetry / inverse direction
    expect(keyOrderComparator(pair('generator'), pair('schemaVersion'))).toBeGreaterThan(0)
    expect(keyOrderComparator(pair('source'), pair('generator'))).toBeGreaterThan(0)
  })
  it('test 2 — integration: yaml.stringify emits generator between schemaVersion and source', () => {
    const yaml = stringify({
      designspec: {
        source: { fileId: 'x', fileVersion: 'y' },
        generator: 'designspec@0.3.0',
        schemaVersion: 1,
      },
    }, { sortMapEntries: keyOrderComparator, directives: false })
    const i = (s: string) => yaml.indexOf(s)
    expect(i('schemaVersion:')).toBeLessThan(i('generator:'))
    expect(i('generator:')).toBeLessThan(i('source:'))
  })
})
