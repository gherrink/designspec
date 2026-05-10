/**
 * Validate-side hygiene check: project naming conventions.
 *
 * v1 defaults (per CONTEXT.md § Claude's Discretion):
 *   - Components: PascalCase (`/^[A-Z][A-Za-z0-9]*$/`)
 *   - Tokens: dot.path — lowercase first segment, dot-separated segments
 *     where every NON-first segment may start with a letter OR a digit
 *     (`/^[a-z][a-z0-9]*(?:\.[a-z0-9][a-z0-9]*)*$/`).
 *
 * Per-project configuration of these patterns is V2 (REQUIREMENTS.md "Stretch").
 *
 * Phase 7 WR-04 fix: pre-fix the regex required EVERY segment to begin
 * with a letter (`/^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)*$/`), which
 * rejected industry-standard scale segments like `color.primary.500`,
 * `space.16`, and `gray.50`. Real-world Material Design / Tailwind /
 * Radix systems use numeric segments routinely; the strict version
 * generated noise that pushed users to disable the check entirely. The
 * loosened pattern keeps the FIRST segment letter-only (so a token can't
 * be `500.color`) while allowing subsequent dot-separated segments to
 * start with a digit.
 *
 * Each Issue is stamped `source: 'validate'` at the check site (mirrors
 * `slotWithoutPreferredComponents` — see that file's header for rationale).
 */
import type { Ir, Issue } from '@designspec/core'
import { warn } from '@designspec/core'

const PASCAL_CASE = /^[A-Z][A-Za-z0-9]*$/
// NOTE: no `/i` flag — `dot.path` mandates lowercase segments. With `/i`,
// `ColorPrimary` would match `[a-z][a-z0-9]*` and silently pass.
//
// First segment: must start with a letter (a-z) — keeps tokens
// ergonomically rooted and prevents accidental purely-numeric prefixes.
// Subsequent segments: may start with a digit (so `color.500`, `space.16`,
// `gray.50.fg` are all valid).
const DOT_PATH = /^[a-z][a-z0-9]*(?:\.[a-z0-9]+)*$/

export function namingConvention(ir: Ir): Issue[] {
  const issues: Issue[] = []
  for (const component of ir.components) {
    if (!PASCAL_CASE.test(component.name)) {
      const location: { componentName: string, figmaNodeId?: string } = {
        componentName: component.name,
      }
      if (typeof component.source?.nodeId === 'string')
        location.figmaNodeId = component.source.nodeId
      const partial = warn(
        `Component "${component.name}" does not match PascalCase`,
        location,
      )
      issues.push({ ...partial, source: 'validate' })
    }
  }
  for (const collection of ir.tokens) {
    for (const variable of collection.variables) {
      if (!DOT_PATH.test(variable.name)) {
        const partial = warn(
          `Token "${variable.name}" does not match dot.path convention`,
          { tokenName: variable.name },
        )
        issues.push({ ...partial, source: 'validate' })
      }
    }
  }
  return issues
}
