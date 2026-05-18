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

/** Minimal ElementNode constructor for nested-shape tests. Accepts all optional NodeBase fields (style, tokens, visibleBoundProp) via extras. */
function elem(
  name: string,
  children: TreeNode[] = [],
  extras: Partial<Omit<ElementNode, 'kind' | 'name' | 'children'>> = {},
): ElementNode {
  return { kind: 'element', id: extras.id ?? `e:${name}`, name, children, ...extras }
}

/** Minimal TextNode constructor. Accepts content / boundProp / visibleBoundProp via extras. */
function text(extras: Partial<Omit<TextNode, 'kind'>> = {}): TextNode {
  return { kind: 'text', id: extras.id ?? 't:1', name: extras.name ?? 'Label', ...extras }
}

/** Minimal InstanceNode constructor. Accepts overrides / boundProp / visibleBoundProp / tokens / name via extras. */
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

/** Minimal SlotNode constructor. Accepts visibleBoundProp via extras. */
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

  it('test 4 (D-25 text node — bound prop): TextNode with boundProp renders `<Text characters={title}></Text>` (Phase 08.3 / D8.3-09 attr form supersedes legacy `<Text>{prop}</Text>` child-placeholder)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Heading',
        tree: elem('Heading', [text({ boundProp: 'title' })]),
      }),
    )
    expect(xml).toContain('  <Text characters={title}></Text>')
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

// ════════════════════════════════════════════════════════════════════════════
// Phase 08.6 — schematic renderLayoutAttrs borderWidth branch (D8.6-08 / Pitfall 10)
// ════════════════════════════════════════════════════════════════════════════
//
// Plan 08.6-06 — renderLayoutAttrs enumerates keys (NOT iterates); without an
// explicit borderWidth branch, the new NodeStyle.borderWidth field lands in
// the IR but silently disappears from the inline schematic block. PATTERNS
// Pitfall 10 + threat T-08.6-09: the branch must emit a `border-width="..."`
// attribute between `radius` and `size` so the schematic block surfaces the
// per-node border-width binding for both token and literal values.
//
describe('phase 08.6 — schematic renderLayoutAttrs borderWidth branch (D8.6-08 / Pitfall 10)', () => {
  it('test renderLayoutAttrs emits `border-width="..."` attribute when style.borderWidth is a token reference', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Box',
        tree: elem('Box', [], {
          style: {
            borderWidth: { token: 'border.s' },
          },
        }),
      }),
    )
    // Token references emit the bare token name (no decoration) per D-24
    // `renderTokenOrLiteral`. Mirrors the existing `radius` / `gap` patterns.
    expect(xml).toContain('border-width="border.s"')
  })

  it('test renderLayoutAttrs emits `border-width="..."` attribute when style.borderWidth is a literal value (no `px` suffix in schematic attrs — matches radius / gap precedent)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Box',
        tree: elem('Box', [], {
          style: {
            borderWidth: { value: 1 },
          },
        }),
      }),
    )
    // Literals render verbatim via `String(value)` per `renderTokenOrLiteral`
    // — no `px` suffix in inline schematic attrs (the `*(literal)*` flag and
    // `px` suffix live in the `## Geometry` projection table, not here).
    expect(xml).toContain('border-width="1"')
  })

  it('test renderLayoutAttrs places `border-width` BETWEEN `radius` and `size` per D10-06 key order (flow → gap → padding → align → justify → radius → borderWidth → size)', () => {
    // Populate radius + borderWidth + size simultaneously so the order is
    // observable end-to-end via renderSchematic.
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Box',
        tree: elem('Box', [], {
          style: {
            radius: { token: 'radius.button' },
            borderWidth: { token: 'border.s' },
            size: { width: { token: 'fill' } },
          },
        }),
      }),
    )
    // Strict order: radius → border-width → width (size sub-attr).
    expect(xml).toMatch(
      /radius="radius\.button" border-width="border\.s" width="fill"/,
    )
  })
})

