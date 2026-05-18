/**
 * Schema tests for the IR.
 *
 * Originally added for D8-01 / D8-02 (Phase 8 Plan 01) covering the two additive IR
 * extensions introduced by ADR-0008:
 *   - `Component.composition: string[]` — sub-component names referenced inside this component.
 *   - `VariantMatrix.axes[i].default?: string` — optional per-axis default value.
 *
 * Phase 08.2 (ADR-0010 — tree-shaped Component IR) supersedes the schematic grammar:
 *   - `Component.composition: string[]` is REMOVED from the type and the Zod schema
 *     (D-01). The legacy composition tests below now assert the REMOVED contract:
 *     parse strips the field, validateIr no longer surfaces a path error for it.
 *   - `Component.tree: TreeNode` is REQUIRED (D-01). New tests below cover the
 *     discriminated-union TreeNode (`element` / `text` / `instance` / `slot`) and
 *     the recursive cycle through `ElementNode.children` (D-02 / D-03).
 *
 * Patterns:
 *   - Accept-cases call `ComponentSchema.safeParse(...)` / `VariantMatrixSchema.safeParse(...)`
 *     (no Ir-wrapping needed — these tests target the field-level validation surface).
 *   - Reject-cases pass deliberately-malformed inputs (`unknown` to bypass TS) and assert
 *     `result.success === false`, mirroring the negative-path pattern from
 *     `tests/ir/validate.test.ts`.
 */
import type { Component, ElementNode, Ir, TreeNode, VariantMatrix } from '../../src/ir/types.ts'
import { describe, expect, it } from 'vitest'
import { ComponentSchema, IrSchema, PropSchema, TreeNodeSchema, VariantMatrixSchema } from '../../src/ir/schema.js'
import { validateIr } from '../../src/ir/validate.js'

// ---------------------------------------------------------------------------
// Builder helpers — minimal valid fixtures we can mutate per test.
// ---------------------------------------------------------------------------

/**
 * Minimal valid `TreeNode` — atomic ElementNode with no children. Re-used as
 * the default `tree:` value across the legacy test fixtures so they can keep
 * exercising other field surfaces under the new "tree REQUIRED" contract (D-01).
 */
function minimalTree(): TreeNode {
  return { kind: 'element', id: '1:1', name: 'Fixture', children: [] }
}

/**
 * Returns a minimal valid `Component`. Overrides are applied via spread on an
 * already-typed object; the result is cast through `unknown` so callers may
 * stamp not-yet-declared fields (or remove `tree:`) on the literal without the
 * compiler complaining.
 */
function buildComponent(overrides: Record<string, unknown> = {}): Component {
  const base: Component = {
    id: 'cmp-fixture',
    name: 'Fixture',
    source: { figmaKey: 'k', figmaName: 'F', nodeId: 'n' },
    props: [],
    slots: [],
    tokensUsed: [],
    notes: [],
    variants: null,
    tree: minimalTree(),
  }
  return { ...base, ...overrides } as unknown as Component
}

function buildIrWith(component: Component): Ir {
  return {
    source: {
      fileId: 'fixture',
      fileName: 'Fixture',
      fileVersion: '1',
      pulledAt: '2026-05-11T00:00:00.000Z',
      designspecVersion: '0.1.0',
    },
    tokens: [],
    components: [component],
  }
}

/** Look up `composition` on a Component without the type declaring it (RED-state shim). */
function readComposition(c: Component | undefined): unknown {
  return (c as unknown as Record<string, unknown> | undefined)?.composition
}

/** Look up `default` on a variant axis without the type declaring it (RED-state shim). */
function readAxisDefault(axis: { name: string, values: string[] } | undefined): unknown {
  return (axis as unknown as Record<string, unknown> | undefined)?.default
}

// ---------------------------------------------------------------------------
// Component.composition — REMOVED in Phase 08.2 (D-01 / ADR-0010)
//
// The legacy D8-01 contract that surfaced `composition` through ComponentSchema
// and validateIr is RETIRED: the field is no longer declared on `Component` or
// `ComponentSchema`. Inputs that include `composition: [...]` are silently
// stripped on parse (Zod's default `.strip()` mode); the value never reaches
// the parsed output and validateIr produces no path error for it.
// ---------------------------------------------------------------------------

