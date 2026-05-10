/**
 * Validate-side hygiene check: project naming conventions.
 *
 * v1 defaults (per CONTEXT.md § Claude's Discretion):
 *   - Components: PascalCase (`/^[A-Z][A-Za-z0-9]*$/`)
 *   - Tokens: dot.path — lowercase first segment, dot-separated lowercase
 *     segments (`/^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)*$/`)
 *
 * Per-project configuration of these patterns is V2 (REQUIREMENTS.md "Stretch").
 *
 * Each Issue is stamped `source: 'validate'` at the check site (mirrors
 * `slotWithoutPreferredComponents` — see that file's header for rationale).
 */
import type { Ir, Issue } from '@designspec/core'
import { warn } from '@designspec/core'

const PASCAL_CASE = /^[A-Z][A-Za-z0-9]*$/
// NOTE: no `/i` flag — `dot.path` mandates lowercase segments. With `/i`,
// `ColorPrimary` would match `[a-z][a-z0-9]*` and silently pass.
const DOT_PATH = /^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)*$/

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
