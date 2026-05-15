import type {
  ElementNode,
  InstanceNode,
  SlotNode,
  TextNode,
  TreeNode,
} from '@designspec/core'
import type { SerializableComponent, SerializableSlot } from '../../src/frontmatter/stripForEmit.js'
import { describe, expect, it } from 'vitest'
import { renderSchematic } from '../../src/body/schematic.js'

/**
 * Phase 08.2 / Plan 04 (D-22..D-30, D-33, D-39, D-45) — tree-walker rewrite.
 *
 * REWRITES the previous flat-XML coverage (D8-20..D8-26) which is superseded
 * by ADR-0010 § Schematic. The walker now emits depth-indented self-closing /
 * open-close tags from `component.tree`; attribute order is fixed (D-24);
 * text-content uses child-placeholder syntax with the D-26 escape order.
 *
 * Helpers below intentionally produce the smallest valid `TreeNode` shape per
 * test — synthetic trees, not the worked-example fixtures (those land in
 * Plan 05 as fixture pairs).
 */

function makeComponent(overrides: Partial<SerializableComponent> = {}): SerializableComponent {
  return {
    id: 'c1',
    name: 'Button',
    source: { figmaKey: 'k', figmaName: 'Button', nodeId: '1:2' },
    props: [],
    slots: [],
    tokensUsed: [],
    variants: null,
    notes: [],
    // D-01 / D-32 — `composition` is REMOVED from SerializableComponent; tree
    // becomes the structural source of truth. Default to atomic root for the
    // factory; individual tests override `tree` for their scenario.
    tree: {
      kind: 'element',
      id: '1:1',
      name: 'Button',
      children: [],
    } satisfies ElementNode,
    ...overrides,
  }
}

function makeSlot(overrides: Partial<SerializableSlot> = {}): SerializableSlot {
  return {
    name: 'content',
    preferredComponents: [],
    hasDefaultContent: false,
    ...overrides,
  }
}

/** Minimal ElementNode constructor for nested-shape tests. */
function elem(
  name: string,
  children: TreeNode[] = [],
  extras: Partial<Omit<ElementNode, 'kind' | 'name' | 'children'>> = {},
): ElementNode {
  return { kind: 'element', id: extras.id ?? `e:${name}`, name, children, ...extras }
}

/** Minimal TextNode constructor. */
function text(extras: Partial<Omit<TextNode, 'kind'>> = {}): TextNode {
  return { kind: 'text', id: extras.id ?? 't:1', name: extras.name ?? 'Label', ...extras }
}

/** Minimal InstanceNode constructor. */
function inst(
  componentName: string,
  extras: Partial<Omit<InstanceNode, 'kind' | 'componentName'>> = {},
): InstanceNode {
  return {
    kind: 'instance',
    id: extras.id ?? `i:${componentName}`,
    name: extras.name ?? componentName,
    componentName,
    ...extras,
  }
}

/** Minimal SlotNode constructor. */
function slotNode(slotName: string, extras: Partial<Omit<SlotNode, 'kind' | 'slotName'>> = {}): SlotNode {
  return {
    kind: 'slot',
    id: extras.id ?? `s:${slotName}`,
    name: extras.name ?? slotName,
    slotName,
    ...extras,
  }
}

