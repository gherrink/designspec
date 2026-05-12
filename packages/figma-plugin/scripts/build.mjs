#!/usr/bin/env node
// @designspec/figma-plugin build script — Plan 08.1-01 scaffolding stub.
//
// Real esbuild + HTML inliner implementation lands in Plan 08.1-06 per D-02
// (RESEARCH.md §3.4 lines 246-263). Exits non-zero so a stray `pnpm -F
// @designspec/figma-plugin build` during scaffolding waves fails fast with
// a clear pointer instead of silently producing an empty dist/.
import process from 'node:process'

console.error('build.mjs: not yet implemented — Plan 08.1-06')
process.exit(1)
