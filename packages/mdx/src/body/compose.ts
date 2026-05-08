/**
 * Body composition (D5-07).
 * STUB — implementation follows in GREEN commit.
 */
import type { Issue } from '@designspec/core'
import type { SerializableComponent } from '../frontmatter/stripForEmit.js'

export interface ComposeBodyInput {
  description?: string
  component: SerializableComponent
  existingFile?: string
}

export interface ComposeBodyResult {
  body: string
  issues: Array<Omit<Issue, 'source'>>
  refusedOverwrite: boolean
}

export function composeBody(_input: ComposeBodyInput): ComposeBodyResult {
  void _input
  throw new Error('Not implemented')
}
