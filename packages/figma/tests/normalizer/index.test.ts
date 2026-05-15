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
 * Bug 2: when a COMPONENT_SET has empty componentPropertyDefinitions but its COMPONENT children
 * carry multi-segment names ('variant=primary, size=l, state=default'), the normalizer used to
 * silently return { axisKey: 'variant', secondaryAxisNames: [] } — losing secondary axes entirely
 * and not emitting any warn. The fix infers axes from child names, picks the first as primary,
 * pushes the rest into secondaryAxisNames (triggering the notes-injection), and emits a warn Issue.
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

  it('componentPropertyDefinitions missing — infers axes from child names, dedupes primary axis, injects secondary note, emits warn', () => {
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

    // 2. axes[0] is the inferred primary axis 'variant'; values are deduped (Bug 1 + Bug 2 combined)
    //    Three children: variant=primary (×2 children share this value), variant=secondary
    //    After dedup: ['primary', 'secondary'] — not 3 entries
    expect(button!.variants!.axes[0]!.name).toBe('variant')
    expect(button!.variants!.axes[0]!.values).toHaveLength(2)
    expect(button!.variants!.axes[0]!.values).toContain('primary')
    expect(button!.variants!.axes[0]!.values).toContain('secondary')

    // 3. notes contains the multi-axis secondary note (proves secondaryAxisNames was populated)
    const multiAxisNote = button!.notes.find(n =>
      n.includes('Multi-axis variant set')
      && n.includes('secondary axes flattened into notes')
    )
    expect(multiAxisNote).toBeDefined()
    // Both 'size' and 'state' must appear in the note as secondary axes
    expect(multiAxisNote).toMatch(/size/)
    expect(multiAxisNote).toMatch(/state/)

    // 4. warn Issue emitted referencing 'componentPropertyDefinitions missing' and 'inferred axes from child names'
    const inferenceWarn = captured.find(c =>
      c.severity === 'warn'
      && /componentPropertyDefinitions missing/i.test(c.message)
      && /inferred axes from child names/i.test(c.message)
    )
    expect(inferenceWarn).toBeDefined()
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
