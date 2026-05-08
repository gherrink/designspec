/**
 * Table renderers for the MDX body's delimited reference block (D5-07).
 * STUB — implementation follows in GREEN commit.
 */
import type { Prop, TokenReference, VariantMatrix } from '@designspec/core'
import type { SerializableSlot } from '../frontmatter/stripForEmit.js'

export function renderVariantsTable(_variants: VariantMatrix | null): string {
  void _variants
  throw new Error('Not implemented')
}

export function renderPropsTable(_props: Prop[]): string {
  void _props
  throw new Error('Not implemented')
}

export function renderSlotsTable(_slots: SerializableSlot[]): string {
  void _slots
  throw new Error('Not implemented')
}

export function renderTokensTable(_tokensUsed: TokenReference[]): string {
  void _tokensUsed
  throw new Error('Not implemented')
}
