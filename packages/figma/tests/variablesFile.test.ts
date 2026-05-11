import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_VARIABLES_FILE,
  loadVariablesFile,
  VariablesFileInvalidError,
  VariablesFileNotFoundError,
} from '../src/variablesFile.js'

const VALID_BODY = {
  meta: {
    variables: {
      'VariableID:1:1': {
        id: 'VariableID:1:1',
        key: 'k1',
        name: 'color/brand',
        resolvedType: 'COLOR',
        valuesByMode: { 'mode-1': { r: 1, g: 0, b: 0, a: 1 } },
        variableCollectionId: 'VariableCollectionId:1',
      },
    },
    variableCollections: {
      'VariableCollectionId:1': {
        id: 'VariableCollectionId:1',
        key: 'col-1',
        name: 'Brand',
        modes: [{ modeId: 'mode-1', name: 'Default' }],
        defaultModeId: 'mode-1',
      },
    },
  },
}

describe('loadVariablesFile', () => {
  let dir: string

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'figma-vars-file-'))
  })
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('returns a GetLocalVariablesResponse-shaped value for a valid file', () => {
    const p = path.join(dir, 'variables.json')
    writeFileSync(p, JSON.stringify(VALID_BODY), 'utf8')
    const result = loadVariablesFile(p)
    expect(result.status).toBe(200)
    expect(result.error).toBe(false)
    expect(result.meta.variables['VariableID:1:1']?.name).toBe('color/brand')
    expect(result.meta.variableCollections['VariableCollectionId:1']?.name).toBe('Brand')
  })

  it('accepts a file with empty records (no variables yet)', () => {
    const p = path.join(dir, 'empty.json')
    writeFileSync(p, JSON.stringify({ meta: { variables: {}, variableCollections: {} } }), 'utf8')
    const result = loadVariablesFile(p)
    expect(result.meta.variables).toEqual({})
    expect(result.meta.variableCollections).toEqual({})
  })

  it('throws VariablesFileNotFoundError when the file does not exist', () => {
    const p = path.join(dir, 'missing.json')
    expect(() => loadVariablesFile(p)).toThrow(VariablesFileNotFoundError)
    try {
      loadVariablesFile(p)
    }
    catch (e) {
      expect(e).toBeInstanceOf(VariablesFileNotFoundError)
      expect((e as VariablesFileNotFoundError).path).toBe(p)
      expect((e as Error).message).toContain('not found')
    }
  })

  it('throws VariablesFileInvalidError on malformed JSON', () => {
    const p = path.join(dir, 'bad.json')
    writeFileSync(p, '{ not json', 'utf8')
    expect(() => loadVariablesFile(p)).toThrow(VariablesFileInvalidError)
    try {
      loadVariablesFile(p)
    }
    catch (e) {
      expect((e as Error).message).toMatch(/JSON parse failed/)
    }
  })

  it('throws when top-level is not an object (e.g. an array)', () => {
    const p = path.join(dir, 'arr.json')
    writeFileSync(p, JSON.stringify([1, 2, 3]), 'utf8')
    expect(() => loadVariablesFile(p)).toThrow(/top-level value must be an object/)
  })

  it('throws when `meta` is missing', () => {
    const p = path.join(dir, 'nometa.json')
    writeFileSync(p, JSON.stringify({ variables: {} }), 'utf8')
    expect(() => loadVariablesFile(p)).toThrow(/missing or non-object `meta`/)
  })

  it('throws when `meta.variables` is not a Record', () => {
    const p = path.join(dir, 'arrvars.json')
    writeFileSync(p, JSON.stringify({ meta: { variables: [], variableCollections: {} } }), 'utf8')
    expect(() => loadVariablesFile(p)).toThrow(/`meta.variables` must be a Record/)
  })

  it('throws when `meta.variableCollections` is not a Record', () => {
    const p = path.join(dir, 'novarcoll.json')
    writeFileSync(p, JSON.stringify({ meta: { variables: {}, variableCollections: 'no' } }), 'utf8')
    expect(() => loadVariablesFile(p)).toThrow(/`meta.variableCollections` must be a Record/)
  })

  it('exports DEFAULT_VARIABLES_FILE as the proposal-default sibling path', () => {
    // Documented as `./designspec/variables.json` in the proposal; lock it
    // here so the CLI's default-path heuristic and the (future) Figma plugin
    // stay in sync.
    expect(DEFAULT_VARIABLES_FILE).toBe('designspec/variables.json')
  })
})
