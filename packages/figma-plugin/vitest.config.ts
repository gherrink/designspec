import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'figma-plugin',
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}'],
    // Live tests (Plan 08.1-06) live under `tests/live/**`; they have a separate
    // config (`vitest.live.config.ts`) loaded only by `pnpm -F @designspec/figma-plugin
    // test:live`. Excluding them here is belt-and-suspenders.
    exclude: ['tests/live/**'],
  },
})
