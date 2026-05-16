import type {
  FigmaComponentNode,
  GetFileResponse,
  GetLocalVariablesResponse,
} from '../../src/client/types.ts'
import { describe, expect, it } from 'vitest'
import { defaultNormalizer } from '../../src/normalizer/index.js'
import { silentLogger } from '../helpers/silentLogger.js'

/**
 * Tests for the figma defaultNormalizer's per-axis variant default behavior
 * (D8-05): `componentPropertyDefinitions.<axis>.defaultValue` is read from the
 * COMPONENT_SET node and threaded onto `VariantMatrix.axes[i].default`.
 *
 * Per RESEARCH.md Pitfall 6, the chosen pattern is **post-mutation** in the
 * figma normalizer (single-package change) rather than extending
 * `groupVariantsHelper`'s signature in `@designspec/core`. The tests below
 * assert the post-mutation behavior end-to-end via `defaultNormalizer`.
 *
 * Failure semantics (D8-05):
 *   - `defaultValue` absent on the primary axis → omit `default` + emit warn
 *   - `defaultValue` not in `axis.values` → omit `default` + emit warn
 *   - `defaultValue` present and valid → set `axes[0].default = defaultValue`
 *   - NO first-value synthesis — empty default stays empty
 *
 * Issues raised here are `Omit<Issue, 'source'>` accumulated through the
 * defaultNormalizer's `routeIssue` helper; the figma adapter is the boundary
 * that stamps `source: 'source'` per D4-29 (verifiable via the captured logger).
 */

interface BuildSetOpts {
  /** Whether to set defaultValue on the primary axis. */
  defaultValue?: string | undefined
  /** Whether to omit defaultValue entirely (no key set). */
  omitDefaultValue?: boolean
}

/**
 * Build a minimal COMPONENT_SET fixture with TWO variant siblings on a single
 * primary axis named `Tone` with values `['Primary', 'Secondary']`. The
 * defaultValue on the property definition controls the test scenario.
 */
function makeButtonSetFixture(opts: BuildSetOpts = {}): GetFileResponse {
  const cpd: Record<string, {
    type: 'VARIANT'
    defaultValue?: string
    variantOptions?: string[]
  }> = {
    Tone: {
      type: 'VARIANT',
      variantOptions: ['Primary', 'Secondary'],
      ...(opts.omitDefaultValue
        ? {}
        : { defaultValue: opts.defaultValue ?? 'Primary' }),
    },
  }

  return {
    name: 'Default-Variant Fixture',
    lastModified: '2026-01-01T00:00:00Z',
    version: 'v1',
    schemaVersion: 0,
    styles: {},
    componentSets: {
      'button-set-key': {
        key: 'button-set-key',
        name: 'Button',
        description: 'A button with tone variants',
      },
    },
    components: {
      'button-primary-key': {
        key: 'button-primary-key',
        name: 'Tone=Primary',
        description: '',
        componentSetId: '1:10',
      },
      'button-secondary-key': {
        key: 'button-secondary-key',
        name: 'Tone=Secondary',
        description: '',
        componentSetId: '1:10',
      },
    },
    document: {
      id: '0:0',
      name: 'Document',
      type: 'DOCUMENT',
      children: [
        {
          id: '0:1',
          name: 'Page 1',
          type: 'CANVAS',
          children: [
            {
              id: '1:10',
              name: 'Button',
              type: 'COMPONENT_SET',
              componentPropertyDefinitions: cpd,
              children: [
                {
                  id: '1:11',
                  name: 'Tone=Primary',
                  type: 'COMPONENT',
                  componentPropertyDefinitions: {},
                  children: [],
                } as unknown as FigmaComponentNode,
                {
                  id: '1:12',
                  name: 'Tone=Secondary',
                  type: 'COMPONENT',
                  componentPropertyDefinitions: {},
                  children: [],
                } as unknown as FigmaComponentNode,
              ],
              // `key` is only typed on FigmaComponentNode (Figma's COMPONENT_SET
              // nodes carry a cross-file key); the rest of FigmaNodeBase is fine.
              key: 'button-set-key',
            } as unknown as FigmaComponentNode,
          ],
        },
      ],
    } as unknown as GetFileResponse['document'],
  }
}

function emptyVariables(): GetLocalVariablesResponse {
  return {
    status: 200,
    error: false,
    meta: { variables: {}, variableCollections: {} },
  }
}

/**
 * Regression tests for multi-axis inference when componentPropertyDefinitions is empty/missing.
 *
 * Bug 2 (quick-260515-b29): when a COMPONENT_SET has empty
 * `componentPropertyDefinitions` but its COMPONENT children carry
 * multi-segment names ('variant=primary, size=l, state=default'), the
 * normalizer used to silently return a single-axis stub. The fix infers
 * axes from child names and emits a warn Issue.
 *
 * 260515-cfa Task 3: now multi-axis is the default behaviour, all inferred
 * axes thread through `variants.axes` (not just the first); the
 * "flattened into notes" string is gone.
 */
