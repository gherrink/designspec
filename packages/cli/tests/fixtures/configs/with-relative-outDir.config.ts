import type { Emitter, Ir, SourceAdapter, Transform } from '@designspec/core'
/**
 * Valid `designspec.config.ts` fixture with a RELATIVE `outDir`. Exercises
 * `resolveConfig`'s D2-15 invariant: relative paths resolve against the
 * config-file directory (NOT `process.cwd()`).
 *
 * Pairs with `valid-minimal.config.ts` — same fake source/emitter/pipeline
 * shape, only `outDir: './specs'` is added.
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

const id: Transform = ir => ir

export default defineConfig({
  source: fakeSource,
  emitters: [fakeEmitter],
  pipeline: [id],
  outDir: './specs',
})
