/**
 * Validate-side hygiene check tests (Plan 07-05 Task 1, Tests 11-17).
 *
 * Each check is exercised against a small synthetic Ir fixture inline. Tests
 * 11-13 cover `slotWithoutPreferredComponents`; Tests 14-16 cover
 * `namingConvention`; Test 17 covers the `runChecks` composer's order.
 *
 * Field shapes follow the canonical `Ir` declaration in
 * `packages/core/src/ir/types.ts` (`tokens` collection list — NOT
 * `collections`; `Component.source.nodeId`; `Slot.preferredComponents`).
 */
import type { Component, Ir, Slot, TokenCollection } from '@designspec/core'
import { describe, expect, it } from 'vitest'
import { runChecks } from './checks/index.js'
import { namingConvention } from './checks/namingConvention.js'
import { slotWithoutPreferredComponents } from './checks/slotWithoutPreferredComponents.js'

// ---------------------------------------------------------------------------
// Helpers — minimal IR builders
// ---------------------------------------------------------------------------

function makeIr(opts: {
  components?: Component[]
  tokens?: TokenCollection[]
}): Ir {
  return {
    source: {
      fileId: 'F-TEST',
      fileName: 'Test',
      fileVersion: 'v1',
      pulledAt: '2026-05-10T12:00:00.000Z',
      designspecVersion: '0.7.0',
    },
    tokens: opts.tokens ?? [],
    components: opts.components ?? [],
  }
}

function makeComponent(name: string, slots: Slot[] = [], nodeId = '1:1'): Component {
  return {
    id: `C-${name}`,
    name,
    description: '',
    source: { figmaKey: `KEY-${name}`, figmaName: name, nodeId },
    props: [],
    slots,
    tokensUsed: [],
    variants: null,
    notes: [],
    tree: { kind: 'element', id: nodeId, name, children: [] },
  }
}

function makeSlot(name: string, preferredComponents: string[] = [], nodeId?: string): Slot {
  return nodeId !== undefined
    ? { name, preferredComponents, hasDefaultContent: false, nodeId }
    : { name, preferredComponents, hasDefaultContent: false }
}

// ---------------------------------------------------------------------------
// slotWithoutPreferredComponents — Tests 11-13
// ---------------------------------------------------------------------------

describe('slotWithoutPreferredComponents (validate-side hygiene check)', () => {
  it('test 11 — slot with empty preferredComponents produces a warn Issue with source: \'validate\' and slot location', () => {
    const slot = makeSlot('children', [], '2:1')
    const ir = makeIr({ components: [makeComponent('Card', [slot], '1:1')] })

    const issues = slotWithoutPreferredComponents(ir)

    expect(issues).toHaveLength(1)
    const issue = issues[0]!
    expect(issue.severity).toBe('warn')
    expect(issue.source).toBe('validate')
    expect(issue.message).toContain('children')
    expect(issue.location).toEqual({
      componentName: 'Card',
      slotName: 'children',
      figmaNodeId: '2:1',
    })
  })

  it('test 12 — slot WITH preferredComponents produces NO Issue', () => {
    const slot = makeSlot('children', ['Button', 'Avatar'], '2:1')
    const ir = makeIr({ components: [makeComponent('Card', [slot])] })

    expect(slotWithoutPreferredComponents(ir)).toEqual([])
  })

  it('test 13 — component with no slots produces NO Issue', () => {
    const ir = makeIr({ components: [makeComponent('Button', [])] })

    expect(slotWithoutPreferredComponents(ir)).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// namingConvention — Tests 14-16
// ---------------------------------------------------------------------------

describe('namingConvention (validate-side hygiene check)', () => {
  it('test 14 — PascalCase component name passes; camelCase produces warn issue with location.componentName', () => {
    const okIssues = namingConvention(makeIr({
      components: [makeComponent('Button')],
    }))
    expect(okIssues).toEqual([])

    const badIssues = namingConvention(makeIr({
      components: [makeComponent('button')],
    }))
    expect(badIssues).toHaveLength(1)
    const issue = badIssues[0]!
    expect(issue.severity).toBe('warn')
    expect(issue.source).toBe('validate')
    expect(issue.location?.componentName).toBe('button')
    expect(issue.message).toMatch(/PascalCase/i)
  })

  it('test 15 — dot.path token name passes; PascalCase token name produces warn with location.tokenName', () => {
    const okIr: Ir = makeIr({
      tokens: [{
        id: 'COL-COLOR',
        name: 'color',
        modes: [{ id: 'M1', name: 'Light' }],
        variables: [{
          id: 'V-OK',
          name: 'color.primary',
          type: 'COLOR',
          values: { M1: { kind: 'literal', value: '#0066FF' } },
        }],
      }],
    })
    expect(namingConvention(okIr)).toEqual([])

    const badIr: Ir = makeIr({
      tokens: [{
        id: 'COL-COLOR',
        name: 'color',
        modes: [{ id: 'M1', name: 'Light' }],
        variables: [{
          id: 'V-BAD',
          name: 'ColorPrimary',
          type: 'COLOR',
          values: { M1: { kind: 'literal', value: '#0066FF' } },
        }],
      }],
    })
    const issues = namingConvention(badIr)
    expect(issues).toHaveLength(1)
    const issue = issues[0]!
    expect(issue.severity).toBe('warn')
    expect(issue.source).toBe('validate')
    expect(issue.location?.tokenName).toBe('ColorPrimary')
    expect(issue.message).toMatch(/dot\.path/i)
  })

  it('test 16 — every issue from this check has severity: \'warn\' and source: \'validate\'', () => {
    const ir: Ir = makeIr({
      components: [makeComponent('badName'), makeComponent('AnotherBad-One')],
      tokens: [{
        id: 'COL',
        name: 'color',
        modes: [{ id: 'M1', name: 'Light' }],
        variables: [
          { id: 'V1', name: 'BadName', type: 'COLOR', values: { M1: { kind: 'literal', value: '#000' } } },
          { id: 'V2', name: 'OtherBadName', type: 'COLOR', values: { M1: { kind: 'literal', value: '#fff' } } },
        ],
      }],
    })
    const issues = namingConvention(ir)
    expect(issues.length).toBeGreaterThan(0)
    for (const i of issues) {
      expect(i.severity).toBe('warn')
      expect(i.source).toBe('validate')
    }
  })
})

// ---------------------------------------------------------------------------
// runChecks composition — Test 17
// ---------------------------------------------------------------------------

describe('runChecks (composer)', () => {
  it('test 17 — IR with a mis-named component AND a slot-without-preferred produces 2 issues; namingConvention first, then slot issue', () => {
    const slot = makeSlot('children', [], '2:1')
    const ir = makeIr({
      components: [makeComponent('badName', [slot], '1:1')],
    })
    const issues = runChecks(ir)
    expect(issues).toHaveLength(2)
    // namingConvention first.
    expect(issues[0]?.message).toMatch(/PascalCase/i)
    expect(issues[0]?.source).toBe('validate')
    // slotWithoutPreferredComponents second.
    expect(issues[1]?.message).toMatch(/preferredComponents/)
    expect(issues[1]?.source).toBe('validate')
  })
})