describe('multi-axis inference from child names when componentPropertyDefinitions missing', () => {
  function makeMultiAxisFixture(): GetFileResponse {
    // COMPONENT_SET with empty componentPropertyDefinitions
    // Children have multi-segment names: 'variant=primary, size=l, state=default' etc.
    // Two children share variant=primary (for cross-package dedup verification, Bug 1 + Bug 2 together)
    return {
      name: 'Multi-Axis Inference Fixture',
      lastModified: '2026-01-01T00:00:00Z',
      version: 'v1',
      schemaVersion: 0,
      styles: {},
      componentSets: {
        'button-multi-set-key': {
          key: 'button-multi-set-key',
          name: 'Button',
          description: 'A button with multi-axis variants',
        },
      },
      components: {
        'btn-primary-l-key': {
          key: 'btn-primary-l-key',
          name: 'variant=primary, size=l, state=default',
          description: '',
          componentSetId: '2:10',
        },
        'btn-secondary-l-key': {
          key: 'btn-secondary-l-key',
          name: 'variant=secondary, size=l, state=default',
          description: '',
          componentSetId: '2:10',
        },
        'btn-primary-s-key': {
          key: 'btn-primary-s-key',
          name: 'variant=primary, size=s, state=hover',
          description: '',
          componentSetId: '2:10',
        },
      },
      document: {
        id: '0:0',
        name: 'Document',
        type: 'DOCUMENT',
        children: [
          {
            id: '0:1',
            name: 'Page 1',
            type: 'CANVAS',
            children: [
              {
                id: '2:10',
                name: 'Button',
                type: 'COMPONENT_SET',
                // Empty cpd — triggers the inference branch (Bug 2 fix)
                componentPropertyDefinitions: {},
                key: 'button-multi-set-key',
                children: [
                  {
                    id: '2:11',
                    name: 'variant=primary, size=l, state=default',
                    type: 'COMPONENT',
                    componentPropertyDefinitions: {},
                    children: [],
                  } as unknown as FigmaComponentNode,
                  {
                    id: '2:12',
                    name: 'variant=secondary, size=l, state=default',
                    type: 'COMPONENT',
                    componentPropertyDefinitions: {},
                    children: [],
                  } as unknown as FigmaComponentNode,
                  {
                    id: '2:13',
                    name: 'variant=primary, size=s, state=hover',
                    type: 'COMPONENT',
                    componentPropertyDefinitions: {},
                    children: [],
                  } as unknown as FigmaComponentNode,
                ],
              } as unknown as FigmaComponentNode,
            ],
          },
        ],
      } as unknown as GetFileResponse['document'],
    }
  }

  it('componentPropertyDefinitions missing — infers all axes from child names (multi-axis); emits inferred-axes warn (260515-cfa Task 3)', () => {
    const fixture = makeMultiAxisFixture()
    const { logger, captured } = silentLogger()
    const ir = defaultNormalizer(
      { file: fixture, variables: emptyVariables(), fileId: 'test-multi' },
      logger,
    )

    // 1. Merged Button Component exists
    const button = ir.components.find(c => c.name === 'Button')
    expect(button).toBeDefined()
    expect(button!.variants).not.toBeNull()

    // 2. ALL 3 inferred axes thread through (variant, size, state) in
    //    first-seen order from child-name segments.
    expect(button!.variants!.axes).toHaveLength(3)
    expect(button!.variants!.axes[0]!.name).toBe('variant')
    expect(button!.variants!.axes[1]!.name).toBe('size')
    expect(button!.variants!.axes[2]!.name).toBe('state')

    // 3. Per-axis dedup: each axis surfaces only its unique values.
    //    Three children: variant=primary (×2 children), variant=secondary
    //    → axes[0].values = ['primary','secondary'] (dedup, length 2).
    expect(button!.variants!.axes[0]!.values).toHaveLength(2)
    expect(button!.variants!.axes[0]!.values).toContain('primary')
    expect(button!.variants!.axes[0]!.values).toContain('secondary')

    // 4. Multi-axis is silent on success (no synthesized "flatten" note);
    //    the axes.length === 3 assertion above is the structural proof.
    //    Use a different string in the negative assertion so the
    //    cross-package grep gate stays clean.
    const flattenedNote = button!.notes.find(n => /multi-axis variant set/i.test(n) && /v1 single-axis/i.test(n))
    expect(flattenedNote).toBeUndefined()

    // 5. The empty-cpd inferred-axes warn SURVIVES (it's about a different
    //    fallback — useful diagnostic when cpd is missing).
    const inferenceWarn = captured.find(c =>
      c.severity === 'warn'
      && /componentPropertyDefinitions missing/i.test(c.message)
      && /inferred axes from child names/i.test(c.message),
    )
    expect(inferenceWarn).toBeDefined()
  })
})

