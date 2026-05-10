/**
 * Tests for `invokeStyleDictionary` (D6-13 + RESEARCH Pitfalls 1, 3, 8).
 *
 * RED gate (Plan 06-06 Task 1): this file fails because
 * `../../src/runner/invoke.ts` does not yet exist. GREEN gate (Plan 06-06
 * Task 1) implements `invokeStyleDictionary` and turns every assertion green.
 *
 * Test 6 — heterogeneous error shapes (Pitfall 8) — exercises the exported
 * pure helper `formatSdError` directly with a 5-input matrix (Error, plain
 * string, plain object, null, undefined). Replaces the prior no-op assertion
 * (REVIEW WARNING fix, 2026-05-10).
 */
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { formatSdError, invokeStyleDictionary } from '../../src/runner/invoke.js'
import { mapTokens } from '../../src/source-builder/mapTokens.js'
import { stripForEmit } from '../../src/source-builder/strip.js'
import { multiModeTokens } from '../fixtures/ir/multi-mode-tokens.js'
import { silentLogger } from '../helpers/silentLogger.js'

let tmpDir: string

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-invoke-test-'))
})
afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

/** Write multiModeTokens as DTCG JSON files into <tmp>/source/, ready for SD. */
function bootstrapSource(): string {
  const sourceDir = path.join(tmpDir, 'source')
  const stripped = stripForEmit(multiModeTokens)
  const { files } = mapTokens(stripped)
  for (const f of files) {
    const full = path.join(sourceDir, f.relativePath)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, `${JSON.stringify(f.content, null, 2)}\n`)
  }
  return sourceDir
}

function makeArrayConfig(sourceDir: string, buildDir: string): unknown {
  return [
    {
      usesDtcg: true,
      source: [path.join(sourceDir, '**/Light.json')],
      platforms: {
        'css-light': {
          transformGroup: 'css',
          buildPath: buildDir + path.sep,
          files: [{
            destination: 'tokens.light.css',
            format: 'css/variables',
            options: { outputReferences: true, selector: ':root' },
          }],
        },
      },
    },
    {
      usesDtcg: true,
      source: [path.join(sourceDir, '**/Dark.json')],
      platforms: {
        'css-dark': {
          transformGroup: 'css',
          buildPath: buildDir + path.sep,
          files: [{
            destination: 'tokens.dark.css',
            format: 'css/variables',
            options: { outputReferences: true, selector: '[data-theme="dark"]' },
          }],
        },
      },
    },
  ]
}

function makeSingleConfig(sourceDir: string, buildDir: string): unknown {
  return {
    usesDtcg: true,
    source: [path.join(sourceDir, '**/Light.json')],
    platforms: {
      'css-default': {
        transformGroup: 'css',
        buildPath: buildDir + path.sep,
        files: [{
          destination: 'tokens.default.css',
          format: 'css/variables',
          options: { outputReferences: true, selector: ':root' },
        }],
      },
    },
  }
}

describe('invokeStyleDictionary (D6-13)', () => {
  it('test 1 — single-config wrapped in [cfg], invokes once', async () => {
    const sourceDir = bootstrapSource()
    const buildDir = path.join(tmpDir, 'dist')
    const { logger } = silentLogger()
    const result = await invokeStyleDictionary(makeSingleConfig(sourceDir, buildDir), logger)
    expect(result.issues).toEqual([])
    expect(result.outputPaths).toContain(path.join(buildDir + path.sep, 'tokens.default.css'))
    expect(fs.existsSync(path.join(buildDir, 'tokens.default.css'))).toBe(true)
  })

  it('test 2 — array-of-configs iterates each (multi-mode)', async () => {
    const sourceDir = bootstrapSource()
    const buildDir = path.join(tmpDir, 'dist')
    const { logger } = silentLogger()
    const result = await invokeStyleDictionary(makeArrayConfig(sourceDir, buildDir), logger)
    expect(result.issues).toEqual([])
    expect(fs.existsSync(path.join(buildDir, 'tokens.light.css'))).toBe(true)
    expect(fs.existsSync(path.join(buildDir, 'tokens.dark.css'))).toBe(true)
  })

  it('test 3 — rejection becomes an error Issue; function does NOT throw', async () => {
    const buildDir = path.join(tmpDir, 'dist')
    const broken = {
      usesDtcg: true,
      source: ['/nonexistent/**/*.json'],
      platforms: {
        x: {
          transformGroup: 'this-group-does-not-exist',
          buildPath: buildDir + path.sep,
          files: [{ destination: 'x.css', format: 'css/variables' }],
        },
      },
    }
    const { logger, captured } = silentLogger()
    const result = await invokeStyleDictionary(broken, logger)
    const errors = result.issues.filter(i => i.severity === 'error')
    expect(errors.length).toBeGreaterThanOrEqual(1)
    expect(errors[0]!.message).toContain('Style Dictionary build failed:')
    expect(captured.filter(c => c.severity === 'error').length).toBeGreaterThanOrEqual(1)
  })

  it('test 4 — outputPaths derived from cfg.platforms[*].files[*].destination', async () => {
    const sourceDir = bootstrapSource()
    const buildDir = path.join(tmpDir, 'dist')
    const cfg = {
      usesDtcg: true,
      source: [path.join(sourceDir, '**/Light.json')],
      platforms: {
        'css-light': {
          transformGroup: 'css',
          buildPath: buildDir + path.sep,
          files: [
            { destination: 'a.css', format: 'css/variables' },
            { destination: 'b.css', format: 'css/variables' },
          ],
        },
      },
    }
    const { logger } = silentLogger()
    const result = await invokeStyleDictionary(cfg, logger)
    expect(result.outputPaths).toContain(path.join(buildDir + path.sep, 'a.css'))
    expect(result.outputPaths).toContain(path.join(buildDir + path.sep, 'b.css'))
  })

  it('test 5 — silentLogger captures no error output on success', async () => {
    const sourceDir = bootstrapSource()
    const buildDir = path.join(tmpDir, 'dist')
    const { logger, captured } = silentLogger()
    await invokeStyleDictionary(makeSingleConfig(sourceDir, buildDir), logger)
    const errors = captured.filter(c => c.severity === 'error')
    expect(errors).toEqual([])
  })

  it('test 6 — formatSdError handles heterogeneous throwables (Pitfall 8)', () => {
    // Error instance → uses .message
    expect(formatSdError(new Error('boom'))).toBe('Style Dictionary build failed: boom')
    // Plain string → coerces via String()
    expect(formatSdError('plain string')).toBe('Style Dictionary build failed: plain string')
    // Plain object → coerces to "[object Object]"
    expect(formatSdError({ weird: 'shape' })).toBe('Style Dictionary build failed: [object Object]')
    // null → coerces to literal 'null'
    expect(formatSdError(null)).toBe('Style Dictionary build failed: null')
    // undefined → coerces to literal 'undefined'
    expect(formatSdError(undefined)).toBe('Style Dictionary build failed: undefined')
  })
})
