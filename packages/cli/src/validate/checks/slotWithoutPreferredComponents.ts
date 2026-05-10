/**
 * Validate-side hygiene check: a Slot exists but `preferredComponents.length === 0`.
 *
 * Per `docs/technical-spec.md` Resolved Question #5: `Slot.nodeId` is the
 * source for `figmaNodeId` on slot-scoped issues; `runValidate` decorates
 * each Issue's `location.figmaUrl` downstream when the source adapter is
 * `'figma'`.
 *
 * Each Issue is stamped `source: 'validate'` here. The stamp is intentionally
 * applied at the check site (not at the composer) so that hand-rolled tests
 * exercising a single check can rely on the canonical source field directly.
 */
import type { Ir, Issue } from '@designspec/core'
import { warn } from '@designspec/core'

export function slotWithoutPreferredComponents(ir: Ir): Issue[] {
  const issues: Issue[] = []
  for (const component of ir.components) {
    for (const slot of component.slots) {
      if (slot.preferredComponents.length === 0) {
        const location: { componentName: string, slotName: string, figmaNodeId?: string } = {
          componentName: component.name,
          slotName: slot.name,
        }
        if (typeof slot.nodeId === 'string')
          location.figmaNodeId = slot.nodeId
        const partial = warn(
          `Slot "${slot.name}" on component "${component.name}" has no preferredComponents`,
          location,
        )
        issues.push({ ...partial, source: 'validate' })
      }
    }
  }
  return issues
}