/**
 * 260515-cfa Task 3 regression tests:
 *
 *   1. REST `node.key`-absent collapse (Bug A): a REST-shaped file with
 *      2 distinct COMPONENT_SETs produces 2 separate merged Components,
 *      NOT 1 collapsed mega-Component.
 *   2. Multi-axis cpd: 3 VARIANT entries → axes.length === 3; values
 *      deduped per axis; `notes` does NOT contain "flattened into notes".
 *   3. Multi-axis defaults: per-axis validation (valid / invalid / absent)
 *      with warns surfacing on the figma adapter's logger.
 */
describe('rEST node.key-absent collapse regression (260515-cfa Task 3 / Bug A)', () => {
  function makeTwoSetRESTFixture(): GetFileResponse {
    // REST-shape fixture: tree nodes have `key` ABSENT; outer Records
    // keyed by nodeId with hashes in inner `.key`. Two distinct
    // COMPONENT_SETs (Button + Card), each with 2 children.
    return {
      name: 'REST Two-Set Fixture',
      lastModified: '2026-01-01T00:00:00Z',
      version: 'v1',
      schemaVersion: 0,
      styles: {},
      componentSets: {
        // REST: outer key is nodeId.
        '37:74': { key: 'hash-button-set', name: 'Button', description: '' },
        '37:99': { key: 'hash-card-set', name: 'Card', description: '' },
      },
      components: {
        '69:101': { key: 'hash-button-primary', name: 'Variant=Primary', description: '', componentSetId: '37:74' },
        '69:102': { key: 'hash-button-secondary', name: 'Variant=Secondary', description: '', componentSetId: '37:74' },
        '69:201': { key: 'hash-card-light', name: 'Tone=Light', description: '', componentSetId: '37:99' },
        '69:202': { key: 'hash-card-dark', name: 'Tone=Dark', description: '', componentSetId: '37:99' },
      },
      document: {
        id: '0:0',
        name: 'Document',
        type: 'DOCUMENT',
        children: [
          {
            id: '0:1',
            name: 'Page 1',
            type: 'CANVAS',
            children: [
              {
                id: '37:74',
                name: 'Button',
                type: 'COMPONENT_SET',
                // NO .key on tree (REST shape).
                componentPropertyDefinitions: { Variant: { type: 'VARIANT', defaultValue: 'Primary' } },
                children: [
                  { id: '69:101', name: 'Variant=Primary', type: 'COMPONENT', componentPropertyDefinitions: {}, children: [] } as unknown as FigmaComponentNode,
                  { id: '69:102', name: 'Variant=Secondary', type: 'COMPONENT', componentPropertyDefinitions: {}, children: [] } as unknown as FigmaComponentNode,
                ],
              } as unknown as FigmaComponentNode,
              {
                id: '37:99',
                name: 'Card',
                type: 'COMPONENT_SET',
                componentPropertyDefinitions: { Tone: { type: 'VARIANT', defaultValue: 'Light' } },
                children: [
                  { id: '69:201', name: 'Tone=Light', type: 'COMPONENT', componentPropertyDefinitions: {}, children: [] } as unknown as FigmaComponentNode,
                  { id: '69:202', name: 'Tone=Dark', type: 'COMPONENT', componentPropertyDefinitions: {}, children: [] } as unknown as FigmaComponentNode,
                ],
              } as unknown as FigmaComponentNode,
            ],
          },
        ],
      } as unknown as GetFileResponse['document'],
    }
  }

  it('rEST file with `key` absent on tree nodes produces 2 separate merged Components (not 1 collapsed mega-Component)', () => {
    const fixture = makeTwoSetRESTFixture()
    const { logger } = silentLogger()
    const ir = defaultNormalizer(
      { file: fixture, variables: emptyVariables(), fileId: 'test-rest-collapse' },
      logger,
    )
    // Each COMPONENT_SET produces its own merged Component. Pre-fix
    // (Map<undefined, lastSetKey> collapse): only 1 mega-Component would
    // exist named after whichever set ran last.
    const button = ir.components.find(c => c.name === 'Button')
    const card = ir.components.find(c => c.name === 'Card')
    expect(button).toBeDefined()
    expect(card).toBeDefined()
    expect(button!.variants?.axes).toHaveLength(1)
    expect(card!.variants?.axes).toHaveLength(1)
    expect(button!.variants?.axes[0]?.values.sort()).toEqual(['Primary', 'Secondary'])
    expect(card!.variants?.axes[0]?.values.sort()).toEqual(['Dark', 'Light'])
  })
})