describe('component.composition — REMOVED (D-01 / ADR-0010)', () => {
  it('componentSchema strips composition from the parsed output (no longer in the schema)', () => {
    const input = buildComponent({ composition: ['IconButton', 'Logo'] })
    const result = ComponentSchema.safeParse(input)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(readComposition(result.data)).toBeUndefined()
    }
  })

  it('validateIr drops composition from the validated Ir (round-trip silently strips)', () => {
    const component = buildComponent({ composition: ['IconButton', 'Logo'] })
    const ir = buildIrWith(component)
    const result = validateIr(ir)
    expect(result.components[0]).toBeDefined()
    expect(readComposition(result.components[0])).toBeUndefined()
  })

  it('validateIr no longer raises a path error for a non-string composition entry (the field is gone)', () => {
    // Pre-08.2 the schema rejected composition: [42] with a `.../composition` path.
    // Post-08.2 the field is stripped before validation can object — but the
    // surrounding (now-required) tree is still validated, so the input below
    // must include a valid tree to round-trip cleanly.
    const broken: unknown = {
      source: {
        fileId: 'fixture',
        fileName: 'Fixture',
        fileVersion: '1',
        pulledAt: '2026-05-11T00:00:00.000Z',
        designspecVersion: '0.1.0',
      },
      tokens: [],
      components: [{
        id: 'cmp-broken',
        name: 'Broken',
        source: { figmaKey: 'k', figmaName: 'F', nodeId: 'n' },
        props: [],
        slots: [],
        tokensUsed: [],
        notes: [],
        variants: null,
        tree: { kind: 'element', id: '1:1', name: 'Broken', children: [] },
        composition: [42],
      }],
    }
    expect(() => validateIr(broken)).not.toThrow()
  })
})

// ---------------------------------------------------------------------------
// Component.tree — REQUIRED (D-01 / ADR-0010)
// ---------------------------------------------------------------------------

describe('component.tree — REQUIRED (D-01 / ADR-0010)', () => {
  it('componentSchema rejects a Component WITHOUT tree (Zod surfaces `tree` in the path)', () => {
    const broken: unknown = {
      id: 'cmp-no-tree',
      name: 'NoTree',
      source: { figmaKey: 'k', figmaName: 'F', nodeId: 'n' },
      props: [],
      slots: [],
      tokensUsed: [],
      notes: [],
      variants: null,
      // tree intentionally omitted
    }
    const result = ComponentSchema.safeParse(broken)
    expect(result.success).toBe(false)
    if (!result.success) {
      const flat = JSON.stringify(result.error.issues)
      expect(flat).toMatch(/tree/)
    }
  })

  it('componentSchema accepts a Component with a minimal ElementNode tree', () => {
    const input = buildComponent({ tree: { kind: 'element', id: '1:1', name: 'X', children: [] } })
    const result = ComponentSchema.safeParse(input)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.tree.kind).toBe('element')
    }
  })

  it('validateIr accepts a Component whose tree recurses (element → element/text/instance/slot)', () => {
    const tree: ElementNode = {
      kind: 'element',
      id: '1:1',
      name: 'Card',
      children: [
        { kind: 'element', id: '1:2', name: 'Header', children: [
          { kind: 'text', id: '1:3', name: 'Title', content: 'Hello' },
        ] },
        { kind: 'instance', id: '1:4', name: 'Button', componentName: 'Button' },
        { kind: 'slot', id: '1:5', name: 'Body', slotName: 'body' },
      ],
    }
    const component = buildComponent({ tree })
    const ir = buildIrWith(component)
    const result = validateIr(ir)
    const parsedTree = result.components[0]?.tree as ElementNode | undefined
    expect(parsedTree?.kind).toBe('element')
    expect(parsedTree?.children).toHaveLength(3)
  })

  it('validateIr surfaces `tree: Required` (or similar) when a Component omits tree', () => {
    const broken: unknown = {
      source: {
        fileId: 'fixture',
        fileName: 'Fixture',
        fileVersion: '1',
        pulledAt: '2026-05-11T00:00:00.000Z',
        designspecVersion: '0.1.0',
      },
      tokens: [],
      components: [{
        id: 'cmp-no-tree',
        name: 'NoTree',
        source: { figmaKey: 'k', figmaName: 'F', nodeId: 'n' },
        props: [],
        slots: [],
        tokensUsed: [],
        notes: [],
        variants: null,
        // tree intentionally omitted
      }],
    }
    expect(() => validateIr(broken)).toThrow(/tree/)
  })
})

// ---------------------------------------------------------------------------
// TreeNodeSchema (D-02 / D-03 — discriminated union over `kind`, recursive via z.lazy)
// ---------------------------------------------------------------------------

