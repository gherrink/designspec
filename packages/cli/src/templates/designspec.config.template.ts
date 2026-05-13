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
 * Phase 8.1 (D-25): the template is a FUNCTION that interpolates the user's
 * per-artifact source preference (`'plugin'` vs `'rest'`) into the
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
 * `<outDir>/last-pull.json` + `<outDir>/last-pull.ir.json`.
 *
 * quick-260513-l2q (CONTEXT.md D-21 / §Where the value lands): `fileId` is
 * now interpolated as a single-quoted literal. The `process.env.FIGMA_FILE_ID!`
 * placeholder is GONE for newly-scaffolded configs because the id is NOT a
 * secret — only `FIGMA_TOKEN` stays env-only (D4-21 / Phase 4 secrets-never-
 * on-disk posture). The `init` prompt (or `--file-id` flag) resolves the id
 * up front, so users no longer hit a Figma-API failure at pull time just
 * because `FIGMA_FILE_ID` was not exported in their shell.
 *
 * Threat note (T-l2q-01): `args.fileId` is user input that flows into the
 * single-quoted TS literal. Canonical Figma ids are alphanumeric (no `'` /
 * `\\` / newline hazard); the scaffolded file is TypeScript (not a shell
 * command), so worst-case adversarial input produces a TS syntax error the
 * user immediately sees on `pnpm build`. Matches the existing posture for
 * `sourceForFile` / `sourceForVariables` which interpolate user-controlled
 * strings without escaping. Disposition: accept (see plan §threat_model).
 *
 * The string is designed to be human-readable and editable post-init —
 * users get sensible commented-out built-in transforms they can uncomment.
 */
export interface BuildDesignspecConfigTemplateArgs {
  /**
   * Resolved Figma file id (canonical bare form, extracted from URL or
   * passed through verbatim by `parseFigmaUrl`). quick-260513-l2q
   * (CONTEXT.md §Where the value lands): interpolated as a single-quoted
   * literal so the scaffolded config works without `FIGMA_FILE_ID` ever
   * being exported in the user's shell. D-21 keeps `FIGMA_TOKEN` env-only;
   * the id is NOT a secret.
   *
   * Listed first so the user mental model maps cleanly: identify the file,
   * then decide how to fetch it.
   */
  fileId: string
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
    fileId: '${args.fileId}',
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