describe('multi-axis VARIANT cpd grouping + defaults (260515-cfa Task 3)', () => {
  /**
   * Build a 3-axis variant set (variant × size × state) with 12 children.
   * Uses plugin-shape `.key` populated on tree nodes — REST shape is
   * exercised separately above.
   */
  function makeThreeAxisFixture(opts: {
    variantDefault?: string | undefined
    sizeDefault?: string | undefined
    stateDefault?: string | undefined
    omitStateDefault?: boolean
  } = {}): GetFileResponse {
    const variantCpd: Record<string, { type: 'VARIANT', defaultValue?: string, variantOptions?: string[] }> = {
      Variant: { type: 'VARIANT', variantOptions: ['primary', 'secondary'], ...(opts.variantDefault !== undefined ? { defaultValue: opts.variantDefault } : {}) },
      Size: { type: 'VARIANT', variantOptions: ['s', 'm', 'l'], ...(opts.sizeDefault !== undefined ? { defaultValue: opts.sizeDefault } : {}) },
      State: { type: 'VARIANT', variantOptions: ['default', 'hover'], ...(opts.omitStateDefault ? {} : opts.stateDefault !== undefined ? { defaultValue: opts.stateDefault } : {}) },
    }

    const variants = ['primary', 'secondary']
    const sizes = ['s', 'm', 'l']
    const states = ['default', 'hover']

    let nodeIdx = 100
    const componentsRecord: Record<string, { key: string, name: string, description: string, componentSetId: string }> = {}
    const childNodes = []
    for (const v of variants) {
      for (const s of sizes) {
        for (const st of states) {
          const key = `btn-${v}-${s}-${st}-key`
          const name = `Variant=${v}, Size=${s}, State=${st}`
          componentsRecord[key] = { key, name, description: '', componentSetId: '3:10' }
          childNodes.push({
            id: `3:${nodeIdx++}`,
            key,
            name,
            type: 'COMPONENT',
            componentPropertyDefinitions: {},
            children: [],
          } as unknown as FigmaComponentNode)
        }
      }
    }

    return {
      name: 'Three-Axis Fixture',
      lastModified: '2026-01-01T00:00:00Z',
      version: 'v1',
      schemaVersion: 0,
      styles: {},
      componentSets: {
        'button-three-axis-key': { key: 'button-three-axis-key', name: 'Button', description: '' },
      },
      components: componentsRecord,
      document: {
        id: '0:0',
        name: 'Document',
        type: 'DOCUMENT',
        children: [
          {
            id: '0:1',
            name: 'Page 1',
            type: 'CANVAS',
            children: [
              {
                id: '3:10',
                key: 'button-three-axis-key',
                name: 'Button',
                type: 'COMPONENT_SET',
                componentPropertyDefinitions: variantCpd,
                children: childNodes,
              } as unknown as FigmaComponentNode,
            ],
          },
        ],
      } as unknown as GetFileResponse['document'],
    }
  }

  it('three VARIANT cpd entries → variants.axes.length === 3, per-axis names in cpd order, values deduped, no synthesized flatten note', () => {
    const fixture = makeThreeAxisFixture({ variantDefault: 'primary', sizeDefault: 'm', stateDefault: 'default' })
    const { logger } = silentLogger()
    const ir = defaultNormalizer(
      { file: fixture, variables: emptyVariables(), fileId: 'test-multi-axis' },
      logger,
    )
    const button = ir.components.find(c => c.name === 'Button')
    expect(button).toBeDefined()
    expect(button!.variants).not.toBeNull()
    expect(button!.variants!.axes).toHaveLength(3)
    expect(button!.variants!.axes[0]!.name).toBe('variant')
    expect(button!.variants!.axes[1]!.name).toBe('size')
    expect(button!.variants!.axes[2]!.name).toBe('state')
    expect(button!.variants!.axes[0]!.values.sort()).toEqual(['primary', 'secondary'])
    expect(button!.variants!.axes[1]!.values.sort()).toEqual(['l', 'm', 's'])
    expect(button!.variants!.axes[2]!.values.sort()).toEqual(['default', 'hover'])
    // Pre-fix `pickVariantAxis` would push a synthesized "Multi-axis
    // variant set ... v1 single-axis" note onto the merged Component for
    // multi-axis input. Multi-axis is now silent on success — no such
    // note exists. The axes.length === 3 assertion above is the canonical
    // structural proof; this negative is a belt-and-braces check.
    expect(button!.notes.some(n => /multi-axis variant set/i.test(n) && /v1 single-axis/i.test(n))).toBe(false)
  })

  it('per-axis defaults: valid → assign; invalid → omit + warn; absent → omit + warn (260515-cfa Task 3, D8-05 invariant)', () => {
    // variantDefault valid; sizeDefault invalid ('invalid-size' not in [s,m,l]);
    // stateDefault omitted entirely.
    const fixture = makeThreeAxisFixture({
      variantDefault: 'primary',
      sizeDefault: 'invalid-size',
      omitStateDefault: true,
    })
    const { logger, captured } = silentLogger()
    const ir = defaultNormalizer(
      { file: fixture, variables: emptyVariables(), fileId: 'test-multi-axis-defaults' },
      logger,
    )
    const button = ir.components.find(c => c.name === 'Button')!
    expect(button.variants!.axes[0]!.default).toBe('primary')
    expect(button.variants!.axes[1]!.default).toBeUndefined()
    expect(button.variants!.axes[2]!.default).toBeUndefined()
    // Invalid-default warn: references the bad value `invalid-size`.
    const invalidWarns = captured.filter(c => c.severity === 'warn' && c.message.includes('invalid-size'))
    expect(invalidWarns.length).toBeGreaterThanOrEqual(1)
    // Missing-default warn: references the state axis name + 'source defaultValue is missing'.
    const missingWarns = captured.filter(c =>
      c.severity === 'warn'
      && /source defaultValue is missing/i.test(c.message)
      && c.message.includes('state'),
    )
    expect(missingWarns.length).toBeGreaterThanOrEqual(1)
  })
})

