---
phase: 08-mdx-emitter-rewrite
reviewed: 2026-05-11T19:24:38Z
depth: standard
files_reviewed: 16
files_reviewed_list:
  - packages/core/src/ir/types.ts
  - packages/core/src/ir/schema.ts
  - packages/core/src/transforms/groupVariants.ts
  - packages/figma/src/extractor/components.ts
  - packages/figma/src/normalizer/components.ts
  - packages/figma/src/normalizer/index.ts
  - packages/mdx/src/body/schematic.ts
  - packages/mdx/src/body/tokenGrouping.ts
  - packages/mdx/src/body/source.ts
  - packages/mdx/src/frontmatter/keyOrder.ts
  - packages/mdx/src/frontmatter/stripForEmit.ts
  - packages/mdx/src/body/tables.ts
  - packages/mdx/src/body/compose.ts
  - packages/mdx/src/render.ts
  - docs/examples/component-spec.mdx
  - .changeset/phase-08-mdx-emitter-rewrite.md
findings:
  critical: 2
  warning: 4
  info: 4
  total: 10
status: partially_fixed
---

# Phase 8: Code Review Report

**Reviewed:** 2026-05-11T19:24:38Z
**Depth:** standard
**Files Reviewed:** 16
**Status:** issues_found

## Summary

Phase 8 rewrites the MDX emitter to the ADR-0008 component-spec format. The
pure-renderer contract (D5-10) is preserved, the public surface (D8-46) is
preserved, the omit-empty-arrays rule (D8-08) is implemented via conditional
key-assignment (no post-hoc YAML manipulation), and the scope contract (D8-24)
is structurally enforced — composition children carry no attributes. The
schematic, token-grouping, and source modules are pure functions of their
inputs and are not re-exported from `src/index.ts`. `Date.now()` /
`process.env` / `console.*` are absent from `packages/mdx/src/`.

However, two CRITICAL contract violations and four warnings break the
format-contract conformance check:

1. **Missing `# {Component.name}` H1 heading.** ADR-0008 line 100 and
   `docs/technical-spec.md:286` both prescribe the body's first line as
   `# {Component.name}`. The emitter never emits this heading on first-emit,
   so every committed golden — including the canonical `docs/examples/component-spec.mdx`
   that Phase 9 will reference — violates the documented body shape.
2. **XML/markdown injection surface in `renderSchematic`.** Component names,
   slot names, slot `preferredComponents`, variant axis names, variant values,
   and `instanceSwap.allowedComponents` flow straight from Figma into the
   `xml`-fenced schematic with no escaping of `"`, `<`, `>`, `&`, or `|`. A
   Figma file containing a slot named `tip"clicker` or a value containing `|`
   produces a malformed XML block that downstream LLM consumers will
   misparse, and a description / value containing the literal delimiter
   strings is partially mitigated (warn only) by compose.ts but extends to
   slot names and variant values that compose.ts does not check.

The remaining warnings cover dead-code drift in `source.ts`, an
attribute-order spec inconsistency between D8-24 (alphabetical) and ADR-0008
(natural reading order), a description-with-trailing-newline edge case, and
an inaccurate claim in the changeset body.

## Critical Issues

### CR-01: Missing `# {Component.name}` H1 heading violates ADR-0008 body contract

**File:** `packages/mdx/src/body/compose.ts:200-208` (no-existing-file branch) and `packages/mdx/src/render.ts:144-149` (file assembly)
**Issue:** ADR-0008 lines 99-104 and `docs/technical-spec.md:285-289` both
explicitly prescribe the body as:

```
# {Component.name}

{designer description verbatim, or this line is omitted if Component.description is missing}

<!-- designspec:reference:start -->
```

The emitter currently produces:

```
{designer description verbatim}

<!-- designspec:reference:start -->
```

— with no `# {Component.name}` H1 heading. Every committed golden confirms
the omission: `packages/mdx/tests/fixtures/mdx/{single-button,single-button-without-notes,empty-component,header-mobile}.mdx`
and `docs/examples/component-spec.mdx` all start directly with the description
(or directly with the delimiter when description is absent). The
`docs/examples/component-spec.mdx` file is the canonical reference Phase 9
will embed, so the contract violation ships to documentation. This is a
format-contract conformance defect (the primary thing Phase 8 was meant to
deliver) and a BLOCKER per the "REQ-mdx-emit (D8-12)" success criterion in
`08-VALIDATION.md`.

