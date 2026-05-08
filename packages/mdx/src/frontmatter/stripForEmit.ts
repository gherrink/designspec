/**
 * stripForEmit — mandatory pre-pass that produces the SerializableIr view
 * consumed by renderComponent() (D5-10, D5-11).
 *
 * T-5-01 (Information Disclosure) mitigation:
 *   - Drops `source.pulledAt` (volatile timestamp; breaks determinism).
 *   - Drops `source.fileName` and `source.designspecVersion` (not part of
 *     the per-component frontmatter shape).
 *   - Strips `Slot.nodeId` from every slot (D2-23 invariant — emitters MUST
 *     NOT serialize this field).
 *
 * Determinism:
 *   - Pre-sorts `Component.props` and `Component.slots` by name (ASCII).
 *   - Pre-sorts `Component.tokensUsed` by (property, tokenName) ASCII tuple.
 *   - DOES NOT sort `VariantMatrix.axes[].values` (Figma order preserved).
 *   - DOES NOT sort `Component.notes` (transform-author order preserved).
 *
 * Returns NEW objects/arrays — input ir is not mutated.
 */
import type { Component, Ir, Slot } from '@designspec/core'

export interface SerializableIrSource {
  fileId: string
  fileVersion: string
}

export interface SerializableSlot {
  name: string
  description?: string
  preferredComponents: string[]
  hasDefaultContent: boolean
  // nodeId intentionally absent (T-5-01 / D2-23 invariant)
}

export interface SerializableComponent extends Omit<Component, 'slots'> {
  slots: SerializableSlot[]
}

export interface SerializableIr {
  source: SerializableIrSource
  components: SerializableComponent[]
}

const cmpStr = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

function stripSlot(slot: Slot): SerializableSlot {
  // Destructure to drop nodeId structurally — TypeScript catches if Slot adds
  // a new field that should also be stripped.
  const { nodeId: _nodeId, ...rest } = slot
  return rest
}

export function stripForEmit(ir: Ir): SerializableIr {
  return {
    source: {
      fileId: ir.source.fileId,
      fileVersion: ir.source.fileVersion,
    },
    components: ir.components.map<SerializableComponent>(c => ({
      ...c,
      props: [...c.props].sort((a, b) => cmpStr(a.name, b.name)),
      slots: c.slots.map(stripSlot).sort((a, b) => cmpStr(a.name, b.name)),
      tokensUsed: [...c.tokensUsed].sort((a, b) => {
        const pc = cmpStr(a.property, b.property)
        return pc !== 0 ? pc : cmpStr(a.tokenName, b.tokenName)
      }),
      // variants & notes intentionally preserved verbatim
    })),
  }
}
