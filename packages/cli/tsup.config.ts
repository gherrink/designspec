import { defineConfig } from 'tsup'

// NOTE: tsup 8.5.x silently ignores the `dts` field of the outExtension callback —
// only `js` is honored (see tsup/dist/index.js getOutputExtensionMap which destructures
// only extension.js). For "type": "module" packages tsup emits <entry>.d.ts (ESM) +
// <entry>.d.cts (CJS) by default. The package.json `build` script therefore runs
// `node ../../scripts/post-build.mjs index figma mdx style-dictionary` after tsup
// to rename every ESM `.d.ts` → `.d.mts`, matching the four `exports.*.import.types`
// paths in package.json. Without that post-rename, consumers fail with TS2307 at
// install time (RESEARCH.md Pitfall 1 / threat T-01-03-01).
export default defineConfig({
  entry: {
    'index': 'src/index.ts',
    'figma': 'src/figma.ts',
    'mdx': 'src/mdx.ts',
    'style-dictionary': 'src/style-dictionary.ts',
    'cli': 'src/cli.ts',
  },
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  sourcemap: true,
  target: 'node22',
  outExtension({ format }) {
    return format === 'esm'
      ? { js: '.mjs', dts: '.d.mts' }
      : { js: '.cjs', dts: '.d.cts' }
  },
})
