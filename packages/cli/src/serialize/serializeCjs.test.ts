/**
 * Unit tests for `serializeCjs` + `emitSdConfigCjs` (Plan 07-03 Task 1).
 *
 * Walks the recursive value-tree serializer that turns Phase 6's
 * `defaultSdConfig` (Array<Config>) into a `module.exports = [...]` text
 * blob loadable via `createRequire`.
 *
 * Pitfall 6 (RESEARCH § Array<Config> serialization): the serializer MUST
 * use the Array path for `Array.isArray(value)` and emit `[\n  {...},\n  {...}\n]`,
 * NOT the Object path that would emit `{\n  '0': {...},\n  '1': {...}\n}`. The
 * `module.exports = ` wrapper preserves array shape across the round trip.
 *
 * D7-14 — function values must round-trip via `fn.toString()` so a future
 * Phase 6 change that adds a `filter: (token) => …` callback to a platform
 * survives the init scaffold.
 */
import * as fs from 'node:fs'
import { createRequire } from 'node:module'
import * as os from 'node:os'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defaultSdConfig } from '@designspec/style-dictionary'
import { describe, expect, it } from 'vitest'

import { emitSdConfigCjs, serializeCjs } from './serializeCjs.js'

describe('serializeCjs', () => {
  it('serializes null as the literal "null"', () => {
    expect(serializeCjs(null)).toBe('null')
  })

  it('serializes undefined as the literal "null" (CJS round-trip-safe substitute)', () => {
    expect(serializeCjs(undefined)).toBe('null')
  })

  it('serializes numbers and booleans as their String() form', () => {
    expect(serializeCjs(42)).toBe('42')
    expect(serializeCjs(0)).toBe('0')
    expect(serializeCjs(-1.5)).toBe('-1.5')
    expect(serializeCjs(true)).toBe('true')
    expect(serializeCjs(false)).toBe('false')
  })

  it('serializes plain strings as double-quoted JSON strings', () => {
    expect(serializeCjs('hello')).toBe('"hello"')
  })

  it('escapes embedded quotes via JSON.stringify', () => {
    expect(serializeCjs('with "quotes"')).toBe('"with \\"quotes\\""')
  })

  it('serializes empty arrays and objects compactly', () => {
    expect(serializeCjs([])).toBe('[]')
    expect(serializeCjs({})).toBe('{}')
  })

  it('serializes a primitive array round-trippably (Function eval)', () => {
    const out = serializeCjs([1, 2, 3])
    // Multi-line array literal with trailing comma + closing bracket.
    expect(out.startsWith('[')).toBe(true)
    expect(out.endsWith(']')).toBe(true)
    // Round-trip via Function — wrap in parens so JS treats it as expression.
    // eslint-disable-next-line no-new-func -- intentional in-test eval of trusted serializer output
    const evaled = (new Function(`return (${out})`))()
    expect(evaled).toEqual([1, 2, 3])
  })

  it('serializes objects with bare-identifier keys unquoted', () => {
    const out = serializeCjs({ foo: 'bar' })
    // Format: `{\n  foo: "bar",\n}` (multi-line, 2-space indent, trailing comma)
    expect(out).toBe('{\n  foo: "bar",\n}')
  })

  it('quotes non-bare-identifier keys (e.g. "css-light" with hyphen)', () => {
    const out = serializeCjs({ 'css-light': { transformGroup: 'css' } })
    expect(out).toContain('"css-light"')
    // Inner bare-identifier key stays unquoted.
    expect(out).toContain('transformGroup: "css"')
  })

  it('tHROWS on function values by default (Phase 7 WR-06 fix — closures unsafe)', () => {
    // Pre-WR-06 the serializer round-tripped functions via `fn.toString()`
    // unconditionally — but `toString()` does not capture closure
    // bindings, so any function referencing module-scope state would
    // fail at SD invocation time inside the re-evaluated `.cjs` file.
    // The fix makes the unsafe path opt-in.
    const obj = { filter: (t: { filePath: string }) => t.filePath.endsWith('Light.json') }
    expect(() => serializeCjs(obj)).toThrow(/refusing to serialize function value/)
  })

  it('serializes function values when explicitly opted in via { allowFunctions: true }', () => {
    const obj = { filter: (t: { filePath: string }) => t.filePath.endsWith('Light.json') }
    const out = serializeCjs(obj, 0, { allowFunctions: true })
    expect(out).toContain('filter')
    expect(out).toContain('endsWith') // function source preserved
    // Round-trip via Function — wrap in parens so JS treats it as expression.
    // eslint-disable-next-line no-new-func -- intentional in-test eval of trusted serializer output
    const evaled = (new Function(`return (${out})`))() as { filter: (t: { filePath: string }) => boolean }
    expect(evaled.filter({ filePath: 'a/Light.json' })).toBe(true)
    expect(evaled.filter({ filePath: 'a/Dark.json' })).toBe(false)
  })

  it('round-trips defaultSdConfig as Array<Config> (Pitfall 6)', () => {
    const out = serializeCjs(defaultSdConfig)
    // Array path, NOT Object path with stringified-numeric keys.
    expect(out.trimStart().startsWith('[')).toBe(true)
    expect(out.trimStart().startsWith('{ \'0\':')).toBe(false)
    expect(out.trimStart().startsWith('{ "0":')).toBe(false)
    // Deep-equal round-trip via Function.
    // eslint-disable-next-line no-new-func -- intentional in-test eval of trusted serializer output
    const evaled = (new Function(`return (${out})`))()
    expect(evaled).toEqual(defaultSdConfig)
  })

  it('emitSdConfigCjs produces a module.exports = [ ... ] string with trailing newline', () => {
    const out = emitSdConfigCjs(defaultSdConfig)
    expect(out.startsWith('module.exports = [')).toBe(true)
    expect(out.endsWith('\n')).toBe(true)
  })

  it('emitSdConfigCjs writes a file that createRequire can load and round-trip', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'serializeCjs-'))
    try {
      const filePath = path.join(tmpDir, 'sd.cjs')
      fs.writeFileSync(filePath, emitSdConfigCjs(defaultSdConfig), 'utf8')
      const require = createRequire(fileURLToPath(import.meta.url))
      const loaded = require(filePath)
      expect(loaded).toEqual(defaultSdConfig)
    }
    finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })
})
