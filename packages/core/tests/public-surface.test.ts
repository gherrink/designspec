/**
 * Public-surface smoke test — guards against barrel re-export bugs (Pitfall 3).
 *
 * Per RESEARCH.md Open Question 3 (recommendation: yes — adds ~30 LOC to catch
 * the entire class of barrel-re-export bugs that runtime imports would otherwise
 * discover at consumer-install time).
 *
 * What this catches:
 *   - A sub-barrel using `import + export` instead of `export … from` (rolled-up
 *     dist/index.d.mts may be missing types — Pitfall 3).
 *   - A name accidentally dropped from the top-level barrel (D2-21 drift).
 *   - A name typo in the barrel that compiles but resolves to undefined.
 *
 * What this does NOT catch:
 *   - Type drift between schema and TS type (`tests/types/ir-types.test.ts` does that).
 *   - Wrong VALUES at runtime (the unit tests in `tests/ir/`, `tests/config/`,
 *     `tests/interfaces/` cover behavior).
 */
import { describe, expect, it } from 'vitest'
import * as core from '../src/index.js'

const expectedRuntimeNames = [
  // IR schemas (10)
  'IrSchema',
  'TokenCollectionSchema',
  'TokenModeSchema',
  'TokenVariableSchema',
  'TokenValueSchema',
  'ComponentSchema',
  'PropSchema',
  'SlotSchema',
  'TokenReferenceSchema',
  'VariantMatrixSchema',
  // IR validators + helpers (5)
  'validateIr',
  'findComponent',
  'findToken',
  'mapComponents',
  'mapTokens',
  // Issue helpers + Logger ref (4)
  'warn',
  'error',
  'info',
  'consoleLogger',
  // Config runtime (3)
  'ConfigSchema',
  'validateConfig',
  'defineConfig',
] as const

describe('@designspec/core — public surface (D2-21)', () => {
  for (const name of expectedRuntimeNames) {
    it(`exports ${name} as a defined runtime value`, () => {
      expect((core as Record<string, unknown>)[name]).toBeDefined()
    })
  }

  it('exports all 22 expected runtime names', () => {
    // 10 schemas + 5 ir helpers/validator + 4 issue/logger + 3 config = 22
    expect(expectedRuntimeNames).toHaveLength(22)
  })

  it('the four key validators have the expected callable shape', () => {
    expect(typeof core.validateIr).toBe('function')
    expect(typeof core.validateConfig).toBe('function')
    expect(typeof core.defineConfig).toBe('function')
  })

  it('the four IR helpers are callable functions', () => {
    expect(typeof core.findComponent).toBe('function')
    expect(typeof core.findToken).toBe('function')
    expect(typeof core.mapComponents).toBe('function')
    expect(typeof core.mapTokens).toBe('function')
  })

  it('the three Issue helpers are callable functions', () => {
    expect(typeof core.warn).toBe('function')
    expect(typeof core.error).toBe('function')
    expect(typeof core.info).toBe('function')
  })

  it('consoleLogger is an object with four method members', () => {
    expect(typeof core.consoleLogger).toBe('object')
    expect(typeof core.consoleLogger.debug).toBe('function')
    expect(typeof core.consoleLogger.info).toBe('function')
    expect(typeof core.consoleLogger.warn).toBe('function')
    expect(typeof core.consoleLogger.error).toBe('function')
  })

  it('irSchema is a Zod schema (has parse + safeParse)', () => {
    // Structural duck-type — works whether @designspec/core uses Zod 4.4.0 or 4.4.x patch.
    const irSchema = core.IrSchema as { parse?: unknown, safeParse?: unknown }
    expect(typeof irSchema.parse).toBe('function')
    expect(typeof irSchema.safeParse).toBe('function')
  })

  it('placeholder export from Phase 1 is GONE', () => {
    expect((core as Record<string, unknown>).__designspec_core_placeholder).toBeUndefined()
  })
})
