/**
 * stripForEmit — mandatory pre-pass that produces the SerializableIr view
 * consumed by renderComponent() (D5-10, D5-11).
 *
 * T-5-01 (Information Disclosure) mitigation:
 *   - Drops `source.pulledAt` (volatile timestamp; breaks determinism).
 *   - Drops `source.fileName` (not part of the per-component frontmatter shape).
 *   - KEEPS `source.designspecVersion` (D8-30 — flows through to the Source
 *     body section per D8-19; was dropped pre-Phase-8).
 *   - Strips `Slot.nodeId` from every slot (D2-23 invariant — emitters MUST
 *     NOT serialize this field).
 *
 * Determinism:
 *   - Pre-sorts `Component.props` and `Component.slots` by name (ASCII).
 *   - Pre-sorts `Component.tokensUsed` by (property, tokenName, nodeName)
 *     ASCII tuple (nodeName ?? '' as tertiary key; quick-260515-lzw).
 *   - Pre-sorts `Component.composition` by name (ASCII) (D8-04 strip side).
 *   - DOES NOT sort `VariantMatrix.axes[].values` (Figma order preserved).
 *   - DOES NOT sort `Component.notes` (transform-author order preserved).
 *
 * Returns NEW objects/arrays — input ir is not mutated.
 */
import type { Component, Ir, Slot } from '@designspec/core'

export interface SerializableIrSource {
  fileId: string
  fileVersion: string
  // D8-30: designspecVersion flows through for the Source body section (D8-19).
  designspecVersion: string
}

export interface SerializableSlot {
  name: string
  description?: string
  preferredComponents: string[]
  hasDefaultContent: boolean
  // nodeId intentionally absent (T-5-01 / D2-23 invariant)
}

export interface SerializableComponent extends Omit<Component, 'slots' | 'composition'> {
  slots: SerializableSlot[]
  // D8-04 strip side: composition is ALWAYS present after strip (sorted; possibly empty);
  // the omit-empty-arrays rule for frontmatter output (D8-08) happens downstream in
  // buildFrontmatterValue (Plan 06). Strip stays type-stable.
  composition: string[]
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
      designspecVersion: ir.source.designspecVersion,
    },
    components: ir.components.map<SerializableComponent>(c => ({
      ...c,
      props: [...c.props].sort((a, b) => cmpStr(a.name, b.name)),
      slots: c.slots.map(stripSlot).sort((a, b) => cmpStr(a.name, b.name)),
      tokensUsed: [...c.tokensUsed].sort((a, b) => {
        // quick-260515-lzw: tertiary key on nodeName ?? '' for deterministic
        // ordering when (property, tokenName) ties across nodeName-distinct
        // descendants.
        const pc = cmpStr(a.property, b.property)
        if (pc !== 0)
          return pc
        const tc = cmpStr(a.tokenName, b.tokenName)
        if (tc !== 0)
          return tc
        return cmpStr(a.nodeName ?? '', b.nodeName ?? '')
      }),
      // D8-04 (strip side): sort composition alphabetically; default to []
      // for legacy fixtures that omit the field. The omit-empty rule for
      // frontmatter output is handled downstream in buildFrontmatterValue
      // (D8-08 / Plan 06) — strip stays type-stable.
      composition: [...(c.composition ?? [])].sort(cmpStr),
      // variants & notes intentionally preserved verbatim
    })),
  }
}