describe('treeNodeSchema (D-02 / D-03)', () => {
  it('accepts an ElementNode with mixed children (element + text + instance + slot)', () => {
    const root: ElementNode = {
      kind: 'element',
      id: '1:1',
      name: 'Root',
      children: [
        { kind: 'element', id: '1:2', name: 'Inner', children: [] },
        { kind: 'text', id: '1:3', name: 'Label', boundProp: 'title' },
        { kind: 'instance', id: '1:4', name: 'Button', componentName: 'Button' },
        { kind: 'slot', id: '1:5', name: 'Body', slotName: 'body' },
      ],
    }
    const result = TreeNodeSchema.safeParse(root)
    expect(result.success).toBe(true)
  })

  it('rejects a node with an unknown `kind` (Zod error mentions `kind`)', () => {
    const broken: unknown = { kind: 'wat', id: '1:1', name: 'X' }
    const result = TreeNodeSchema.safeParse(broken)
    expect(result.success).toBe(false)
    if (!result.success) {
      const flat = JSON.stringify(result.error.issues)
      expect(flat).toMatch(/kind/)
    }
  })

  it('textNode accepts content and boundProp (D-02)', () => {
    const text: TreeNode = { kind: 'text', id: '1:1', name: 'Title', content: 'Hello', boundProp: 'title' }
    const result = TreeNodeSchema.safeParse(text)
    expect(result.success).toBe(true)
  })

  it('instanceNode requires componentName; accepts overrides + boundProp (D-02)', () => {
    const instance: TreeNode = {
      kind: 'instance',
      id: '1:1',
      name: 'Btn',
      componentName: 'Button',
      overrides: { label: 'Save', icon: { prop: 'leadingIcon' } },
    }
    const result = TreeNodeSchema.safeParse(instance)
    expect(result.success).toBe(true)
  })

  it('slotNode requires slotName (D-02)', () => {
    const slot: TreeNode = { kind: 'slot', id: '1:1', name: 'Body', slotName: 'body' }
    const result = TreeNodeSchema.safeParse(slot)
    expect(result.success).toBe(true)

    const broken: unknown = { kind: 'slot', id: '1:1', name: 'Body' }
    expect(TreeNodeSchema.safeParse(broken).success).toBe(false)
  })

  it('nodeStyle accepts the 7 D-20 keys; extras (background) are stripped on parse', () => {
    const node: unknown = {
      kind: 'element',
      id: '1:1',
      name: 'Box',
      style: {
        flow: 'row',
        gap: { token: 'spacing.md' },
        padding: { top: { value: 8 } },
        align: 'center',
        justify: 'between',
        radius: { token: 'radius.sm' },
        size: { width: 'fill', height: { value: 32 } },
        background: 'rebeccapurple', // D-20 — must NOT survive parse
      },
      children: [],
    }
    const result = TreeNodeSchema.safeParse(node)
    expect(result.success).toBe(true)
    if (result.success && result.data.kind === 'element') {
      const style = result.data.style as Record<string, unknown> | undefined
      expect(style?.background).toBeUndefined()
      expect(style?.flow).toBe('row')
    }
  })

  it('nodeTokenReference accepts {property, tokenName}; extra `nodeName` stripped (D-05)', () => {
    const node: unknown = {
      kind: 'element',
      id: '1:1',
      name: 'X',
      tokens: [{ property: 'background', tokenName: 'bg.section.dark', nodeName: 'should-be-stripped' }],
      children: [],
    }
    const result = TreeNodeSchema.safeParse(node)
    expect(result.success).toBe(true)
    if (result.success && result.data.kind === 'element') {
      const ref = result.data.tokens?.[0] as Record<string, unknown> | undefined
      expect(ref?.nodeName).toBeUndefined()
      expect(ref?.tokenName).toBe('bg.section.dark')
    }
  })
})

// ---------------------------------------------------------------------------
// VariantMatrix.axes[].default (D8-01)
// ---------------------------------------------------------------------------

