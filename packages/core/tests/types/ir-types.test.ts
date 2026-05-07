/**
 * Compile-time drift assertions for the IR.
 *
 * Per D2-05 + RESEARCH.md Pattern 4 Approach B: each `Equals<A, B>` constant
 * must be `true`; if the schema and the TS type drift in EITHER direction,
 * the assertment fails with `error TS2322: Type 'true' is not assignable to
 * type 'false'.` during `pnpm typecheck`.
 *
 * The `satisfies z.ZodType<T>` pattern (RESEARCH.md Pattern 1) only catches
 * one direction (inferred ⊆ TS). These assertions catch both directions.
 *
 * Per RESEARCH.md Pitfall 4: file extension is `.test.ts` (NOT `.test-d.ts`)
 * so failures surface during `tsc --noEmit` without requiring `--typecheck`
 * vitest plumbing. Vitest will pick up the file via its `tests/**\/*.test.ts`
 * glob and run a no-op "compiles" test for visibility.
 */
import type { z } from 'zod'
import type {
  ComponentSchema,
  IrSchema,
  PropSchema,
  SlotSchema,
  TokenCollectionSchema,
  TokenModeSchema,
  TokenReferenceSchema,
  TokenValueSchema,
  TokenVariableSchema,
  VariantMatrixSchema,
} from '../../src/ir/schema.js'
import type {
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
} from '../../src/ir/types.ts'
import type { Equals } from './equals.ts'
import { describe, it } from 'vitest'

// One assertion per IR root. Each MUST be exactly `true`. If the schema's inferred
// type and the TS type diverge, this line errors with TS2322.
const _assertIr: Equals<z.infer<typeof IrSchema>, Ir> = true
const _assertTokenCollection: Equals<z.infer<typeof TokenCollectionSchema>, TokenCollection> = true
const _assertTokenMode: Equals<z.infer<typeof TokenModeSchema>, TokenMode> = true
const _assertTokenVariable: Equals<z.infer<typeof TokenVariableSchema>, TokenVariable> = true
const _assertTokenValue: Equals<z.infer<typeof TokenValueSchema>, TokenValue> = true
const _assertComponent: Equals<z.infer<typeof ComponentSchema>, Component> = true
const _assertProp: Equals<z.infer<typeof PropSchema>, Prop> = true
const _assertSlot: Equals<z.infer<typeof SlotSchema>, Slot> = true
const _assertTokenReference: Equals<z.infer<typeof TokenReferenceSchema>, TokenReference> = true
const _assertVariantMatrix: Equals<z.infer<typeof VariantMatrixSchema>, VariantMatrix> = true

// `void` references silence the "unused variable" rule under @antfu/eslint-config.
void _assertIr
void _assertTokenCollection
void _assertTokenMode
void _assertTokenVariable
void _assertTokenValue
void _assertComponent
void _assertProp
void _assertSlot
void _assertTokenReference
void _assertVariantMatrix

describe('iR type-drift assertions', () => {
  it('compiles — Equals<z.infer<Schema>, T> is true for every IR root (failures surface as `pnpm typecheck` errors)', () => {
    // The assertions are at compile time. This runtime body is a no-op.
  })
})
