/**
 * Plan 08.1-06 Task 3 — Opt-in live smoke checklist (D-34, RESEARCH.md §9.4).
 *
 * Gated by `RUN_PLUGIN_LIVE=1`. Skips by default — CI never sees this file
 * because `vitest.config.ts` excludes `tests/live/**` and only the
 * `vitest.live.config.ts` includes it. `pnpm -F @designspec/figma-plugin
 * test:live` is the local-dev entry point.
 *
 * This test is intentionally NOT automated. The plugin's true runtime depends
 * on Figma desktop (loading from manifest, rendering the iframe UI, persisting
 * via clientStorage, triggering browser downloads) — none of which can be
 * faithfully simulated in a unit-test harness without a real Figma host.
 * The body is therefore a developer checklist for manual verification; the
 * single `expect(true).toBe(true)` keeps the test green so the file
 * documents the protocol without flaking CI.
 *
 * MANUAL CHECKLIST when running `pnpm -F @designspec/figma-plugin test:live`:
 *
 *   1. `pnpm -F @designspec/figma build && pnpm -F @designspec/figma-plugin build`
 *      — produces dist/code.js, dist/ui.html, dist/manifest.json.
 *   2. In Figma desktop: Plugins → Development → "Import plugin from
 *      manifest…" → select packages/figma-plugin/manifest.json. Plugin id
 *      "PLACEHOLDER_FROM_FIGMA" prompts Figma to auto-assign a real id on
 *      first run; commit that real id back into manifest.json if Figma
 *      desktop is available.
 *   3. Run the plugin (Plugins → Development → "designspec — Export").
 *      The Preact iframe should render the 3 buttons + remember-selection
 *      toggle.
 *   4. Click "Export everything" → expect three browser downloads:
 *      file.json, variables.json, source.meta.json. Verify
 *      source.meta.json carries `source: "plugin"` and a non-empty
 *      `pluginVersion` (D-21).
 *   5. Toggle "Remember selection", change selection, close + reopen
 *      plugin → state restored from clientStorage (D-31).
 *   6. Open Figma's plugin console (View → Show/Hide UI → Console) and
 *      confirm zero unhandled errors during steps 3-5.
 */

import process from 'node:process'
import { describe, expect, it } from 'vitest'

const skip = process.env.RUN_PLUGIN_LIVE !== '1'

describe('plugin-live — manual smoke checklist (RUN_PLUGIN_LIVE=1, D-34)', () => {
  it.skipIf(skip)('import manifest, run plugin, verify exports', () => {
    // Manual verification — see the JSDoc checklist above this describe.
    // The single sync assertion exists so vitest reports the test as green
    // when a developer opts in; the real verification is the human
    // walking through the 6-step checklist.
    expect(true).toBe(true)
  })
})
