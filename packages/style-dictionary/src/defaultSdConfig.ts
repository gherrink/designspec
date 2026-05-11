/**
 * `defaultSdConfig` (D6-16 + RESEARCH Pitfall 1) — the canonical Style
 * Dictionary config the Phase 7 `init` command serializes verbatim into the
 * user's `style-dictionary.config.cjs` (per ADR-0001 LOCKED `.cjs` filename).
 *
 * Shape: **`Array<Config>`** — one config per mode, NOT a single config with
 * two filtered platforms.
 *
 * RESEARCH Pitfall 1 (CRITICAL — do NOT regress to CONTEXT.md's broken shape):
 *   The CONTEXT.md D6-16 inline example used a SINGLE config with two
 *   platforms (`css-light`, `css-dark`) filtering by
 *   `token.filePath.endsWith('Light.json' | 'Dark.json')`. That shape is
 *   BROKEN at runtime: SD's `combineJSON.js` performs a `deepExtend` merge of
 *   all `source` files into a single token tree BEFORE per-platform filters
 *   run, so tokens at the same dot-path collide (alphabetically-first wins;
 *   the dark CSS file is empty). Verified end-to-end at /tmp/sd-check/ on
 *   2026-05-10 with SD v5.4.0.
 *
 *   Fix: ship `Array<Config>` with **disjoint `source` globs** per mode. The
 *   runner (`src/runner/invoke.ts`) iterates each element with
 *   `new StyleDictionary(cfg)`, so each mode's tree is built independently —
 *   no cross-mode merge, no collision.
 *
 * Per-config conventions:
 *   - `usesDtcg: true`             — DTCG `$value` / `$type` token shape.
 *   - `log.warnings: 'disabled'`   — suppress SD's stdout (D6-13).
 *   - `log.verbosity: 'silent'`    — suppress SD's stderr (D6-13).
 *   - `transformGroup: 'css'`      — built-in CSS transform pipeline.
 *   - `format: 'css/variables'`    — CSS custom-properties output.
 *   - `outputReferences: true`     — preserve aliases as `var(--…)` refs.
 *   - Element 0 (light): source `.designspec/tokens/source/**\/Light.json`,
 *     destination `tokens.light.css`, selector `:root`, buildPath
 *     `.designspec/tokens/dist/`.
 *   - Element 1 (dark):  source `.designspec/tokens/source/**\/Dark.json`,
 *     destination `tokens.dark.css`,  selector `[data-theme="dark"]`, buildPath
 *     `.designspec/tokens/dist/`.
 *
 * The `.designspec/` prefix on every path matches the v0.7 unified-layout
 * default (`outDir: './.designspec'` from `designspec init`). SD interprets
 * `source` globs and `buildPath` relative to process CWD (the project root),
 * so the explicit prefix is required — SD does not consume the user's
 * `outDir` config knob.
 *
 * The `as const` annotation preserves literal types so consumers (e.g. the
 * Phase 7 `init` serializer) can pattern-match on exact strings.
 */

export const defaultSdConfig = [
  {
    usesDtcg: true,
    log: { warnings: 'disabled', verbosity: 'silent' },
    source: ['.designspec/tokens/source/**/Light.json'],
    platforms: {
      'css-light': {
        transformGroup: 'css',
        buildPath: '.designspec/tokens/dist/',
        files: [{
          destination: 'tokens.light.css',
          format: 'css/variables',
          options: { outputReferences: true, selector: ':root' },
        }],
      },
    },
  },
  {
    usesDtcg: true,
    log: { warnings: 'disabled', verbosity: 'silent' },
    source: ['.designspec/tokens/source/**/Dark.json'],
    platforms: {
      'css-dark': {
        transformGroup: 'css',
        buildPath: '.designspec/tokens/dist/',
        files: [{
          destination: 'tokens.dark.css',
          format: 'css/variables',
          options: { outputReferences: true, selector: '[data-theme="dark"]' },
        }],
      },
    },
  },
] as const
