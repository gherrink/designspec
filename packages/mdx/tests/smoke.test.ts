import { describe, expect, it } from 'vitest'
import { __designspec_mdx_placeholder } from '../src/index.js'

describe('@designspec/mdx scaffolding', () => {
  it('exports a placeholder constant so the package builds and tests run', () => {
    expect(__designspec_mdx_placeholder).toBe('phase-1-scaffold')
  })
})