describe('per-axis variant default (D8-05)', () => {
  it('test 1: COMPONENT_SET with valid defaultValue produces axes[0].default = "Primary"', () => {
    const fixture = makeButtonSetFixture({ defaultValue: 'Primary' })
    const { logger } = silentLogger()
    const ir = defaultNormalizer(
      { file: fixture, variables: emptyVariables(), fileId: 'test' },
      logger,
    )
    const button = ir.components.find(c => c.name === 'Button')
    expect(button).toBeDefined()
    expect(button!.variants).not.toBeNull()
    expect(button!.variants!.axes.length).toBeGreaterThanOrEqual(1)
    expect(button!.variants!.axes[0]!.default).toBe('Primary')
  })

  it('test 2: missing defaultValue → axes[0].default is strictly undefined AND one warn Issue raised', () => {
    const fixture = makeButtonSetFixture({ omitDefaultValue: true })
    const { logger, captured } = silentLogger()
    const ir = defaultNormalizer(
      { file: fixture, variables: emptyVariables(), fileId: 'test' },
      logger,
    )
    const button = ir.components.find(c => c.name === 'Button')
    expect(button).toBeDefined()
    expect(button!.variants).not.toBeNull()
    // Strict-equal undefined — the figma normalizer MUST NOT synthesize a
    // default from axis.values[0] (no first-value-synthesis rule, D8-05).
    expect(button!.variants!.axes[0]!.default).toBeUndefined()

    // Exactly one warn whose message identifies the missing-default scenario
    // and references the component name. The figma adapter stamps source via
    // routeIssue → log.warn, so the captured logger sees a warn entry whose
    // payload mentions the component.
    const defaultWarns = captured.filter(c =>
      c.severity === 'warn'
      && /default/i.test(c.message)
      && c.message.includes('Button'),
    )
    expect(defaultWarns.length).toBeGreaterThanOrEqual(1)
  })

  it('test 3: invalid defaultValue (not in axis.values) → axes[0].default omitted AND warn referencing the bad value', () => {
    const fixture = makeButtonSetFixture({ defaultValue: 'phantom' })
    const { logger, captured } = silentLogger()
    const ir = defaultNormalizer(
      { file: fixture, variables: emptyVariables(), fileId: 'test' },
      logger,
    )
    const button = ir.components.find(c => c.name === 'Button')
    expect(button).toBeDefined()
    expect(button!.variants).not.toBeNull()
    expect(button!.variants!.axes[0]!.default).toBeUndefined()
    // Warn message must surface the invalid default value 'phantom' (so users
    // know what Figma sent vs what the IR rejected).
    const phantomWarns = captured.filter(c =>
      c.severity === 'warn' && c.message.includes('phantom'),
    )
    expect(phantomWarns.length).toBeGreaterThanOrEqual(1)
  })

  it('test 4: no first-value synthesis — when defaultValue absent, default stays strictly undefined (not "Primary")', () => {
    const fixture = makeButtonSetFixture({ omitDefaultValue: true })
    const { logger } = silentLogger()
    const ir = defaultNormalizer(
      { file: fixture, variables: emptyVariables(), fileId: 'test' },
      logger,
    )
    const button = ir.components.find(c => c.name === 'Button')
    expect(button).toBeDefined()
    expect(button!.variants).not.toBeNull()
    // Even though `axes[0].values[0] === 'Primary'`, the IR's `default` field
    // must NOT auto-derive from it — D8-05 forbids the first-value heuristic.
    expect(button!.variants!.axes[0]!.values[0]).toBe('Primary')
    expect(button!.variants!.axes[0]!.default).not.toBe('Primary')
    expect(button!.variants!.axes[0]!.default).toBeUndefined()
  })
})

/**
 * Per-cell entries population end-to-end (quick-260515-h0l Task 3).
 *
 * REST-shape multi-axis fixture with per-child `boundVariables` on `fills`
 * → after `defaultNormalizer`, `button.variants.entries[cellKey].tokensUsed`
 * contains the expected dot-path token names for each populated cell. The
 * figma adapter's `extractTokenRefs` walks `fills[0].boundVariables.color`
 * (resolved via the tokenIdLookup); `groupVariantsHelper` then accumulates
 * those per-child arrays into `entries[cellKey]` (Task 1).
 *
 * NO figma-side code changes — this is integration coverage of the
 * core (Task 1) + figma extract + variables-resolution pipeline.
 */
