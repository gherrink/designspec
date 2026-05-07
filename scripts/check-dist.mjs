#!/usr/bin/env node
// scripts/check-dist.mjs
//
// Runtime contract test for the dist output shape (Pitfall 1 protection).
// After `pnpm -r build`, every package must emit:
//   dist/index.{mjs,cjs,d.mts,d.cts}
// and the CLI additionally emits the four subpath entrypoints
// (figma, mdx, style-dictionary) × four extensions = 12 extra files.
//
// This is a pure file-existence check — no spawn, no network, no eval.
// Plan 01-03's `scripts/post-build.mjs` is responsible for renaming
// tsup's flat `.d.ts` ESM output into `.d.mts`; by the time this script
// runs, that rename has already happened, so we only assert the final
// filenames exist.
//
// Exit 0 when everything is present; exit 1 with a `MISSING:` line per
// missing file when anything is absent.
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'

const packages = ['core', 'figma', 'mdx', 'style-dictionary', 'cli']
const baseFiles = ['index.mjs', 'index.cjs', 'index.d.mts', 'index.d.cts']
const cliExtraFiles = [
  'figma.mjs',
  'figma.cjs',
  'figma.d.mts',
  'figma.d.cts',
  'mdx.mjs',
  'mdx.cjs',
  'mdx.d.mts',
  'mdx.d.cts',
  'style-dictionary.mjs',
  'style-dictionary.cjs',
  'style-dictionary.d.mts',
  'style-dictionary.d.cts',
]

let failed = false
for (const pkg of packages) {
  const distDir = resolve(`packages/${pkg}/dist`)
  const required = pkg === 'cli' ? [...baseFiles, ...cliExtraFiles] : baseFiles
  for (const file of required) {
    const path = resolve(distDir, file)
    if (!existsSync(path)) {
      console.error(`MISSING: ${path}`)
      failed = true
    }
  }
}

if (failed) {
  console.error('\nDist contract failed. Did tsup emit dual .d.mts/.d.cts? Check outExtension callback in every packages/*/tsup.config.ts and the post-build rename in scripts/post-build.mjs.')
  process.exit(1)
}
console.log('All packages emitted expected dist files.')
