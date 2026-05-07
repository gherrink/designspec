import { describe, expect, it } from 'vitest'
import { __designspec_cli_placeholder } from '../src/index.js'

describe('designspec CLI scaffolding', () => {
  it('exports a placeholder constant so the package builds and tests run', () => {
    expect(__designspec_cli_placeholder).toBe('phase-1-scaffold')
  })
})
