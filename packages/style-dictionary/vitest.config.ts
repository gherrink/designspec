import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'style-dictionary',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
  },
})
