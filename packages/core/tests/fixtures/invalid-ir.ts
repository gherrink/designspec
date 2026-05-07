/**
 * Deliberately broken IRs — each exports an `unknown`-typed value violating ONE
 * major schema branch. Consumed by tests/ir/validate.test.ts negative paths.
 *
 * Per RESEARCH.md Open Question 4 recommendation: at least one case has its
 * prettifyError output asserted exactly (the discriminator failure below).
 *
 * D2-26 fixture #4.
 */

/**
 * Prop with an invalid `kind` — exercises Prop discriminatedUnion error path.
 *  Verified prettifyError output (RESEARCH.md Code Examples section, probed against zod@4.4.3):
 *    "Invalid IR:
 *     ✖ Invalid discriminator value. Expected 'boolean' | 'text' | 'instanceSwap'
 *       → at components[0].props[1].kind"
 */
export const invalidPropDiscriminator: unknown = {
  source: {
    fileId: 'invalid-1',
    fileName: 'X',
    fileVersion: '1',
    pulledAt: '2026-05-07T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [{
    id: 'X',
    name: 'X',
    source: { figmaKey: 'k', figmaName: 'F', nodeId: 'n' },
    props: [
      { kind: 'boolean', name: 'a', default: true },
      { kind: 'switcher', name: 'b' }, // ← invalid discriminator
    ],
    slots: [],
    tokensUsed: [],
    variants: null,
    notes: [],
  }],
}

/** TokenValue with an invalid `kind` — exercises TokenValue discriminatedUnion error path. */
export const invalidTokenValueDiscriminator: unknown = {
  source: {
    fileId: 'invalid-2',
    fileName: 'X',
    fileVersion: '1',
    pulledAt: '2026-05-07T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [{
    id: 'col',
    name: 'col',
    modes: [{ id: 'm', name: 'M' }],
    variables: [{
      id: 't',
      name: 't',
      type: 'COLOR',
      values: { m: { kind: 'expression', value: 'oops' } }, // ← invalid kind
    }],
  }],
  components: [],
}

/** Component missing required `id` field — exercises object-shape error path. */
export const invalidComponentMissingId: unknown = {
  source: {
    fileId: 'invalid-3',
    fileName: 'X',
    fileVersion: '1',
    pulledAt: '2026-05-07T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [{
    // id missing
    name: 'X',
    source: { figmaKey: 'k', figmaName: 'F', nodeId: 'n' },
    props: [],
    slots: [],
    tokensUsed: [],
    variants: null,
    notes: [],
  }],
}

/**
 * IR with a non-ISO `source.pulledAt` — exercises the ISO-timestamp format check
 * added to satisfy WR-01 (D2-24's TSDoc claim that `pulledAt` is an "ISO timestamp").
 *
 * `z.iso.datetime()` is a pure string-format validator (no transform / preprocess /
 * coerce — D2-03 unaffected). A bogus value like `'tomorrow'` would otherwise reach
 * Phase 5/7's change-manifest comparator and silently misbehave there.
 */
export const invalidSourcePulledAt: unknown = {
  source: {
    fileId: 'invalid-5',
    fileName: 'X',
    fileVersion: '1',
    pulledAt: 'tomorrow', // ← invalid: not an ISO datetime
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [],
}

/** Slot with wrong type for `preferredComponents` (number instead of string[]) — exercises array error path. */
export const invalidSlotShape: unknown = {
  source: {
    fileId: 'invalid-4',
    fileName: 'X',
    fileVersion: '1',
    pulledAt: '2026-05-07T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [{
    id: 'X',
    name: 'X',
    source: { figmaKey: 'k', figmaName: 'F', nodeId: 'n' },
    props: [],
    slots: [{
      name: 's',
      preferredComponents: 42, // ← invalid: must be string[]
      hasDefaultContent: false,
    }],
    tokensUsed: [],
    variants: null,
    notes: [],
  }],
}