CONTEXT.md D8-12 reproduces the body shape with `# {Component.name}` at line
64 of the decision text — the implementation diverged from its own locked
decision.

**Fix:**

In `packages/mdx/src/body/compose.ts`, prepend the H1 heading to the body
template (no-existing-file branch). For the existing-file branch,
`spliceReference` already preserves user content outside the delimiters, so
the H1 (which lives outside the delimiters) will survive round-trips once
the first emit lays it down — but a freshly-pulled spec that already has
content prior to delimiters would lose nothing because the splice operates
only on the delimited region.

```typescript
// packages/mdx/src/body/compose.ts (no-existing-file branch)
if (input.existingFile === undefined) {
  const heading = `# ${input.component.name}\n\n`
  const description = input.description !== undefined ? `${input.description}\n\n` : ''
  return {
    body: `${heading}${description}${referenceBlock}`,
    issues,
    refusedOverwrite: false,
  }
}
```

Then regenerate the 4 mdx golden fixtures and `docs/examples/component-spec.mdx`
by running the renderer against the IR fixtures (the same "run the renderer
to produce the golden" pattern Plan 06 already uses). Add a render-test that
asserts the first line of every fresh emit equals `# {Component.name}`.

### CR-02: `renderSchematic` does not escape XML-unsafe characters in component / slot / variant / preferred / allowedComponent strings

**File:** `packages/mdx/src/body/schematic.ts:88-90, 122-123, 133-140, 158-161, 167, 172`
**Issue:** D8-22 / D8-23 specify text-prop default escaping
(`escapeTextDefault` handles `|<>&"`), but every OTHER string source flowing
into the schematic is interpolated without sanitization:

- Variant axis name: `${axis.name}="..."` (line 90) — if `axis.name` contains
  `"` or whitespace, the attribute is malformed.
- Variant value join: `${axis.values.join('|')}` (line 90) — if a value
  contains `|`, the rule-3 disambiguation collapses two adjacent values into
  one, silently corrupting the spec. If a value contains `"` or `<>`, the
  XML is malformed.
- Boolean / text prop names: `${p.name}?` / `${p.name}="..."` (line 103,
  113) — same risk.
- `instanceSwap.allowedComponents.join('|')` (line 123) — same `|` /
  XML-char risk.
- Slot `name`, `preferredComponents.join('|')` (line 134, 136) — same risk.
- Component name at root: `<${component.name}${attrSpace}>` (line 167, 172)
  — if a Figma component's normalized name happens to contain `<`, `>`, `&`,
  `"`, or `/`, the XML breaks.

The risk is not theoretical: `normalizeComponentName`
(`packages/figma/src/normalizer/names.ts:32-37`) only strips trailing `=…`
suffixes — it does NOT sanitize XML metacharacters. `sanitizeSlotName` only
strips `#N:M` disambiguators. ADR-0008 line 219 explicitly says slot names
have their `#0:N` IDs stripped but says nothing about XML metacharacter
escaping. ADR-0008 line 235 specifies that `<Text>` content escapes `&`,
`<`, `>` — implying these characters are otherwise unsafe in the grammar.

A real-world Figma file with a slot named `actions (top)` would produce
`<Slot name="actions (top)" />` which is technically OK, but a name
containing `"` produces invalid XML, and a name with `|` (used as a delimiter
in `preferred` and variant-value contexts) silently corrupts disambiguation.

The downstream consequence is that LLM coding agents who consume the
schematic block — Phase 8's stated audience per the ADR-0008 motivation —
will read malformed XML and either fail to parse or hallucinate corrections.

**Fix:**

Add an XML-attribute-value escape helper for `"`, `<`, `>`, `&` and reject
or escape `|` inside values that participate in pipe-joining:

```typescript
// packages/mdx/src/body/schematic.ts
const XML_ATTR_UNSAFE = /["<>&]/g
const XML_ATTR_ENTITY: Record<string, string> = {
  '"': '&quot;',
  '<': '&lt;',
  '>': '&gt;',
  '&': '&amp;',
}

function escapeAttr(s: string): string {
  return s.replace(XML_ATTR_UNSAFE, (c) => XML_ATTR_ENTITY[c] ?? c)
}

function escapePipeValue(s: string): string {
  // Values inside `a|b|c` cannot themselves contain `|`. ADR-0008's grammar
  // treats `|` as a structural separator — escape it as `&#124;` so the
  // disambiguation rule still picks the right tag.
  return escapeAttr(s.replaceAll('|', '&#124;'))
}
```

Apply at every interpolation site in schematic.ts. Also enforce a stricter
identifier check on `component.name` and `slot.name` (the element tag and
the `name` attribute should remain bare identifiers — emit an emitter-stamped
`error` Issue when they contain non-identifier characters, so the user fixes
their Figma names rather than silently shipping a corrupted spec). Mirror
the same treatment in `renderVariantsTable` / `renderPropsTable` /
`renderSlotsTable` for the values that don't already pipe through
`escapeCell`.

Add unit tests in `tests/body/schematic.test.ts` for each unsafe-character
case across each interpolation site (component name, slot name, slot
`preferred`, variant axis name, variant value, instance-swap allowed
component, boolean / text prop name).

## Warnings

### WR-01: Schematic child ordering — implementation contradicts ADR-0008 worked example

**File:** `packages/mdx/src/body/schematic.ts:151-161`
**Issue:** D8-24 specifies "slots alphabetical, then composition alphabetical"
and the implementation follows it. ADR-0008 § Formatting line 256 says
"Children order: Figma's natural reading order (top-to-bottom in auto-layout,
left-to-right within a row)" and the worked HeaderMobile example (ADR-0008
lines 328-336) shows the composition leaf `<LogoWrapperMobile />` BEFORE the
`<Slot name="title" />` — not alphabetical, but in semantic / reading order.

The implementation followed the LOCKED decision (D8-24), so this is not a
defect of the implementation against its own contract. It IS, however, a
documentation defect: a reader of ADR-0008 will expect HeaderMobile to
render with the order shown in lines 328-336, but the emitter produces:

```xml
<HeaderMobile ...>
  <Slot name="actions" preferred="IconButton" />
  <Slot name="leading" preferred="Logo" default />
  <Slot name="title" />
  <IconButton />
  <Logo />
</HeaderMobile>
```

(Slots alphabetical, then composition alphabetical — verified in
`packages/mdx/tests/fixtures/mdx/header-mobile.mdx:58-65`.)

ADR-0008 also lists `<Region>` in the HeaderMobile example (line 333), which
the v1 emitter cannot produce (deferred per D8-24), so the example is already
divergent from v1 reality. Either the ADR example needs an addendum noting
that v1 alphabetizes children and defers `<Region>`, or D8-24 needs to be
revisited to align with the ADR-0008 reading-order rule.

**Fix:** Add an ADR-0008 addendum note (or update the HeaderMobile worked
example to a v1-realistic alphabetical-sorted form, with a footnote that v2
will switch to Figma's natural reading order once `<Region>` ships). Until
that's resolved, document the discrepancy in `08-PATTERNS.md` so reviewers
of future fixtures know which contract applies.

### WR-02: Description with trailing whitespace produces excess blank lines

**File:** `packages/mdx/src/body/compose.ts:202`
**Issue:** `const description = input.description !== undefined ? \`${input.description}\n\n\` : ''`
unconditionally appends `\n\n` after the description. If the input
description contains a trailing newline (Figma descriptions sometimes do,
especially for multi-line descriptions), the output has three or more
consecutive blank lines between the description and the delimiter. This
breaks the determinism contract's "byte-identical output" promise when two
pulls disagree on whether Figma trimmed trailing whitespace.

The `normalizeComponent` upstream check (`packages/figma/src/normalizer/components.ts:63`)
filters empty-string descriptions but does NOT trim trailing whitespace.

**Fix:** Trim trailing whitespace from the description before the join:

```typescript
const description = input.description !== undefined
  ? `${input.description.replace(/\s+$/, '')}\n\n`
  : ''
```

