import { defineConfig } from 'vitest/config'

// Root vitest config (Vitest 4.x). Uses the modern `test.projects` array (the
// deprecated `vitest.workspace.ts` is intentionally NOT used — see RESEARCH.md
// Pattern 9 + Pitfall 4).
//
// IMPORTANT: every entry is an explicit FILE PATH (not just a directory). This
// is defensive: if we passed `'packages/figma'`, vitest's project auto-discovery
// could pick up BOTH the unit and the live config inside that directory and
// start running live Figma tests inside `pnpm test`. By naming each unit-config
// file explicitly, the live config is excluded by absence — that is the
// two-config-file pattern (Pattern 10 / Pitfall 4). `pnpm test:live` loads the
// live config directly via `--config`.
export default defineConfig({
  test: {
    projects: [
      'packages/core/vitest.config.ts',
      'packages/figma/vitest.config.ts',
      'packages/mdx/vitest.config.ts',
      'packages/style-dictionary/vitest.config.ts',
      'packages/cli/vitest.config.ts',
    ],
  },
})
