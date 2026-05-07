import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'figma',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    // Live tests live under `tests/live/**`; they have a separate config
    // (`vitest.live.config.ts`) loaded only by `pnpm test:live`. Excluding
    // them here is belt-and-suspenders: the live directory does not yet
    // exist (Phase 4 creates it), but if a future contributor accidentally
    // drops a `.test.ts` into `tests/live/` it must not be picked up by the
    // unit project.
    exclude: ['tests/live/**'],
  },
})