Add a render-test fixture whose description ends with `\n` and assert the
output has exactly one blank line before the delimiter.

### WR-03: Schematic root tag with empty-string variant value or empty allowedComponents produces ambiguous output

**File:** `packages/mdx/src/body/schematic.ts:90, 123`
**Issue:** Two edge cases produce malformed grammar:

1. **Empty `axis.values`** (length 0): `${axis.name}="${axis.values.join('|')}"`
   produces `axis_name=""`. By D8-22 first-match-wins rules, this matches
   rule 4 (text prop with empty default), NOT rule 3 (variant axis) — the
   grammar disambiguation flips on whether `|` is present. The downstream
   LLM consumer reads it as a text prop named after the variant axis. The
   IR-level filter for single-value-only axes (D8-13) doesn't catch the
   zero-value case.
2. **`instanceSwap` with empty `allowedComponents`**: `${p.name}="<${[].join('|')}>"`
   produces `${name}="<>"`. By D8-22 first-match-wins, this matches rule 2
   (instance-swap), so it's classified correctly, but `<>` is awkward to
   read and may confuse human reviewers and LLM consumers about what
   components are allowed.

Neither case has a guard in `buildRootAttrs`. Both could surface from a
real-world Figma file with a misconfigured variant axis or instance-swap
prop.

**Fix:** Filter degenerate axes / props before emission and surface a
`warn` Issue (source: 'emitter') for the user:

```typescript
// In buildRootAttrs:
for (const axis of component.variants?.axes ?? []) {
  if (axis.values.length === 0) continue // skip + caller emits warn
  if (axis.values.length === 1) continue // already filtered upstream, defensive
  attrs.push(`${axis.name}="${axis.values.map(escapePipeValue).join('|')}"`)
}
// And for instanceSwap:
for (const p of instanceSwapProps) {
  if (p.allowedComponents.length === 0) continue // skip + caller emits warn
  attrs.push(`${p.name}="<${p.allowedComponents.map(escapePipeValue).join('|')}>"`)
}
```

(The escape calls implement CR-02 as well.) Add Issues with `source:
'emitter'` and `componentName` context so users can diagnose the gap. Add
schematic.test.ts cases for both edge cases.

### WR-04: T-5-02 delimiter-in-content detection misses slot names and variant values

**File:** `packages/mdx/src/body/compose.ts:177-196`
**Issue:** The T-5-02 mitigation scans `input.description` and
`input.component.notes[]` for occurrences of `DELIMITER_START` / `DELIMITER_END`.
It does NOT scan:

- Slot names / descriptions
- Variant axis names / values
- Prop names / default text values
- Component composition names
- Token property / tokenName strings

A user-controllable string in any of those fields containing the literal
`<!-- designspec:reference:start -->` would land inside the delimited
region and corrupt the splice on re-emit. Threat severity is low (it
requires a Figma author to type the delimiter into a prop default), but the
mitigation is incomplete relative to its own design goal.

**Fix:** Either widen the T-5-02 scan to cover every body-rendered string
field, or add a defensive substring-replace pass that escapes the
delimiter substring inside body output (e.g. zero-width-space insertion,
`<!--<U+200B> designspec:reference:start -->`). The first option is preferable
because it surfaces the issue to the user rather than silently mangling
their input.

## Info

### IN-01: Dead code — `RenderSourceIrSource` is redundant with `SerializableIrSource`

**File:** `packages/mdx/src/body/source.ts:30-32`
**Issue:** `SerializableIrSource` (in `stripForEmit.ts:24-29`) already declares
`designspecVersion: string` after Plan 04's D8-30 extension. The local
`RenderSourceIrSource extends SerializableIrSource { designspecVersion: string }`
widening was meaningful when Plan 05 landed before Plan 04, but is now
dead code. Plan 06's own SUMMARY (decision #3) notes this and defers cleanup.

**Fix:** Replace the export with a direct alias or inline the type:

```typescript
// Replace lines 21-32 of source.ts with:
import type { SerializableIrSource } from '../frontmatter/stripForEmit.js'

export function renderSource(
  irSource: SerializableIrSource,
  componentSource: { nodeId: string },
  schemaVersion: number,
): string {
  // ... unchanged
}
```

