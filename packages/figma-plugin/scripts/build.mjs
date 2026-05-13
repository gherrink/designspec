#!/usr/bin/env node
/**
 * @designspec/figma-plugin — Build script (esbuild + HTML inliner).
 *
 * Plan 08.1-06 Task 2 (D-02, RESEARCH.md §3.2–§3.4).
 *
 * Two esbuild builds + one post-build HTML inliner produce three artifacts
 * under `dist/`. All three are COMMITTED per D-04 — `.gitignore` un-ignores
 * `packages/figma-plugin/dist/**`.
 *
 *   1. `src/code.ts`      → `dist/code.js`        (IIFE, browser, es2020)
 *   2. `src/ui.tsx`       → `dist/.tmp/ui.js`     (Preact JSX, IIFE)
 *      `src/ui.shell.html` + inlined ui.js bundle → `dist/ui.html`
 *   3. MANIFEST constant  → `dist/manifest.json`  (paths are dist-relative)
 *
 * The manifest is generated here (not copied from a checked-in source file)
 * so `dist/` is a self-contained, packable bundle: `main` and `ui` are
 * dist-relative (`code.js`, `ui.html`) which lets Figma import the plugin
 * from `dist/manifest.json` directly and lets us zip `dist/` for
 * distribution.
 *
 * Pitfall 5 mitigation: any literal `</script>` inside the bundled UI JS is
 * escaped to `<\/script>` before substitution. Without the escape an attacker
 * (or an innocent string literal in user code) could terminate the inline
 * `<script>` tag and break out into HTML context.
 *
 * `__PLUGIN_VERSION__` is substituted via esbuild's `define` from
 * `package.json:version` so the IIFE has a stable, build-time-pinned plugin
 * version stamped into every `source.meta.json` emission (D-21).
 */

import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const HERE = dirname(fileURLToPath(import.meta.url))
const PKG_ROOT = resolve(HERE, '..')

const require = createRequire(import.meta.url)
/** @type {{ version: string }} */
const pkg = require(join(PKG_ROOT, 'package.json'))

const DIST = join(PKG_ROOT, 'dist')
const TMP = join(DIST, '.tmp')

// Figma plugin manifest (https://developers.figma.com/docs/plugins/manifest/).
// `main` / `ui` paths are dist-relative so `dist/manifest.json` is
// importable as-is from Figma desktop and the whole dist/ folder is
// self-contained (zip-and-ship). The `id` placeholder is replaced by
// Figma on first "Import plugin from manifest" — once you have the real
// id, commit it back HERE (not in dist/, which is regenerated).
const MANIFEST = /** @type {const} */ ({
  name: 'designspec — Export',
  id: 'PLACEHOLDER_FROM_FIGMA',
  api: '1.0.0',
  main: 'code.js',
  ui: 'ui.html',
  editorType: ['figma', 'dev'],
  documentAccess: 'dynamic-page',
  // Required for `figma.fileKey` access (gated behind the private-plugin API
  // per @figma/plugin-typings). Matches ADR-0009's v1 distribution model
  // (sideloaded from manifest, NOT published to the Figma Community).
  // Without this flag the CR-01 fileKey guard always trips. Setting the
  // flag also means this plugin CANNOT be published to the public Community
  // — which is intentional for v1.
  enablePrivatePluginApi: true,
  networkAccess: {
    allowedDomains: ['none'],
    reasoning:
      'Plugin operates fully offline — exports JSON artifacts as browser downloads. No telemetry, no remote logging, no API calls outside the Figma sandbox.',
  },
})

const sharedOptions = /** @type {const} */ ({
  bundle: true,
  format: 'iife',
  platform: 'browser',
  minify: false,
  sourcemap: false,
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
    '__PLUGIN_VERSION__': JSON.stringify(pkg.version),
  },
})

// Sandbox (code.ts) runs in Figma's QuickJS-based runtime, which does NOT
// parse ES2020 syntax (optional chaining `?.`, nullish coalescing `??`).
// Lower the target so esbuild downlevels those tokens. Zod v4's
// `$constructor` helper is the canonical offender. ES2017 is the safe
// Figma plugin baseline per developers.figma.com/plugin-docs/setup/.
const SANDBOX_TARGET = 'es2017'

// UI (ui.tsx) runs in a sandboxed Chromium iframe (iframe.figma.com) and
// supports full modern JS, so keep its target current.
const UI_TARGET = 'es2020'

await rm(DIST, { recursive: true, force: true })
await mkdir(TMP, { recursive: true })

// Build #1 — sandbox entry → dist/code.js.
await build({
  ...sharedOptions,
  target: SANDBOX_TARGET,
  entryPoints: [join(PKG_ROOT, 'src/code.ts')],
  outfile: join(DIST, 'code.js'),
  absWorkingDir: PKG_ROOT,
})

// Build #2 — Preact UI entry → dist/.tmp/ui.js (consumed by the inliner).
await build({
  ...sharedOptions,
  target: UI_TARGET,
  entryPoints: [join(PKG_ROOT, 'src/ui.tsx')],
  outfile: join(TMP, 'ui.js'),
  jsx: 'automatic',
  jsxImportSource: 'preact',
  loader: { '.tsx': 'tsx', '.ts': 'ts' },
  absWorkingDir: PKG_ROOT,
})

// Inliner — read bundled UI JS, escape `</script>` (Pitfall 5), substitute
// into the hand-authored shell, write self-contained `dist/ui.html`.
const uiJs = await readFile(join(TMP, 'ui.js'), 'utf8')
const escapedJs = uiJs.replace(/<\/script>/g, '<\\/script>')
const shell = await readFile(join(PKG_ROOT, 'src/ui.shell.html'), 'utf8')
const html = shell.replace('<!-- INLINE_JS -->', escapedJs)
await writeFile(join(DIST, 'ui.html'), html, 'utf8')

// Emit manifest with dist-relative paths — D-04 commits this alongside
// code.js + ui.html. Trailing newline matches the JSON byte format used
// elsewhere in the package (artifactIO.ts).
await writeFile(join(DIST, 'manifest.json'), `${JSON.stringify(MANIFEST, null, 2)}\n`, 'utf8')

// Cleanup the temp bundle (Pitfall 8 — leave dist/ clean for committers).
await rm(TMP, { recursive: true, force: true })

const codeBytes = (await stat(join(DIST, 'code.js'))).size
const uiBytes = (await stat(join(DIST, 'ui.html'))).size
const manifestBytes = (await stat(join(DIST, 'manifest.json'))).size
process.stdout.write(`figma-plugin build: dist/code.js ${codeBytes} B, dist/ui.html ${uiBytes} B, dist/manifest.json ${manifestBytes} B\n`)
