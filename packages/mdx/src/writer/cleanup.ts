import type { EmitContext, Issue } from '@designspec/core'
import type { SerializableIr } from '../frontmatter/stripForEmit.js'
/**
 * cleanup — removes emitter-produced MDX files for components no longer in the IR (D5-13, E4).
 *
 * Algorithm:
 *   1. Read `<outDir>/specs/` directory; return `[]` if it doesn't exist yet.
 *   2. For each `.mdx` file:
 *      - Read first ~512 bytes, parse the leading frontmatter block.
 *      - **Discriminator**: `designspec.schemaVersion` key present → emitter-produced.
 *      - If emitter-produced AND `component.name` NOT in the current IR:
 *        delete (or record for dryRun) the file.
 *      - Files WITHOUT the discriminator: leave untouched (protects user-parked .mdx).
 *      - Failure to parse frontmatter: leave untouched, emit `info` Issue.
 *   3. Return removed absolute paths.
 *
 * The `specs/` subdir scope was added in v0.7 (quick-260511-lr3) — cleanup
 * structurally CANNOT touch user files outside `<outDir>/specs/` now, even
 * if they live at the outDir root (this matches the writer in
 * `write.ts`, which writes only into the subdir).
 *
 * dryRun (D5-14): no `fs.unlink` when `ctx.dryRun=true`, but removed[] is still populated.
 *
 * No glob library (D5-13): one directory, `fs.readdir` + filter is sufficient.
 */
import { Buffer } from 'node:buffer'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import { info } from '@designspec/core'
import { parse as yamlParse } from 'yaml'

export interface CleanupResult {
  removed: string[]
  issues: Array<Omit<Issue, 'source'>>
}

/**
 * Minimal frontmatter header reader. Returns the first YAML frontmatter block
 * (between the first `---\n` and the closing `---\n`) or `null` if not found.
 */
function extractFrontmatterYaml(head: string): string | null {
  if (!head.startsWith('---\n'))
    return null
  const closing = head.indexOf('\n---\n', 4)
  if (closing === -1)
    return null
  return head.slice(4, closing)
}

/**
 * Returns `true` if the YAML parses to an object with `designspec.schemaVersion`
 * as a number — which confirms the file was produced by this emitter (schemaVersion=1).
 *
 * Uses structural yaml.parse() to eliminate all substring false-positives:
 * - CR-02: keys like `related_designspec:` no longer match (yamlParse resolves structure)
 * - IN-04: keys like `my_schemaVersion:` no longer match (value must be a number under
 *   the `designspec` mapping, not a sibling key with a similar name)
 */
function hasDesignspecDiscriminator(yamlText: string): boolean {
  try {
    const parsed = yamlParse(yamlText)
    return typeof parsed?.designspec?.schemaVersion === 'number'
  }
  catch {
    return false
  }
}

/**
 * Extract `component.name` from the YAML frontmatter text using `yaml.parse()`.
 * Returns `null` if not found or if parsing fails.
 *
 * Uses yaml.parse() instead of regex to correctly handle YAML-quoted scalars
 * (e.g. `"null"`, `"true"`, `"1"`, `"A: B"`) that the yaml library emits for
 * ambiguous names (CR-01). The yaml package is already a runtime dependency.
 */
function extractComponentName(yamlText: string): string | null {
  try {
    const parsed = yamlParse(yamlText)
    const name = parsed?.component?.name
    return typeof name === 'string' ? name : null
  }
  catch {
    return null
  }
}

export async function cleanup(strippedIr: SerializableIr, ctx: EmitContext): Promise<CleanupResult> {
  const currentNames = new Set(strippedIr.components.map(c => c.name))
  const removed: string[] = []
  const issues: Array<Omit<Issue, 'source'>> = []

  const specsDir = path.join(ctx.outDir, 'specs')
  let entries: string[]
  try {
    entries = await fs.readdir(specsDir)
  }
  catch {
    // specs subdir doesn't exist yet — nothing to clean up.
    return { removed, issues }
  }

  const mdxFiles = entries.filter(e => e.endsWith('.mdx'))

  for (const entry of mdxFiles) {
    const filePath = path.join(specsDir, entry)

    // Read first ~512 bytes — enough for any frontmatter header.
    let head: string
    try {
      const buf = Buffer.alloc(512)
      const fd = await fs.open(filePath, 'r')
      try {
        const { bytesRead } = await fd.read(buf, 0, 512, 0)
        head = buf.slice(0, bytesRead).toString('utf8')
      }
      finally {
        await fd.close()
      }
    }
    catch {
      // Cannot read the file — leave untouched, surface info issue.
      issues.push(info(`skipping malformed mdx in outDir: ${entry}`))
      continue
    }

    const yamlText = extractFrontmatterYaml(head)
    if (yamlText === null) {
      // No frontmatter — user-parked file, leave untouched.
      continue
    }

    if (!hasDesignspecDiscriminator(yamlText)) {
      // No discriminator — user-parked file, leave untouched.
      continue
    }

    const componentName = extractComponentName(yamlText)
    if (componentName === null) {
      // Has discriminator but couldn't parse component name — skip safely.
      issues.push(info(`skipping malformed mdx in outDir: ${entry}`))
      continue
    }

    if (!currentNames.has(componentName)) {
      // Emitter-produced file for a component no longer in the IR — remove it.
      if (ctx.dryRun) {
        // dryRun: record as planned-removal without actually deleting (D5-14).
        removed.push(filePath)
      }
      else {
        // Only push to removed[] when the file was actually deleted (WR-02).
        let deleted = false
        try {
          await fs.unlink(filePath)
          deleted = true
        }
        catch (err) {
          const code = (err as NodeJS.ErrnoException).code
          if (code === 'ENOENT') {
            deleted = true // already gone — treat as success
          }
          else {
            issues.push(info(
              `failed to delete ${entry}: ${err instanceof Error ? err.message : String(err)}`,
            ))
          }
        }
        if (deleted) {
          removed.push(filePath)
        }
      }
    }
  }

  return { removed, issues }
}