### IN-02: `extractAxisValueFromFigmaName` fallback may silently corrupt single-axis sets without `Axis=` prefix

**File:** `packages/figma/src/normalizer/index.ts:264-280`
**Issue:** When the axisKey is not found in any `Key=Value` segment, the
function falls back to "strip up to the first `=`" — meaning a child named
`Disabled` (no `=`) is returned as `"Disabled"`, but a child named
`OtherAxis=Value, Foo=Bar` queried for missing axisKey `Size` returns
`"Value, Foo=Bar"` (the bytes after the first `=`). The latter case can
arise when a multi-axis set's pick-the-first-axis logic in `pickVariantAxis`
selects axis A but a sibling child has segments only for axes B / C — in
practice the segments would still contain A, but a corrupted Figma file
could violate that assumption.

**Fix:** Strengthen the fallback to return the FULL `figmaName` (or the
sanitized component name) when the axisKey is genuinely absent:

```typescript
function extractAxisValueFromFigmaName(figmaName: string, axisKey: string): string {
  const segments = figmaName.split(',').map(s => s.trim())
  for (const seg of segments) {
    const eq = seg.indexOf('=')
    if (eq === -1) continue
    const key = seg.slice(0, eq).trim()
    if (key === axisKey) return seg.slice(eq + 1).trim()
  }
  // Hard fallback: return the raw name. The first-`=`-strip behaviour was a
  // single-axis legacy shim that silently masks data corruption when the
  // axisKey is genuinely missing.
  return figmaName
}
```

Add a `warn` Issue at the call site when the fallback fires.

### IN-03: Changeset claims schematic emits `<Region>` and `<Text>` — v1 explicitly does not

**File:** `.changeset/phase-08-mdx-emitter-rewrite.md:13`
**Issue:** The changeset body reads "pure hand-rolled serializer emitting the
four-element grammar (`<ComponentName>`, `<Slot>`, `<Region>`, `<Text>`)"
but D8-24 / ADR-0008 § Reserved for v2 explicitly defer `<Region>` and
`<Text>` to v2. The very next sentence partially corrects this ("v1 emits
root + flat slots + flat composition leaves only; `<Region>` and `<Text>`
deferred to v2 per ADR-0008"), so the document is internally inconsistent.

**Fix:** Reword the first phrase to "supports the four-element grammar
(`<ComponentName>`, `<Slot>`, plus `<Region>` and `<Text>` reserved for
v2)" — clearer that v1 emits only the first two element kinds (plus
`<ChildComponent />` composition leaves).

### IN-04: `groupVariantsHelper` always emits empty `composition: []` even when no sibling carries any