describe('per-cell entries population end-to-end (quick-260515-h0l Task 3)', () => {
  /**
   * Build a 2-axis variant set (variant × state) with 4 children. Two of the
   * 4 children carry `fills` with `boundVariables` so extractTokenRefs picks
   * up their bound colors and threads them into `tokensUsed`. The cellKey
   * format that the merge produces is `variant=...,state=...`.
   *
   * Bound variable ids point at the `variablesWithBindings` response below
   * which maps them to dot-path names (`action/primary/background` →
   * `action.primary.background` after the slash-to-dot rewrite).
   */
  function makeTwoAxisFixtureWithTokens(): GetFileResponse {
    const variantCpd: Record<string, { type: 'VARIANT', defaultValue?: string, variantOptions?: string[] }> = {
      Variant: { type: 'VARIANT', variantOptions: ['primary', 'secondary'], defaultValue: 'primary' },
      State: { type: 'VARIANT', variantOptions: ['default', 'hover'], defaultValue: 'default' },
    }

    /** Helper: build a child node, optionally with a single bound fill color. */
    function makeChild(
      nodeId: string,
      key: string,
      name: string,
      boundColorId: string | undefined,
    ): FigmaComponentNode {
      const node: Record<string, unknown> = {
        id: nodeId,
        key,
        name,
        type: 'COMPONENT',
        componentPropertyDefinitions: {},
        children: [],
      }
      if (boundColorId !== undefined) {
        node.fills = [{
          type: 'SOLID',
          boundVariables: { color: { type: 'VARIABLE_ALIAS', id: boundColorId } },
        }]
      }
      return node as unknown as FigmaComponentNode
    }

    const childNodes: FigmaComponentNode[] = [
      // primary/default: bound to action.primary.background
      makeChild('4:101', 'btn-primary-default', 'Variant=primary, State=default', 'VariableID:1:1'),
      // primary/hover: bound to action.primary.background-hover
      makeChild('4:102', 'btn-primary-hover', 'Variant=primary, State=hover', 'VariableID:1:2'),
      // secondary/default: no bound fill (empty tokensUsed)
      makeChild('4:103', 'btn-secondary-default', 'Variant=secondary, State=default', undefined),
      // secondary/hover: no bound fill (empty tokensUsed)
      makeChild('4:104', 'btn-secondary-hover', 'Variant=secondary, State=hover', undefined),
    ]

    const componentsRecord: Record<string, { key: string, name: string, description: string, componentSetId: string }> = {}
    for (const child of childNodes) {
      componentsRecord[child.key] = { key: child.key, name: child.name, description: '', componentSetId: '4:10' }
    }

    return {
      name: 'Two-Axis Fixture With Tokens',
      lastModified: '2026-01-01T00:00:00Z',
      version: 'v1',
      schemaVersion: 0,
      styles: {},
      componentSets: {
        'button-h0l-key': { key: 'button-h0l-key', name: 'Button', description: '' },
      },
      components: componentsRecord,
      document: {
        id: '0:0',
        name: 'Document',
        type: 'DOCUMENT',
        children: [
          {
            id: '0:1',
            name: 'Page 1',
            type: 'CANVAS',
            children: [
              {
                id: '4:10',
                key: 'button-h0l-key',
                name: 'Button',
                type: 'COMPONENT_SET',
                componentPropertyDefinitions: variantCpd,
                children: childNodes,
              } as unknown as FigmaComponentNode,
            ],
          },
        ],
      } as unknown as GetFileResponse['document'],
    }
  }

  /** Build a same-shape fixture but with NO boundVariables on any child. */
  function makeTwoAxisFixtureNoTokens(): GetFileResponse {
    const fixture = makeTwoAxisFixtureWithTokens()
    // Strip every child's `fills` so extractTokenRefs surfaces no tokens.
    const setNode = (fixture.document.children![0] as FigmaComponentNode).children![0] as unknown as FigmaComponentNode
    for (const child of setNode.children ?? []) {
      const c = child as unknown as { fills?: unknown }
      delete c.fills
    }
    return fixture
  }

  /**
   * Variables response with 2 records mapping the bound ids to dot-path names.
   * `normalizeTokens` rewrites slashes to dots so `action/primary/background`
   * becomes `action.primary.background` in the tokenIdLookup.
   */
  function variablesWithBindings(): GetLocalVariablesResponse {
    return {
      status: 200,
      error: false,
      meta: {
        variables: {
          'VariableID:1:1': {
            id: 'VariableID:1:1',
            key: 'var-key-1-1',
            name: 'action/primary/background',
            resolvedType: 'COLOR',
            valuesByMode: { 'mode-1': { r: 0, g: 0, b: 0, a: 1 } },
            variableCollectionId: 'coll-1',
          },
          'VariableID:1:2': {
            id: 'VariableID:1:2',
            key: 'var-key-1-2',
            name: 'action/primary/background-hover',
            resolvedType: 'COLOR',
            valuesByMode: { 'mode-1': { r: 0, g: 0, b: 0, a: 1 } },
            variableCollectionId: 'coll-1',
          },
        },
        variableCollections: {
          'coll-1': {
            id: 'coll-1',
            key: 'coll-key-1',
            name: 'action',
            modes: [{ modeId: 'mode-1', name: 'Light' }],
            defaultModeId: 'mode-1',
          },
        },
      },
    }
  }

  it('test 1 — per-child boundVariables flow into entries[cellKey].tokensUsed via extractTokenRefs → groupVariantsHelper', () => {
    const fixture = makeTwoAxisFixtureWithTokens()
    const { logger } = silentLogger()
    const ir = defaultNormalizer(
      { file: fixture, variables: variablesWithBindings(), fileId: 'test-h0l-tokens' },
      logger,
    )
    const button = ir.components.find(c => c.name === 'Button')
    expect(button).toBeDefined()
    expect(button!.variants).not.toBeNull()
    const entries = button!.variants!.entries
    // cellKey format: "${name}=${value}" joined by "," in axes order
    // (variant first, then state — cpd insertion order).
    expect(entries['variant=primary,state=default']).toEqual({
      tokensUsed: [
        { property: 'background', tokenName: 'action.primary.background' },
      ],
    })
    expect(entries['variant=primary,state=hover']).toEqual({
      tokensUsed: [
        { property: 'background', tokenName: 'action.primary.background-hover' },
      ],
    })
    // Unbound children produce empty tokensUsed (but still present as cells).
    expect(entries['variant=secondary,state=default']).toEqual({ tokensUsed: [] })
    expect(entries['variant=secondary,state=hover']).toEqual({ tokensUsed: [] })
  })

  it('test 2 — top-level Component.tokensUsed contains the Set-deduped union of per-cell tokens', () => {
    const fixture = makeTwoAxisFixtureWithTokens()
    const { logger } = silentLogger()
    const ir = defaultNormalizer(
      { file: fixture, variables: variablesWithBindings(), fileId: 'test-h0l-union' },
      logger,
    )
    const button = ir.components.find(c => c.name === 'Button')!
    // 2 distinct (property, tokenName) tuples across all 4 cells.
    expect(button.tokensUsed).toHaveLength(2)
    expect(button.tokensUsed).toContainEqual({ property: 'background', tokenName: 'action.primary.background' })
    expect(button.tokensUsed).toContainEqual({ property: 'background', tokenName: 'action.primary.background-hover' })
  })

  it('test 3 — defensive: zero boundVariables → every entries[cellKey].tokensUsed is empty AND top-level tokensUsed is empty', () => {
    const fixture = makeTwoAxisFixtureNoTokens()
    const { logger } = silentLogger()
    const ir = defaultNormalizer(
      { file: fixture, variables: variablesWithBindings(), fileId: 'test-h0l-empty' },
      logger,
    )
    const button = ir.components.find(c => c.name === 'Button')!
    expect(button.tokensUsed).toEqual([])
    // entries are still present — one Partial<Component> per sorted sibling
    // — but every tokensUsed array is empty.
    const entries = button.variants!.entries
    expect(Object.keys(entries)).toHaveLength(4)
    for (const cellKey of Object.keys(entries)) {
      expect(entries[cellKey]).toEqual({ tokensUsed: [] })
    }
  })
})