describe('variantMatrix.axes[].default (D8-01)', () => {
  it('variantMatrixSchema accepts an axis with default: "primary"', () => {
    // Cast-through-unknown lets the test author the new axis-level `default` field
    // before the inner axis literal type declares it (RED state).
    const input = {
      axes: [{ name: 'tone', values: ['primary', 'secondary'], default: 'primary' }],
      entries: {},
    } as unknown as VariantMatrix
    const result = VariantMatrixSchema.safeParse(input)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(readAxisDefault(result.data.axes[0])).toBe('primary')
    }
  })

  it('variantMatrixSchema accepts an axis WITHOUT default (optional field)', () => {
    const input: VariantMatrix = {
      axes: [{ name: 'tone', values: ['primary', 'secondary'] }],
      entries: {},
    }
    const result = VariantMatrixSchema.safeParse(input)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(readAxisDefault(result.data.axes[0])).toBeUndefined()
    }
  })

  it('variantMatrixSchema rejects an axis whose default is a non-string (e.g. number)', () => {
    const broken: unknown = {
      axes: [{ name: 'tone', values: ['primary', 'secondary'], default: 42 }],
      entries: {},
    }
    const result = VariantMatrixSchema.safeParse(broken)
    expect(result.success).toBe(false)
  })

  it('validateIr round-trips a Component whose variants carry an axis default', () => {
    const variants = {
      axes: [{ name: 'tone', values: ['primary', 'secondary'], default: 'primary' }],
      entries: {},
    } as unknown as VariantMatrix
    const component = buildComponent({ variants })
    const ir = buildIrWith(component)
    const result = validateIr(ir)
    expect(readAxisDefault(result.components[0]?.variants?.axes[0])).toBe('primary')
  })
})

// ---------------------------------------------------------------------------
// VariantMatrix.entries[*].tree — preserved through round-trip
// (CR-01, 08.2-REVIEW)
//
// Two production consumers read `entries[cellKey].tree` at runtime:
//   - D-13 variant-union builder (`figma/normalizer/tree.ts:329-338`)
//   - D-33 structural-diff detector (`mdx/body/schematic.ts:466-470`)
// Before the fix, `tree` was intentionally absent from the entries-overrides
// schema, so Zod's default `.strip()` mode silently dropped it on parse and
// both features degraded silently. The schema now declares
// `tree: TreeNodeSchema.optional()` so the field survives round-trip.
// ---------------------------------------------------------------------------

describe('variantMatrix.entries[*].tree — preserved through round-trip (CR-01)', () => {
  it('variantMatrixSchema preserves a per-variant tree override on parse', () => {
    const variantTree: TreeNode = {
      kind: 'element',
      id: '1:variant',
      name: 'Wrapper',
      children: [{ kind: 'element', id: '1:child', name: 'Card', children: [] }],
    }
    const input = {
      axes: [{ name: 'size', values: ['m', 'l'], default: 'm' }],
      entries: {
        'size=l': { tree: variantTree },
      },
    } as unknown as VariantMatrix
    const result = VariantMatrixSchema.safeParse(input)
    expect(result.success).toBe(true)
    if (result.success) {
      const cell = result.data.entries['size=l'] as { tree?: TreeNode } | undefined
      expect(cell?.tree).toBeDefined()
      expect(cell?.tree?.kind).toBe('element')
      expect(cell?.tree?.name).toBe('Wrapper')
    }
  })

  it('validateIr preserves entries[*].tree through full IR round-trip', () => {
    const variantTree: TreeNode = {
      kind: 'element',
      id: '1:variant',
      name: 'Wrapper',
      children: [{ kind: 'element', id: '1:child', name: 'Card', children: [] }],
    }
    const variants = {
      axes: [{ name: 'size', values: ['m', 'l'], default: 'm' }],
      entries: {
        'size=l': { tree: variantTree },
      },
    } as unknown as VariantMatrix
    const component = buildComponent({ variants })
    const ir = buildIrWith(component)
    const result = validateIr(ir)
    const cell = result.components[0]?.variants?.entries['size=l'] as { tree?: TreeNode } | undefined
    expect(cell?.tree).toBeDefined()
    expect(cell?.tree?.kind).toBe('element')
    expect(cell?.tree?.name).toBe('Wrapper')
  })
})

// ---------------------------------------------------------------------------
// NodeBase.visibleBoundProp — optional field (D8.3-07)
//
// Phase 08.3 adds a single additive optional field to the un-exported `NodeBase`
// shape: `visibleBoundProp?: string`. The field carries the name of a host-
// component `Prop` (`kind === 'boolean'`) and gates the node's conditional
// rendering. All four node kinds (`text` / `instance` / `slot` / `element`)
// inherit the field via TypeScript structural extension, so the Zod schema
// must mirror it on EACH of the four kind sub-schemas (TextNodeSchema,
// InstanceNodeSchema, SlotNodeSchema, ElementNodeSchema).
//
// `NodeBase` stays un-exported per Phase 8.2 D-04 — the field is invisible
// to the public-surface drift tuple.
// ---------------------------------------------------------------------------