**File:** `packages/core/src/transforms/groupVariants.ts:124-128, 143`
**Issue:** The merged Component always sets `composition: mergedComposition`,
even when `mergedComposition.length === 0`. Setting it to `[]` is type-safe
and downstream emitter omits empty arrays per D8-08, so the observable
output is correct. However, this conflicts with Plan 01's "optional in IR"
design (D8-01 / Plan 01 deviation #1) and forces every consumer of the
helper's output to treat the field as always-present (`Component.composition
?? []` is now never necessary on this code path). The asymmetry between
"optional in type, always-set in helper output" is a maintenance smell.

**Fix:** Either (a) keep the field optional and omit assignment when the set
is empty, or (b) declare the type as required and update the cascade. Option
(a) preserves the optional-field semantics:

```typescript
const merged: Component = {
  id: slugify(opts.into.name),
  name: opts.into.name,
  // ... existing fields ...
  notes: mergedNotes,
  ...(mergedComposition.length > 0 ? { composition: mergedComposition } : {}),
}
```

Low priority — observable output is unchanged. Noted for consistency.

---

_Reviewed: 2026-05-11T19:24:38Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

## Fix Log

Fixes applied by `gsd-code-fixer` in an isolated worktree, committed atomically per finding. Full phase gate (`pnpm -r build && pnpm -r test && pnpm typecheck && pnpm lint`) green after all fixes land — 4 packages × tests: figma 121, mdx 188, style-dictionary 110, cli 227; total 646 pass.

| ID    | Status   | Commit  | Notes |
|-------|----------|---------|-------|
| CR-01 | FIXED    | a444578 | Body now emits `# {Component.name}` H1 heading per ADR-0008 lines 99-104. Regenerated 4 MDX golden fixtures + `docs/examples/component-spec.mdx`. Added render-test 22a (every fresh emit starts with H1) and updated compose.test.ts tests 1+2 to assert the new shape. |
| CR-02 | FIXED    | 7876047 | Added `escapeAttr(s)` (replaces `&"<>` — ampersand first to avoid double-escape) and `escapePipeValue(s)` (escapeAttr then `\|` → `&#124;`). Applied at every interpolation site in schematic.ts: component name, variant axis names + values, prop names, slot name + preferred, instance-swap allowedComponents, composition-leaf names. Existing D8-23 text-default escape preserved. renderSchematic return shape widened from `string` to `{ xml, issues }` so degenerate-attribute warns (WR-03) can be surfaced. Added 7 schematic.test.ts cases for the escape contract. |
| WR-01 | DEFERRED | —       | Documentation-only discrepancy between ADR-0008 worked example (HeaderMobile shows reading-order children) and D8-24 (locked: slots-alpha-then-composition-alpha). Implementation follows the LOCKED decision. Resolving requires either an ADR-0008 addendum or a D8-24 revisit — out of scope for a fix run. Reviewer flagged this as a doc defect, not an impl defect. Filed as follow-up for Phase 8 retrospective. |
| WR-02 | FIXED    | a444578 | Description with trailing whitespace now `.replace(/\s+$/, '')`-trimmed before the `\n\n` join in compose.ts. Render-test 22b added: a description ending with `\n\n` produces exactly one blank line before the delimiter. Bundled with CR-01 commit because both touch the same lines in compose.ts. |
| WR-03 | FIXED    | 7876047 | Variant axis with `values.length === 0` and instance-swap prop with `allowedComponents.length === 0` are now dropped from the schematic root tag and surface an `emitter`-tagged `warn` Issue via the new `RenderSchematicResult.issues` array. Single-value axes still filtered upstream (D8-13) — defensive guard kept here. Added 3 schematic.test.ts cases. Bundled with CR-02 commit because both modify the same code path. |
| WR-04 | FIXED    | 30e2fca | T-5-02 delimiter substring scan extended in composeBody from `description + notes` to every body-rendered string field: slot name / description / preferredComponents, variant axis name / values, prop name / text-default / instanceSwap.allowedComponents, tokensUsed property / tokenName, composition leaf names. One warn-per-field-class so multi-component runs do not flood with duplicates. Added 8 compose.test.ts cases (one per field-class) + 1 regression guard. |
| IN-01 | FIXED    | a271c5b | Removed dead `RenderSourceIrSource extends SerializableIrSource { designspecVersion }` widening in source.ts. Plan 04's D8-30 already threaded `designspecVersion` directly into `SerializableIrSource`; renderSource now consumes that shape. Comment in compose.ts updated to match. |
| IN-02 | DEFERRED | —       | `extractAxisValueFromFigmaName` fallback in `packages/figma/src/normalizer/index.ts` masks data corruption. Behaviour change requires careful regression coverage against fixture variants where the first-`=`-strip is doing useful work today. Filed as follow-up. |
| IN-03 | FIXED    | cbf4c39 | Changeset wording aligned with v1 scope — schematic "supports" the four-element grammar (with `<Region>` / `<Text>` reserved for v2), rather than claiming v1 "emits" all four. Internal inconsistency with the very next sentence resolved. |
| IN-04 | DEFERRED | —       | `groupVariantsHelper` always-emits-empty-`composition` is a maintenance smell only — observable output is unchanged (D8-08 omit-empty handles it downstream). Optional-field-semantics realignment touches core IR shape contract; queued for a separate review. |

Summary: 7 FIXED (2 Critical, 3 Warning, 2 Info) across 5 atomic commits; 3 DEFERRED (1 Warning doc-only, 2 Info behaviour changes requiring broader regression coverage).

_Fixed: 2026-05-11T21:42:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
