/**
 * Schema additivity tests for D8-01 / D8-02 (Phase 8 Plan 01).
 *
 * These tests cover the two additive IR extensions introduced by ADR-0008:
 *   - `Component.composition: string[]` — sub-component names referenced inside this component.
 *   - `VariantMatrix.axes[i].default?: string` — optional per-axis default value.
 *
 * Patterns:
 *   - Accept-cases call `ComponentSchema.safeParse(...)` / `VariantMatrixSchema.safeParse(...)`
 *     (no Ir-wrapping needed — these tests target the field-level validation surface).
 *   - Reject-cases pass deliberately-malformed inputs (`unknown` to bypass TS) and assert
 *     `result.success === false`, mirroring the negative-path pattern from
 *     `tests/ir/validate.test.ts`.
 *   - The accept-cases also pass through `unknown` because the new fields are not yet
 *     present on the `Component` / axis-literal types in RED state. Once Task 2 lands,
 *     the cast-through-unknown becomes redundant but harmless — it doesn't gate GREEN.
 *
 * RED state contract:
 *   - Schemas in `schema.ts` do not yet declare `composition` or the axis-level `default`,
 *     so Zod's default `.strip()` silently drops these fields on parse.
 *   - The accept-case assertions look up the new fields on the parsed output via an
 *     indexed-access cast; they expect the populated value to survive the round-trip.
 *     Under RED, the field is stripped and the assertion fails (`undefined` vs expected).
 *   - The reject-case assertions push deliberately-broken values; without the schema
 *     declaring the field, Zod accepts them by stripping. Assertion `success === false`
 *     fails under RED. After Task 2, the schema rejects the broken value and the assertion
 *     turns GREEN.
 */
import type { Component, Ir, VariantMatrix } from '../../src/ir/types.ts'
import { describe, expect, it } from 'vitest'
import { ComponentSchema, VariantMatrixSchema } from '../../src/ir/schema.js'
import { validateIr } from '../../src/ir/validate.js'

// ---------------------------------------------------------------------------
// Builder helpers — minimal valid fixtures we can mutate per test.
// ---------------------------------------------------------------------------

/**
 * Returns a minimal valid `Component`. Overrides are applied via spread on an
 * already-typed object; the result is cast through `unknown` so callers may
 * stamp the not-yet-declared `composition` field on the literal without the
 * compiler complaining (RED-state requirement).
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
    composition: [],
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
// Component.composition (D8-01)
// ---------------------------------------------------------------------------

describe('component.composition (D8-01)', () => {
  it('validateIr accepts a Component with composition: [IconButton, Logo] (sorted strings)', () => {
    const component = buildComponent({ composition: ['IconButton', 'Logo'] })
    const ir = buildIrWith(component)
    const result = validateIr(ir)
    expect(result.components[0]).toBeDefined()
    // After Task 2, composition flows through validateIr and is visible on the output.
    expect(readComposition(result.components[0])).toEqual(['IconButton', 'Logo'])
  })

  it('componentSchema accepts a Component with composition: [] (empty array)', () => {
    const input = buildComponent({ composition: [] })
    const result = ComponentSchema.safeParse(input)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(readComposition(result.data)).toEqual([])
    }
  })

  it('componentSchema rejects a Component whose composition contains a non-string (e.g. 42)', () => {
    // Deliberately-broken input bypasses TS via `unknown` — matches the negative-path
    // pattern from tests/ir/validate.test.ts.
    const broken: unknown = {
      id: 'cmp-broken',
      name: 'Broken',
      source: { figmaKey: 'k', figmaName: 'F', nodeId: 'n' },
      props: [],
      slots: [],
      tokensUsed: [],
      notes: [],
      variants: null,
      composition: [42],
    }
    const result = ComponentSchema.safeParse(broken)
    expect(result.success).toBe(false)
  })

  it('validateIr surfaces a path error when composition contains a non-string', () => {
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
        composition: [42],
      }],
    }
    // composition[0] must surface in the prettified error path.
    expect(() => validateIr(broken)).toThrow(/components\[0\]\.composition/)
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
