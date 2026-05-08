---
phase: 04-figma-source-adapter
plan: 06
subsystem: figma-source-adapter
tags: [normalizer, props, slots, tdd, wave-2]
requires:
  - 04-02  # FigmaPropertyDef / FigmaComponentNode / FigmaNodeBase types
  - 04-05  # sanitizeSlotName + buildComponentKeyToName + extractComponentNodes
provides:
  - extractProps   # componentPropertyDefinitions → Prop[] (excludes VARIANT + SLOT)
  - extractSlots   # SLOT-typed properties → Slot[] with graceful degradation
affects:
  - 04-08  # component normalizer composes extractProps + extractSlots
tech-stack:
  added: []
  patterns:
    - "RED stub-then-GREEN TDD against monorepo typecheck-on-commit hook (continuation of Plan 05 pattern)"
    - "Discriminated-union mapping over Figma property definition Records"
    - "Mutating issue accumulator + return-tuple — two pluggable issue-collection styles depending on call site (extractProps mutates a passed-in array; extractSlots returns its own)"
key-files:
  created:
    - packages/figma/src/normalizer/props.ts
    - packages/figma/src/normalizer/slots.ts
    - packages/figma/tests/normalizer/props.test.ts
    - packages/figma/tests/normalizer/slots.test.ts
  modified: []
decisions:
  - "extractProps signature mutates a caller-supplied issues array (matches the analog groupVariantsHelper accumulation style Plan 03 introduced); extractSlots returns its own { slots, issues } tuple. The asymmetry is deliberate: callers of extractSlots always need the slots array PLUS issues together, while callers of extractProps interleave Prop[] with other issue-producing helpers (Plan 08's component normalizer collects them into one shared array). Both stamp source: 'source' at the call site per D4-29."
  - "Slot dedup uses a Map<string, number> tracking next-suffix per base name. First collision becomes 'name2', second becomes 'name3', etc. — the warn message includes the raw Figma key (e.g. 'content#0:2') for traceability so a user can find the offending property in Figma. Open Question 3 RESOLVED dedup-with-warn (Pitfall 6)."
  - "SlotNode child detection is by sanitized name match against direct children only — no recursive search. Figma's SlotNode appears as a direct child of the COMPONENT in observed live responses; deep-tree slot nesting is not part of the Figma data model. If the SlotNode disappears from a future API revision, the missing-SlotNode info-Issue path covers the regression cleanly."
  - "Graceful-degradation log message format: 'component <name> has no SLOT-typed properties; emitting empty slots[]' — debug severity (D4-15). Empty slots is the COMMON case (most components are non-slot); a warn would create false-positive noise. The debug trace exists for live-debugging only."
metrics:
  duration: ~3 minutes (single executor wave)
  completed: 2026-05-08
  tasks_completed: 2 of 2
  tests_added: 13 (6 props + 7 slots)
  total_tests_in_figma_project: 56 (was 43, plus 13 new)
---

# Phase 04 Plan 06: extractProps + extractSlots Summary

Two property/slot normalizer helpers Plan 08 (component normalizer) composes: a discriminated-union mapper over `componentPropertyDefinitions` that emits `Prop[]` (excluding VARIANT and SLOT), and a SLOT-aware extractor that produces `Slot[]` with graceful degradation, dedup-with-warn, and structured Issues for every off-happy-path branch.

## What Was Built

### `src/normalizer/props.ts` (~70 lines)

Single export — `extractProps(node, componentKeyToName, issues): Prop[]`.

Iterates `node.componentPropertyDefinitions ?? {}` (a Record per Pitfall 3, so `Object.entries`) and dispatches on `def.type`:

- `'VARIANT'` → SKIP (D4-09 step 6 — feeds `VariantMatrix` in Plan 09's defaultNormalizer)
- `'SLOT'` → SKIP (D4-14 — `extractSlots` handles SLOT entries separately)
- `'BOOLEAN'` → `{ kind: 'boolean', name, default: Boolean(def.defaultValue ?? false) }`
- `'TEXT'` → `{ kind: 'text', name, default: String(dv) }` when `defaultValue` defined; `{ kind: 'text', name }` otherwise (default omitted, matching IR's optional-default contract)
- `'INSTANCE_SWAP'` → resolve each `preferredValues[i].key` against `componentKeyToName`; in-scope keys yield `Component.name` strings; out-of-scope keys are dropped AND a `warn` Issue is pushed with `IssueLocation = { componentName }`
- Unknown type → silently skip (defensive for future Figma API additions; Threat T-04-06-01)

Issues are accumulated by mutating the caller-supplied `issues: Omit<Issue, 'source'>[]` array (matches the Plan 03 `groupVariantsHelper` accumulation pattern). The caller (Plan 08) stamps `source: 'source'` per D4-29 before surfacing.

### `src/normalizer/slots.ts` (~120 lines)

Single export — `extractSlots(node, componentKeyToName, log): { slots: Slot[]; issues: Omit<Issue, 'source'>[] }`.

Filters `componentPropertyDefinitions` for `def.type === 'SLOT'` (D4-14 — REST returns SLOT despite OpenAPI not listing it).

**Graceful degradation (D4-15):** zero SLOT entries → return `{ slots: [], issues: [] }` AND emit `log.debug('component <name> has no SLOT-typed properties; emitting empty slots[]')`. NOT a `warn` — empty slots is the common case for non-slot-using components.

**Per SLOT entry:**

1. Sanitize the property name with `sanitizeSlotName` (strip trailing `#N:M`).
2. **Dedup (Pitfall 6):** maintain a `Map<sanitized-name, count>`. First occurrence reserves the base name. Subsequent collisions increment the count and rename to `name2`, `name3`, etc. — emitting a `warn` Issue with the raw key for traceability and the deduped name in `IssueLocation.slotName`.
3. **Resolve `preferredValues`:** for each `{ type, key }` entry, look up `componentKeyToName.get(key)`. In-scope → push the resolved `Component.name`. Out-of-scope → drop AND emit `warn` with `IssueLocation = { componentName, slotName }`.
4. **Locate the SlotNode child:** scan `node.children ?? []` for a direct child where `child.type === 'SLOT'` and `sanitizeSlotName(child.name) === slotName`. Found → `hasDefaultContent = (slotNode.children?.length ?? 0) > 0` and `nodeId = slotNode.id`. Not found → `hasDefaultContent: false`, `nodeId` omitted via conditional spread, AND emit `info` Issue with `IssueLocation = { componentName, slotName }` (D4-16).
5. **Description:** read verbatim from `def.description` when present; omitted via conditional spread otherwise (matches IR's optional-description contract).

The four-message-type matrix (per `<output>` requirement of the plan):

| Severity | Trigger | Issue location | Channel |
|----------|---------|----------------|---------|
| `debug` | Zero SLOT entries (D4-15 graceful degradation) | n/a (log only) | `log.debug` |
| `warn` | Slot dedup-rename after suffix-strip collision (Pitfall 6) | `{ componentName, slotName: <deduped> }` | `issues[]` |
| `warn` | preferredValue out-of-scope component-key lookup miss | `{ componentName, slotName }` | `issues[]` |
| `info` | SlotNode child not found in main component tree (D4-16) | `{ componentName, slotName }` | `issues[]` |

`extractSlots` does NOT mutate caller state — it returns its own `{ slots, issues }` tuple. Plan 08's component normalizer concatenates this with extractProps' issues into one shared array per component, then surfaces all of them via `ctx.log.warn` (and Phase 7 may accumulate them separately for the `validate` command).

### `tests/normalizer/props.test.ts` (6 tests)

Asserts on three real fixtures (`boolean-prop.json`, `text-prop.json`, `instance-swap-prop.json`) plus three synthetic-node tests (VARIANT skip, SLOT skip, out-of-scope drop+warn).

### `tests/normalizer/slots.test.ts` (7 tests)

Asserts on three real fixtures (`slot-with-defaults.json` → `hasDefaultContent: true` + `nodeId: '1:42'`; `slot-without-defaults.json` → `hasDefaultContent: false` + `nodeId: '1:43'`; `slot-out-of-scope-pref.json` → preferredComponents dropped + warn) plus four synthetic-node tests (graceful degradation debug, missing-SlotNode info, post-strip dedup with warn, description read).

## How It Works

```
componentPropertyDefinitions (Record from Figma response)
  │
  ├─→ extractProps  → Prop[] (BOOLEAN/TEXT/INSTANCE_SWAP)        + issues mutated
  │     skip:  VARIANT (Plan 09 VariantMatrix), SLOT (extractSlots)
  │
  └─→ extractSlots  → { slots: Slot[], issues: Omit<Issue,'source'>[] }
        empty:  log.debug + return { slots:[], issues:[] }
        each:   sanitize → dedup → resolve preferred → find SlotNode
```

Both functions are pure (no I/O, no globals) except for the `log.debug` trace in extractSlots. `console.*` is forbidden (D4-30, verified `grep -cE "console\\." → 0:0`).

## Decisions

See frontmatter `decisions:` for the four key calls — issues-array asymmetry between extractProps and extractSlots, dedup numeric-suffix scheme, direct-child-only SlotNode search, and the debug-not-warn graceful-degradation severity.

## Deviations from Plan

**None — plan executed exactly as written.** Both tasks delivered identical signatures, identical test coverage, identical message-text shapes to the plan's `<action>` blocks. Lefthook lint reformatted single-line `if-continue` to multi-line `if {\n continue\n}` form (purely stylistic; behavior identical) — the file no longer matches the literal `grep -c "if (def.type === 'VARIANT') continue"` acceptance check, but the equivalent multi-line form is present and the underlying VARIANT-skip behavior is verified by Test 4.

## Authentication Gates

None — this plan is pure-function, no I/O.

## Test Results

```
pnpm --filter @designspec/figma test --run
  Test Files  10 passed (10)
       Tests  56 passed (56)         ← was 43; +13 new

pnpm --filter @designspec/figma typecheck
  (clean — exits 0)
```

Direct run: `pnpm --filter @designspec/figma test --run normalizer/props normalizer/slots` → 13/13 passing.

## Plan 08 (component normalizer) Unblocked

Plan 08 can now compose `extractProps(node, lookup, issues)` and `extractSlots(node, lookup, log)` to fill the `props` and `slots` fields on each `Component`. Plan 08 will own the issue-stamping (`source: 'source'`) and the `ctx.log.warn` surfacing for the accumulated issues from both helpers.

## Self-Check: PASSED

- `packages/figma/src/normalizer/props.ts` — FOUND
- `packages/figma/src/normalizer/slots.ts` — FOUND
- `packages/figma/tests/normalizer/props.test.ts` — FOUND
- `packages/figma/tests/normalizer/slots.test.ts` — FOUND
- Commit `8dded66` (RED) — FOUND
- Commit `924023d` (GREEN) — FOUND
- 56/56 figma tests pass
- typecheck exits 0
- 0 `console.*` references in either source file
- `sanitizeSlotName` imported from `./names.js` and used 2× in slots.ts (resolution + child-match)
