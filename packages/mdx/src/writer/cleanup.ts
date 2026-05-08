import type { EmitContext, Issue } from '@designspec/core'
import type { SerializableIr } from '../frontmatter/stripForEmit.js'
/**
 * cleanup — removes emitter-produced MDX files for components no longer in the IR (D5-13, E4).
 *
 * Algorithm:
 *   1. Read `<outDir>` directory; return `[]` if it doesn't exist yet.
 *   2. For each `.mdx` file:
 *      - Read first ~512 bytes, parse the leading frontmatter block.
 *      - **Discriminator**: `designspec.schemaVersion` key present → emitter-produced.
 *      - If emitter-produced AND `component.name` NOT in the current IR:
 *        delete (or record for dryRun) the file.
 *      - Files WITHOUT the discriminator: leave untouched (protects user-parked .mdx).
 *      - Failure to parse frontmatter: leave untouched, emit `info` Issue.
 *   3. Return removed absolute paths.
 *
 * dryRun (D5-14): no `fs.unlink` when `ctx.dryRun=true`, but removed[] is still populated.
 *
 * No glob library (D5-13): one directory, `fs.readdir` + filter is sufficient.
 */
import { Buffer } from 'node:buffer'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import { info } from '@designspec/core'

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
 * Returns `true` if the YAML text contains a `schemaVersion:` key under
 * the `designspec:` mapping — which confirms the file was produced by this emitter.
 *
 * Uses simple substring/line scanning; no YAML parser needed for a discriminator.
 */
function hasDesignspecDiscriminator(yamlText: string): boolean {
  // We need both "designspec:" and "schemaVersion:" to be present
  return yamlText.includes('designspec:') && yamlText.includes('schemaVersion:')
}

/**
 * Extract `component.name` from the YAML frontmatter text.
 * Returns `null` if not found.
 */
function extractComponentName(yamlText: string): string | null {
  // Look for "  name: <value>" under the "component:" key.
  // Use a fixed-length quantifier instead of open-ended to avoid backtracking.
  const nameMatch = yamlText.match(/^ {2}name: ([^\n]+)$/m)
  if (!nameMatch)
    return null
  return nameMatch[1]!.trim()
}

export async function cleanup(strippedIr: SerializableIr, ctx: EmitContext): Promise<CleanupResult> {
  const currentNames = new Set(strippedIr.components.map(c => c.name))
  const removed: string[] = []
  const issues: Array<Omit<Issue, 'source'>> = []

  let entries: string[]
  try {
    entries = await fs.readdir(ctx.outDir)
  }
  catch {
    // outDir doesn't exist yet — nothing to clean up.
    return { removed, issues }
  }

  const mdxFiles = entries.filter(e => e.endsWith('.mdx'))

  for (const entry of mdxFiles) {
    const filePath = path.join(ctx.outDir, entry)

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
      if (!ctx.dryRun) {
        try {
          await fs.unlink(filePath)
        }
        catch {
          // Best-effort — if deletion fails, still record as planned.
        }
      }
      removed.push(filePath)
    }
  }

  return { removed, issues }
}
