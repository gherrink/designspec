import type { Emitter, Ir, SourceAdapter, Transform } from '@designspec/core'
/**
 * Minimal valid `designspec.config.ts` fixture for `loadConfig` happy-path tests
 * (Plan 07-02, D7-09).
 *
 * Imports `defineConfig` from `@designspec/core` to exercise the real workspace
 * resolution path — when `loadConfig` runs the test symlinks this file into a
 * `tmpDir`, Node's NodeNext loader follows the symlink to the realpath here
 * inside the workspace and finds `@designspec/core` via pnpm's symlinks
 * (RESEARCH § Pitfall 4).
 *
 * The fake `SourceAdapter` / `Emitter` / `Transform` are fixture-only — real
 * source/emitter wiring is exercised in Plan 04+ via `figmaSource`. They satisfy
 * the structural shape that `validateConfig` (Phase 2 D2-09) checks: `name`
 * string, `pull`/`emit` callable, `pipeline` array of functions.
 */
import { defineConfig } from '@designspec/core'

const fakeIr: Ir = {
  source: {
    fileId: 'fixture',
    fileName: 'fixture',
    fileVersion: '1',
    pulledAt: '2026-05-10T00:00:00.000Z',
    designspecVersion: '0.0.0',
  },
  tokens: [],
  components: [],
}

const fakeSource: SourceAdapter = {
  name: 'figma',
  async pull() {
    return fakeIr
  },
}

const fakeEmitter: Emitter = {
  name: 'mdx',
  async emit() {
    return { written: [], removed: [], issues: [] }
  },
}

const noopTransform: Transform = ir => ir

export default defineConfig({
  source: fakeSource,
  emitters: [fakeEmitter],
  pipeline: [noopTransform],
})
