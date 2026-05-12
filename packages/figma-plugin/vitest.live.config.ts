import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineProject } from 'vitest/config'

// SEPARATE config — intentionally NOT referenced from the root
// `vitest.config.ts` projects array. This is THE exclusion mechanism for
// Phase 8.1 (mirrors the existing figma package convention): `pnpm test`
// skips live tests because the root config simply does not list this file.
// `pnpm test:live` loads it directly via
// `vitest --config vitest.live.config.ts`.
//
// `root` is pinned to this file's directory so `pnpm test:live` (which runs
// from the package root) resolves the relative `tests/live/**` glob against
// THIS package rather than the repo root. Without the explicit `root`, the
// include glob would resolve to a non-existent `<repo-root>/tests/live/`
// and silently match zero files (Plan 04-09 papercut documented in
// packages/figma/vitest.live.config.ts comments).
const HERE = dirname(fileURLToPath(import.meta.url))

export default defineProject({
  root: HERE,
  test: {
    name: 'figma-plugin-live',
    include: ['tests/live/**/*.test.{ts,tsx}'],
  },
})
