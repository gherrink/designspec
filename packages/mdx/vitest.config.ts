import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'mdx',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
  },
})