// ════════════════════════════════════════════════════════════════════════════
// Phase 08.3 — schematic emitter extensions
// ════════════════════════════════════════════════════════════════════════════
//
// Plan 08.3-04 (RED → GREEN gate sequence) — lands the four new schematic attr
// categories (`visible-when`, `component-name`, `main-component`, `characters`),
// cross-category attr ordering per RESEARCH Q3, the InstanceNode tag-name rule
// per RESEARCH Q1, D8.3-04 strict instance-tokens drop, removes the WR-02 warn
// per RESEARCH A4 / R6, and confirms D8.3-01 verbose VARIANT-axis serialization
// slots into the existing literal-overrides bucket without code change.
//
describe('phase 08.3 — schematic emitter extensions', () => {
  // ──────────────────────────────────────────────────────────────────────
  // D8.3-07 — visibility category (visible-when on all four node kinds)
  // ──────────────────────────────────────────────────────────────────────

  it('test 1 (D8.3-07 — ElementNode visible-when): ElementNode with visibleBoundProp emits `visible-when="..."`', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Row',
        tree: elem('Row', [], { visibleBoundProp: 'show-row' }),
      }),
    )
    expect(xml).toMatch(/<Row visible-when="show-row" \/>/)
  })

  it('test 2 (D8.3-07 — TextNode visible-when): TextNode with visibleBoundProp + content emits both', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Heading',
        tree: elem('Heading', [text({ visibleBoundProp: 'show-label', content: 'Hello' })]),
      }),
    )
    expect(xml).toMatch(/<Text visible-when="show-label">Hello<\/Text>/)
  })

  it('test 3 (D8.3-07 — SlotNode visible-when FIRST): SlotNode with visibleBoundProp emits it as the FIRST attr (before name)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Card',
        slots: [makeSlot({ name: 'content', preferredComponents: [], hasDefaultContent: false })],
        tree: elem('Card', [slotNode('content', { visibleBoundProp: 'show-slot' })]),
      }),
    )
    expect(xml).toMatch(/<Slot visible-when="show-slot"/)
  })

  // ──────────────────────────────────────────────────────────────────────
  // D8.3-10 / Q1 — identity (component-name) + InstanceNode tag-name rule
  // ──────────────────────────────────────────────────────────────────────

  it('test 4 (Q1 — divergent names): InstanceNode with name !== componentName uses layer name as tag, emits component-name attr', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Button',
        tree: elem('Button', [
          inst('icon/chevron-right', { name: 'icon-leading' }),
        ]),
      }),
    )
    expect(xml).toMatch(/<icon-leading[^>]*component-name="icon\/chevron-right"/)
  })

  it('test 5 (Q1 — matching names): InstanceNode with name === componentName uses componentName as tag, omits component-name attr', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Card',
        tree: elem('Card', [
          inst('Button', { name: 'Button' }),
        ]),
      }),
    )
    // Tag is <Button …>, NO component-name attr.
    expect(xml).toMatch(/<Button \/>/)
    expect(xml).not.toContain('component-name')
  })

  it('test 6 (Q1 — boundProp present forces layer-name): InstanceNode with name === componentName but boundProp set uses layer name + emits component-name', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Button',
        tree: elem('Button', [
          inst('icon/chevron-right', {
            name: 'icon-leading',
            boundProp: 'icon-leading-instance',
          }),
        ]),
      }),
    )
    expect(xml).toMatch(
      /<icon-leading[^>]*component-name="icon\/chevron-right"[^>]*main-component=\{icon-leading-instance\}/,
    )
  })

  // ──────────────────────────────────────────────────────────────────────
  // D8.3-08 — main-component={prop} (InstanceNode binding)
  // ──────────────────────────────────────────────────────────────────────

  it('test 7 (D8.3-08): InstanceNode with only boundProp renders `main-component={prop}` curly-brace binding', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Host',
        tree: elem('Host', [
          inst('icon/star', { name: 'main-icon-layer', boundProp: 'main-icon' }),
        ]),
      }),
    )
    expect(xml).toMatch(/main-component=\{main-icon\}/)
  })

  // ──────────────────────────────────────────────────────────────────────
  // D8.3-09 / A3 — characters={prop} (TextNode attribute form coexists with body)
  // ──────────────────────────────────────────────────────────────────────

  it('test 8 (D8.3-09): TextNode with boundProp AND content renders `<Text characters={prop}>content</Text>`', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Heading',
        tree: elem('Heading', [text({ boundProp: 'label', content: 'Button Label' })]),
      }),
    )
    expect(xml).toMatch(/<Text characters=\{label\}>Button Label<\/Text>/)
  })

  it('test 9 (D8.3-09): TextNode with boundProp and no content renders attr-only `<Text characters={prop}>…</Text>`', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Heading',
        tree: elem('Heading', [text({ boundProp: 'label' })]),
      }),
    )
    expect(xml).toMatch(/<Text characters=\{label\}/)
  })

  it('test 10 (A4 / R6 — WR-02 removed): TextNode with both boundProp AND content does NOT emit warn Issue', () => {
    const { issues } = renderSchematic(
      makeComponent({
        name: 'Heading',
        tree: elem('Heading', [text({ boundProp: 'label', content: 'Hi' })]),
      }),
    )
    const wr02 = issues.find(i => i.severity === 'warn' && /has both content and boundProp/.test(i.message))
    expect(wr02).toBeUndefined()
  })

  // ──────────────────────────────────────────────────────────────────────
  // D8.3-04 — strict instance-tokens drop
  // ──────────────────────────────────────────────────────────────────────

  it('test 11 (D8.3-04 — strict tokens drop on instance): InstanceNode tokens do NOT render as attrs on the instance tag', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Host',
        tree: elem('Host', [
          inst('Button', {
            name: 'Button',
            tokens: [{ property: 'background', tokenName: 'action.primary.background' }],
          }),
        ]),
      }),
    )
    expect(xml.includes('background="action.primary.background"')).toBe(false)
  })

  it('test 12 (Element tokens regression): ElementNode tokens STILL render — only InstanceNode tokens are dropped', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'host',
        tree: elem('host', [], {
          tokens: [{ property: 'background', tokenName: 'surface.default' }],
        }),
      }),
    )
    expect(xml).toMatch(/<host[^>]*background="surface\.default"/)
  })

  // ──────────────────────────────────────────────────────────────────────
  // D8.3-10 / Q3 — cross-category attr ordering on InstanceNode
  // ──────────────────────────────────────────────────────────────────────

  it('test 13 (Q3 — cross-category attr ordering): visibility → identity → bindings (main-component first, then forwards alpha) → literal overrides alpha; tokens DROPPED', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Host',
        tree: elem('Host', [
          inst('icon/chevron-right', {
            name: 'icon-leading',
            visibleBoundProp: 'show-it',
            boundProp: 'main-icon-prop',
            overrides: {
              'variant': 'primary',
              'icon-trail': { prop: 'parentTrail' },
            },
            tokens: [{ property: 'background', tokenName: 'x' }],
          }),
        ]),
      }),
    )
    expect(xml).toMatch(
      /visible-when="show-it" component-name="icon\/chevron-right" main-component=\{main-icon-prop\} icon-trail=\{parentTrail\} variant="primary"/,
    )
    // D8.3-04 — tokens MUST be absent from the instance tag.
    expect(xml.includes('background="x"')).toBe(false)
  })

  // ──────────────────────────────────────────────────────────────────────
  // D8.3-01 — verbose VARIANT-axis serialization slots into literal-overrides
  // ──────────────────────────────────────────────────────────────────────

  it('test 14 (D8.3-01): InstanceNode with mixed VARIANT + TEXT literal overrides emits ALL in alpha order', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Host',
        tree: elem('Host', [
          inst('Button', {
            name: 'Button',
            overrides: {
              variant: 'primary',
              size: 's',
              state: 'default',
              label: 'Save',
            },
          }),
        ]),
      }),
    )
    expect(xml).toMatch(/label="Save" size="s" state="default" variant="primary"/)
  })

  // ──────────────────────────────────────────────────────────────────────
  // CR-01 — JSX-safe tag-name sanitisation
  // ──────────────────────────────────────────────────────────────────────
  //
  // The angle-bracket position rejects `/`, whitespace, and other structural
  // punctuation; previously `escapeAttr` was wrapping the tag-name splice but
  // `escapeAttr` only handles `& " < >` (as entity references — which are
  // themselves not valid JSX tag-name chars). Real Figma names like
  // `icon/chevron-right` produce broken `<icon/chevron-right />` output —
  // the JSX/MDX parser tokenises it as `<icon` + `/chevron-right />`.

  it('test 15 (CR-01 — InstanceNode tag with name === componentName containing slash): renders sanitised tag + info Issue', () => {
    // Vulnerable predicate path: `boundProp === undefined && componentName === name`
    // collapses to the `componentName`-as-tag arm. Without sanitisation the
    // tag would be `<icon/chevron-right />` — broken.
    const { xml, issues } = renderSchematic(
      makeComponent({
        name: 'Card',
        tree: elem('Card', [
          inst('icon/chevron-right', { name: 'icon/chevron-right' }),
        ]),
      }),
    )
    expect(xml).toContain('  <icon-chevron-right />')
    expect(xml).not.toContain('<icon/chevron-right')
    // The collapse path also omits the `component-name` identity attr per Q1
    // (name === componentName), so the slash never reaches an attribute value.
    expect(xml).not.toContain('component-name')
    const issue = issues.find(i =>
      i.severity === 'info' && /tag name.*icon\/chevron-right/.test(i.message),
    )
    expect(issue).toBeDefined()
  })

  it('test 16 (CR-01 — InstanceNode divergent name + slashed componentName): tag is layer name, attr is verbatim', () => {
    // The divergent-name path (test 4 above) already kept the slashed name in
    // the `component-name="..."` attr — locked here to guard against a
    // refactor that over-sanitises the attribute value.
    const { xml, issues } = renderSchematic(
      makeComponent({
        name: 'Button',
        tree: elem('Button', [
          inst('icon/chevron-right', { name: 'icon-leading' }),
        ]),
      }),
    )
    expect(xml).toMatch(/<icon-leading[^>]*component-name="icon\/chevron-right"/)
    // No tag-mutation Issue — the layer name (`icon-leading`) is JSX-safe.
    const issue = issues.find(i => /tag name.*JSX-unsafe/.test(i.message))
    expect(issue).toBeUndefined()
  })

  it('test 17 (CR-01 — ElementNode name with slash): renders sanitised tag + info Issue', () => {
    // Element branch is exposed via designer-supplied `node.name` post
    // `normalizeComponentName`. Lock the contract here.
    const { xml, issues } = renderSchematic(
      makeComponent({
        name: 'Card',
        tree: elem('Card', [elem('foo/bar', [])]),
      }),
    )
    expect(xml).toContain('  <foo-bar />')
    expect(xml).not.toContain('<foo/bar')
    const issue = issues.find(i =>
      i.severity === 'info' && /tag name.*foo\/bar/.test(i.message),
    )
    expect(issue).toBeDefined()
  })

  it('test 18 (CR-01 — hot path: no mutation, no Issue): JSX-safe names emit no info Issue', () => {
    // Belt-and-braces: the sanitiser is a no-op on legal kebab/PascalCase
    // names, and the Issue surface stays quiet.
    const { issues } = renderSchematic(
      makeComponent({
        name: 'Card',
        tree: elem('Card', [
          elem('inner-block', []),
          inst('Button', { name: 'Button' }),
        ]),
      }),
    )
    const tagIssues = issues.filter(i => /JSX-unsafe/.test(i.message))
    expect(tagIssues).toEqual([])
  })

  it('test 19 (WR-06 — broader JSX-unsafe set: parens, brackets, braces, `=`, quotes all sanitise)', () => {
    // Iteration-2 WR-06 widens `sanitizeTagName` from the original CR-01
    // denylist (`/\s<>&"`) to the JSXIdentifier-safe allowlist
    // `[a-zA-Z0-9._-]`. Real Figma defaults like `Frame (1)` and designer
    // habits like `icon[primary]` / `icon=primary` / `icon{x}` / `icon's`
    // all need to collapse to safe tag names. Element branch is used here
    // (covers the `node.name` post-`normalizeComponentName` surface);
    // InstanceNode and ElementNode share the same sanitiser so one path
    // exercises both call sites.
    const cases: Array<{ raw: string, expectTag: string }> = [
      // Figma default for inserted frames — exercises `(` and `)`.
      { raw: 'Frame (1)', expectTag: 'Frame-1-' },
      // Bracketed sub-namespace — exercises `[` and `]`.
      { raw: 'icon[primary]', expectTag: 'icon-primary-' },
      // Designer attribute-style suffix — exercises `=`.
      { raw: 'icon=primary', expectTag: 'icon-primary' },
      // JSX-expression-shaped name — exercises `{` and `}`.
      { raw: 'icon{x}', expectTag: 'icon-x-' },
      // Apostrophe in possessive layer name — exercises `'`.
      { raw: 'icon\'s', expectTag: 'icon-s' },
    ]

    for (const { raw, expectTag } of cases) {
      const { xml, issues } = renderSchematic(
        makeComponent({
          name: 'Card',
          tree: elem('Card', [elem(raw, [])]),
        }),
      )
      // The sanitised tag is present and self-closes.
      expect(xml).toContain(`  <${expectTag} />`)
      // No raw structural chars survive in the tag-name position. The
      // outer `<Card>` element is JSX-safe; only the inner sanitised tag
      // should appear. The raw layer name itself must be entirely absent
      // from the rendered XML's tag-name region (it CAN appear in the
      // info-Issue message, but that lives in `issues`, not `xml`).
      expect(xml).not.toContain(`<${raw}`)
      // Info Issue surfaces with the raw name preserved in the message.
      const issue = issues.find(i =>
        i.severity === 'info' && i.message.includes(raw) && /JSX-unsafe/.test(i.message),
      )
      expect(issue, `expected JSX-unsafe Issue for raw name '${raw}'`).toBeDefined()
    }
  })
})