/**
 * WR-01 (08.4-REVIEW): regression — the override loop in defaultNormalizer
 * must also normalise the node-id keyed entries written by D8.4-04's
 * parent-set walk in `buildComponentKeyToName`.
 *
 * Pre-fix bug surface: when a COMPONENT_SET's name contains `=` (rare but
 * legal in Figma), D8.4-04 stored the RAW name at the variant-cell's
 * node-id slot in `componentKeyToName`. The original override loop only
 * iterated `extracted` nodes keyed by `e.node.key` (the resolved cross-file
 * hash), so it never touched the node-id slot — the RAW name survived and
 * surfaced verbatim as `InstanceNode.componentName` in the IR tree
 * (`tree.ts:198`), where `mdx/render.ts:deriveComposition` then joined it
 * against the normalised `Component.name` set and produced a dangling
 * composition entry.
 *
 * The fix at `normalizer/index.ts:99-122` re-normalises the producer's
 * resolved value at the node-id slot (preserving D8.4-04 / D8.4-05
 * semantics — the producer decides parent-set walk vs. silent fallback;
 * the normaliser only strips `=…`). The standard `"Foo"`-cased COMPONENT_SET
 * regression in `makeTwoAxisFixtureWithTokens` (above) does NOT exercise
 * this branch because `normalizeComponentName("Foo")` is identity. This
 * test pins the `=`-bearing case explicitly so the override is observable.
 */
