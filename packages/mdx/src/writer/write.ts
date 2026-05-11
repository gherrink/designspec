/**
 * writeComponent — FS write + read-existing + dryRun gating (D5-11, D5-13, D5-14).
 *
 * Writes `<outDir>/specs/<kebabName>.mdx` to disk when `dryRun=false`.
 * When `dryRun=true`: skips the write but STILL returns the planned path so the
 * caller can populate `EmitResult.written`.
 *
 * The `specs/` subdir was added in v0.7 (quick-260511-lr3) so the mdxEmitter
 * owns its own subtree under the unified `.designspec/` root, structurally
 * disjoint from the styleDictionaryEmitter's `tokens/source/` subtree. The
 * `path.dirname(filePath)` mkdir below creates the subdir lazily on first
 * write.
 *
 * Round-trip preservation (D5-08): if an existing file is found, its raw content
 * is forwarded to `renderComponent()` via the `existingFile` field so
 * `spliceReference()` can preserve user prose outside the delimiters.
 *
 * Cross-platform (CI matrix): always uses `node:path.join` — never template
 * literals with `/`.
 *
 * T-5-03 path-traversal contract: `kebabName` is guaranteed `[a-z0-9-]*` by
 * `toKebabCase()`. `outDir` is trusted to be absolute (EmitContext.outDir
 * contract — resolved by the CLI before reaching the emitter, per D5-15).
 */
import type { Issue } from '@designspec/core'
import type { RenderComponentInput } from '../render.js'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import { error } from '@designspec/core'
import { renderComponent } from '../render.js'

export interface WriteComponentOptions {
  outDir: string
  kebabName: string
  renderInput: Omit<RenderComponentInput, 'existingFile'>
  dryRun: boolean
}

export interface WriteComponentResult {
  /** Absolute path written (or planned when dryRun=true). */
  filePath: string
  /** Issues from renderComponent (delimiter edge-cases, T-5-02). Caller stamps source: 'emitter'. */
  issues: Array<Omit<Issue, 'source'>>
  /** When true, caller MUST NOT write — existing file had unparseable delimiters. */
  refusedOverwrite: boolean
}

export async function writeComponent(opts: WriteComponentOptions): Promise<WriteComponentResult> {
  const { outDir, kebabName, renderInput, dryRun } = opts
  const filePath = path.join(outDir, 'specs', `${kebabName}.mdx`)

  // Attempt to read the existing file for round-trip preservation (D5-08).
  let existingFile: string | undefined
  try {
    existingFile = await fs.readFile(filePath, 'utf8')
  }
  catch {
    // File does not exist yet — first-run write.
    existingFile = undefined
  }

  const { fileContent, issues, refusedOverwrite } = renderComponent({ ...renderInput, existingFile })

  if (refusedOverwrite) {
    return { filePath, issues, refusedOverwrite: true }
  }

  if (!dryRun) {
    // Ensure the output directory exists and write the file.
    // mkdir targets the FILE's parent (`<outDir>/specs/`) so the `specs/`
    // subdir is created lazily on first write (v0.7 layout — quick-260511-lr3).
    // Errors (EACCES, disk-full, read-only FS) are caught and surfaced as an
    // error Issue rather than thrown as unhandled rejections (WR-01).
    try {
      await fs.mkdir(path.dirname(filePath), { recursive: true })
      await fs.writeFile(filePath, fileContent, 'utf8')
    }
    catch (err) {
      return {
        filePath,
        issues: [
          ...issues,
          error(
            `failed to write ${path.basename(filePath)}: ${err instanceof Error ? err.message : String(err)}`,
            { componentName: renderInput.component.name },
          ),
        ],
        refusedOverwrite: false,
      }
    }
  }

  return { filePath, issues, refusedOverwrite: false }
}
