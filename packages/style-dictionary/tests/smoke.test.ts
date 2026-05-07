import { describe, expect, it } from 'vitest'
import { __designspec_style_dictionary_placeholder } from '../src/index.js'

describe('@designspec/style-dictionary scaffolding', () => {
  it('exports a placeholder constant so the package builds and tests run', () => {
    expect(__designspec_style_dictionary_placeholder).toBe('phase-1-scaffold')
  })
})
