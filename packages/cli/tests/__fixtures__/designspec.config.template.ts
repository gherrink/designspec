/**
 * Fixture `designspec.config.ts` template — copied verbatim into each tmpProject
 * directory by `createTmpProject` (Plan 07-07 Task 1).
 *
 * Loaded by jiti at test time inside the tmpProject's directory. Reads the
 * `TMP_PROJECT_SNAPSHOT` env var (set by `createTmpProject`) at SourceAdapter
 * pull time — NOT at module-load time — so tests can swap snapshots between
 * pulls (Plan 07-07 Tests 3 + 4) without invalidating jiti's module cache.
 *
 * v0.7 layout (quick-260511-lr3): the unified `.designspec/` root means
 * each emitter owns its own subtree by default — no per-emitter `outDir` or
 * `sourceDir` overrides needed. mdxEmitter writes `.designspec/specs/`,
 * styleDictionaryEmitter writes `.designspec/tokens/source/` (and SD's
 * config drives `.designspec/tokens/dist/`). The earlier workaround that
 * passed an explicit `sourceDir: './tokens/source'` is no longer required;
 * the new SD emitter default (`<outDir>/tokens/source`) plus the runtime
 * collision guard make the clobber bug structurally impossible.
 */
// NOTE: This file is excluded from workspace TypeScript compilation via
// `packages/cli/tsconfig.json`'s `exclude` list. It is loaded at TEST RUNTIME
// by jiti from inside a tmpProject directory whose `node_modules/designspec`
// is symlinked to the workspace's `packages/cli`. The workspace tsc cannot
// resolve `'designspec'` (no top-level node_modules entry), but jiti can —
// because it walks up from the temp project's location, finds the symlink,
// and follows it to `packages/cli/dist/index.mjs`.
import type { Ir, SourceAdapter } from '@designspec/core'
import * as fs from 'node:fs'
import process from 'node:process'
import { defineConfig } from 'designspec'
import { mdxEmitter } from 'designspec/mdx'
import { styleDictionaryEmitter } from 'designspec/style-dictionary'

const fixtureSource: SourceAdapter = {
  name: 'figma',
  async pull() {
    const snapshotPath = process.env.TMP_PROJECT_SNAPSHOT
    if (!snapshotPath) {
      throw new Error('TMP_PROJECT_SNAPSHOT env var is not set; createTmpProject must be called before pull')
    }
    const ir = JSON.parse(fs.readFileSync(snapshotPath, 'utf8')) as Ir
    return ir
  },
}

export default defineConfig({
  source: fixtureSource,
  pipeline: [],
  emitters: [
    mdxEmitter({}),
    styleDictionaryEmitter({
      sdConfig: './style-dictionary.config.cjs',
    }),
  ],
  outDir: './.designspec',
})