describe('visibleBoundProp — optional NodeBase field (D8.3-07)', () => {
  // Reader shim — the test literals stamp `visibleBoundProp` before the
  // type declares it (RED state) and read it back as untyped after parse.
  function readVisibleBoundProp(node: TreeNode | undefined): unknown {
    return (node as unknown as Record<string, unknown> | undefined)?.visibleBoundProp
  }

  it('treeNodeSchema accepts a TextNode carrying visibleBoundProp', () => {
    const text = {
      kind: 'text',
      id: '1:1',
      name: 'Label',
      visibleBoundProp: 'icon-leading',
    } as unknown as TreeNode
    const result = TreeNodeSchema.safeParse(text)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(readVisibleBoundProp(result.data)).toBe('icon-leading')
    }
  })

  it('treeNodeSchema accepts an InstanceNode carrying visibleBoundProp', () => {
    const instance = {
      kind: 'instance',
      id: '1:2',
      name: 'Icon',
      componentName: 'Icon',
      visibleBoundProp: 'icon-leading',
    } as unknown as TreeNode
    const result = TreeNodeSchema.safeParse(instance)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(readVisibleBoundProp(result.data)).toBe('icon-leading')
    }
  })

  it('treeNodeSchema accepts a SlotNode carrying visibleBoundProp', () => {
    const slot = {
      kind: 'slot',
      id: '1:3',
      name: 'Actions',
      slotName: 'actions',
      visibleBoundProp: 'show-actions',
    } as unknown as TreeNode
    const result = TreeNodeSchema.safeParse(slot)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(readVisibleBoundProp(result.data)).toBe('show-actions')
    }
  })

  it('treeNodeSchema accepts an ElementNode carrying visibleBoundProp', () => {
    const element = {
      kind: 'element',
      id: '1:4',
      name: 'Section',
      visibleBoundProp: 'show-section',
      children: [],
    } as unknown as TreeNode
    const result = TreeNodeSchema.safeParse(element)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(readVisibleBoundProp(result.data)).toBe('show-section')
    }
  })

  it('treeNodeSchema accepts every kind WITHOUT visibleBoundProp (truly optional)', () => {
    const text: TreeNode = { kind: 'text', id: '1:1', name: 'Label' }
    const instance: TreeNode = { kind: 'instance', id: '1:2', name: 'Icon', componentName: 'Icon' }
    const slot: TreeNode = { kind: 'slot', id: '1:3', name: 'Actions', slotName: 'actions' }
    const element: TreeNode = { kind: 'element', id: '1:4', name: 'Section', children: [] }
    expect(TreeNodeSchema.safeParse(text).success).toBe(true)
    expect(TreeNodeSchema.safeParse(instance).success).toBe(true)
    expect(TreeNodeSchema.safeParse(slot).success).toBe(true)
    expect(TreeNodeSchema.safeParse(element).success).toBe(true)
  })

  it('treeNodeSchema rejects a TextNode with non-string visibleBoundProp', () => {
    // Cast through unknown — the test verifies RUNTIME rejection, not compile-time.
    const broken: unknown = {
      kind: 'text',
      id: '1:1',
      name: 'Label',
      visibleBoundProp: 42,
    }
    const result = TreeNodeSchema.safeParse(broken)
    expect(result.success).toBe(false)
  })

  it('validateIr round-trips visibleBoundProp on ElementNode and nested TextNode', () => {
    const tree = {
      kind: 'element',
      id: 'r',
      name: 'Root',
      visibleBoundProp: 'show-card',
      children: [
        { kind: 'text', id: 't1', name: 'Label', visibleBoundProp: 'show-label' },
      ],
    } as unknown as ElementNode
    const component = buildComponent({ tree })
    const ir = buildIrWith(component)
    const result = validateIr(ir)
    const parsedRoot = result.components[0]?.tree as ElementNode | undefined
    expect(readVisibleBoundProp(parsedRoot)).toBe('show-card')
    const child = parsedRoot?.children[0] as TreeNode | undefined
    expect(child?.kind).toBe('text')
    expect(readVisibleBoundProp(child)).toBe('show-label')
  })
})

