#!/usr/bin/env node
// Renames tsup's ESM .d.ts outputs to .d.mts so they match the package.json
// `exports.import.types` paths. tsup 8.5.x's `outExtension` callback only honors the
// `js` field for ESM in "type": "module" packages — the `dts` field is silently
// ignored (see tsup/dist/index.js getOutputExtensionMap, which destructures only
// `extension.js`). Without this rename the published package's exports map points
// at non-existent .d.mts files and consumers fail with TS2307 (RESEARCH.md Pitfall 1
// / threat T-01-03-01).
//
// Invocation: `node ../../scripts/post-build.mjs <entry> [<entry> ...]`
// Each <entry> is the tsup entry name (e.g., `index`, `figma`, `mdx`,
// `style-dictionary`). For each, we rename `dist/<entry>.d.ts` → `dist/<entry>.d.mts`
// when the source file exists.
import { rename, stat } from 'node:fs/promises'
import process from 'node:process'

const entries = process.argv.slice(2)
if (entries.length === 0) {
  console.error('post-build.mjs: missing entry names (e.g. `index figma mdx`)')
  process.exit(1)
}

let renamed = 0
for (const entry of entries) {
  const from = `dist/${entry}.d.ts`
  const to = `dist/${entry}.d.mts`
  try {
    await stat(from)
  }
  catch {
    // Source file missing — nothing to rename. Likely tsup didn't emit ESM dts for
    // this entry (e.g., dts: false or a build error). Skip silently.
    continue
  }
  await rename(from, to)
  renamed += 1
}

if (renamed > 0) {
  console.log(`post-build: renamed ${renamed} ESM .d.ts → .d.mts (${entries.join(', ')})`)
}
