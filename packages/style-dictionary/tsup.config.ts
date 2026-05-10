import { defineConfig } from 'tsup'

// NOTE: tsup 8.5.x silently ignores the `dts` field of the outExtension callback —
// only `js` is honored (see tsup/dist/index.js getOutputExtensionMap which destructures
// only extension.js). For "type": "module" packages tsup emits index.d.ts (ESM) +
// index.d.cts (CJS) by default. The package.json `build` script therefore runs
// `node ../../scripts/post-build.mjs index` after tsup to rename
// `dist/index.d.ts` → `dist/index.d.mts`, matching the `exports.import.types` path
// in package.json. Without that post-rename, consumers fail with TS2307 at install
// time (RESEARCH.md Pitfall 1 / threat T-01-03-01).
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  sourcemap: true,
  target: 'node22',
  // shims: true rewrites `import.meta.url` in the CJS bundle so
  // `createRequire(import.meta.url)` in resolveConfig.ts works after transpile.
  // Without it, tsup emits `createRequire(undefined)` and require()-load crashes.
  shims: true,
  outExtension({ format }) {
    return format === 'esm'
      ? { js: '.mjs', dts: '.d.mts' }
      : { js: '.cjs', dts: '.d.cts' }
  },
})
