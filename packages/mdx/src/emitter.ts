/**
 * mdxEmitter() factory — composes strip/render/write/cleanup (D5-16, E5).
 *
 * emit(ir, ctx) flow:
 *   1. stripForEmit(ir) → SerializableIr (drops pulledAt, fileName, Slot.nodeId; pre-sorts arrays).
 *   2. detectKebabCollisions() pre-flight (D5-12) — any two components that produce the same
 *      kebab name are both emitted as error Issues and skipped in the write loop.
 *   3. Iterate non-colliding components in alphabetical order by name (determinism per D5-10).
 *   4. Per component: renderComponent() → writeComponent() → collect path + issues.
 *   5. cleanup() — remove emitter-produced files for components no longer in the IR.
 *   6. Return { written, removed, issues } with all Issues stamped `source: 'emitter'`.
 *
 * Issue source-tagging (D5-17): every Issue pushed to `issues[]` is spread with
 * `source: 'emitter'` — the warn/error/info helpers return `Omit<Issue, 'source'>`.
 *
 * No console.* (D5-18): logging routes through ctx.log only.
 */
import type { EmitContext, EmitResult, Emitter, Ir, Issue } from '@designspec/core'
import { error } from '@designspec/core'
import { stripForEmit } from './frontmatter/stripForEmit.js'
import { cleanup } from './writer/cleanup.js'
import { toKebabCase } from './writer/kebab.js'
import { writeComponent } from './writer/write.js'

export interface MdxEmitterOptions {
  /**
   * Output directory for component MDX files. Resolved by the CLI from the user config
   * before being passed to emit() via EmitContext.outDir; this option is currently
   * documentation-only — Emitter.emit() reads outDir from ctx, not opts.
   *
   * Reserved for future per-emitter configuration (e.g. filename casing override,
   * frontmatter schema flag, table-style switch). Empty for v1.
   */
}

/** Schema version written into the `designspec.schemaVersion` frontmatter field. */
const SCHEMA_VERSION = 1

/** Comparator for sorting components by name (deterministic iteration order). */
function byName(a: { name: string }, b: { name: string }): number {
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0
}

/**
 * D5-12 collision pre-flight: compute `Map<kebabName → componentNames[]>` and
 * return a set of component names that collide. Two components collide when their
 * kebab-case derivations are identical.
 *
 * Called at the top of emit() AFTER stripForEmit() and BEFORE the write loop.
 * Uses the same `toKebabCase()` function as the write path — same derivation, same collisions.
 */
export function detectKebabCollisions(componentNames: string[]): Map<string, string[]> {
  const kebabToNames = new Map<string, string[]>()

  for (const name of componentNames) {
    const kebab = toKebabCase(name)
    if (kebab === '') {
      // Empty-kebab edge case: not treated as a collision here (T-5-03 escape —
      // writeComponent handles it separately with its own error Issue).
      continue
    }
    const group = kebabToNames.get(kebab)
    if (group !== undefined) {
      group.push(name)
    }
    else {
      kebabToNames.set(kebab, [name])
    }
  }

  // Return only colliding groups (2+ names per kebab).
  const collisions = new Map<string, string[]>()
  for (const [kebab, names] of kebabToNames) {
    if (names.length > 1) {
      collisions.set(kebab, names)
    }
  }
  return collisions
}

export function mdxEmitter(_opts: MdxEmitterOptions = {}): Emitter {
  return {
    name: 'mdx',
    async emit(ir: Ir, ctx: EmitContext): Promise<EmitResult> {
      const stripped = stripForEmit(ir)
      const written: string[] = []
      const issues: Issue[] = []

      // D5-12 kebab-collision pre-flight — runs BEFORE the write loop.
      const collisions = detectKebabCollisions(stripped.components.map(c => c.name))

      // Build the set of component names that are colliding — ALL are skipped.
      const collidingNames = new Set<string>()
      for (const [kebab, names] of collisions) {
        for (const name of names) {
          collidingNames.add(name)
          // Emit one error Issue per colliding component (D5-12).
          // Find "the other" name(s) for the message.
          const others = names.filter(n => n !== name).join('\', \'')
          issues.push({
            ...error(
              `component '${name}' kebab-collides with '${others}' (both map to '${kebab}'); rename to disambiguate`,
              { componentName: name },
            ),
            source: 'emitter',
          })
        }
      }

      // Iterate non-colliding components in alphabetical order.
      const sortedComponents = [...stripped.components].sort(byName)

      for (const component of sortedComponents) {
        if (collidingNames.has(component.name)) {
          // Skipped — collision error already pushed.
          continue
        }

        const kebabName = toKebabCase(component.name)

        if (kebabName === '') {
          // Empty-kebab escape (T-5-03): component name sanitized to empty string.
          issues.push({
            ...error(
              `component '${component.name}' produces an empty kebab filename; rename to a non-empty ASCII name`,
              { componentName: component.name },
            ),
            source: 'emitter',
          })
          continue
        }

        const writeResult = await writeComponent({
          outDir: ctx.outDir,
          kebabName,
          renderInput: {
            component,
            source: stripped.source,
            schemaVersion: SCHEMA_VERSION,
          },
          dryRun: ctx.dryRun,
        })

        // Tag all issues from writeComponent as 'emitter'.
        for (const issue of writeResult.issues) {
          issues.push({ ...issue, source: 'emitter' })
        }

        if (!writeResult.refusedOverwrite) {
          // Only add to written when we actually wrote (or planned to for dryRun).
          written.push(writeResult.filePath)
        }
      }

      // Cleanup pass: remove emitter-produced files for removed components.
      const cleanupResult = await cleanup(stripped, ctx)
      for (const issue of cleanupResult.issues) {
        issues.push({ ...issue, source: 'emitter' })
      }

      return { written, removed: cleanupResult.removed, issues }
    },
  }
}
