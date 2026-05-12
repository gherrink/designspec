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
 *   3. `manifest.json`    → `dist/manifest.json`  (verbatim copy)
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

import { copyFile, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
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

const sharedOptions = /** @type {const} */ ({
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  minify: false,
  sourcemap: false,
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
    '__PLUGIN_VERSION__': JSON.stringify(pkg.version),
  },
})

await rm(DIST, { recursive: true, force: true })
await mkdir(TMP, { recursive: true })

// Build #1 — sandbox entry → dist/code.js.
await build({
  ...sharedOptions,
  entryPoints: [join(PKG_ROOT, 'src/code.ts')],
  outfile: join(DIST, 'code.js'),
  absWorkingDir: PKG_ROOT,
})

// Build #2 — Preact UI entry → dist/.tmp/ui.js (consumed by the inliner).
await build({
  ...sharedOptions,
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

// Copy manifest verbatim — D-04 commits this alongside code.js + ui.html.
await copyFile(join(PKG_ROOT, 'manifest.json'), join(DIST, 'manifest.json'))

// Cleanup the temp bundle (Pitfall 8 — leave dist/ clean for committers).
await rm(TMP, { recursive: true, force: true })

const codeBytes = (await stat(join(DIST, 'code.js'))).size
const uiBytes = (await stat(join(DIST, 'ui.html'))).size
process.stdout.write(`figma-plugin build: dist/code.js ${codeBytes} B, dist/ui.html ${uiBytes} B, dist/manifest.json (copied)\n`)
