/**
 * Fixture `designspec.config.ts` template — copied verbatim into each tmpProject
 * directory by `createTmpProject` (Plan 07-07 Task 1).
 *
 * Loaded by jiti at test time inside the tmpProject's directory. Reads the
 * `TMP_PROJECT_SNAPSHOT` env var (set by `createTmpProject`) at SourceAdapter
 * pull time — NOT at module-load time — so tests can swap snapshots between
 * pulls (Plan 07-07 Tests 3 + 4) without invalidating jiti's module cache.
 *
 * SD `sourceDir` is set to `./tokens/source` (NOT `./specs`) so the SD
 * emitter's `fs.rm(sourceDir, ...)` cleanup pass does NOT wipe MDX files
 * written by `mdxEmitter`. This is a structural concern with the default
 * init template (it leaves SD pointing at outDir, which collides with MDX).
 * The fixture template avoids the collision; the init template carries the
 * latent issue forward (separate concern).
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
      sourceDir: './tokens/source',
    }),
  ],
  outDir: './specs',
})