// ---------------------------------------------------------------------------
// Prop.instanceSwap.default — optional additive field (D8.4-08)
//
// Phase 08.4 adds a single additive optional field to the `Prop.instanceSwap`
// variant of the discriminated `PropSchema`: `default?: string`. The field
// carries the resolved component name of the Figma `defaultValue` for an
// INSTANCE_SWAP component property — populated by `extractProps` via the
// `componentKeyToName` lookup (D8.4-04 / D8.4-08).
//
// The shape mirrors the existing `text` variant's `default?: string` slot.
// Field-key order in the schema MUST be `kind → name → default → allowedComponents`
// (the discriminated-union variant order; rendered key order is enforced by
// the YAML keyOrder comparator at emit time, not by the schema definition).
// ---------------------------------------------------------------------------

describe('prop.instanceSwap.default — optional additive field (D8.4-08)', () => {
  it('d8.4-08: PropSchema accepts instanceSwap with default', () => {
    const result = PropSchema.safeParse({
      kind: 'instanceSwap',
      name: 'icon-leading-instance#39:111',
      default: 'icon/chevron-right',
      allowedComponents: [],
    })
    expect(result.success).toBe(true)
  })

  it('d8.4-08: PropSchema accepts instanceSwap without default (existing IR shape)', () => {
    const result = PropSchema.safeParse({
      kind: 'instanceSwap',
      name: 'icon',
      allowedComponents: [],
    })
    expect(result.success).toBe(true)
  })

  it('d8.4-08: PropSchema rejects instanceSwap with non-string default', () => {
    const result = PropSchema.safeParse({
      kind: 'instanceSwap',
      name: 'icon',
      default: 42,
      allowedComponents: [],
    })
    expect(result.success).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// NodeStyleSchema — borderWidth (Phase 08.6 D8.6-01)
//
// D-20 amendment: the 8th NodeStyle key. `borderWidth?: TokenOrLiteral` —
// structural measurement of stroke weight, NOT color. Routed via the same
// TokenOrLiteralSchema as `gap` / `radius` (token reference OR literal value).
// Backward compat: existing IR fixtures without `borderWidth` continue to
// round-trip unchanged (Zod default `.strip()` mode).
//
// Tests target the full IR round-trip via `IrSchema.parse(...)` per REQ-1 —
// the SPEC acceptance criterion is full IR parse, not isolated NodeStyleSchema
// invocation.
// ---------------------------------------------------------------------------

describe('nodeStyleSchema — borderWidth (Phase 08.6 D8.6-01)', () => {
  function readBorderWidth(tree: TreeNode | undefined): unknown {
    const root = tree as unknown as { style?: Record<string, unknown> } | undefined
    return root?.style?.borderWidth
  }

  it('irSchema round-trips a NodeStyle whose borderWidth is a literal { value: 2 }', () => {
    const tree = {
      kind: 'element',
      id: '1:1',
      name: 'Box',
      style: { borderWidth: { value: 2 } },
      children: [],
    } as unknown as TreeNode
    const component = buildComponent({ tree })
    const ir = buildIrWith(component)
    const result = IrSchema.parse(ir)
    expect(readBorderWidth(result.components[0]?.tree)).toEqual({ value: 2 })
  })

  it('irSchema round-trips a NodeStyle whose borderWidth is a token { token: "border.width.s" }', () => {
    const tree = {
      kind: 'element',
      id: '1:1',
      name: 'Box',
      style: { borderWidth: { token: 'border.width.s' } },
      children: [],
    } as unknown as TreeNode
    const component = buildComponent({ tree })
    const ir = buildIrWith(component)
    const result = IrSchema.parse(ir)
    expect(readBorderWidth(result.components[0]?.tree)).toEqual({ token: 'border.width.s' })
  })

  it('irSchema preserves backward compat: NodeStyle without borderWidth parses unchanged (regression guard)', () => {
    const tree = {
      kind: 'element',
      id: '1:1',
      name: 'Box',
      style: { gap: { token: 'spacing.md' }, radius: { value: 4 } },
      children: [],
    } as unknown as TreeNode
    const component = buildComponent({ tree })
    const ir = buildIrWith(component)
    const result = IrSchema.parse(ir)
    expect(readBorderWidth(result.components[0]?.tree)).toBeUndefined()
  })

  it('irSchema rejects a NodeStyle whose borderWidth.value is a boolean (TokenOrLiteralSchema invariant)', () => {
    const tree = {
      kind: 'element',
      id: '1:1',
      name: 'Box',
      style: { borderWidth: { value: true } },
      children: [],
    } as unknown as TreeNode
    const component = buildComponent({ tree })
    const ir = buildIrWith(component)
    expect(() => IrSchema.parse(ir)).toThrow()
  })
})
