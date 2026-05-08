// stub — RED phase: implementation will follow in GREEN commit
import type { Issue } from '@designspec/core'
import type { SerializableComponent, SerializableIrSource } from './frontmatter/stripForEmit.js'

export interface RenderComponentInput {
  component: SerializableComponent
  source: SerializableIrSource
  schemaVersion: number
  existingFile?: string
}

export interface RenderComponentResult {
  fileContent: string
  issues: Array<Omit<Issue, 'source'>>
  refusedOverwrite: boolean
}

export function renderComponent(_input: RenderComponentInput): RenderComponentResult {
  throw new Error('not implemented')
}