describe('wR-01 (08.4-REVIEW): override loop normalises node-id branch (parent-set name with `=`)', () => {
  /**
   * Build a fixture where:
   *   - COMPONENT_SET "Foo=Bar" (id `9:10`) — name contains `=` so
   *     `normalizeComponentName("Foo=Bar") === "Foo"`.
   *   - Two variant cells (`9:11`, `9:12`) — minimum for groupVariantsHelper
   *     to produce a merged Component.
   *   - A standalone host COMPONENT (`9:20`) containing one INSTANCE child
   *     whose `componentId` is the node-id of variant cell `9:11`. The
   *     downstream `tree.ts:191` resolves this via
   *     `ctx.componentKeyToName.get('9:11')` — that lookup is where the
   *     override fix lands.
   *
   * Without the fix, `lookup.get('9:11') === "Foo=Bar"` (RAW) and the
   * InstanceNode in `host.tree` carries `componentName: "Foo=Bar"`.
   * With the fix, the override loop re-normalises so the lookup returns
   * `"Foo"`, matching the merged Component's normalised `name`.
   */
  function makeFixtureWithEqualsInSetName(): GetFileResponse {
    return {
      name: 'WR-01 Equals Fixture',
      lastModified: '2026-01-01T00:00:00Z',
      version: 'v1',
      schemaVersion: 0,
      styles: {},
      componentSets: {
        '9:10': { key: 'set-key-foobar', name: 'Foo=Bar', description: '' },
      },
      components: {
        '9:11': { key: 'cell-a-key', name: 'Tone=Primary', description: '', componentSetId: '9:10' },
        '9:12': { key: 'cell-b-key', name: 'Tone=Secondary', description: '', componentSetId: '9:10' },
        '9:20': { key: 'host-key', name: 'Host', description: '' },
      },
      document: {
        id: '0:0',
        name: 'Document',
        type: 'DOCUMENT',
        children: [
          {
            id: '0:1',
            name: 'Page 1',
            type: 'CANVAS',
            children: [
              {
                id: '9:10',
                key: 'set-key-foobar',
                name: 'Foo=Bar',
                type: 'COMPONENT_SET',
                componentPropertyDefinitions: { Tone: { type: 'VARIANT', defaultValue: 'Primary', variantOptions: ['Primary', 'Secondary'] } },
                children: [
                  { id: '9:11', key: 'cell-a-key', name: 'Tone=Primary', type: 'COMPONENT', componentPropertyDefinitions: {}, children: [] } as unknown as FigmaComponentNode,
                  { id: '9:12', key: 'cell-b-key', name: 'Tone=Secondary', type: 'COMPONENT', componentPropertyDefinitions: {}, children: [] } as unknown as FigmaComponentNode,
                ],
              } as unknown as FigmaComponentNode,
              {
                id: '9:20',
                key: 'host-key',
                name: 'Host',
                type: 'COMPONENT',
                componentPropertyDefinitions: {},
                children: [
                  // INSTANCE referencing the variant-cell BY NODE-ID
                  // (`componentId`, NOT `componentKey`). Per RESEARCH §D8.3-06
                  // and tree.ts:168-174, this is the canonical in-file shape:
                  // 100 % of REST-path INSTANCEs carry only `componentId`.
                  // The downstream lookup at tree.ts:191 reads the node-id
                  // slot in `componentKeyToName` — exactly where the WR-01
                  // override now applies.
                  { id: '9:21', name: 'VariantInstance', type: 'INSTANCE', componentId: '9:11' } as unknown as FigmaComponentNode,
                ],
              } as unknown as FigmaComponentNode,
            ],
          },
        ],
      } as unknown as GetFileResponse['document'],
    }
  }

  it('wR-01: InstanceNode.componentName is the normalised parent-set name even when the raw set name contains `=`', () => {
    const fixture = makeFixtureWithEqualsInSetName()
    const { logger } = silentLogger()
    const ir = defaultNormalizer(
      { file: fixture, variables: emptyVariables(), fileId: 'test-wr-01-equals' },
      logger,
    )
    // The merged Component carries the normalised set name (this works
    // pre-fix already via line 148 `normalizeComponentName(setNode.name)`).
    const merged = ir.components.find(c => c.name === 'Foo')
    expect(merged).toBeDefined()

    // Find the host COMPONENT. With the WR-01 fix in place, the InstanceNode
    // inside `host.tree` carries `componentName: "Foo"` (the normalised
    // parent-set name resolved via the node-id slot). Without the fix, this
    // would be `"Foo=Bar"` (the RAW set name as stored by D8.4-04's branch).
    const host = ir.components.find(c => c.name === 'Host')
    expect(host).toBeDefined()

    // Locate the InstanceNode in host.tree (the root is an ElementNode after
    // collapseTree per Phase 08.2 D-12/D-13; INSTANCE descendants are kept).
    function findInstance(n: import('@designspec/core').TreeNode): import('@designspec/core').InstanceNode | undefined {
      if (n.kind === 'instance')
        return n
      if (n.kind === 'element') {
        for (const c of n.children) {
          const hit = findInstance(c)
          if (hit)
            return hit
        }
      }
      return undefined
    }
    const inst = findInstance(host!.tree)
    expect(inst).toBeDefined()
    expect(inst!.componentName).toBe('Foo')
    // Defensive: the raw, pre-normalisation name MUST NOT leak through.
    expect(inst!.componentName).not.toBe('Foo=Bar')
  })
})
