/**
 * Template content for `designspec init` to scaffold `designspec.config.ts`
 * (Plan 07-03 Task 2, D7-14; Phase 8.1 Plan 07 D-25 — string → function).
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
 * Phase 8.1 (D-25): the template is now a FUNCTION that interpolates the
 * user's per-artifact source preference (`'plugin'` vs `'rest'`) into the
 * `source: { file, variables }` block of `figmaSource(...)`. The two answers
 * come from `gatherAnswers()` in `init.ts` (either via the @inquirer/prompts
 * select on TTY, the `--source-for-file` / `--source-for-variables` flags on
 * non-TTY, or the `__testAnswers` seam). Everything else — imports, pipeline,
 * emitters, outDir, comments — stays IDENTICAL to the pre-8.1 template.
 *
 * v0.7 (quick-260511-lr3): the scaffolded `outDir` is `./.designspec` —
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
export interface BuildDesignspecConfigTemplateArgs {
  /**
   * Resolved Figma file id (canonical bare form, extracted from URL or
   * passed through verbatim by `parseFigmaUrl`). quick-260513-l2q baked
   * the id into the scaffolded literal — see CONTEXT.md §Where the value
   * lands (D-21 keeps FIGMA_TOKEN env-only; the id is NOT a secret, so it
   * can live in the config file).
   *
   * GREEN-phase note: this field is REQUIRED once the template body
   * interpolates `fileId: '${args.fileId}',`. The RED-phase signature
   * accepts it as optional so existing `__testAnswers` callsites in
   * `init.test.ts` can be extended in a single commit without breaking
   * the workspace typecheck pre-commit hook.
   */
  fileId?: string
  /** Per-artifact source for `file.json` (D-15, D-24). */
  sourceForFile: 'plugin' | 'rest'
  /** Per-artifact source for `variables.json` (D-15, D-24). */
  sourceForVariables: 'plugin' | 'rest'
}

export function buildDesignspecConfigTemplate(args: BuildDesignspecConfigTemplateArgs): string {
  return `import { defineConfig, transforms } from 'designspec'
import { figmaSource } from 'designspec/figma'
import { mdxEmitter } from 'designspec/mdx'
import { styleDictionaryEmitter } from 'designspec/style-dictionary'

export default defineConfig({
  source: figmaSource({
    fileId: process.env.FIGMA_FILE_ID!,
    source: {
      file: '${args.sourceForFile}',
      variables: '${args.sourceForVariables}',
    },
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
}
