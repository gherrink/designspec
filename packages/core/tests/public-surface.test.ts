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
 *   - A name accidentally dropped from the top-level barrel (D2-21 drift) —
 *     covers BOTH the 22 runtime exports (asserted in the runtime block below)
 *     AND the 22 type-only exports (asserted at compile time via the
 *     `_AssertTypeExports` block — see WR-02).
 *   - A name typo in the barrel that compiles but resolves to undefined.
 *
 * What this does NOT catch:
 *   - Type drift between schema and TS type (`tests/types/ir-types.test.ts` does that).
 *   - Wrong VALUES at runtime (the unit tests in `tests/ir/`, `tests/config/`,
 *     `tests/interfaces/` cover behavior).
 */
import type {
  Component,
  Config,
  EmitContext,
  EmitResult,
  Emitter,
  Ir,
  Issue,
  IssueLocation,
  Logger,
  Prop,
  ResolvedConfig,
  Slot,
  SourceAdapter,
  SourceContext,
  TokenCollection,
  TokenMode,
  TokenReference,
  TokenValue,
  TokenVariable,
  Transform,
  TransformContext,
  VariantMatrix,
} from '../src/index.ts'
import { describe, expect, it } from 'vitest'
import * as core from '../src/index.js'

// Compile-time assertion: every D2-21 type re-export resolves to a non-`never`
// type at the top-level barrel (WR-02). Drop any one of these names from
// `src/index.ts` (or any sub-barrel it re-exports through) and this tuple
// fails `pnpm typecheck` with TS2305 — exactly the regression class the file
// header above promises to catch.
//
// Count check: D2-21 lists 10 IR types + 8 contract interfaces + 2 Config
// + 2 Pipeline = 22 type-only exports, matching the 22 runtime exports
// asserted below.
type _AssertTypeExports = [
  // IR types (10)
  Component,
  Ir,
  Prop,
  Slot,
  TokenCollection,
  TokenMode,
  TokenReference,
  TokenValue,
  TokenVariable,
  VariantMatrix,
  // Contract interfaces (8)
  EmitContext,
  EmitResult,
  Emitter,
  Issue,
  IssueLocation,
  Logger,
  SourceAdapter,
  SourceContext,
  // Config (2)
  Config,
  ResolvedConfig,
  // Pipeline (2)
  Transform,
  TransformContext,
]
// Reference the tuple so @antfu/eslint-config's unused-types rule stays
// quiet without forcing `// eslint-disable` comments.
type _Touch = _AssertTypeExports[number] extends never ? never : true
const _assertTypes: _Touch = true
void _assertTypes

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
  // Pipeline runtime (1, Phase 3)
  'runPipeline',
  // Transforms (2, Phase 3 — namespace + helper for Phase 4 reuse per D3-21)
  'groupVariantsHelper',
  'transforms',
] as const

describe('@designspec/core — public surface (D2-21)', () => {
  for (const name of expectedRuntimeNames) {
    it(`exports ${name} as a defined runtime value`, () => {
      expect((core as Record<string, unknown>)[name]).toBeDefined()
    })
  }

  it('exports all 25 expected runtime names', () => {
    // 10 schemas + 5 ir helpers/validator + 4 issue/logger + 3 config = 22 (Phase 2)
    // + runPipeline + groupVariantsHelper + transforms = 25 (Phase 3)
    expect(expectedRuntimeNames).toHaveLength(25)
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

  it('runPipeline is a callable function', () => {
    expect(typeof core.runPipeline).toBe('function')
  })

  it('transforms namespace exposes the four built-ins (D3-08)', () => {
    expect(typeof core.transforms.filter).toBe('function')
    expect(typeof core.transforms.rename).toBe('function')
    expect(typeof core.transforms.groupVariants).toBe('function')
    expect(typeof core.transforms.annotate).toBe('function')
  })

  it('groupVariantsHelper is a callable function (D3-21 — Phase 4 contract)', () => {
    expect(typeof core.groupVariantsHelper).toBe('function')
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
