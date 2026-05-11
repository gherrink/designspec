/**
 * Template content for `designspec init` to scaffold `designspec.config.ts`
 * (Plan 07-03 Task 2, D7-14).
 *
 * Imports match `docs/examples/designspec.config.ts` (canonical user-facing
 * shape):
 *   - `defineConfig`, `transforms` from 'designspec'                 (CLI public-surface barrel — Plan 01)
 *   - `figmaSource`              from 'designspec/figma'             (subpath re-export → @designspec/figma)
 *   - `mdxEmitter`               from 'designspec/mdx'               (subpath re-export → @designspec/mdx)
 *   - `styleDictionaryEmitter`   from 'designspec/style-dictionary'  (subpath re-export → @designspec/style-dictionary)
 *
 * `fileId` is read from FIGMA_FILE_ID env var. The `token` opt is omitted —
 * `figmaSource` defaults it to `process.env.FIGMA_TOKEN` per Phase 4 D4-21
 * (REQ-constraints: secrets are NEVER written to disk).
 *
 * v0.7 (quick-260511-lr3): the scaffolded `outDir` is now `./.designspec` —
 * the unified root every emitter writes under. `mdxEmitter` writes to
 * `<outDir>/specs/`; `styleDictionaryEmitter` defaults `sourceDir` to
 * `<outDir>/tokens/source/`; the manifest writer writes
 * `<outDir>/last-pull.json` + `<outDir>/last-pull.ir.json`. No per-emitter
 * `outDir`/`sourceDir` overrides are needed — each emitter owns its own
 * subtree by default.
 *
 * The string is designed to be human-readable and editable post-init —
 * users get sensible commented-out built-in transforms they can uncomment.
 */
export const DESIGNSPEC_CONFIG_TEMPLATE = `import { defineConfig, transforms } from 'designspec'
import { figmaSource } from 'designspec/figma'
import { mdxEmitter } from 'designspec/mdx'
import { styleDictionaryEmitter } from 'designspec/style-dictionary'

export default defineConfig({
  source: figmaSource({
    fileId: process.env.FIGMA_FILE_ID!,
    // token defaults to process.env.FIGMA_TOKEN — never written to disk.
  }),
  pipeline: [
    // Add transforms here. Built-ins available via the imported \`transforms\`:
    //   transforms.filter({ components: c => c.name !== 'Internal/Wip' }),
    //   transforms.rename({ tokens: t => t.replace(/^color\\./, 'colors.') }),
    //   transforms.groupVariants({}),
    //   transforms.annotate({ components: { Button: { description: 'Primary action.' } } }),
  ],
  emitters: [
    mdxEmitter({}),
    styleDictionaryEmitter({
      sdConfig: './style-dictionary.config.cjs',
    }),
  ],
  outDir: './.designspec',
})
`
