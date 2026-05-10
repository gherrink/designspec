import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'tsup'

// NOTE: tsup 8.5.x silently ignores the `dts` field of the outExtension callback —
// only `js` is honored (see tsup/dist/index.js getOutputExtensionMap which destructures
// only extension.js). For "type": "module" packages tsup emits <entry>.d.ts (ESM) +
// <entry>.d.cts (CJS) by default. The package.json `build` script therefore runs
// `node ../../scripts/post-build.mjs index figma mdx style-dictionary` after tsup
// to rename every ESM `.d.ts` → `.d.mts`, matching the four `exports.*.import.types`
// paths in package.json. Without that post-rename, consumers fail with TS2307 at
// install time (RESEARCH.md Pitfall 1 / threat T-01-03-01).

// Read the version from package.json at BUILD time so `runCli.ts`'s
// `--version` output cannot drift from the published package version
// (Phase 7 WR-02 fix). Replaces the hand-coded `.version('0.6.0')` literal.
const pkgPath = fileURLToPath(new URL('./package.json', import.meta.url))
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version: string }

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
  // tsup `define` substitutes the LHS identifier with the JSON-stringified
  // RHS at build time. Reading via `__DESIGNSPEC_VERSION__` in `runCli.ts`
  // avoids a runtime fs.readFileSync on the bin shim's startup path.
  define: {
    __DESIGNSPEC_VERSION__: JSON.stringify(pkg.version),
  },
  outExtension({ format }) {
    return format === 'esm'
      ? { js: '.mjs', dts: '.d.mts' }
      : { js: '.cjs', dts: '.d.cts' }
  },
})
