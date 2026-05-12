import { defineConfig } from 'tsup'

// NOTE: tsup 8.5.x silently ignores the `dts` field of the outExtension callback —
// only `js` is honored (see tsup/dist/index.js getOutputExtensionMap which destructures
// only extension.js). For "type": "module" packages tsup emits <entry>.d.ts (ESM) +
// <entry>.d.cts (CJS) by default. The package.json `build` script therefore runs
// `node ../../scripts/post-build.mjs index artifact-schemas` after tsup to rename
// every ESM `.d.ts` → `.d.mts`, matching the `exports.*.import.types` paths in
// package.json. Without that post-rename, consumers fail with TS2307 at install
// time (RESEARCH.md Pitfall 1 / threat T-01-03-01).
//
// Phase 8.1 (D-07): added the `artifact-schemas` entry. The source file
// `src/artifactSchemas.ts` is created in Plan 08.1-02; running `tsup` will fail
// until then. The scaffolding wave (Plan 08.1-01) wires the config only — the
// first successful build is exercised at the END of Plan 08.1-02.
export default defineConfig({
  entry: {
    'index': 'src/index.ts',
    'artifact-schemas': 'src/artifactSchemas.ts',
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
