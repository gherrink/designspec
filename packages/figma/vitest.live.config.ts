import { defineProject } from 'vitest/config'

// SEPARATE config — intentionally NOT referenced from the root
// `vitest.config.ts` projects array. This is THE exclusion mechanism for
// Phase 1 (Pattern 10 / Pitfall 4): `pnpm test` skips live tests because
// the root config simply does not list this file. `pnpm test:live` loads
// it directly via `--config packages/figma/vitest.live.config.ts`.
//
// The `tests/live/**/*.test.ts` glob matches zero files in Phase 1; Plan
// 01-01 already wired `--passWithNoTests` into the `test:live` script so
// that exits 0. Phase 4 populates `tests/live/`.
export default defineProject({
  test: {
    name: 'figma-live',
    include: ['tests/live/**/*.test.ts'],
  },
})
