/**
 * Unit tests for `namingConvention` — covers the dot-path regex (Phase 7
 * WR-04 fix) and the PascalCase rule.
 *
 * The check stamps `source: 'validate'` on every Issue it produces;
 * tests that walk the Issue body assert the stamp is preserved.
 */
import type { Ir, TokenCollection, TokenVariable } from '@designspec/core'
import { describe, expect, it } from 'vitest'
import { namingConvention } from './namingConvention.js'

function makeIr(opts: {
  componentNames?: string[]
  tokenNames?: string[]
}): Ir {
  const components = (opts.componentNames ?? []).map((name, i) => ({
    id: `C-${i}`,
    name,
    description: '',
    source: { figmaKey: `F-${i}`, figmaName: name, nodeId: `1:${i}` },
    props: [],
    slots: [],
    tokensUsed: [],
    variants: null,
    notes: [],
    tree: { kind: 'element' as const, id: `1:${i}`, name, children: [] },
  }))
  const variables: TokenVariable[] = (opts.tokenNames ?? []).map((name, i) => ({
    id: `T-${i}`,
    name,
    type: 'COLOR',
    valuesByMode: {},
  } as unknown as TokenVariable))
  const tokens: TokenCollection[] = variables.length > 0
    ? [{
        id: 'col-1',
        name: 'colors',
        defaultModeId: 'm1',
        modes: [{ modeId: 'm1', name: 'default' }],
        variables,
      } as unknown as TokenCollection]
    : []
  return {
    source: {
      kind: 'figma',
      fileId: 'F-TEST',
      pulledAt: '2026-01-01T00:00:00.000Z',
      designspecVersion: '0.6.0',
    } as unknown as Ir['source'],
    components,
    tokens,
  } as Ir
}

describe('namingConvention — components (PascalCase)', () => {
  it('accepts canonical PascalCase component names', () => {
    const ir = makeIr({ componentNames: ['Button', 'Card', 'PrimaryNavBar'] })
    const issues = namingConvention(ir)
    expect(issues.filter(i => i.message.includes('PascalCase'))).toHaveLength(0)
  })

  it('flags camelCase / snake_case / lower-prefix component names', () => {
    const ir = makeIr({ componentNames: ['badName', 'snake_case', 'lowerStart'] })
    const issues = namingConvention(ir).filter(i => i.message.includes('PascalCase'))
    expect(issues).toHaveLength(3)
    for (const issue of issues) {
      expect(issue.severity).toBe('warn')
      expect(issue.source).toBe('validate')
    }
  })
})

describe('namingConvention — tokens (dot.path with numeric segments — WR-04 fix)', () => {
  it('accepts dot.path tokens with all-letter segments', () => {
    const ir = makeIr({ tokenNames: ['color.primary', 'space.medium', 'radius.small'] })
    const issues = namingConvention(ir).filter(i => i.message.includes('dot.path'))
    expect(issues).toHaveLength(0)
  })

  it('accepts dot.path tokens with numeric scale segments after the first (Material/Tailwind/Radix)', () => {
    // Pre-fix the old regex `/^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)*$/`
    // rejected EVERY one of these names — generating noise that pushed
    // users to disable the default check entirely.
    const ir = makeIr({
      tokenNames: [
        'color.500',
        'color.primary.500',
        'space.16',
        'gray.50',
        'gray.500.fg',
      ],
    })
    const issues = namingConvention(ir).filter(i => i.message.includes('dot.path'))
    expect(issues).toHaveLength(0)
  })

  it('still rejects token names with uppercase letters (lowercase-only contract)', () => {
    const ir = makeIr({ tokenNames: ['Color.Primary', 'CamelCase'] })
    const issues = namingConvention(ir).filter(i => i.message.includes('dot.path'))
    expect(issues).toHaveLength(2)
  })

  it('still rejects token names whose FIRST segment starts with a digit', () => {
    // The first-segment-letter rule keeps tokens ergonomically rooted
    // and prevents purely-numeric prefixes (`500.color` is unidiomatic).
    const ir = makeIr({ tokenNames: ['500.color', '16.space'] })
    const issues = namingConvention(ir).filter(i => i.message.includes('dot.path'))
    expect(issues).toHaveLength(2)
  })

  it('still rejects token names with hyphens, underscores, or path separators', () => {
    const ir = makeIr({ tokenNames: ['color-primary', 'color_primary', 'color/primary'] })
    const issues = namingConvention(ir).filter(i => i.message.includes('dot.path'))
    expect(issues).toHaveLength(3)
  })
})