// ════════════════════════════════════════════════════════════════════════════
// Phase 08.4 — paired-instance suppression (D8.4-07)
// ════════════════════════════════════════════════════════════════════════════
//
// Plan 08.4-02 (RED → GREEN) — `renderInstanceOverrideAttrs` gains a
// suppression-filter step PREPENDED to the existing literal/forward partition
// loop. When both `<base>` (BOOLEAN, literal value "false") AND
// `<base>-instance` (INSTANCE_SWAP) are present in `InstanceNode.overrides`,
// the `<base>-instance` entry is suppressed in the emitted schematic. The
// `<base>` BOOLEAN attr itself is preserved.
//
// Pairing detection: strip the `-instance` suffix; if the bare key is the
// literal STRING "false", suppress. Forward-bound BOOLEAN values (`{ prop }`)
// never trigger suppression — runtime decides truthiness. Forward-bound
// `-instance` entries (`{ prop }` on the `-instance` side) ARE subject to
// suppression iff the paired BOOLEAN is literal "false" (D8.4-07
// second-half clarification — M6 locks this).
//
// CRITICAL: strict equality `=== 'false'` (never falsy/truthy check) — would
// otherwise catch any non-empty string (Pitfall 6).
//
describe('phase 08.4 — paired-instance suppression (D8.4-07)', () => {
  it('d8.4-07: paired BOOLEAN="false" suppresses corresponding -instance override (M1)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Card',
        tree: elem('Card', [
          inst('Button', {
            name: 'Button',
            overrides: {
              'icon-leading': 'false',
              'icon-leading-instance': 'icon/chevron-right',
              'icon-trailing': 'true',
              'icon-trailing-instance': 'icon/chevron-right',
            },
          }),
        ]),
      }),
    )
    expect(xml).toContain('icon-leading="false"')
    expect(xml).toContain('icon-trailing="true"')
    expect(xml).toContain('icon-trailing-instance="icon/chevron-right"')
    expect(xml.includes('icon-leading-instance')).toBe(false)
  })

  it('d8.4-07: paired BOOLEAN="true" does NOT suppress -instance (Pitfall 6) (M2)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Card',
        tree: elem('Card', [
          inst('Button', {
            name: 'Button',
            overrides: {
              'foo': 'true',
              'foo-instance': 'comp/x',
            },
          }),
        ]),
      }),
    )
    expect(xml).toContain('foo="true"')
    expect(xml).toContain('foo-instance="comp/x"')
  })

  it('d8.4-07: forward-bound BOOLEAN does NOT suppress -instance (conservative — Pitfall 2) (M3)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Card',
        tree: elem('Card', [
          inst('Button', {
            name: 'Button',
            overrides: {
              'foo': { prop: 'p' },
              'foo-instance': 'comp/x',
            },
          }),
        ]),
      }),
    )
    expect(xml).toContain('foo={p}')
    expect(xml).toContain('foo-instance="comp/x"')
  })

  it('d8.4-07: -instance without paired BOOLEAN renders as-is (M4)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Card',
        tree: elem('Card', [
          inst('Button', {
            name: 'Button',
            overrides: {
              'foo-instance': 'comp/x',
            },
          }),
        ]),
      }),
    )
    expect(xml).toContain('foo-instance="comp/x"')
  })

  it('d8.4-07: BOOLEAN="false" without -instance pair does nothing (M5)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Card',
        tree: elem('Card', [
          inst('Button', {
            name: 'Button',
            overrides: {
              foo: 'false',
            },
          }),
        ]),
      }),
    )
    expect(xml).toContain('foo="false"')
  })

  it('d8.4-07: forward-bound -instance with paired BOOLEAN="false" IS suppressed (M6)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Card',
        tree: elem('Card', [
          inst('Button', {
            name: 'Button',
            overrides: {
              'foo': 'false',
              'foo-instance': { prop: 'p' },
            },
          }),
        ]),
      }),
    )
    expect(xml).toContain('foo="false"')
    expect(xml.includes('foo-instance')).toBe(false)
  })

  it('d8.4-07: two independent pair prefixes within one instance both suppress correctly (M7)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Card',
        tree: elem('Card', [
          inst('Button', {
            name: 'Button',
            overrides: {
              'a': 'false',
              'a-instance': 'x',
              'b': 'false',
              'b-instance': 'y',
            },
          }),
        ]),
      }),
    )
    expect(xml).toContain('a="false"')
    expect(xml).toContain('b="false"')
    expect(xml.includes('a-instance')).toBe(false)
    expect(xml.includes('b-instance')).toBe(false)
  })

  it('d8.4-07: determinism — two consecutive renders produce byte-identical output (M8)', () => {
    const input: Parameters<typeof renderSchematic>[0] = makeComponent({
      name: 'Card',
      tree: elem('Card', [
        inst('Button', {
          name: 'Button',
          overrides: {
            'icon-leading': 'false',
            'icon-leading-instance': 'icon/chevron-right',
            'icon-trailing': 'true',
            'icon-trailing-instance': 'icon/chevron-right',
          },
        }),
      ]),
    })
    const a = renderSchematic(input)
    const b = renderSchematic(input)
    expect(a.xml).toBe(b.xml)
  })
})