describe('renderSchematic — tree walker (D-22..D-30, D-33, D-45)', () => {
  // ──────────────────────────────────────────────────────────────────────
  // D-22 + D-23 + D-30 — atomic root, indent, trailing newline
  // ──────────────────────────────────────────────────────────────────────

  it('test 1 (D-22 + D-23 + D-30): atomic root ElementNode with no children renders as `<Avatar />\\n`', () => {
    const { xml, issues } = renderSchematic(
      makeComponent({
        name: 'Avatar',
        tree: elem('Avatar', []),
      }),
    )
    expect(xml).toBe('<Avatar />\n')
    expect(issues).toEqual([])
  })

  it('test 2 (D-23 indent): nested ElementNode renders with `2 * depth` spaces; closing tag aligned to opener', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Outer',
        tree: elem('Outer', [elem('Inner', [])]),
      }),
    )
    expect(xml).toBe('<Outer>\n  <Inner />\n</Outer>\n')
  })

  // ──────────────────────────────────────────────────────────────────────
  // D-24 — attribute order: layout → tokens → prop-bound → forwards
  // ──────────────────────────────────────────────────────────────────────

  it('test 3 (D-24 attribute order): layout → tokens → prop-bound → forwards on a single ElementNode root', () => {
    // Root carries: style.flow + style.padding (composite, equal sides) +
    // tokens (alpha by property) — all on the root atomic tag.
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Card',
        tree: elem('Card', [], {
          style: {
            flow: 'column',
            padding: { top: { token: 'lg' }, right: { token: 'lg' }, bottom: { token: 'lg' }, left: { token: 'lg' } },
          },
          tokens: [
            { property: 'background', tokenName: 'background.section.dark' },
            { property: 'color', tokenName: 'text.inverse' },
          ],
        }),
      }),
    )
    // Single regex enforcing the canonical order:
    //   layout (flow, padding) → tokens alpha (background before color) → ...
    expect(xml).toMatch(
      /<Card flow="column" padding="lg" background="background\.section\.dark" color="text\.inverse" \/>/,
    )
  })

  // ──────────────────────────────────────────────────────────────────────
  // D-25 — TextNode rendering (bound / literal / empty)
  // ──────────────────────────────────────────────────────────────────────

  it('test 4 (D-25 text node — bound prop): TextNode with boundProp renders `<Text>{title}</Text>`', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Heading',
        tree: elem('Heading', [text({ boundProp: 'title' })]),
      }),
    )
    expect(xml).toContain('  <Text>{title}</Text>')
  })

  it('test 5 (D-25 text node — literal content): TextNode with content renders `<Text>Hello world</Text>`', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Heading',
        tree: elem('Heading', [text({ content: 'Hello world' })]),
      }),
    )
    expect(xml).toContain('  <Text>Hello world</Text>')
  })

  it('test 6 (D-25 text node — empty): TextNode without content/boundProp renders `<Text></Text>`', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Heading',
        tree: elem('Heading', [text({})]),
      }),
    )
    expect(xml).toContain('  <Text></Text>')
  })

  // ──────────────────────────────────────────────────────────────────────
  // D-26 — text-content escape order (& FIRST → < → > → { → })
  // ──────────────────────────────────────────────────────────────────────

  it('test 7 (D-26 escape order): `Hello & <world>` → `Hello &amp; &lt;world&gt;` — ampersand FIRST', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Heading',
        tree: elem('Heading', [text({ content: 'Hello & <world>' })]),
      }),
    )
    expect(xml).toContain('  <Text>Hello &amp; &lt;world&gt;</Text>')
    // Defensive: the ampersand-first ordering means we never see &amp;amp;.
    expect(xml).not.toContain('&amp;amp;')
  })

  it('test 8 (D-26 escape `{` / `}`): `{x}` → `&#123;x&#125;` (avoid prop-binding ambiguity per D10-03)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Heading',
        tree: elem('Heading', [text({ content: '{x}' })]),
      }),
    )
    expect(xml).toContain('  <Text>&#123;x&#125;</Text>')
  })

  it('test 9 (D-26 pipe NOT escaped in text content): `a|b` renders verbatim', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Heading',
        tree: elem('Heading', [text({ content: 'a|b' })]),
      }),
    )
    expect(xml).toContain('  <Text>a|b</Text>')
  })

  it('test 10 (D-26 multi-line collapse): `Hello\\n  world` → `Hello world` (single-spaced, trimmed)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Heading',
        tree: elem('Heading', [text({ content: 'Hello\n  world' })]),
      }),
    )
    expect(xml).toContain('  <Text>Hello world</Text>')
  })

  // ──────────────────────────────────────────────────────────────────────
  // D-27 — SlotNode renders via the existing `<Slot ... />` form
  // ──────────────────────────────────────────────────────────────────────

  it('test 11 (D-27 slot): SlotNode renders `<Slot name="..." preferred="X|Y" default />`', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Card',
        slots: [makeSlot({
          name: 'content',
          preferredComponents: ['IconStar', 'IconArrow'],
          hasDefaultContent: true,
        })],
        tree: elem('Card', [slotNode('content')]),
      }),
    )
    expect(xml).toContain('  <Slot name="content" preferred="IconStar|IconArrow" default />')
  })

  // ──────────────────────────────────────────────────────────────────────
  // D-28 — element-name collision: second occurrence suffixed -2; info Issue
  // ──────────────────────────────────────────────────────────────────────

  it('test 12 (D-28 collision): two siblings normalizing to the same tag → second suffixed `-2`; info Issue emitted', () => {
    const { xml, issues } = renderSchematic(
      makeComponent({
        name: 'Outer',
        tree: elem('Outer', [
          elem('Card', []),
          elem('Card', []), // collision with sibling above
        ]),
      }),
    )
    // First sibling keeps the bare name; second is suffixed.
    expect(xml).toContain('  <Card />')
    expect(xml).toContain('  <Card-2 />')
    // info-tagged Issue surfaced (caller stamps source: 'emitter' per D-50).
    const collisionIssues = issues.filter(i => i.severity === 'info' && /collision/i.test(i.message))
    expect(collisionIssues.length).toBeGreaterThanOrEqual(1)
  })

  // ──────────────────────────────────────────────────────────────────────
  // D-29 — Region fallback for unnamed survivors
  // ──────────────────────────────────────────────────────────────────────

  it('test 13 (D-29 Region fallback): ElementNode whose name matches AUTO_NAME_RE renders as `<Region />`', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Outer',
        tree: elem('Outer', [elem('Frame 12', [])]),
      }),
    )
    expect(xml).toContain('  <Region />')
    expect(xml).not.toContain('Frame 12')
  })

  // ──────────────────────────────────────────────────────────────────────
  // D-30 — atomic component preserved: single self-closing root tag
  // ──────────────────────────────────────────────────────────────────────

  it('test 14 (D-30 atomic): atomic root with no children renders single self-closing tag with attrs', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Avatar',
        tree: elem('Avatar', [], {
          tokens: [
            { property: 'alt', tokenName: 'avatar.alt' },
            { property: 'src', tokenName: 'avatar.src' },
          ],
        }),
      }),
    )
    // Self-closing root with all attrs (alpha by property after layout block).
    expect(xml).toContain('<Avatar alt="avatar.alt" src="avatar.src" />')
    // No closing tag — atomic uses self-closing form.
    expect(xml).not.toContain('</Avatar>')
  })

  // ──────────────────────────────────────────────────────────────────────
  // D-24 — composite layout serialization: padding shorthand vs expanded
  // ──────────────────────────────────────────────────────────────────────

  it('test 15 (D-24 composite — padding shorthand vs expanded):', () => {
    // All 4 sides equal a single token → shorthand.
    const shorthand = renderSchematic(
      makeComponent({
        name: 'Box',
        tree: elem('Box', [], {
          style: {
            padding: { top: { token: 'lg' }, right: { token: 'lg' }, bottom: { token: 'lg' }, left: { token: 'lg' } },
          },
        }),
      }),
    )
    expect(shorthand.xml).toContain('padding="lg"')

    // Edges differ → expanded per-edge attrs in alpha order (bottom, left, right, top).
    const expanded = renderSchematic(
      makeComponent({
        name: 'Box',
        tree: elem('Box', [], {
          style: {
            padding: {
              top: { token: 'xl' },
              right: { token: 'sm' },
              bottom: { token: 'lg' },
              left: { token: 'md' },
            },
          },
        }),
      }),
    )
    expect(expanded.xml).toMatch(
      /padding-bottom="lg" padding-left="md" padding-right="sm" padding-top="xl"/,
    )
    // No shorthand `padding="..."` when expanded.
    expect(expanded.xml).not.toMatch(/\bpadding="/)
  })

  it('test 16 (D-24 composite — size NO shorthand): width + height always emit per-axis in alpha order', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Box',
        tree: elem('Box', [], {
          style: {
            size: { width: { token: 'fill' }, height: 'hug' },
          },
        }),
      }),
    )
    // Alpha order — height before width.
    expect(xml).toMatch(/height="hug" width="fill"/)
    // No shorthand `size="..."`.
    expect(xml).not.toMatch(/\bsize="/)
  })

  // ──────────────────────────────────────────────────────────────────────
  // D-31 — signature: renderSchematic accepts a single arg (no composition)
  // ──────────────────────────────────────────────────────────────────────

  it('test 17 (D-31 signature): `renderSchematic(component)` accepts a single arg', () => {
    // The call below is the assertion — it would fail to compile if the
    // signature still required a composition[] argument.
    const result = renderSchematic(makeComponent())
    expect(result).toHaveProperty('xml')
    expect(result).toHaveProperty('issues')
    expect(typeof result.xml).toBe('string')
    expect(Array.isArray(result.issues)).toBe(true)
  })

  // ──────────────────────────────────────────────────────────────────────
  // D-33 — variant cells with structural diffs emit warn Issue
  // ──────────────────────────────────────────────────────────────────────

  it('test 18 (D-33 structural variant diff): differently-shaped variant cell emits warn Issue', () => {
    const defaultTree = elem('Card', [
      elem('Header', []),
      elem('Body', []),
    ])
    const { issues } = renderSchematic(
      makeComponent({
        name: 'Card',
        tree: defaultTree,
        variants: {
          axes: [{ name: 'tone', values: ['primary', 'danger'] }],
          entries: {
            // Differently-shaped variant — root has only one child instead of two.
            'tone=danger': {
              tree: elem('Card', [elem('Header', [])]),
            } as Partial<SerializableComponent>,
          },
        },
      }),
    )
    const structural = issues.filter(i =>
      i.severity === 'warn' && /structural/i.test(i.message),
    )
    expect(structural.length).toBeGreaterThanOrEqual(1)
    expect(structural[0]!.message).toMatch(/tone=danger/)
    expect(structural[0]!.message).toMatch(/Card/)
    expect(structural[0]!.message).toMatch(/ADR-0011/)
    expect(structural[0]!.location?.componentName).toBe('Card')
  })

  // ──────────────────────────────────────────────────────────────────────
  // Determinism — Issues in DFS pre-order, byte-identical re-runs
  // ──────────────────────────────────────────────────────────────────────

  it('test 19 (Determinism): renderSchematic returns deeply-equal results across runs; Issues in DFS pre-order', () => {
    const component = makeComponent({
      name: 'Outer',
      tree: elem('Outer', [
        elem('Card', []),
        elem('Card', []), // collision -2
        elem('Card', []), // collision -3
      ]),
    })
    const a = renderSchematic(component)
    const b = renderSchematic(component)
    expect(a).toEqual(b)
    // DFS pre-order: collisions discovered as the walker visits children.
    const collisionMessages = a.issues
      .filter(i => /collision/i.test(i.message))
      .map(i => i.message)
    // At least 2 collision messages (siblings 2 and 3).
    expect(collisionMessages.length).toBeGreaterThanOrEqual(2)
  })

  // ──────────────────────────────────────────────────────────────────────
  // D-23 — exactly one trailing newline regardless of root form
  // ──────────────────────────────────────────────────────────────────────

  it('test 20 (D-23 trailing newline): xml output ends with EXACTLY one trailing `\\n`', () => {
    // Self-closing root (atomic).
    const atomic = renderSchematic(
      makeComponent({ name: 'Avatar', tree: elem('Avatar', []) }),
    )
    expect(atomic.xml.endsWith('\n')).toBe(true)
    expect(atomic.xml.endsWith('\n\n')).toBe(false)

    // Open/close root.
    const nested = renderSchematic(
      makeComponent({ name: 'Outer', tree: elem('Outer', [elem('Inner', [])]) }),
    )
    expect(nested.xml.endsWith('\n')).toBe(true)
    expect(nested.xml.endsWith('\n\n')).toBe(false)

    // Root with a deeper subtree.
    const deep = renderSchematic(
      makeComponent({
        name: 'Outer',
        tree: elem('Outer', [
          elem('Mid', [elem('Inner', [])]),
        ]),
      }),
    )
    expect(deep.xml.endsWith('\n')).toBe(true)
    expect(deep.xml.endsWith('\n\n')).toBe(false)
  })

  // ──────────────────────────────────────────────────────────────────────
  // Bonus — InstanceNode with overrides (literal + forward)
  // ──────────────────────────────────────────────────────────────────────

  it('test 21 (InstanceNode overrides — literal + forward): both forms emit per D-24 order', () => {
    // Instance is a leaf → self-closing per D-30/D10-08 walker rules.
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Card',
        tree: elem('Card', [
          inst('Button', {
            overrides: {
              text: 'Save',
              icon: { prop: 'parentIcon' },
            },
          }),
        ]),
      }),
    )
    // Literal text override: `text="Save"`.
    // Forward: `icon={parentIcon}` (curly-brace prop binding, no quotes).
    expect(xml).toContain('  <Button')
    expect(xml).toMatch(/text="Save"/)
    expect(xml).toMatch(/icon=\{parentIcon\}/)
    // Self-closing form for a leaf instance.
    expect(xml).toContain(' />')
  })
})
