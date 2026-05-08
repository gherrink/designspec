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

// Stub — GREEN implementation follows in the next commit.
function _stripSlot(slot: Slot): SerializableSlot {
  void slot
  throw new Error('Not implemented')
}

export function stripForEmit(ir: Ir): SerializableIr {
  void _stripSlot
  void ir
  throw new Error('Not implemented')
}