// ════════════════════════════════════════════════════════════════════════════
// Phase 08.5 — renderSchematic rootTagOverride (D8.5-12)
// ════════════════════════════════════════════════════════════════════════════
//
// Plan 08.5-06 (RED → GREEN gate sequence) — adds the depth-0 root-tag
// override path. When `component.tree.kind === 'element'` AND
// `component.variants !== null` AND `component.tree.name.toLowerCase()` is in
// the variant-axis-names set, the rendered Schematic root tag is substituted
// with `component.name` (sanitised via `sanitizeTagName` for CR-01 symmetry).
//
// The override fires ONLY at depth 0 — descendants named like an axis are
// NEVER rewritten (Pitfall 2 anti-pattern). When `component.variants === null`
// the override is skipped even if the root tag matches an axis-name string
// (defensive — an atomic Component with `variants: null` has no axes).
//
describe('renderSchematic rootTagOverride (D8.5-12)', () => {
  // ──────────────────────────────────────────────────────────────────────
  // D8.5-05 positive — variant-set wrapper root re-roots on component.name
  // ──────────────────────────────────────────────────────────────────────

  it('test N — renderSchematic re-roots on component.name when tree root name equals a variant-axis name (D8.5-05 positive)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Button',
        tree: elem('variant', []),
        variants: {
          axes: [
            { name: 'variant', values: ['primary', 'secondary'] },
            { name: 'size', values: ['s', 'l'] },
          ],
          entries: {},
        },
      }),
    )
    // Root substituted with component.name; the original axis-shaped tree
    // root name ('variant') no longer appears as a tag.
    expect(xml.startsWith('<Button')).toBe(true)
    expect(xml).not.toContain('<variant')
  })

  // ──────────────────────────────────────────────────────────────────────
  // D8.5-05 no-op — atomic Component already named to match tree root
  // ──────────────────────────────────────────────────────────────────────

  it('test N+1 — renderSchematic does NOT re-root atomic Component whose root tag already matches component.name (D8.5-05 no-op)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Button',
        tree: elem('Button', []),
        variants: null,
      }),
    )
    // Atomic component (variants: null) — override is skipped regardless;
    // tree root tag is preserved as-is.
    expect(xml.startsWith('<Button')).toBe(true)
  })

  // ──────────────────────────────────────────────────────────────────────
  // Pitfall 2 guard — variants === null disables the override even when the
  // tree root name happens to match a generic axis-name string
  // ──────────────────────────────────────────────────────────────────────

  it('test N+2 — renderSchematic does NOT re-root atomic Component whose root tag matches an axis name but variants is null (Pitfall 2 guard)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Stack',
        tree: elem('variant', []),
        variants: null,
      }),
    )
    // variants is null → no axes to consult; root stays `<variant />` —
    // override is a strict variant-set affordance.
    expect(xml.startsWith('<variant')).toBe(true)
  })

  // ──────────────────────────────────────────────────────────────────────
  // Pitfall 2 — depth-0-only contract: descendants named like an axis are
  // NOT rewritten
  // ──────────────────────────────────────────────────────────────────────

  it('test N+3 — renderSchematic does NOT rewrite descendant elements named like an axis (depth-0-only contract, Pitfall 2)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Button',
        tree: elem('variant', [elem('variant', [text({ content: 'inner' })])]),
        variants: {
          axes: [{ name: 'variant', values: ['p'] }],
          entries: {},
        },
      }),
    )
    // Depth 0 → re-rooted on component.name (`<Button>`); depth 1 keeps
    // its raw name (`<variant>` — descendants always resolve their own
    // tag via the regular `resolveTagName` path).
    expect(xml.startsWith('<Button')).toBe(true)
    // The descendant <variant> opening tag appears with the 2-space indent
    // from the depth-1 recursion.
    expect(xml).toContain('  <variant>')
  })

  // ──────────────────────────────────────────────────────────────────────
  // D8.5-05 — case-insensitive axis-name match
  // ──────────────────────────────────────────────────────────────────────

  it('test N+4 — renderSchematic override case-insensitive on axis name match (D8.5-05)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'Button',
        tree: elem('VARIANT', []),
        variants: {
          axes: [{ name: 'variant', values: ['p'] }],
          entries: {},
        },
      }),
    )
    // 'VARIANT'.toLowerCase() === 'variant' (case-insensitive match);
    // override fires.
    expect(xml.startsWith('<Button')).toBe(true)
    expect(xml).not.toContain('<VARIANT')
  })

  // ──────────────────────────────────────────────────────────────────────
  // CR-01 symmetry — override flows through sanitizeTagName too
  // ──────────────────────────────────────────────────────────────────────

  it('test N+5 — renderSchematic override flows through sanitizeTagName (CR-01 symmetry)', () => {
    const { xml } = renderSchematic(
      makeComponent({
        name: 'foo/bar',
        tree: elem('variant', []),
        variants: {
          axes: [{ name: 'variant', values: ['p'] }],
          entries: {},
        },
      }),
    )
    // The override path passes the substituted name through `sanitizeTagName`
    // — JSXIdentifier-safe enforcement applies symmetrically to the regular
    // `resolveTagName → sanitizeTagName` path. `foo/bar` → `foo-bar`.
    expect(xml.startsWith('<foo-bar')).toBe(true)
    expect(xml).not.toContain('<foo/bar')
  })
})
